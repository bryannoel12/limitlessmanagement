use std::fmt;

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use chrono::{TimeZone, Utc};
use ed25519_dalek::{Signature, Signer, SigningKey, Verifier, VerifyingKey};
use rand::rngs::OsRng;
use thiserror::Error;

use crate::ghana::default_term_expiry;
use crate::models::{LicensePayload, LicenseStatus, RecoveryPayload};
use crate::SubscriptionPlan;

const PREFIX: &str = "LM1";
const RECOVERY_PREFIX: &str = "LMR1";

#[derive(Debug, Error)]
pub enum LicenseError {
    #[error("invalid license format")]
    InvalidFormat,
    #[error("invalid license encoding")]
    InvalidEncoding,
    #[error("invalid signature")]
    InvalidSignature,
    #[error("license payload invalid: {0}")]
    InvalidPayload(String),
}

#[derive(Debug, Clone)]
pub struct KeyPair {
    signing: SigningKey,
}

impl KeyPair {
    pub fn generate() -> Self {
        Self {
            signing: SigningKey::generate(&mut OsRng),
        }
    }

    pub fn from_signing_key_bytes(bytes: &[u8; 32]) -> Result<Self, LicenseError> {
        Ok(Self {
            signing: SigningKey::from_bytes(bytes),
        })
    }

    pub fn signing_key_bytes(&self) -> [u8; 32] {
        self.signing.to_bytes()
    }

    pub fn verifying_key_bytes(&self) -> [u8; 32] {
        self.signing.verifying_key().to_bytes()
    }

    pub fn sign_payload(&self, payload: &LicensePayload) -> Result<String, LicenseError> {
        let payload_json = serde_json::to_vec(payload)
            .map_err(|e| LicenseError::InvalidPayload(e.to_string()))?;
        let payload_b64 = URL_SAFE_NO_PAD.encode(&payload_json);
        let signature = self.signing.sign(payload_json.as_slice());
        let sig_b64 = URL_SAFE_NO_PAD.encode(signature.to_bytes());
        Ok(format!("{PREFIX}.{payload_b64}.{sig_b64}"))
    }

    pub fn sign_recovery_payload(&self, payload: &RecoveryPayload) -> Result<String, LicenseError> {
        let payload_json = serde_json::to_vec(payload)
            .map_err(|e| LicenseError::InvalidPayload(e.to_string()))?;
        let payload_b64 = URL_SAFE_NO_PAD.encode(&payload_json);
        let signature = self.signing.sign(payload_json.as_slice());
        let sig_b64 = URL_SAFE_NO_PAD.encode(signature.to_bytes());
        Ok(format!("{RECOVERY_PREFIX}.{payload_b64}.{sig_b64}"))
    }
}

pub fn verify_license(code: &str, public_key_bytes: &[u8; 32]) -> Result<LicensePayload, LicenseError> {
    let parts: Vec<&str> = code.trim().split('.').collect();
    if parts.len() != 3 || parts[0] != PREFIX {
        return Err(LicenseError::InvalidFormat);
    }

    let payload_json = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| LicenseError::InvalidEncoding)?;
    let sig_bytes: [u8; 64] = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| LicenseError::InvalidEncoding)?
        .try_into()
        .map_err(|_| LicenseError::InvalidEncoding)?;

    let verifying_key = VerifyingKey::from_bytes(public_key_bytes)
        .map_err(|_| LicenseError::InvalidSignature)?;
    let signature = Signature::from_bytes(&sig_bytes);

    verifying_key
        .verify(payload_json.as_slice(), &signature)
        .map_err(|_| LicenseError::InvalidSignature)?;

    serde_json::from_slice(&payload_json).map_err(|e| LicenseError::InvalidPayload(e.to_string()))
}

pub fn verify_recovery_code(code: &str, public_key_bytes: &[u8; 32]) -> Result<RecoveryPayload, LicenseError> {
    let parts: Vec<&str> = code.trim().split('.').collect();
    if parts.len() != 3 || parts[0] != RECOVERY_PREFIX {
        return Err(LicenseError::InvalidFormat);
    }

    let payload_json = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| LicenseError::InvalidEncoding)?;
    let sig_bytes: [u8; 64] = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| LicenseError::InvalidEncoding)?
        .try_into()
        .map_err(|_| LicenseError::InvalidEncoding)?;

    let verifying_key = VerifyingKey::from_bytes(public_key_bytes)
        .map_err(|_| LicenseError::InvalidSignature)?;
    let signature = Signature::from_bytes(&sig_bytes);

    verifying_key
        .verify(payload_json.as_slice(), &signature)
        .map_err(|_| LicenseError::InvalidSignature)?;

    serde_json::from_slice(&payload_json).map_err(|e| LicenseError::InvalidPayload(e.to_string()))
}

pub fn build_payload(
    school_id: uuid::Uuid,
    school_name: &str,
    plan: SubscriptionPlan,
    academic_year: &str,
) -> Result<LicensePayload, LicenseError> {
    let naive_expiry = default_term_expiry(academic_year, plan)
        .ok_or_else(|| LicenseError::InvalidPayload("invalid academic year".into()))?;
    let expires_at = Utc
        .from_local_datetime(&naive_expiry.and_hms_opt(23, 59, 59).unwrap())
        .single()
        .ok_or_else(|| LicenseError::InvalidPayload("invalid expiry date".into()))?;

    Ok(LicensePayload {
        school_id,
        school_name: school_name.to_string(),
        plan,
        academic_year: academic_year.to_string(),
        issued_at: Utc::now(),
        expires_at,
    })
}

pub fn build_recovery_payload(
    school_id: uuid::Uuid,
    school_name: &str,
    purpose: &str,
) -> Result<RecoveryPayload, LicenseError> {
    if purpose.trim().is_empty() {
        return Err(LicenseError::InvalidPayload("recovery purpose is required".into()));
    }

    Ok(RecoveryPayload {
        school_id,
        school_name: school_name.to_string(),
        purpose: purpose.trim().to_string(),
        issued_at: Utc::now(),
    })
}

pub fn license_status(payload: &LicensePayload) -> LicenseStatus {
    let now = Utc::now();
    let days_remaining = (payload.expires_at - now).num_days();
    let valid = days_remaining >= 0;
    let read_only = !valid;

    let message = if valid {
        format!(
            "Licensed to {} — {} ({})",
            payload.school_name,
            payload.plan.label(),
            payload.academic_year
        )
    } else {
        "Subscription expired. Contact Limitless Management to renew.".to_string()
    };

    LicenseStatus {
        valid,
        school_name: payload.school_name.clone(),
        plan: payload.plan,
        academic_year: payload.academic_year.clone(),
        expires_at: payload.expires_at,
        days_remaining,
        read_only,
        message,
    }
}

pub fn format_license_display(code: &str) -> String {
    if code.len() <= 24 {
        return code.to_string();
    }
    format!("{}...{}", &code[..12], &code[code.len() - 8..])
}

impl fmt::Display for SubscriptionPlan {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.label())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    #[test]
    fn sign_and_verify_roundtrip() {
        let keys = KeyPair::generate();
        let payload = build_payload(
            Uuid::new_v4(),
            "Sunrise Academy",
            SubscriptionPlan::Term1,
            "2026/2027",
        )
        .unwrap();
        let code = keys.sign_payload(&payload).unwrap();
        let verified = verify_license(&code, &keys.verifying_key_bytes()).unwrap();
        assert_eq!(verified.school_name, "Sunrise Academy");
        assert!(code.starts_with("LM1."));
        assert!(license_status(&verified).valid);
    }

    #[test]
    fn rejects_tampered_payload() {
        let keys = KeyPair::generate();
        let payload = build_payload(
            Uuid::new_v4(),
            "Sunrise Academy",
            SubscriptionPlan::Yearly,
            "2026/2027",
        )
        .unwrap();
        let code = keys.sign_payload(&payload).unwrap();
        let mut parts: Vec<String> = code.split('.').map(|s| s.to_string()).collect();
        parts[1].push('x');
        let tampered = parts.join(".");
        assert!(verify_license(&tampered, &keys.verifying_key_bytes()).is_err());
    }

    #[test]
    fn rejects_wrong_key() {
        let a = KeyPair::generate();
        let b = KeyPair::generate();
        let payload = build_payload(
            Uuid::new_v4(),
            "Westlands Basic",
            SubscriptionPlan::Term2,
            "2026/2027",
        )
        .unwrap();
        let code = a.sign_payload(&payload).unwrap();
        assert!(verify_license(&code, &b.verifying_key_bytes()).is_err());
    }

    #[test]
    fn signs_and_verifies_recovery_codes() {
        let keys = KeyPair::generate();
        let payload = build_recovery_payload(
            Uuid::new_v4(),
            "Sunrise Academy",
            "headteacher_recovery",
        )
        .unwrap();
        let code = keys.sign_recovery_payload(&payload).unwrap();
        let verified = verify_recovery_code(&code, &keys.verifying_key_bytes()).unwrap();
        assert_eq!(verified.school_name, "Sunrise Academy");
        assert_eq!(verified.purpose, "headteacher_recovery");
        assert!(code.starts_with("LMR1."));
    }
}
