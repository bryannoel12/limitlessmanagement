import { useEffect, useState } from "react";
import {
  addDays,
  api,
  attendanceLetter,
  AttendanceRow,
  ClassRegister,
  formatMoney,
  LicenseStatus,
  mondayOf,
  PeriodInfo,
  StaffMember,
  StudentFeeBalance,
  TermReport,
  termLabel,
  TimetableSlot,
} from "./api";
import { PageHero, SectionCard } from "./ui";

type Doc = "register" | "attendance" | "staff" | "timetable" | "defaulters" | "reports";

export function GesExportsPage({ license, lockedClass, role }: { license: LicenseStatus; lockedClass?: string; role: string }) {
  const [doc, setDoc] = useState<Doc>("register");
  const [classLevel, setClassLevel] = useState("Primary 1");
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [academicYear, setAcademicYear] = useState("");
  const [term, setTerm] = useState("term1");
  const [weekStart, setWeekStart] = useState(mondayOf());
  const [weekdays, setWeekdays] = useState<string[]>([]);
  const [periods, setPeriods] = useState<PeriodInfo[]>([]);

  const [register, setRegister] = useState<ClassRegister | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [defaulters, setDefaulters] = useState<StudentFeeBalance[]>([]);
  const [reports, setReports] = useState<TermReport[]>([]);
  const [schoolLogo, setSchoolLogo] = useState("");

  useEffect(() => {
    api.getSchoolAcademicYear().then(setAcademicYear).catch(console.error);
    api.getSchoolLogo().then((logo) => setSchoolLogo(logo || "")).catch(console.error);
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (lockedClass) setClassLevel(lockedClass);
      else if (levels.length) setClassLevel(levels[0]);
    }).catch(console.error);
    api.getWeekdays().then(setWeekdays).catch(console.error);
    api.getPeriods().then(setPeriods).catch(console.error);
  }, []);

  useEffect(() => {
    if (!academicYear) return;
    if (doc === "register") {
      api.classRegister(classLevel, academicYear).then(setRegister).catch(console.error);
    } else if (doc === "attendance") {
      api.weekAttendance(classLevel, weekStart).then(setAttendance).catch(console.error);
    } else if (doc === "staff") {
      api.listStaff().then(setStaff).catch(console.error);
    } else if (doc === "timetable") {
      api.listTimetable(classLevel, academicYear).then(setSlots).catch(console.error);
    } else if (doc === "defaulters") {
      api.feeBalances(academicYear, term).then((rows) => setDefaulters(rows.filter((r) => r.balance > 0))).catch(console.error);
    } else if (doc === "reports") {
      api.classTermReports(classLevel, academicYear, term).then(setReports).catch(console.error);
    }
  }, [doc, classLevel, academicYear, term, weekStart]);

  const slotAt = (day: number, period: number) =>
    slots.find((s) => s.day_of_week === day && s.period === period);

  return (
    <>
      <PageHero
        eyebrow="Print and export"
        title="GES exports"
        lede="Prepare registers, attendance sheets, staff lists, defaulters, timetables, and term reports for print or PDF."
        actions={<button className="btn no-print" onClick={() => window.print()}>Print / Save as PDF</button>}
      />
      <div className="actions no-print" style={{ marginBottom: "1rem" }}>
        <button className={`btn ${doc === "register" ? "" : "btn-secondary"}`} onClick={() => setDoc("register")}>Class register</button>
        <button className={`btn ${doc === "attendance" ? "" : "btn-secondary"}`} onClick={() => setDoc("attendance")}>Attendance</button>
        {role === "headteacher" && <button className={`btn ${doc === "staff" ? "" : "btn-secondary"}`} onClick={() => setDoc("staff")}>Staff list</button>}
        <button className={`btn ${doc === "timetable" ? "" : "btn-secondary"}`} onClick={() => setDoc("timetable")}>Timetable</button>
        {role !== "teacher" && <button className={`btn ${doc === "defaulters" ? "" : "btn-secondary"}`} onClick={() => setDoc("defaulters")}>Fee defaulters</button>}
        {role !== "accountant" && <button className={`btn ${doc === "reports" ? "" : "btn-secondary"}`} onClick={() => setDoc("reports")}>Term reports</button>}
      </div>
      <SectionCard title="Export options" lede="Choose the class, year, term, or week before printing." className="no-print">
        <div className="form-grid">
          {doc !== "staff" && (
            <div className="field">
              <label>Class</label>
              <select disabled={!!lockedClass} value={classLevel} onChange={(e) => setClassLevel(e.target.value)}>
                {classLevels.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          )}
          <div className="field">
            <label>Academic year</label>
            <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} />
          </div>
          {(doc === "defaulters" || doc === "reports") && (
            <div className="field">
              <label>Term</label>
              <select value={term} onChange={(e) => setTerm(e.target.value)}>
                <option value="term1">Term 1</option>
                <option value="term2">Term 2</option>
                <option value="term3">Term 3</option>
              </select>
            </div>
          )}
          {doc === "attendance" && (
            <div className="field">
              <label>Week starting</label>
              <input type="date" value={weekStart} onChange={(e) => setWeekStart(mondayOf(new Date(e.target.value)))} />
            </div>
          )}
        </div>
      </SectionCard>

      <div className="print-doc">
        <header className="print-header">
          {schoolLogo && <img className="print-logo" src={schoolLogo} alt="" />}
          <h1>Ghana Education Service</h1>
          <h2>{license.school_name}</h2>
          <p>Limitless Management · {academicYear}</p>
        </header>

        {doc === "register" && register && (
          <>
            <h3>Class enrolment register — {register.class_level}</h3>
            <p>Boys: {register.males} · Girls: {register.females} · Total: {register.total}</p>
            <table>
              <thead><tr><th>#</th><th>Adm. No.</th><th>Name</th><th>Gender</th><th>Guardian</th><th>Phone</th></tr></thead>
              <tbody>
                {register.students.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    <td>{s.admission_number}</td>
                    <td>{s.first_name} {s.last_name}</td>
                    <td>{s.gender}</td>
                    <td>{s.guardian_name || "—"}</td>
                    <td>{s.guardian_phone || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {doc === "attendance" && (
          <>
            <h3>Weekly attendance register — {classLevel}</h3>
            <p>Week of {weekStart} to {addDays(weekStart, 4)} · P=Present A=Absent L=Late E=Excused</p>
            <table>
              <thead>
                <tr>
                  <th>#</th><th>Adm.</th><th>Student</th>
                  <th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th>
                  <th>P</th><th>A</th>
                </tr>
              </thead>
              <tbody>
                {attendance.map((r, i) => (
                  <tr key={r.student_id}>
                    <td>{i + 1}</td>
                    <td>{r.admission_number}</td>
                    <td>{r.student_name}</td>
                    <td>{attendanceLetter(r.monday)}</td>
                    <td>{attendanceLetter(r.tuesday)}</td>
                    <td>{attendanceLetter(r.wednesday)}</td>
                    <td>{attendanceLetter(r.thursday)}</td>
                    <td>{attendanceLetter(r.friday)}</td>
                    <td>{r.present_count}</td>
                    <td>{r.absent_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {doc === "staff" && (
          <>
            <h3>Staff list</h3>
            <table>
              <thead><tr><th>#</th><th>Staff no.</th><th>Name</th><th>Role</th><th>Class</th><th>Phone</th></tr></thead>
              <tbody>
                {staff.map((s, i) => (
                  <tr key={s.id}>
                    <td>{i + 1}</td>
                    <td>{s.staff_number}</td>
                    <td>{s.first_name} {s.last_name}</td>
                    <td>{s.role}</td>
                    <td>{s.class_level || "—"}</td>
                    <td>{s.phone || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {doc === "timetable" && (
          <>
            <h3>Class timetable — {classLevel}</h3>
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
                    <td>{p.label}<br />{p.start}–{p.end}</td>
                    {weekdays.map((_, day) => {
                      const slot = slotAt(day, p.number);
                      return (
                        <td key={day}>
                          {slot ? <>{slot.subject_name}<br /><small>{slot.staff_name || ""}</small></> : ""}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {doc === "defaulters" && (
          <>
            <h3>Fee defaulters — {termLabel(term)}</h3>
            <table>
              <thead><tr><th>#</th><th>Adm.</th><th>Student</th><th>Class</th><th>Due</th><th>Paid</th><th>Balance</th></tr></thead>
              <tbody>
                {defaulters.map((b, i) => (
                  <tr key={b.student_id}>
                    <td>{i + 1}</td>
                    <td>{b.admission_number}</td>
                    <td>{b.student_name}</td>
                    <td>{b.class_level}</td>
                    <td>{formatMoney(b.total_due)}</td>
                    <td>{formatMoney(b.total_paid)}</td>
                    <td>{formatMoney(b.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {defaulters.length === 0 && <p>No outstanding balances for this term.</p>}
          </>
        )}

        {doc === "reports" && reports.map((r) => (
          <div key={r.student_id} className="report-sheet print-break">
            <div className="report-brand">
              {schoolLogo && <img src={schoolLogo} alt="" />}
              <h3 style={{ marginTop: 0 }}>{license.school_name}</h3>
              <p style={{ marginTop: 0 }}>Terminal report</p>
            </div>
            <p><strong>{r.student_name}</strong> · {r.admission_number} · {r.class_level}</p>
            <p>{termLabel(r.term)} · {r.academic_year}</p>
            <table>
              <thead><tr><th>Subject</th><th>Class</th><th>Exam</th><th>Total</th><th>Grade</th><th>Remarks</th></tr></thead>
              <tbody>
                {r.subjects.map((s) => (
                  <tr key={s.subject_name}>
                    <td>{s.subject_name}</td>
                    <td>{s.class_score || "—"}</td>
                    <td>{s.exam_score || "—"}</td>
                    <td>{s.total ? s.total.toFixed(1) : "—"}</td>
                    <td>{s.grade || "—"}</td>
                    <td>{s.remarks || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p><strong>Average:</strong> {r.average.toFixed(1)}% · <strong>Grade:</strong> {r.overall_grade}
              {r.position ? ` · Position ${r.position} of ${r.total_students}` : ""}
            </p>
            <p style={{ marginTop: "2rem" }}>Class teacher: ______________________ &nbsp;&nbsp; Headteacher: ______________________</p>
          </div>
        ))}
      </div>
    </>
  );
}
