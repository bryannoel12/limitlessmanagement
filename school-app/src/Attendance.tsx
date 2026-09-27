import { useEffect, useState } from "react";
import { addDays, api, attendanceLetter, AttendanceRow, mondayOf } from "./api";
import { PageHero, SectionCard } from "./ui";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"] as const;
const CYCLE = ["present", "absent", "late", "excused"] as const;

type DayKey = typeof DAYS[number];

export function AttendancePage({ readOnly, lockedClass }: { readOnly: boolean; lockedClass?: string }) {
  const [classLevel, setClassLevel] = useState("Primary 1");
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [weekStart, setWeekStart] = useState(mondayOf());
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [saved, setSaved] = useState("");

  const load = () => {
    api.weekAttendance(classLevel, weekStart).then(setRows).catch(console.error);
  };

  useEffect(() => {
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (lockedClass) setClassLevel(lockedClass);
      else if (levels.length) setClassLevel(levels[0]);
    }).catch(console.error);
  }, [lockedClass]);

  useEffect(() => { load(); }, [classLevel, weekStart]);

  const statusFor = (row: AttendanceRow, day: DayKey) => row[day];

  const cycleStatus = async (row: AttendanceRow, dayIndex: number) => {
    if (readOnly) return;
    const current = statusFor(row, DAYS[dayIndex]);
    const currentIdx = current ? CYCLE.indexOf(current as typeof CYCLE[number]) : -1;
    const upcoming = CYCLE[(currentIdx + 1) % CYCLE.length];
    await api.saveAttendance(row.student_id, classLevel, addDays(weekStart, dayIndex), upcoming);
    setSaved("");
    load();
  };

  const markAllPresent = async (dayIndex: number) => {
    if (readOnly) return;
    const date = addDays(weekStart, dayIndex);
    for (const row of rows) {
      await api.saveAttendance(row.student_id, classLevel, date, "present");
    }
    setSaved("Marked all present.");
    load();
  };

  return (
    <>
      <PageHero
        eyebrow="Weekly register"
        title="Attendance"
        lede="Mark the class week by week, then print or export the same register later."
      />
      {readOnly && <div className="alert error">Subscription expired — viewing only.</div>}
      <SectionCard title="Attendance period" lede="Choose the class and Monday for this register.">
        <div className="form-grid">
          <div className="field">
            <label>Class</label>
            <select disabled={!!lockedClass} value={classLevel} onChange={(e) => setClassLevel(e.target.value)}>
              {classLevels.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Week starting (Monday)</label>
            <input type="date" value={weekStart} onChange={(e) => setWeekStart(mondayOf(new Date(e.target.value)))} />
          </div>
        </div>
        <p style={{ color: "#64748b", fontSize: "0.9rem", marginBottom: 0 }}>
          Click a cell to cycle P (present) → A (absent) → L (late) → E (excused).
        </p>
      </SectionCard>
      {saved && <div className="alert success">{saved}</div>}
      <SectionCard title="Class register" lede="Click each cell to change status for the day.">
      <div className="table-wrap premium-table">
        <table>
          <thead>
            <tr>
              <th>Adm.</th>
              <th>Student</th>
              {DAYS.map((day, i) => (
                <th key={day}>
                  {day[0].toUpperCase() + day.slice(1)}
                  <div>{addDays(weekStart, i)}</div>
                  {!readOnly && (
                    <button type="button" className="btn btn-secondary" style={{ padding: "0.2rem 0.45rem", marginTop: "0.35rem" }} onClick={() => markAllPresent(i)}>
                      All P
                    </button>
                  )}
                </th>
              ))}
              <th>P</th>
              <th>A</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.student_id}>
                <td>{row.admission_number}</td>
                <td>{row.student_name}</td>
                {DAYS.map((day, i) => {
                  const status = statusFor(row, day);
                  return (
                    <td key={day}>
                      <button
                        type="button"
                        className={`att-cell att-${status || "empty"}`}
                        disabled={readOnly}
                        onClick={() => cycleStatus(row, i)}
                      >
                        {attendanceLetter(status) || "·"}
                      </button>
                    </td>
                  );
                })}
                <td>{row.present_count}</td>
                <td>{row.absent_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="empty">No students in this class.</div>}
      </div>
      </SectionCard>
    </>
  );
}
