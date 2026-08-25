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
pub struct SchoolRecord {
    pub id: Uuid,
    pub name: String,
    pub contact_name: String,
    pub phone: String,
    pub email: Option<String>,
    pub location: Option<String>,
    pub created_at: DateTime<Utc>,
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
