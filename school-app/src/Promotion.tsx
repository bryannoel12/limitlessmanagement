import { useEffect, useState } from "react";
import { api, formatDate, PromotionRecord, Student } from "./api";
import { EmptyState, PagedTable, PageHero, SectionCard } from "./ui";

export function PromotionPage({ readOnly }: { readOnly: boolean }) {
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [fromClass, setFromClass] = useState("Primary 1");
  const [academicYear, setAcademicYear] = useState("");
  const [next, setNext] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<PromotionRecord[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = () => {
    api.listStudents(fromClass).then((rows) => {
      setStudents(rows);
      const nextSel: Record<string, boolean> = {};
      rows.forEach((s) => { nextSel[s.id] = true; });
      setSelected(nextSel);
    }).catch(console.error);
    if (academicYear) api.listPromotions(academicYear).then(setHistory).catch(console.error);
  };

  useEffect(() => {
    api.getSchoolAcademicYear().then(setAcademicYear).catch(console.error);
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (levels.length) setFromClass(levels[0]);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    api.nextClass(fromClass).then(setNext).catch(console.error);
    load();
  }, [fromClass, academicYear]);

  const promote = async () => {
    setError("");
    setMessage("");
    const ids = Object.entries(selected).filter(([, v]) => v).map(([id]) => id);
    if (!ids.length) {
      setError("Select at least one student. Uncheck those repeating the class.");
      return;
    }
    try {
      const records = await api.promoteClass(fromClass, academicYear, ids);
      setMessage(`Promoted ${records.length} student(s) to ${next || "Graduated"}.`);
      load();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Year end"
        title="Promotion"
        lede="Move a class to the next GES level, leave repeaters behind, and keep a clean promotion history."
      />
      {readOnly && <div className="alert error">Subscription expired — viewing only.</div>}
      <SectionCard title="Promotion setup" lede="Uncheck students who are repeating. SHS 3 students are marked Graduated.">
        <div className="form-grid">
          <div className="field">
            <label>From class</label>
            <select value={fromClass} onChange={(e) => setFromClass(e.target.value)}>
              {classLevels.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Goes to</label>
            <input readOnly value={next || "Graduated"} />
          </div>
          <div className="field">
            <label>Academic year</label>
            <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} />
          </div>
        </div>
        {error && <div className="alert error">{error}</div>}
        {message && <div className="alert success">{message}</div>}
        {!readOnly && (
          <div className="actions">
            <button className="btn" onClick={promote}>Promote selected</button>
          </div>
        )}
      </SectionCard>
      <SectionCard title="Students to promote" lede="Tick the pupils who should move to the next class.">
        <PagedTable
          headers={["Pick", "Adm.", "Student", "Current class"]}
          rows={students.map((s) => [
            <input type="checkbox" checked={!!selected[s.id]} onChange={(e) => setSelected({ ...selected, [s.id]: e.target.checked })} />,
            s.admission_number,
            `${s.first_name} ${s.last_name}`,
            s.class_level,
          ])}
          empty={<EmptyState title="No enrolled students" body="There are no students in this class to promote." />}
        />
      </SectionCard>
      <SectionCard title="Promotion history" lede="Recorded class moves for the selected academic year.">
        <PagedTable
          headers={["Date", "Student", "From", "To"]}
          rows={history.map((p) => [
            formatDate(p.promoted_at),
            p.student_name,
            p.from_class,
            p.to_class,
          ])}
          empty={<EmptyState title="No promotions recorded" body="Promotion history will appear after the first year-end move." />}
        />
      </SectionCard>
    </>
  );
}
