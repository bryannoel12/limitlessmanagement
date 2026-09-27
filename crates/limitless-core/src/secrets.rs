use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Algorithm, Argon2, Params, Version,
};
use thiserror::Error;

pub const MIN_PIN_LEN: usize = 6;

#[derive(Debug, Error)]
pub enum SecretError {
    #[error("{0}")]
    Message(String),
}

pub fn validate_pin(pin: &str) -> Result<(), SecretError> {
    let len = pin.chars().count();
    if len < MIN_PIN_LEN {
        return Err(SecretError::Message(format!(
            "PIN must be at least {MIN_PIN_LEN} characters."
        )));
    }
    if len > 64 {
        return Err(SecretError::Message("PIN is too long.".into()));
    }
    Ok(())
}

fn argon() -> Argon2<'static> {
    let params = Params::new(8_192, 2, 1, None).expect("argon2 params");
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
}

pub fn hash_secret(secret: &str) -> Result<String, SecretError> {
    let salt = SaltString::generate(&mut OsRng);
    argon()
        .hash_password(secret.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| SecretError::Message(e.to_string()))
}

pub fn verify_secret(secret: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .ok()
        .and_then(|parsed| argon().verify_password(secret.as_bytes(), &parsed).ok())
        .is_some()
}

pub fn is_argon_hash(hash: &str) -> bool {
    hash.starts_with("$argon2")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pin_roundtrip() {
        let hash = hash_secret("246810").unwrap();
        assert!(is_argon_hash(&hash));
        assert!(verify_secret("246810", &hash));
        assert!(!verify_secret("000000", &hash));
    }

    #[test]
    fn pin_too_short() {
        assert!(validate_pin("12345").is_err());
        assert!(validate_pin("123456").is_ok());
    }
}
