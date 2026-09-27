use chrono::Utc;
use limitless_core::{
    compute_total, default_subjects_for_class, grade_from_total, remarks_from_grade, Mark, MarkRow,
    Subject, TermReport, TermReportSubject,
};
use rusqlite::params;
use uuid::Uuid;

use crate::db::{parse_dt, DbError, SchoolDb};

impl SchoolDb {
    pub fn migrate_academics(&self) -> Result<(), DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS subjects (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                class_level TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                created_at TEXT NOT NULL,
                UNIQUE(name, class_level, academic_year)
            );

            CREATE TABLE IF NOT EXISTS marks (
                id TEXT PRIMARY KEY NOT NULL,
                student_id TEXT NOT NULL,
                subject_id TEXT NOT NULL,
                academic_year TEXT NOT NULL,
                term TEXT NOT NULL,
                class_score REAL NOT NULL DEFAULT 0,
                exam_score REAL NOT NULL DEFAULT 0,
                total REAL NOT NULL DEFAULT 0,
                grade TEXT NOT NULL,
                remarks TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE(student_id, subject_id, academic_year, term)
            );
            ",
        )?;
        Ok(())
    }

    pub fn list_subjects(
        &self,
        class_level: &str,
        academic_year: &str,
    ) -> Result<Vec<Subject>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT id, name, class_level, academic_year, created_at FROM subjects WHERE class_level = ?1 AND academic_year = ?2 ORDER BY name",
        )?;
        let rows = stmt.query_map(params![class_level, academic_year], |row| {
            Ok(Subject {
                id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                name: row.get(1)?,
                class_level: row.get(2)?,
                academic_year: row.get(3)?,
                created_at: parse_dt(&row.get::<_, String>(4)?),
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn add_subject(
        &self,
        name: &str,
        class_level: &str,
        academic_year: &str,
    ) -> Result<Subject, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to add records.".into(),
            ));
        }

        let subject = Subject {
            id: Uuid::new_v4(),
            name: name.to_string(),
            class_level: class_level.to_string(),
            academic_year: academic_year.to_string(),
            created_at: Utc::now(),
        };

        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO subjects (id, name, class_level, academic_year, created_at) VALUES (?1,?2,?3,?4,?5)",
            params![
                subject.id.to_string(),
                subject.name,
                subject.class_level,
                subject.academic_year,
                subject.created_at.to_rfc3339(),
            ],
        )?;
        Ok(subject)
    }

    pub fn seed_default_subjects(
        &self,
        class_level: &str,
        academic_year: &str,
    ) -> Result<Vec<Subject>, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to add records.".into(),
            ));
        }

        let existing = self.list_subjects(class_level, academic_year)?;
        if !existing.is_empty() {
            return Ok(existing);
        }

        let mut created = Vec::new();
        for name in default_subjects_for_class(class_level) {
            created.push(self.add_subject(name, class_level, academic_year)?);
        }
        Ok(created)
    }

    pub fn save_mark(
        &self,
        student_id: Uuid,
        subject_id: Uuid,
        academic_year: &str,
        term: &str,
        class_score: f64,
        exam_score: f64,
    ) -> Result<Mark, DbError> {
        if self.is_read_only()? {
            return Err(DbError::Message(
                "Subscription expired or not activated. Renew to enter marks.".into(),
            ));
        }

        let class_score = class_score.clamp(0.0, 50.0);
        let exam_score = exam_score.clamp(0.0, 50.0);
        let total = compute_total(class_score, exam_score);
        let grade = grade_from_total(total).to_string();
        let remarks = remarks_from_grade(&grade).to_string();
        let now = Utc::now();

        let mark = Mark {
            id: Uuid::new_v4(),
            student_id,
            subject_id,
            academic_year: academic_year.to_string(),
            term: term.to_string(),
            class_score,
            exam_score,
            total,
            grade,
            remarks,
            updated_at: now,
        };

        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        conn.execute(
            "INSERT INTO marks (id, student_id, subject_id, academic_year, term, class_score, exam_score, total, grade, remarks, updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)
             ON CONFLICT(student_id, subject_id, academic_year, term) DO UPDATE SET
               class_score = excluded.class_score,
               exam_score = excluded.exam_score,
               total = excluded.total,
               grade = excluded.grade,
               remarks = excluded.remarks,
               updated_at = excluded.updated_at",
            params![
                mark.id.to_string(),
                mark.student_id.to_string(),
                mark.subject_id.to_string(),
                mark.academic_year,
                mark.term,
                mark.class_score,
                mark.exam_score,
                mark.total,
                mark.grade,
                mark.remarks,
                mark.updated_at.to_rfc3339(),
            ],
        )?;

        Ok(mark)
    }

    pub fn marks_for_class(
        &self,
        class_level: &str,
        academic_year: &str,
        term: &str,
    ) -> Result<Vec<MarkRow>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT s.id, s.admission_number, s.first_name, s.last_name,
                    sub.id, sub.name,
                    COALESCE(m.class_score, 0), COALESCE(m.exam_score, 0),
                    COALESCE(m.total, 0), COALESCE(m.grade, ''), COALESCE(m.remarks, '')
             FROM students s
             CROSS JOIN subjects sub
             LEFT JOIN marks m ON m.student_id = s.id AND m.subject_id = sub.id
               AND m.academic_year = ?2 AND m.term = ?3
             WHERE s.class_level = ?1 AND sub.class_level = ?1 AND sub.academic_year = ?2
             ORDER BY s.last_name, s.first_name, sub.name",
        )?;
        let rows = stmt.query_map(params![class_level, academic_year, term], |row| {
            Ok(MarkRow {
                student_id: Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                admission_number: row.get(1)?,
                student_name: format!("{} {}", row.get::<_, String>(2)?, row.get::<_, String>(3)?),
                subject_id: Uuid::parse_str(&row.get::<_, String>(4)?).unwrap(),
                subject_name: row.get(5)?,
                class_score: row.get(6)?,
                exam_score: row.get(7)?,
                total: row.get(8)?,
                grade: row.get(9)?,
                remarks: row.get(10)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    }

    pub fn student_term_report(
        &self,
        student_id: Uuid,
        academic_year: &str,
        term: &str,
    ) -> Result<TermReport, DbError> {
        let students = self.list_students()?;
        let student = students
            .iter()
            .find(|s| s.id == student_id)
            .ok_or_else(|| DbError::Message("student not found".into()))?;

        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT sub.name, COALESCE(m.class_score,0), COALESCE(m.exam_score,0),
                    COALESCE(m.total,0), COALESCE(m.grade,''), COALESCE(m.remarks,'')
             FROM subjects sub
             LEFT JOIN marks m ON m.subject_id = sub.id AND m.student_id = ?1
               AND m.academic_year = ?2 AND m.term = ?3
             WHERE sub.class_level = ?4 AND sub.academic_year = ?2
             ORDER BY sub.name",
        )?;
        let subject_rows = stmt.query_map(
            params![
                student_id.to_string(),
                academic_year,
                term,
                student.class_level
            ],
            |row| {
                Ok(TermReportSubject {
                    subject_name: row.get(0)?,
                    class_score: row.get(1)?,
                    exam_score: row.get(2)?,
                    total: row.get(3)?,
                    grade: row.get(4)?,
                    remarks: row.get(5)?,
                })
            },
        )?;
        let subjects: Vec<_> = subject_rows.filter_map(Result::ok).collect();
        drop(stmt);
        drop(conn);

        let entered: Vec<_> = subjects.iter().filter(|s| s.total > 0.0).collect();
        let average = if entered.is_empty() {
            0.0
        } else {
            entered.iter().map(|s| s.total).sum::<f64>() / entered.len() as f64
        };
        let overall_grade = grade_from_total(average).to_string();

        let class_mates: Vec<_> = students
            .iter()
            .filter(|s| s.class_level == student.class_level)
            .collect();
        let total_students = class_mates.len() as u32;

        let averages = self.class_averages(&student.class_level, academic_year, term)?;
        let position = averages
            .iter()
            .position(|(id, _)| *id == student_id)
            .map(|i| i as u32 + 1);

        Ok(TermReport {
            student_id,
            admission_number: student.admission_number.clone(),
            student_name: format!("{} {}", student.first_name, student.last_name),
            class_level: student.class_level.clone(),
            academic_year: academic_year.to_string(),
            term: term.to_string(),
            subjects,
            average,
            overall_grade,
            position,
            total_students,
        })
    }

    fn class_averages(
        &self,
        class_level: &str,
        academic_year: &str,
        term: &str,
    ) -> Result<Vec<(Uuid, f64)>, DbError> {
        let conn = self.conn.lock().map_err(|_| DbError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare(
            "SELECT m.student_id, AVG(m.total)
             FROM marks m
             JOIN students s ON s.id = m.student_id
             WHERE s.class_level = ?1 AND m.academic_year = ?2 AND m.term = ?3 AND m.total > 0
             GROUP BY m.student_id",
        )?;
        let rows = stmt.query_map(params![class_level, academic_year, term], |row| {
            Ok((
                Uuid::parse_str(&row.get::<_, String>(0)?).unwrap(),
                row.get::<_, f64>(1)?,
            ))
        })?;
        let mut averages: Vec<(Uuid, f64)> = rows.filter_map(Result::ok).collect();
        averages.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        Ok(averages)
    }

    pub fn class_term_reports(
        &self,
        class_level: &str,
        academic_year: &str,
        term: &str,
    ) -> Result<Vec<TermReport>, DbError> {
        let students: Vec<_> = self
            .list_students()?
            .into_iter()
            .filter(|s| s.class_level == class_level)
            .collect();

        students
            .iter()
            .map(|s| self.student_term_report(s.id, academic_year, term))
            .collect()
    }
}
