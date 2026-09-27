use limitless_core::{ghana_msisdn, SmsDraft, SmsSendResult, SmsSettings};
use serde::Deserialize;

use crate::db::{DbError, SchoolDb};

impl SchoolDb {
    pub fn sms_settings(&self) -> Result<SmsSettings, DbError> {
        Ok(SmsSettings {
            provider: self
                .get_setting("sms_provider")?
                .unwrap_or_else(|| "mnotify".into()),
            api_key: self.get_setting("sms_api_key")?.unwrap_or_default(),
            sender_id: self
                .get_setting("sms_sender_id")?
                .unwrap_or_else(|| "LIMITLESS".into()),
        })
    }

    pub fn save_sms_settings(&self, settings: &SmsSettings) -> Result<(), DbError> {
        self.set_setting("sms_provider", &settings.provider)?;
        self.set_setting("sms_api_key", &settings.api_key)?;
        self.set_setting("sms_sender_id", &settings.sender_id)?;
        Ok(())
    }

    pub fn fee_reminder_drafts(
        &self,
        academic_year: &str,
        term: &str,
        school_name: &str,
    ) -> Result<Vec<SmsDraft>, DbError> {
        let balances = self.fee_balances(academic_year, term)?;
        let students = self.list_students()?;
        let term_label = match term {
            "term1" => "Term 1",
            "term2" => "Term 2",
            "term3" => "Term 3",
            _ => "this term",
        };
        let mut drafts = Vec::new();
        for bal in balances.into_iter().filter(|b| b.balance > 0.5) {
            let student = students.iter().find(|s| s.id == bal.student_id);
            let phone = student.and_then(|s| s.guardian_phone.clone());
            let msisdn = phone.as_deref().and_then(ghana_msisdn);
            let whatsapp_url = msisdn
                .as_ref()
                .map(|n| format!("https://wa.me/{n}"));
            let guardian = student
                .and_then(|s| s.guardian_name.clone())
                .unwrap_or_else(|| "Parent/Guardian".into());
            let message = format!(
                "Dear {guardian}, {name} has an outstanding school fee of GHS {bal:.2} for {term_label} ({year}) at {school}. Please pay at the school. Thank you. — Limitless Management",
                name = bal.student_name,
                bal = bal.balance,
                year = academic_year,
                school = school_name,
            );
            drafts.push(SmsDraft {
                student_id: bal.student_id,
                student_name: bal.student_name,
                guardian_name: student.and_then(|s| s.guardian_name.clone()),
                phone,
                msisdn,
                whatsapp_url,
                message,
                balance: bal.balance,
            });
        }
        Ok(drafts)
    }

    pub fn send_fee_reminders(
        &self,
        academic_year: &str,
        term: &str,
        school_name: &str,
        student_ids: &[uuid::Uuid],
    ) -> Result<SmsSendResult, DbError> {
        let settings = self.sms_settings()?;
        if settings.api_key.trim().is_empty() {
            return Err(DbError::Message(
                "Save an SMS API key under Settings before sending. You can still copy messages or open WhatsApp.".into(),
            ));
        }
        let drafts = self.fee_reminder_drafts(academic_year, term, school_name)?;
        let mut result = SmsSendResult {
            sent: 0,
            failed: 0,
            skipped: 0,
            errors: Vec::new(),
        };
        for draft in drafts {
            if !student_ids.is_empty() && !student_ids.contains(&draft.student_id) {
                continue;
            }
            let Some(msisdn) = draft.msisdn.clone() else {
                result.skipped += 1;
                result.errors.push(format!("{} has no valid guardian phone", draft.student_name));
                continue;
            };
            match send_sms(&settings, &msisdn, &draft.message) {
                Ok(()) => result.sent += 1,
                Err(e) => {
                    result.failed += 1;
                    result.errors.push(format!("{}: {e}", draft.student_name));
                }
            }
        }
        Ok(result)
    }
}

fn send_sms(settings: &SmsSettings, msisdn: &str, message: &str) -> Result<(), String> {
    let provider = settings.provider.to_lowercase();
    if provider == "arkesel" {
        send_arkesel(&settings.api_key, &settings.sender_id, msisdn, message)
    } else {
        send_mnotify(&settings.api_key, &settings.sender_id, msisdn, message)
    }
}

fn send_mnotify(api_key: &str, sender: &str, msisdn: &str, message: &str) -> Result<(), String> {
    let url = format!("https://api.mnotify.com/api/sms/quick?key={api_key}");
    let body = serde_json::json!({
        "recipient": [msisdn],
        "sender": sender,
        "message": message,
        "is_schedule": false,
        "schedule_date": ""
    });
    let resp = reqwest::blocking::Client::new()
        .post(&url)
        .json(&body)
        .send()
        .map_err(|e| e.to_string())?;
    let status = resp.status();
    let text = resp.text().unwrap_or_default();
    if !status.is_success() {
        return Err(format!("mNotify {status}: {text}"));
    }
    Ok(())
}

#[derive(Deserialize)]
struct ArkeselResp {
    status: Option<String>,
}

fn send_arkesel(api_key: &str, sender: &str, msisdn: &str, message: &str) -> Result<(), String> {
    let body = serde_json::json!({
        "sender": sender,
        "message": message,
        "recipients": [msisdn]
    });
    let resp = reqwest::blocking::Client::new()
        .post("https://sms.arkesel.com/api/v2/sms/send")
        .header("api-key", api_key)
        .json(&body)
        .send()
        .map_err(|e| e.to_string())?;
    let status = resp.status();
    let text = resp.text().unwrap_or_default();
    if !status.is_success() {
        return Err(format!("Arkesel {status}: {text}"));
    }
    if let Ok(parsed) = serde_json::from_str::<ArkeselResp>(&text) {
        if parsed.status.as_deref() == Some("error") {
            return Err(text);
        }
    }
    Ok(())
}
