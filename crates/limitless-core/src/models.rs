use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Subscription plan aligned with Ghana academic calendar.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SubscriptionPlan {
    Term1,
    Term2,
    Term3,
    Yearly,
}

impl SubscriptionPlan {
    pub fn label(&self) -> &'static str {
        match self {
            Self::Term1 => "Term 1",
            Self::Term2 => "Term 2",
            Self::Term3 => "Term 3",
            Self::Yearly => "Yearly",
        }
    }

    pub fn code(&self) -> &'static str {
        match self {
            Self::Term1 => "T1",
            Self::Term2 => "T2",
            Self::Term3 => "T3",
            Self::Yearly => "YR",
        }
    }

    pub fn all() -> [Self; 4] {
        [Self::Term1, Self::Term2, Self::Term3, Self::Yearly]
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicensePayload {
    pub school_id: Uuid,
    pub school_name: String,
    pub plan: SubscriptionPlan,
    pub academic_year: String,
    pub issued_at: DateTime<Utc>,
    pub expires_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryPayload {
    pub school_id: Uuid,
    pub school_name: String,
    pub purpose: String,
    pub issued_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchoolRecord {
    pub id: Uuid,
    pub name: String,
    pub contact_name: String,
    pub phone: String,
    pub email: Option<String>,
    pub location: Option<String>,
    pub created_at: DateTime<Utc>,
    #[serde(default)]
    pub sync_url: Option<String>,
    #[serde(default)]
    pub sync_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaymentMethod {
    MtnMomo,
    VodafoneCash,
    AirteltigoMoney,
    BankTransfer,
    Cash,
    Other,
}

impl PaymentMethod {
    pub fn label(&self) -> &'static str {
        match self {
            Self::MtnMomo => "MTN MoMo",
            Self::VodafoneCash => "Vodafone Cash",
            Self::AirteltigoMoney => "AirtelTigo Money",
            Self::BankTransfer => "Bank Transfer",
            Self::Cash => "Cash",
            Self::Other => "Other",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PaymentRecord {
    pub id: Uuid,
    pub school_id: Uuid,
    pub plan: SubscriptionPlan,
    pub academic_year: String,
    pub amount_ghs: f64,
    pub method: PaymentMethod,
    pub reference: Option<String>,
    pub notes: Option<String>,
    pub paid_at: DateTime<Utc>,
    pub license_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IssuedLicense {
    pub id: Uuid,
    pub school_id: Uuid,
    pub school_name: String,
    pub plan: SubscriptionPlan,
    pub academic_year: String,
    pub license_code: String,
    pub expires_at: DateTime<Utc>,
    pub payment_id: Uuid,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicenseStatus {
    pub valid: bool,
    pub school_name: String,
    pub plan: SubscriptionPlan,
    pub academic_year: String,
    pub expires_at: DateTime<Utc>,
    pub days_remaining: i64,
    pub read_only: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Student {
    pub id: Uuid,
    pub admission_number: String,
    pub first_name: String,
    pub last_name: String,
    pub gender: String,
    pub date_of_birth: Option<String>,
    pub class_level: String,
    pub guardian_name: Option<String>,
    pub guardian_phone: Option<String>,
    pub enrolled_at: DateTime<Utc>,
    #[serde(default = "default_enrolled")]
    pub status: String,
}

fn default_enrolled() -> String {
    "enrolled".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeeItem {
    pub id: Uuid,
    pub name: String,
    pub amount_ghs: f64,
    pub academic_year: String,
    pub term: String,
    pub class_level: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeePayment {
    pub id: Uuid,
    pub receipt_number: String,
    pub student_id: Uuid,
    pub fee_item_id: Uuid,
    pub amount_ghs: f64,
    pub method: PaymentMethod,
    pub reference: Option<String>,
    pub notes: Option<String>,
    pub paid_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StudentFeeBalance {
    pub student_id: Uuid,
    pub admission_number: String,
    pub student_name: String,
    pub class_level: String,
    pub total_due: f64,
    pub total_paid: f64,
    pub balance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeePaymentDetail {
    pub payment: FeePayment,
    pub student_name: String,
    pub admission_number: String,
    pub fee_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Subject {
    pub id: Uuid,
    pub name: String,
    pub class_level: String,
    pub academic_year: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Mark {
    pub id: Uuid,
    pub student_id: Uuid,
    pub subject_id: Uuid,
    pub academic_year: String,
    pub term: String,
    pub class_score: f64,
    pub exam_score: f64,
    pub total: f64,
    pub grade: String,
    pub remarks: String,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarkRow {
    pub student_id: Uuid,
    pub admission_number: String,
    pub student_name: String,
    pub subject_id: Uuid,
    pub subject_name: String,
    pub class_score: f64,
    pub exam_score: f64,
    pub total: f64,
    pub grade: String,
    pub remarks: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TermReportSubject {
    pub subject_name: String,
    pub class_score: f64,
    pub exam_score: f64,
    pub total: f64,
    pub grade: String,
    pub remarks: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TermReport {
    pub student_id: Uuid,
    pub admission_number: String,
    pub student_name: String,
    pub class_level: String,
    pub academic_year: String,
    pub term: String,
    pub subjects: Vec<TermReportSubject>,
    pub average: f64,
    pub overall_grade: String,
    pub position: Option<u32>,
    pub total_students: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StaffMember {
    pub id: Uuid,
    pub staff_number: String,
    pub first_name: String,
    pub last_name: String,
    pub gender: String,
    pub phone: Option<String>,
    pub role: String,
    pub class_level: Option<String>,
    pub hired_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimetableSlot {
    pub id: Uuid,
    pub class_level: String,
    pub academic_year: String,
    pub day_of_week: i32,
    pub period: i32,
    pub subject_name: String,
    pub staff_id: Option<Uuid>,
    pub staff_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeriodInfo {
    pub number: i32,
    pub label: String,
    pub start: String,
    pub end: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttendanceRecord {
    pub id: Uuid,
    pub student_id: Uuid,
    pub class_level: String,
    pub attendance_date: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttendanceRow {
    pub student_id: Uuid,
    pub admission_number: String,
    pub student_name: String,
    pub gender: String,
    pub monday: Option<String>,
    pub tuesday: Option<String>,
    pub wednesday: Option<String>,
    pub thursday: Option<String>,
    pub friday: Option<String>,
    pub present_count: u32,
    pub absent_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClassRegister {
    pub class_level: String,
    pub academic_year: String,
    pub students: Vec<Student>,
    pub total: u32,
    pub males: u32,
    pub females: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppUser {
    pub id: Uuid,
    pub username: String,
    pub display_name: String,
    pub role: String,
    pub class_level: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PromotionRecord {
    pub id: Uuid,
    pub student_id: Uuid,
    pub student_name: String,
    pub from_class: String,
    pub to_class: String,
    pub academic_year: String,
    pub promoted_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SmsSettings {
    pub provider: String,
    pub api_key: String,
    pub sender_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SmsDraft {
    pub student_id: Uuid,
    pub student_name: String,
    pub guardian_name: Option<String>,
    pub phone: Option<String>,
    pub msisdn: Option<String>,
    pub whatsapp_url: Option<String>,
    pub message: String,
    pub balance: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SmsSendResult {
    pub sent: u32,
    pub failed: u32,
    pub skipped: u32,
    pub errors: Vec<String>,
}
