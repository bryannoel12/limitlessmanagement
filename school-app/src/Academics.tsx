import { useEffect, useState } from "react";
import { api, Subject, TermReport, termLabel } from "./api";

type AcadTab = "subjects" | "marks" | "reports";

export function AcademicsPage({ readOnly }: { readOnly: boolean }) {
  const [tab, setTab] = useState<AcadTab>("marks");
  const [academicYear, setAcademicYear] = useState("");
  const [term, setTerm] = useState("term1");
  const [classLevel, setClassLevel] = useState("Primary 1");
  const [classLevels, setClassLevels] = useState<string[]>([]);

  useEffect(() => {
    api.getSchoolAcademicYear().then(setAcademicYear).catch(console.error);
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (levels.length) setClassLevel(levels[0]);
    }).catch(console.error);
  }, []);

  return (
    <>
      <h2 className="page-title">Academics</h2>
      <div className="actions" style={{ marginBottom: "1rem" }}>
        <button className={`btn ${tab === "marks" ? "" : "btn-secondary"}`} onClick={() => setTab("marks")}>Enter marks</button>
        <button className={`btn ${tab === "subjects" ? "" : "btn-secondary"}`} onClick={() => setTab("subjects")}>Subjects</button>
        <button className={`btn ${tab === "reports" ? "" : "btn-secondary"}`} onClick={() => setTab("reports")}>Term reports</button>
      </div>
      <div className="card" style={{ marginBottom: "1rem" }}>
        <div className="form-grid">
          <div className="field">
            <label>Class</label>
            <select value={classLevel} onChange={(e) => setClassLevel(e.target.value)}>
              {classLevels.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Academic year</label>
            <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2025/2026" />
          </div>
          <div className="field">
            <label>Term</label>
            <select value={term} onChange={(e) => setTerm(e.target.value)}>
              <option value="term1">Term 1</option>
              <option value="term2">Term 2</option>
              <option value="term3">Term 3</option>
            </select>
          </div>
        </div>
      </div>
      {tab === "subjects" && (
        <SubjectsTab readOnly={readOnly} classLevel={classLevel} academicYear={academicYear} />
      )}
      {tab === "marks" && (
        <MarksTab readOnly={readOnly} classLevel={classLevel} academicYear={academicYear} term={term} />
      )}
      {tab === "reports" && (
        <ReportsTab classLevel={classLevel} academicYear={academicYear} term={term} />
      )}
    </>
  );
}

function SubjectsTab({ readOnly, classLevel, academicYear }: { readOnly: boolean; classLevel: string; academicYear: string }) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  const load = () => {
    if (!academicYear) return;
    api.listSubjects(classLevel, academicYear).then(setSubjects).catch(console.error);
  };

  useEffect(() => { load(); }, [classLevel, academicYear]);

  const seed = async () => {
    setMessage("");
    const items = await api.seedDefaultSubjects(classLevel, academicYear);
    setSubjects(items);
    setMessage(`Loaded ${items.length} default subjects for ${classLevel}.`);
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.addSubject(name, classLevel, academicYear);
    setName("");
    load();
  };

  return (
    <>
      {message && <div className="alert success">{message}</div>}
      {!readOnly && (
        <div className="card">
          <div className="actions" style={{ marginBottom: "1rem" }}>
            <button type="button" className="btn btn-secondary" onClick={seed}>Load GES default subjects</button>
          </div>
          <form onSubmit={add}>
            <div className="form-grid">
              <div className="field">
                <label>Subject name</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. English Language" />
              </div>
            </div>
            <div className="actions"><button type="submit" className="btn">Add subject</button></div>
          </form>
        </div>
      )}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Subject</th><th>Class</th></tr></thead>
          <tbody>
            {subjects.map((s) => <tr key={s.id}><td>{s.name}</td><td>{s.class_level}</td></tr>)}
          </tbody>
        </table>
        {subjects.length === 0 && <div className="empty">No subjects yet. Load defaults or add manually.</div>}
      </div>
    </>
  );
}

function MarksTab({
  readOnly, classLevel, academicYear, term,
}: { readOnly: boolean; classLevel: string; academicYear: string; term: string }) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [rows, setRows] = useState<{ student_id: string; name: string; adm: string; class_score: string; exam_score: string }[]>([]);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    if (!academicYear) return;
    api.listSubjects(classLevel, academicYear).then((items) => {
      setSubjects(items);
      if (items.length) setSubjectId(items[0].id);
    }).catch(console.error);
  }, [classLevel, academicYear]);

  useEffect(() => {
    if (!academicYear || !subjectId) return;
    api.marksForClass(classLevel, academicYear, term).then((all) => {
      const filtered = all.filter((r) => r.subject_id === subjectId);
      const byStudent = new Map<string, typeof filtered[0]>();
      filtered.forEach((r) => byStudent.set(r.student_id, r));
      const unique = Array.from(byStudent.values());
      setRows(unique.map((r) => ({
        student_id: r.student_id,
        name: r.student_name,
        adm: r.admission_number,
        class_score: r.total > 0 ? String(r.class_score) : "",
        exam_score: r.total > 0 ? String(r.exam_score) : "",
      })));
    }).catch(console.error);
  }, [classLevel, academicYear, term, subjectId]);

  const saveAll = async () => {
    setSaved("");
    for (const row of rows) {
      if (!row.class_score && !row.exam_score) continue;
      await api.saveMark({
        student_id: row.student_id,
        subject_id: subjectId,
        academic_year: academicYear,
        term,
        class_score: parseFloat(row.class_score || "0"),
        exam_score: parseFloat(row.exam_score || "0"),
      });
    }
    setSaved("Marks saved.");
  };

  if (subjects.length === 0) {
    return <div className="alert warn">Add subjects first under the Subjects tab.</div>;
  }

  if (readOnly) return <div className="alert error">Subscription expired — cannot enter marks.</div>;

  return (
    <>
      <div className="card">
        <div className="field" style={{ maxWidth: 320 }}>
          <label>Subject</label>
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <p style={{ color: "#64748b", fontSize: "0.9rem" }}>Class score out of 50 · Exam out of 50 · Total out of 100</p>
      </div>
      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th>Adm.</th><th>Student</th><th>Class (50)</th><th>Exam (50)</th><th>Total</th></tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const total = (parseFloat(row.class_score || "0") + parseFloat(row.exam_score || "0"));
              return (
                <tr key={row.student_id}>
                  <td>{row.adm}</td>
                  <td>{row.name}</td>
                  <td>
                    <input type="number" min="0" max="50" step="0.5" style={{ width: 70 }}
                      value={row.class_score}
                      onChange={(e) => setRows((prev) => prev.map((r, j) => j === i ? { ...r, class_score: e.target.value } : r))} />
                  </td>
                  <td>
                    <input type="number" min="0" max="50" step="0.5" style={{ width: 70 }}
                      value={row.exam_score}
                      onChange={(e) => setRows((prev) => prev.map((r, j) => j === i ? { ...r, exam_score: e.target.value } : r))} />
                  </td>
                  <td>{total > 0 ? total.toFixed(1) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <div className="empty">No students in this class.</div>}
      </div>
      {rows.length > 0 && (
        <div className="actions">
          <button className="btn" onClick={saveAll}>Save marks</button>
          {saved && <span style={{ color: "#166534", alignSelf: "center" }}>{saved}</span>}
        </div>
      )}
    </>
  );
}

function ReportsTab({ classLevel, academicYear, term }: { classLevel: string; academicYear: string; term: string }) {
  const [reports, setReports] = useState<TermReport[]>([]);
  const [selected, setSelected] = useState<TermReport | null>(null);

  useEffect(() => {
    if (!academicYear) return;
    api.classTermReports(classLevel, academicYear, term).then(setReports).catch(console.error);
  }, [classLevel, academicYear, term]);

  if (selected) {
    return (
      <>
        <div className="actions" style={{ marginBottom: "1rem" }}>
          <button className="btn btn-secondary" onClick={() => setSelected(null)}>← Back to list</button>
          <button className="btn btn-secondary" onClick={() => window.print()}>Print report</button>
        </div>
        <div className="card report-sheet">
          <h3 style={{ marginTop: 0, textAlign: "center" }}>Terminal Report</h3>
          <p><strong>{selected.student_name}</strong> · {selected.admission_number} · {selected.class_level}</p>
          <p>{termLabel(selected.term)} · {selected.academic_year}</p>
          <table>
            <thead>
              <tr><th>Subject</th><th>Class</th><th>Exam</th><th>Total</th><th>Grade</th><th>Remarks</th></tr>
            </thead>
            <tbody>
              {selected.subjects.map((s) => (
                <tr key={s.subject_name}>
                  <td>{s.subject_name}</td>
                  <td>{s.class_score > 0 ? s.class_score : "—"}</td>
                  <td>{s.exam_score > 0 ? s.exam_score : "—"}</td>
                  <td>{s.total > 0 ? s.total.toFixed(1) : "—"}</td>
                  <td>{s.grade || "—"}</td>
                  <td>{s.remarks || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: "1rem" }}>
            <p><strong>Average:</strong> {selected.average.toFixed(1)}% · <strong>Grade:</strong> {selected.overall_grade}</p>
            {selected.position && (
              <p><strong>Position:</strong> {selected.position} of {selected.total_students}</p>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="card table-wrap">
      <table>
        <thead><tr><th>Adm.</th><th>Student</th><th>Average</th><th>Grade</th><th>Position</th><th></th></tr></thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.student_id}>
              <td>{r.admission_number}</td>
              <td>{r.student_name}</td>
              <td>{r.average > 0 ? `${r.average.toFixed(1)}%` : "—"}</td>
              <td>{r.overall_grade || "—"}</td>
              <td>{r.position ? `${r.position}/${r.total_students}` : "—"}</td>
              <td>
                <button className="btn btn-secondary" style={{ padding: "0.3rem 0.6rem" }} onClick={() => setSelected(r)}>
                  View
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {reports.length === 0 && <div className="empty">No students in this class.</div>}
    </div>
  );
}
