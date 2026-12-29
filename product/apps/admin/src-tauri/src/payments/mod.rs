//! Phase 6b-4: Payment Provider Interface (ADR-021)
//! The mock provider is DEBUG-ONLY. Release builds must use the Cloud
//! (POST /v1/billing/checkout), which holds the Paddle keys server-side.

use serde::{Deserialize, Serialize};
use thiserror::Error;

#[allow(dead_code)]
#[derive(Debug, Error)]
pub enum PaymentError {
    #[error("Payment provider error: {0}")]
    ProviderError(String),
    #[error("Invalid webhook signature")]
    InvalidSignature,
    #[error("Project not found")]
    ProjectNotFound,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckoutSession {
    pub session_id: String,
    pub checkout_url: String,
    pub status: String,
}

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebhookPayload {
    pub event_type: String,
    pub session_id: String,
    pub project_id: String,
    pub plan_id: String,
}

#[allow(dead_code)]
pub trait PaymentProvider: Send + Sync {
    fn create_checkout_session(
        &self,
        project_id: &str,
        plan_id: &str,
        success_url: &str,
        cancel_url: &str,
    ) -> Result<CheckoutSession, PaymentError>;

    fn verify_and_process_webhook(
        &self,
        payload: &[u8],
        signature_header: &str,
    ) -> Result<WebhookPayload, PaymentError>;
}

// ⬇️ DEBUG ONLY — never compiled into a release binary
#[cfg(debug_assertions)]
pub struct MockPaymentProvider;

#[cfg(debug_assertions)]
impl PaymentProvider for MockPaymentProvider {
    fn create_checkout_session(
        &self,
        project_id: &str,
        plan_id: &str,
        _success_url: &str,
        _cancel_url: &str,
    ) -> Result<CheckoutSession, PaymentError> {
        Ok(CheckoutSession {
            session_id: format!("mock_session_{}", project_id),
            checkout_url: format!("mock://checkout?project={}&plan={}", project_id, plan_id),
            status: "completed".to_string(),
        })
    }

    fn verify_and_process_webhook(
        &self,
        payload: &[u8],
        _signature_header: &str,
    ) -> Result<WebhookPayload, PaymentError> {
        serde_json::from_slice(payload).map_err(|e| PaymentError::ProviderError(e.to_string()))
    }
}

#[cfg(all(test, debug_assertions))]
mod tests {
    use super::*;

    #[test]
    fn mock_payment_creates_completed_session() {
        let provider = MockPaymentProvider;
        let session = provider
            .create_checkout_session("proj_test_123", "plan_1_plus", "foodlab://payment/success", "foodlab://payment/cancel")
            .unwrap();
        assert_eq!(session.status, "completed");
        assert!(session.session_id.contains("proj_test_123"));
        assert!(session.checkout_url.contains("plan_1_plus"));
    }

    #[test]
    fn mock_payment_processes_webhook() {
        let provider = MockPaymentProvider;
        let payload = serde_json::json!({
            "event_type": "checkout.completed",
            "session_id": "mock_session_proj_123",
            "project_id": "proj_123",
            "plan_id": "plan_1_plus"
        });
        let bytes = serde_json::to_vec(&payload).unwrap();
        let webhook = provider.verify_and_process_webhook(&bytes, "mock_signature").unwrap();
        assert_eq!(webhook.event_type, "checkout.completed");
        assert_eq!(webhook.project_id, "proj_123");
        assert_eq!(webhook.plan_id, "plan_1_plus");
    }
}