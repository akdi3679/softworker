/**
 * ADR-021 v1 seed data.
 * v1-foodlab offers ONLY Plan 1+ (Solo Cloud). Plan 1 is NOT offered (DEVIATIONS §5).
 * The `offered_in_milestone` field controls visibility in the app.
 */
export const PLAN_SEED = [
  {
    id: "plan_1_local",
    name: "Plan 1 (Local)",
    version: 1,
    state: "active",
    offeredInMilestone: [], // NOT offered in v1-foodlab (DEVIATIONS §5)
    limits: {
      admin_devices: 1,
      projects: 1,
      users_licensed: 0,
      users_tested_ceiling: 0,
      cloud_backup: "none",
      backup_window_local: null,
      backup_quota_bytes: 0,
      manual_backup_count_per_month: 0,
      manual_backup_max_bytes: 0,
      manual_backup_total_bytes: 0,
      corbeille_quota_bytes: 0, // local only
      audit_snapshot_retention_days: 0, // local only
      backup_retention_days: 0,
    },
    moduleEntitlements: ["standard-set"],
    price: { currency: "TND", amount: 0, interval: "once" },
    licenceShape: "perpetual",
  },
  {
    id: "plan_1_plus_solo_cloud",
    name: "Plan 1+ (Solo Cloud)",
    version: 1,
    state: "active",
    offeredInMilestone: ["v1-foodlab"], // ONLY this plan in v1-foodlab
    limits: {
      admin_devices: 1,
      projects: 1,
      users_licensed: 0,
      users_tested_ceiling: 0,
      cloud_backup: "daily",
      backup_window_local: "00:00-06:00",
      backup_quota_bytes: 10 * 1024 * 1024 * 1024, // 10 GB
      manual_backup_count_per_month: 0,
      manual_backup_max_bytes: 0,
      manual_backup_total_bytes: 0,
      corbeille_quota_bytes: 5 * 1024 * 1024 * 1024, // 5 GB
      audit_snapshot_retention_days: 365, // 1 year
      backup_retention_days: 30,
    },
    moduleEntitlements: ["standard-set"],
    price: { currency: "TND", amount: 149, interval: "month" },
    licenceShape: "renewable_30d",
  },
  {
    id: "plan_2_starter",
    name: "Plan 2 (Starter)",
    version: 1,
    state: "active",
    offeredInMilestone: [], // NOT offered in v1-foodlab
    limits: {
      admin_devices: 1,
      projects: 1,
      users_licensed: 3,
      users_tested_ceiling: 3,
      cloud_backup: "daily",
      backup_window_local: "00:00-06:00",
      backup_quota_bytes: 50 * 1024 * 1024 * 1024, // 50 GB
      manual_backup_count_per_month: 0,
      manual_backup_max_bytes: 0,
      manual_backup_total_bytes: 0,
      corbeille_quota_bytes: 5 * 1024 * 1024 * 1024,
      audit_snapshot_retention_days: 365,
      backup_retention_days: 30,
    },
    moduleEntitlements: ["standard-set"],
    price: { currency: "TND", amount: 0, interval: "month" }, // TBD
    licenceShape: "renewable_30d",
  },
  {
    id: "plan_3_team",
    name: "Plan 3 (Team)",
    version: 1,
    state: "active",
    offeredInMilestone: [], // NOT offered in v1-foodlab
    limits: {
      admin_devices: 1,
      projects: 1,
      users_licensed: 10,
      users_tested_ceiling: 10,
      cloud_backup: "daily",
      backup_window_local: "00:00-06:00",
      backup_quota_bytes: 500 * 1024 * 1024 * 1024, // 500 GB
      manual_backup_count_per_month: 0,
      manual_backup_max_bytes: 0,
      manual_backup_total_bytes: 0,
      corbeille_quota_bytes: 50 * 1024 * 1024 * 1024,
      audit_snapshot_retention_days: 5 * 365, // 5 years
      backup_retention_days: 30,
    },
    moduleEntitlements: ["standard-set"],
    price: { currency: "TND", amount: 0, interval: "month" }, // TBD
    licenceShape: "renewable_30d",
  },
  {
    id: "plan_4_enterprise",
    name: "Plan 4 (Enterprise)",
    version: 1,
    state: "active",
    offeredInMilestone: [], // NOT offered in v1-foodlab
    limits: {
      admin_devices: 1,
      projects: 999, // "multiple" = effectively unlimited for v1
      users_licensed: 999, // "unlimited" = tested ceiling 200
      users_tested_ceiling: 200,
      cloud_backup: "daily_plus_manual",
      backup_window_local: "00:00-06:00",
      backup_quota_bytes: 5 * 1024 * 1024 * 1024 * 1024, // 5 TB
      manual_backup_count_per_month: 10,
      manual_backup_max_bytes: 10 * 1024 * 1024 * 1024, // 10 GB each
      manual_backup_total_bytes: 100 * 1024 * 1024 * 1024, // 100 GB total
      corbeille_quota_bytes: 500 * 1024 * 1024 * 1024,
      audit_snapshot_retention_days: 99999, // "forever"
      backup_retention_days: 30,
    },
    moduleEntitlements: ["standard-set", "custom"],
    price: { currency: "TND", amount: 0, interval: "month" }, // TBD
    licenceShape: "renewable_30d",
  },
];
