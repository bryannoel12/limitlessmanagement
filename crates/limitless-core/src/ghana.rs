/// Ghana Education Service aligned class levels.
pub const CLASS_LEVELS: &[&str] = &[
    "KG 1",
    "KG 2",
    "Primary 1",
    "Primary 2",
    "Primary 3",
    "Primary 4",
    "Primary 5",
    "Primary 6",
    "JHS 1",
    "JHS 2",
    "JHS 3",
    "SHS 1",
    "SHS 2",
    "SHS 3",
];

/// Default term end dates (month-day) for a given academic year start.
/// Schools can adjust in settings later; these are sensible GES defaults.
pub fn default_term_expiry(academic_year: &str, term: crate::SubscriptionPlan) -> Option<chrono::NaiveDate> {
    let start_year: i32 = academic_year.split('/').next()?.parse().ok()?;
    use crate::SubscriptionPlan::{Term1, Term2, Term3, Yearly};
    match term {
        Term1 => chrono::NaiveDate::from_ymd_opt(start_year, 12, 15),
        Term2 => chrono::NaiveDate::from_ymd_opt(start_year + 1, 4, 15),
        Term3 => chrono::NaiveDate::from_ymd_opt(start_year + 1, 7, 31),
        Yearly => chrono::NaiveDate::from_ymd_opt(start_year + 1, 7, 31),
    }
}

pub fn current_academic_year() -> String {
    let now = chrono::Utc::now();
    let year = now.year();
    let month = now.month();
    // Ghana academic year typically starts in September
    if month >= 9 {
        format!("{}/{}", year, year + 1)
    } else {
        format!("{}/{}", year - 1, year)
    }
}

use chrono::Datelike;

/// GES-style grading for Basic/JHS (percentage out of 100).
pub fn grade_from_total(total: f64) -> &'static str {
    match total {
        t if t >= 80.0 => "A",
        t if t >= 70.0 => "B",
        t if t >= 60.0 => "C",
        t if t >= 45.0 => "D",
        t if t >= 40.0 => "E",
        _ => "F",
    }
}

pub fn remarks_from_grade(grade: &str) -> &'static str {
    match grade {
        "A" => "Excellent",
        "B" => "Very Good",
        "C" => "Good",
        "D" => "Pass",
        "E" => "Weak Pass",
        _ => "Fail",
    }
}

/// Class score (50) + exam score (50) = total out of 100.
pub fn compute_total(class_score: f64, exam_score: f64) -> f64 {
    (class_score + exam_score).clamp(0.0, 100.0)
}

/// Common subjects by class level prefix.
pub fn default_subjects_for_class(class_level: &str) -> Vec<&'static str> {
    if class_level.starts_with("KG") {
        return vec!["Literacy", "Numeracy", "Creative Arts", "Our World"];
    }
    if class_level.starts_with("Primary") {
        return vec![
            "English Language",
            "Mathematics",
            "Science",
            "History",
            "Creative Arts",
            "Religious & Moral Education",
            "Ghanaian Language",
        ];
    }
    if class_level.starts_with("JHS") {
        return vec![
            "English Language",
            "Mathematics",
            "Integrated Science",
            "Social Studies",
            "Religious & Moral Education",
            "Ghanaian Language",
            "Creative Arts",
            "Computing",
            "French",
        ];
    }
    vec![
        "English Language",
        "Mathematics",
        "Core Mathematics",
        "Integrated Science",
        "Social Studies",
    ]
}
