import { useEffect, useState } from "react";
import { api, friendlyError, PeriodInfo, StaffMember, Subject, TimetableSlot } from "./api";
import { PageHero, SectionCard } from "./ui";

export function TimetablePage({
  readOnly,
  lockedClass,
  canEditTimes,
}: {
  readOnly: boolean;
  lockedClass?: string;
  canEditTimes?: boolean;
}) {
  const [academicYear, setAcademicYear] = useState("");
  const [classLevel, setClassLevel] = useState("Primary 1");
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [weekdays, setWeekdays] = useState<string[]>([]);
  const [periods, setPeriods] = useState<PeriodInfo[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [editing, setEditing] = useState<{ day: number; period: number } | null>(null);
  const [form, setForm] = useState({ subject_name: "", staff_id: "" });
  const [timeDraft, setTimeDraft] = useState<PeriodInfo[]>([]);
  const [timeMsg, setTimeMsg] = useState("");

  const load = () => {
    if (!academicYear) return;
    api.listTimetable(classLevel, academicYear).then(setSlots).catch(console.error);
    api.listSubjects(classLevel, academicYear).then(setSubjects).catch(console.error);
  };

  const loadPeriods = () =>
    api.getPeriods().then((list) => {
      setPeriods(list);
      setTimeDraft(list.map((p) => ({ ...p })));
    }).catch(console.error);

  useEffect(() => {
    api.getSchoolAcademicYear().then(setAcademicYear).catch(console.error);
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (lockedClass) setClassLevel(lockedClass);
      else if (levels.length) setClassLevel(levels[0]);
    }).catch(console.error);
    api.getWeekdays().then(setWeekdays).catch(console.error);
    loadPeriods();
    api.listStaff().then(setStaff).catch(console.error);
  }, []);

  useEffect(() => { load(); }, [classLevel, academicYear]);

  const slotAt = (day: number, period: number) =>
    slots.find((s) => s.day_of_week === day && s.period === period);

  const openEdit = (day: number, period: number) => {
    if (readOnly) return;
    const existing = slotAt(day, period);
    setForm({
      subject_name: existing?.subject_name || (subjects[0]?.name ?? ""),
      staff_id: existing?.staff_id || "",
    });
    setEditing({ day, period });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await api.saveTimetableSlot({
      class_level: classLevel,
      academic_year: academicYear,
      day_of_week: editing.day,
      period: editing.period,
      subject_name: form.subject_name,
      staff_id: form.staff_id || undefined,
    });
    setEditing(null);
    load();
  };

  const clear = async () => {
    if (!editing) return;
    await api.clearTimetableSlot(classLevel, academicYear, editing.day, editing.period);
    setEditing(null);
    load();
  };

  const saveTimes = async (e: React.FormEvent) => {
    e.preventDefault();
    setTimeMsg("");
    try {
      const next = timeDraft.map((p, i) => ({
        ...p,
        number: p.number || i + 1,
        label: p.label.trim() || `Period ${i + 1}`,
        start: p.start.trim(),
        end: p.end.trim(),
      }));
      await api.savePeriods(next);
      setPeriods(next);
      setTimeDraft(next.map((p) => ({ ...p })));
      setTimeMsg("Period times saved.");
    } catch (err) {
      setTimeMsg(friendlyError(err));
    }
  };

  const updateTime = (index: number, field: keyof PeriodInfo, value: string) => {
    setTimeDraft((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  };

  return (
    <>
      <PageHero
        eyebrow="Weekly plan"
        title="Timetable"
        lede="Lay out each class week with subjects, teachers, and the period times your school uses."
      />
      {readOnly && <div className="alert error">Subscription expired — viewing only.</div>}
      <SectionCard title="Timetable filters" lede="Choose the class and school year you are editing.">
        <div className="form-grid">
          <div className="field">
            <label>Class</label>
            <select disabled={!!lockedClass} value={classLevel} onChange={(e) => setClassLevel(e.target.value)}>
              {classLevels.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Academic year</label>
            <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} />
          </div>
        </div>
        <p style={{ color: "#64748b", fontSize: "0.9rem", marginBottom: 0 }}>
          Click a cell to assign a subject and teacher.
        </p>
      </SectionCard>
      {canEditTimes && !readOnly && (
        <SectionCard title="Period times" lede="Change start and end times to match your school day. These times appear on the timetable and GES exports.">
          {timeMsg && <div className={`alert ${timeMsg.includes("saved") ? "success" : "error"}`}>{timeMsg}</div>}
          <form onSubmit={saveTimes}>
            <div className="table-wrap premium-table">
              <table>
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Label</th>
                    <th>Start</th>
                    <th>End</th>
                  </tr>
                </thead>
                <tbody>
                  {timeDraft.map((p, i) => (
                    <tr key={p.number}>
                      <td>{p.number}</td>
                      <td>
                        <input
                          required
                          value={p.label}
                          onChange={(e) => updateTime(i, "label", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          required
                          type="time"
                          value={p.start}
                          onChange={(e) => updateTime(i, "start", e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          required
                          type="time"
                          value={p.end}
                          onChange={(e) => updateTime(i, "end", e.target.value)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="actions">
              <button type="submit" className="btn">Save period times</button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setTimeDraft(periods.map((p) => ({ ...p })))}
              >
                Reset edits
              </button>
            </div>
          </form>
        </SectionCard>
      )}
      {editing && (
        <SectionCard title={`${weekdays[editing.day]} · Period ${editing.period}`} lede="Assign the subject and the teacher for this slot.">
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field">
                <label>Subject</label>
                {subjects.length ? (
                  <select value={form.subject_name} onChange={(e) => setForm({ ...form, subject_name: e.target.value })}>
                    {subjects.map((s) => <option key={s.id}>{s.name}</option>)}
                  </select>
                ) : (
                  <input required value={form.subject_name} onChange={(e) => setForm({ ...form, subject_name: e.target.value })} placeholder="Subject name" />
                )}
              </div>
              <div className="field">
                <label>Teacher</label>
                <select value={form.staff_id} onChange={(e) => setForm({ ...form, staff_id: e.target.value })}>
                  <option value="">Unassigned</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>)}
                </select>
              </div>
            </div>
            <div className="actions">
              <button type="submit" className="btn">Save period</button>
              <button type="button" className="btn btn-secondary" onClick={clear}>Clear</button>
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </form>
        </SectionCard>
      )}
      <SectionCard title="Week grid" lede="Every class period for the selected week layout.">
      <div className="table-wrap premium-table">
        <table className="timetable-grid">
          <thead>
            <tr>
              <th>Period</th>
              {weekdays.map((d) => <th key={d}>{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.number}>
                <td>
                  <strong>{p.label}</strong>
                  <div style={{ color: "#64748b", fontSize: "0.8rem" }}>{p.start}–{p.end}</div>
                </td>
                {weekdays.map((_, day) => {
                  const slot = slotAt(day, p.number);
                  return (
                    <td key={day} className="timetable-cell" onClick={() => openEdit(day, p.number)}>
                      {slot ? (
                        <>
                          <div>{slot.subject_name}</div>
                          <div style={{ color: "#64748b", fontSize: "0.8rem" }}>{slot.staff_name || ""}</div>
                        </>
                      ) : (
                        <span style={{ color: "#94a3b8" }}>—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </SectionCard>
    </>
  );
}
