//! Phase 6a-4: License TTL Manager with Monotonic Anchor (ADR-025)
//! 
//! Enforces:
//! - 30-day TTL from issuance
//! - 7-day refresh window before expiry
//! - 14-day grace period after expiry (read-only mode)
//! - Monotonic anchor in admin_state.db to prevent clock rollback

use chrono::{DateTime, Utc, Duration};
use rusqlite::Connection;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LicenseError {
    #[error("License expired and grace period exceeded")]
    Expired,
    
    #[error("Clock rollback detected: current time < anchor")]
    ClockRollback,
    
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),
}

/// License status for a module.
#[derive(Debug, Clone, PartialEq)]
pub enum LicenseStatus {
    /// Valid and active (can read and write)
    Active,
    /// Within 7-day refresh window (can read, write, and refresh)
    Refreshable,
    /// Expired but within 14-day grace period (read-only)
    GracePeriod,
    /// Expired and grace period exceeded (no access)
    Expired,
}

/// License state stored in admin_state.db
#[derive(Debug, Clone)]
pub struct LicenseState {
    pub module_id: String,
    pub issued_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
    pub last_refreshed_at: DateTime<Utc>,
    pub anchor_timestamp: DateTime<Utc>,
}

/// License configuration constants
const TTL_DAYS: i64 = 30;
const REFRESH_WINDOW_DAYS: i64 = 7;
const GRACE_PERIOD_DAYS: i64 = 14;

/// Manages license lifecycle and monotonic anchor.
pub struct LicenseManager<'a> {
    conn: &'a Connection,
}
pub enum Action {
    Read,
    Write,
    Backup,
    Print,
    Restore, // e.g., corbeille (trash) restore
    Delete,
}

impl Action {
    fn as_str(&self) -> &'static str {
        match self {
            Action::Read => "read",
            Action::Write => "write",
            Action::Backup => "backup",
            Action::Print => "print",
            Action::Restore => "restore",
            Action::Delete => "delete",
        }
    }
}
impl<'a> LicenseManager<'a> {
    pub fn new(conn: &'a Connection) -> Self {
        Self { conn }
    }

    /// Initializes the license_state table if it doesn't exist.
    pub fn init_table(&self) -> Result<(), LicenseError> {
        self.conn.execute(
            "CREATE TABLE IF NOT EXISTS license_state (
                module_id TEXT PRIMARY KEY,
                issued_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                last_refreshed_at TEXT NOT NULL,
                anchor_timestamp TEXT NOT NULL
            )",
            [],
        )?;
        Ok(())
    }

    /// Records a new license issuance. Updates the monotonic anchor.
    pub fn record_issuance(
        &self,
        module_id: &str,
        issued_at: DateTime<Utc>,
    ) -> Result<(), LicenseError> {
        let expires_at = issued_at + Duration::days(TTL_DAYS);
        let anchor = self.update_anchor(issued_at)?;

        self.conn.execute(
            "INSERT OR REPLACE INTO license_state 
             (module_id, issued_at, expires_at, last_refreshed_at, anchor_timestamp)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![
                module_id,
                issued_at.to_rfc3339(),
                expires_at.to_rfc3339(),
                issued_at.to_rfc3339(),
                anchor.to_rfc3339(),
            ],
        )?;

        Ok(())
    }

    /// Refreshes an existing license (extends expiry by 30 days).
    /// Only allowed within the 7-day refresh window before expiry.
    pub fn refresh_license(
        &self,
        module_id: &str,
        now: DateTime<Utc>,
    ) -> Result<(), LicenseError> {
        let state = self.get_state(module_id)?
            .ok_or_else(|| LicenseError::Database(rusqlite::Error::QueryReturnedNoRows))?;

        // Check if within refresh window (7 days before expiry)
        let refresh_start = state.expires_at - Duration::days(REFRESH_WINDOW_DAYS);
        if now < refresh_start {
            return Err(LicenseError::Database(
                rusqlite::Error::QueryReturnedNoRows // Reusing error for "not yet refreshable"
            ));
        }

        // Extend expiry by 30 days from now
        let new_expires_at = now + Duration::days(TTL_DAYS);
        let anchor = self.update_anchor(now)?;

        self.conn.execute(
            "UPDATE license_state 
             SET expires_at = ?1, last_refreshed_at = ?2, anchor_timestamp = ?3
             WHERE module_id = ?4",
            rusqlite::params![
                new_expires_at.to_rfc3339(),
                now.to_rfc3339(),
                anchor.to_rfc3339(),
                module_id,
            ],
        )?;

        Ok(())
    }

    /// Checks the current license status for a module.
    /// Enforces monotonic anchor (rejects clock rollback).
    pub fn check_status(
        &self,
        module_id: &str,
        now: DateTime<Utc>,
    ) -> Result<LicenseStatus, LicenseError> {
        let state = match self.get_state(module_id)? {
            Some(s) => s,
            None => return Ok(LicenseStatus::Expired), // No license = expired
        };

        // MONOTONIC ANCHOR CHECK: Reject clock rollback
        if now < state.anchor_timestamp {
            return Err(LicenseError::ClockRollback);
        }

        // Update anchor to current time (monotonically increasing)
        self.update_anchor(now)?;

        // Determine status based on time windows
        if now < state.expires_at {
            // Before expiry
            let refresh_start = state.expires_at - Duration::days(REFRESH_WINDOW_DAYS);
            if now >= refresh_start {
                Ok(LicenseStatus::Refreshable)
            } else {
                Ok(LicenseStatus::Active)
            }
        } else {
            // After expiry
            let grace_end = state.expires_at + Duration::days(GRACE_PERIOD_DAYS);
            if now <= grace_end {
                Ok(LicenseStatus::GracePeriod)
            } else {
                Ok(LicenseStatus::Expired)
            }
        }
    }

    /// Returns true if the module is allowed to write (Active or Refreshable).
    pub fn can_write(
        &self,
        module_id: &str,
        now: DateTime<Utc>,
    ) -> Result<bool, LicenseError> {
        let status = self.check_status(module_id, now)?;
        Ok(matches!(status, LicenseStatus::Active | LicenseStatus::Refreshable))
    }

    /// Returns true if the module is allowed to read (Active, Refreshable, or GracePeriod).
    pub fn can_read(
        &self,
        module_id: &str,
        now: DateTime<Utc>,
    ) -> Result<bool, LicenseError> {
        let status = self.check_status(module_id, now)?;
        Ok(matches!(
            status,
            LicenseStatus::Active | LicenseStatus::Refreshable | LicenseStatus::GracePeriod
        ))
    }

    /// Updates the monotonic anchor to the maximum of current anchor and provided time.
    /// This prevents clock rollback attacks.
    fn update_anchor(&self, now: DateTime<Utc>) -> Result<DateTime<Utc>, LicenseError> {
        // Get current anchor (or epoch if none exists)
        let current_anchor: Option<String> = self.conn.query_row(
            "SELECT MAX(anchor_timestamp) FROM license_state",
            [],
            |r| r.get(0),
        )?;

        let current = current_anchor
            .and_then(|s| DateTime::parse_from_rfc3339(&s).ok())
            .map(|dt| dt.with_timezone(&Utc))
            .unwrap_or_else(|| Utc::now() - Duration::days(365)); // Fallback to 1 year ago

        // Anchor only moves forward
        let new_anchor = if now > current { now } else { current };

        Ok(new_anchor)
    }

    /// Retrieves the license state for a module.
    fn get_state(&self, module_id: &str) -> Result<Option<LicenseState>, LicenseError> {
        let result = self.conn.query_row(
            "SELECT module_id, issued_at, expires_at, last_refreshed_at, anchor_timestamp
             FROM license_state WHERE module_id = ?1",
            [module_id],
            |r| {
                Ok(LicenseState {
                    module_id: r.get(0)?,
                    issued_at: DateTime::parse_from_rfc3339(&r.get::<_, String>(1)?)
                        .map(|dt| dt.with_timezone(&Utc))
                        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))?,
                    expires_at: DateTime::parse_from_rfc3339(&r.get::<_, String>(2)?)
                        .map(|dt| dt.with_timezone(&Utc))
                        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))?,
                    last_refreshed_at: DateTime::parse_from_rfc3339(&r.get::<_, String>(3)?)
                        .map(|dt| dt.with_timezone(&Utc))
                        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))?,
                    anchor_timestamp: DateTime::parse_from_rfc3339(&r.get::<_, String>(4)?)
                        .map(|dt| dt.with_timezone(&Utc))
                        .map_err(|e| rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(e)))?,
                })
            },
        );

        match result {
            Ok(state) => Ok(Some(state)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(LicenseError::Database(e)),
        }
    }
     pub fn is_action_allowed(
        &self,
        module_id: &str,
        action: Action,
        now: DateTime<Utc>,
    ) -> Result<bool, LicenseError> {
        let status = self.check_status(module_id, now)?;
        
        match status {
            // Active and Refreshable: Full access
            LicenseStatus::Active | LicenseStatus::Refreshable => Ok(true),
            
            // Grace Period: Strict allowlist only
            LicenseStatus::GracePeriod => {
                match action {
                    Action::Read | Action::Backup | Action::Print => Ok(true),
                    Action::Write | Action::Restore | Action::Delete => Ok(false),
                }
            }
            
            // Expired: No access at all
            LicenseStatus::Expired => Ok(false),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        let mgr = LicenseManager::new(&conn);
        mgr.init_table().unwrap();
        conn
    }

        #[test]
    fn test_license_lifecycle() {
        let conn = setup();
        let mgr = LicenseManager::new(&conn);
        
        let now = Utc::now();
        let module_id = "test-module";

        // 1. Issue license (expires in 30 days)
        mgr.record_issuance(module_id, now).unwrap();

        // Check status: should be Active
        let status = mgr.check_status(module_id, now).unwrap();
        assert_eq!(status, LicenseStatus::Active);
        assert!(mgr.can_write(module_id, now).unwrap());

        // 2. Move to refresh window (25 days later)
        let refresh_time = now + Duration::days(25);
        let status = mgr.check_status(module_id, refresh_time).unwrap();
        assert_eq!(status, LicenseStatus::Refreshable);

        // 3. Refresh license (extends expiry by 30 days from refresh_time, so new expiry is day 55)
        mgr.refresh_license(module_id, refresh_time).unwrap();

        // Check status after refresh: should be Active again
        let status = mgr.check_status(module_id, refresh_time).unwrap();
        assert_eq!(status, LicenseStatus::Active);

        // 4. Move to grace period (60 days after original issue, which is 5 days after the NEW expiry at day 55)
        let grace_time = now + Duration::days(60);
        let status = mgr.check_status(module_id, grace_time).unwrap();
        assert_eq!(status, LicenseStatus::GracePeriod);

        // Should be able to read but not write
        assert!(mgr.can_read(module_id, grace_time).unwrap());
        assert!(!mgr.can_write(module_id, grace_time).unwrap());

        // 5. Move past grace period (75 days after original issue, which is 20 days after new expiry)
        let expired_time = now + Duration::days(75);
        let status = mgr.check_status(module_id, expired_time).unwrap();
        assert_eq!(status, LicenseStatus::Expired);

        // Should not be able to read or write
        assert!(!mgr.can_read(module_id, expired_time).unwrap());
        assert!(!mgr.can_write(module_id, expired_time).unwrap());
    }

    #[test]
    fn test_clock_rollback_detection() {
        let conn = setup();
        let mgr = LicenseManager::new(&conn);
        
        let now = Utc::now();
        let module_id = "test-module";

        // Issue license at current time
        mgr.record_issuance(module_id, now).unwrap();

        // Try to check status with a time in the past (clock rollback)
        let past_time = now - Duration::days(1);
        let result = mgr.check_status(module_id, past_time);
        
        // Should detect clock rollback
        assert!(matches!(result, Err(LicenseError::ClockRollback)));
    }
           #[test]
    fn test_read_only_allowlist() {
        let conn = setup();
        let mgr = LicenseManager::new(&conn);
        
        let now = Utc::now();
        let module_id = "test-module";

        // Issue license (expires in 30 days)
        mgr.record_issuance(module_id, now).unwrap();

        // Move to grace period (35 days later, which is 5 days past the 30-day expiry)
        let grace_time = now + Duration::days(35);
        
        // Verify we are in grace period
        assert_eq!(mgr.check_status(module_id, grace_time).unwrap(), LicenseStatus::GracePeriod);

        // ✅ ALLOWED: Read, Backup, Print
        assert!(mgr.is_action_allowed(module_id, Action::Read, grace_time).unwrap());
        assert!(mgr.is_action_allowed(module_id, Action::Backup, grace_time).unwrap());
        assert!(mgr.is_action_allowed(module_id, Action::Print, grace_time).unwrap());

        // ❌ BLOCKED: Write, Restore (corbeille), Delete
        assert!(!mgr.is_action_allowed(module_id, Action::Write, grace_time).unwrap());
        assert!(!mgr.is_action_allowed(module_id, Action::Restore, grace_time).unwrap());
        assert!(!mgr.is_action_allowed(module_id, Action::Delete, grace_time).unwrap());

        // Move to fully expired (50 days later, which is 20 days past expiry, beyond the 14-day grace)
        let expired_time = now + Duration::days(50);
        
        // ❌ BLOCKED: Everything, even backup and print
        assert!(!mgr.is_action_allowed(module_id, Action::Read, expired_time).unwrap());
        assert!(!mgr.is_action_allowed(module_id, Action::Backup, expired_time).unwrap());
        assert!(!mgr.is_action_allowed(module_id, Action::Print, expired_time).unwrap());
    }
}