import { useEffect, useState } from "react";
import { AcademicsPage } from "./Academics";
import { AttendancePage } from "./Attendance";
import { GesExportsPage } from "./GesExports";
import { LoginPage, SetupPage } from "./Login";
import { PromotionPage } from "./Promotion";
import { StaffPage } from "./Staff";
import { TimetablePage } from "./Timetable";
import { advanceSchoolLoginTheme } from "./loginThemes";
import { isTauriDesktop } from "./desktop";
import {
  EmptyState,
  GatePage,
  MetricCard,
  MetricGrid,
  PageHero,
  PagedTable,
  SchoolShell,
  SectionCard,
} from "./ui";
import { hasSeenWelcomeTour, SCHOOL_WELCOME_STEPS, WelcomeTour } from "./WelcomeTour";
import {
  api,
  AppUser,
  canSee,
  FeeItem,
  FeePaymentDetail,
  formatDate,
  formatMoney,
  friendlyError,
  LicenseStatus,
  methodLabel,
  planLabel,
  roleLabel,
  SmsDraft,
  Student,
  StudentFeeBalance,
  termLabel,
} from "./api";

type Page = "dashboard" | "students" | "fees" | "academics" | "staff" | "timetable" | "attendance" | "exports" | "promotion" | "settings" | "more";
type FeeTab = "setup" | "collect" | "history" | "defaulters";

function useIsPhone() {
  const [phone, setPhone] = useState(() => {
    if (typeof window === "undefined") return false;
    if (isTauriDesktop()) return false;
    return window.matchMedia("(max-width: 820px)").matches;
  });
  useEffect(() => {
    if (isTauriDesktop()) {
      setPhone(false);
      return;
    }
    const mq = window.matchMedia("(max-width: 820px)");
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return phone;
}

function phoneTabs(role: string): { id: Page; label: string }[] {
  if (role === "accountant") {
    return [
      { id: "dashboard", label: "Home" },
      { id: "fees", label: "Fees" },
      { id: "exports", label: "Print" },
      { id: "settings", label: "Setup" },
    ];
  }
  if (role === "teacher") {
    return [
      { id: "dashboard", label: "Home" },
      { id: "students", label: "Class" },
      { id: "attendance", label: "Attend." },
      { id: "academics", label: "Marks" },
      { id: "more", label: "More" },
    ];
  }
  return [
    { id: "dashboard", label: "Home" },
    { id: "students", label: "Students" },
    { id: "fees", label: "Fees" },
    { id: "attendance", label: "Attend." },
    { id: "more", label: "More" },
  ];
}

function phoneTabIds(role: string): Page[] {
  return phoneTabs(role).map((t) => t.id).filter((id) => id !== "more");
}

function MorePage({
  role,
  items,
  onOpen,
  onSignOut,
}: {
  role: string;
  items: { id: Page; label: string }[];
  onOpen: (page: Page) => void;
  onSignOut: () => void;
}) {
  return (
    <>
      <h2 className="page-title">More</h2>
      <p className="page-lede">The rest of Limitless on this phone.</p>
      <div className="card more-list">
        {items.map((item) => (
          <button key={item.id} className="more-row" onClick={() => onOpen(item.id)}>{item.label}</button>
        ))}
        <button className="more-row" onClick={onSignOut}>Sign out</button>
      </div>
      <p className="page-lede">{roleLabel(role)}</p>
    </>
  );
}

export default function App() {
  const [license, setLicense] = useState<LicenseStatus | null | undefined>(undefined);
  const [needsSetup, setNeedsSetup] = useState<boolean | undefined>(undefined);
  const [user, setUser] = useState<AppUser | null>(null);
  const [page, setPage] = useState<Page>("dashboard");
  const [showTour, setShowTour] = useState(false);
  const phone = useIsPhone();

  const refreshLicense = () => api.getLicenseStatus().then(setLicense).catch(console.error);

  useEffect(() => {
    refreshLicense();
    api.hasUsers().then((exists) => setNeedsSetup(!exists)).catch(console.error);
  }, []);

  useEffect(() => {
    if (user && !hasSeenWelcomeTour("school")) {
      setShowTour(true);
    }
  }, [user]);

  if (license === undefined || needsSetup === undefined) {
    return <div className="empty">Opening Limitless Management…</div>;
  }

  if (!license || !license.valid) {
    return <ActivatePage onActivated={refreshLicense} expired={!!license && !license.valid} />;
  }

  if (needsSetup) {
    return <SetupPage onReady={(u) => { setUser(u); setNeedsSetup(false); }} />;
  }

  if (!user) {
    return <LoginPage onReady={setUser} />;
  }

  const bannerClass = license.days_remaining <= 14 ? "warn" : "";
  const lockedClass = user.role === "teacher" ? user.class_level : undefined;
  const go = (next: Page) => {
    if (canSee(user.role, next)) setPage(next);
  };

  const signOut = async () => {
    advanceSchoolLoginTheme();
    await api.logout();
    setUser(null);
    setPage("dashboard");
  };

  const nav: { id: Page; label: string; caption?: string }[] = [
    { id: "dashboard", label: "Dashboard", caption: "School pulse and current plan" },
    { id: "students", label: "Students", caption: "Admissions and guardian contacts" },
    { id: "staff", label: "Staff", caption: "Teachers, roles and assignments" },
    { id: "attendance", label: "Attendance", caption: "Weekly class register" },
    { id: "fees", label: "Fees", caption: "Collections, receipts and defaulters" },
    { id: "academics", label: "Academics", caption: "Subjects, marks and reports" },
    { id: "timetable", label: "Timetable", caption: "Periods by class and weekday" },
    { id: "promotion", label: "Promotion", caption: "Move classes at year end" },
    { id: "exports", label: "GES exports", caption: "Print registers and reports" },
    { id: "settings", label: "Settings", caption: "Renewal, backups and users" },
  ];
  const userMeta = `${user.display_name} · ${roleLabel(user.role)}${lockedClass ? ` · ${lockedClass}` : ""}`;

  return (
    <>
      {!phone && (
        <div className={`license-banner ${bannerClass}`}>
          <span>{license.message}</span>
          <span>{license.days_remaining} days remaining</span>
        </div>
      )}
      <SchoolShell
        schoolName={license.school_name}
        userMeta={userMeta}
        page={page}
        items={nav.filter((item) => canSee(user.role, item.id))}
        onNavigate={go}
        onSignOut={signOut}
        mobile={phone}
        mobileHeader={phone ? (
          <header className="mobile-header">
            <div>
              <strong>{license.school_name}</strong>
              <p>{userMeta}</p>
            </div>
            <span className={bannerClass ? "days warn" : "days"}>{license.days_remaining}d</span>
          </header>
        ) : undefined}
        bottomNav={phone ? (
          <nav className="bottom-nav">
            {phoneTabs(user.role).map((item) => {
              const primary = phoneTabIds(user.role);
              const active = item.id === "more" ? !primary.includes(page) : page === item.id;
              return (
                <button key={item.id} className={active ? "active" : ""} onClick={() => go(item.id)}>
                  <span className="nav-dot" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        ) : undefined}
      >
            {page === "dashboard" && <DashboardPage license={license} role={user.role} />}
            {page === "students" && <StudentsPage readOnly={license.read_only} lockedClass={lockedClass} />}
            {page === "staff" && <StaffPage readOnly={license.read_only} />}
            {page === "attendance" && <AttendancePage readOnly={license.read_only} lockedClass={lockedClass} />}
            {page === "fees" && <FeesPage readOnly={license.read_only} />}
            {page === "academics" && (
              <AcademicsPage
                readOnly={license.read_only}
                lockedClass={lockedClass}
                schoolName={license.school_name}
              />
            )}
            {page === "timetable" && (
              <TimetablePage
                readOnly={license.read_only}
                lockedClass={lockedClass}
                canEditTimes={user.role === "headteacher"}
              />
            )}
            {page === "promotion" && <PromotionPage readOnly={license.read_only} />}
            {page === "exports" && <GesExportsPage license={license} lockedClass={lockedClass} role={user.role} />}
            {page === "settings" && (
              <SettingsPage
                license={license}
                user={user}
                onRenewed={refreshLicense}
                onShowHowTo={() => setShowTour(true)}
              />
            )}
            {page === "more" && (
              <MorePage
                role={user.role}
                items={nav.filter((item) => canSee(user.role, item.id) && !phoneTabIds(user.role).includes(item.id))}
                onOpen={go}
                onSignOut={signOut}
              />
            )}
      </SchoolShell>
      <WelcomeTour
        open={showTour}
        steps={SCHOOL_WELCOME_STEPS}
        scope="school"
        onClose={() => setShowTour(false)}
      />
    </>
  );
}

function ActivatePage({ onActivated, expired }: { onActivated: () => void; expired: boolean }) {
  const [code, setCode] = useState("");
  const [filePath, setFilePath] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!filePath.trim() && !code.trim()) {
      setError("Paste the subscription code, or enter a license file path.");
      return;
    }
    try {
      if (filePath.trim()) await api.activateLicenseFile(filePath.trim());
      else await api.activateLicense(code);
      onActivated();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <GatePage
      badge={expired ? "Renewal required" : "School activation"}
      title={expired ? "Subscription expired" : "Enter your code"}
      lede="It starts with LM1. Use the same code on up to two computers at this school."
      heroTitle={expired ? "Renew to keep writing." : "Activate this school."}
      heroCopy={expired
        ? "Your records stay on this computer. Paste a fresh subscription code to continue admitting students, collecting fees, and saving marks."
        : "Paste the subscription code sent after payment. The same code works on a second school laptop, and both computers will show the same license."}
    >
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={submit}>
        <textarea placeholder="LM1...." value={code} onChange={(e) => setCode(e.target.value)} />
        <div className="field" style={{ marginTop: "0.9rem" }}>
          <label>Or open a license file from USB (.lm1)</label>
          <input value={filePath} onChange={(e) => setFilePath(e.target.value)} placeholder="D:\Limitless\school.lm1" />
        </div>
        <div className="actions">
          <button type="submit" className="btn btn-gold">Activate</button>
        </div>
      </form>
    </GatePage>
  );
}

function DashboardPage({ license, role }: { license: LicenseStatus; role: string }) {
  const [studentCount, setStudentCount] = useState(0);
  const [staffCount, setStaffCount] = useState(0);
  const [collected, setCollected] = useState(0);

  useEffect(() => {
    api.listStudents().then((s) => setStudentCount(s.length)).catch(console.error);
    if (role !== "accountant") {
      api.listStaff().then((s) => setStaffCount(s.length)).catch(console.error);
    }
    if (role !== "teacher") {
      api.listFeePayments().then((p) => {
        setCollected(p.reduce((sum, x) => sum + x.payment.amount_ghs, 0));
      }).catch(console.error);
    }
  }, [role]);

  return (
    <>
      <PageHero
        eyebrow="School snapshot"
        title="Dashboard"
        lede={`A calm summary of this school for ${license.academic_year}, from admissions to fees and the current subscription plan.`}
      />
      <MetricGrid>
        <MetricCard label="Students" value={studentCount} detail="Active admissions on this device" />
        <MetricCard label="Staff" value={staffCount} accent="blue" detail="Teaching and office staff" />
        <MetricCard label="Fees collected" value={formatMoney(collected)} accent="green" detail="Recorded payments so far" />
        <MetricCard label="Plan" value={planLabel(license.plan)} detail={`${license.days_remaining} days left`} />
        <MetricCard label="Academic year" value={license.academic_year} detail={license.school_name} />
      </MetricGrid>
    </>
  );
}

function StudentsPage({ readOnly, lockedClass }: { readOnly: boolean; lockedClass?: string }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [classFilter, setClassFilter] = useState(lockedClass || "");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    admission_number: "", first_name: "", last_name: "", gender: "Male",
    date_of_birth: "", class_level: lockedClass || "Primary 1", guardian_name: "", guardian_phone: "",
  });

  const load = () => api.listStudents(classFilter || undefined).then(setStudents).catch(console.error);

  useEffect(() => {
    load();
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (lockedClass) setForm((f) => ({ ...f, class_level: lockedClass }));
      else if (levels.length) setForm((f) => ({ ...f, class_level: levels[0] }));
    }).catch(console.error);
  }, [classFilter, lockedClass]);

  const resetForm = () => {
    setForm({
      admission_number: "", first_name: "", last_name: "", gender: "Male",
      date_of_birth: "", class_level: lockedClass || classLevels[0] || "Primary 1",
      guardian_name: "", guardian_phone: "",
    });
    setEditingId(null);
    setShowForm(false);
  };

  const edit = (s: Student) => {
    setEditingId(s.id);
    setShowForm(true);
    setForm({
      admission_number: s.admission_number,
      first_name: s.first_name,
      last_name: s.last_name,
      gender: s.gender,
      date_of_birth: s.date_of_birth || "",
      class_level: s.class_level,
      guardian_name: s.guardian_name || "",
      guardian_phone: s.guardian_phone || "",
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const payload = {
        admission_number: form.admission_number,
        first_name: form.first_name,
        last_name: form.last_name,
        gender: form.gender,
        date_of_birth: form.date_of_birth || undefined,
        class_level: lockedClass || form.class_level,
        guardian_name: form.guardian_name || undefined,
        guardian_phone: form.guardian_phone || undefined,
      };
      if (editingId) await api.updateStudent({ id: editingId, ...payload });
      else await api.addStudent(payload);
      resetForm();
      load();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const visible = students.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${s.admission_number} ${s.first_name} ${s.last_name} ${s.guardian_phone || ""}`.toLowerCase().includes(q);
  });

  return (
    <>
      <PageHero
        eyebrow="Admissions"
        title="Students"
        lede="Manage enrolment, classes, and guardian contacts without digging through paper registers."
        actions={!readOnly ? (
          <button className="btn btn-gold" onClick={() => { if (showForm) resetForm(); else setShowForm(true); }}>
            {showForm ? "Close form" : "Add student"}
          </button>
        ) : undefined}
      />
      {readOnly && <div className="alert error">Subscription expired — viewing only.</div>}
      <div className="toolbar">
        <div className="field">
          <label>Class</label>
          <select disabled={!!lockedClass} value={lockedClass || classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            {!lockedClass && <option value="">All classes</option>}
            {classLevels.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Search</label>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, admission no., phone" />
        </div>
      </div>
      {showForm && (
        <SectionCard title={editingId ? "Edit student" : "New student"} lede="Keep names, class placement, and guardian details clean.">
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field"><label>Admission no.</label><input required value={form.admission_number} onChange={(e) => setForm({ ...form, admission_number: e.target.value })} /></div>
              <div className="field"><label>First name</label><input required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
              <div className="field"><label>Last name</label><input required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
              <div className="field"><label>Gender</label><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option>Male</option><option>Female</option></select></div>
              <div className="field"><label>Date of birth</label><input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></div>
              <div className="field"><label>Class</label>
                <select disabled={!!lockedClass} value={form.class_level} onChange={(e) => setForm({ ...form, class_level: e.target.value })}>
                  {classLevels.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="field"><label>Guardian name</label><input value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} /></div>
              <div className="field"><label>Guardian phone</label><input value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} /></div>
            </div>
            <div className="actions"><button type="submit" className="btn btn-gold">{editingId ? "Save changes" : "Save student"}</button></div>
          </form>
        </SectionCard>
      )}
      <SectionCard title="Student register" lede="Search by admission number, name, or guardian phone.">
        <PagedTable
          headers={["Adm. No.", "Name", "Class", "Guardian phone", !readOnly ? "Action" : ""]}
          rows={visible.map((s) => [
            s.admission_number,
            `${s.first_name} ${s.last_name}`,
            s.class_level,
            s.guardian_phone || "—",
            !readOnly ? <button className="btn btn-secondary" onClick={() => edit(s)}>Edit</button> : "",
          ])}
          empty={<EmptyState title="No students" body="Add the first admission for this class." />}
        />
      </SectionCard>
    </>
  );
}

function FeesPage({ readOnly }: { readOnly: boolean }) {
  const [tab, setTab] = useState<FeeTab>("collect");
  const [academicYear, setAcademicYear] = useState("");
  const [term, setTerm] = useState("term1");

  useEffect(() => {
    api.getSchoolAcademicYear().then(setAcademicYear).catch(console.error);
  }, []);

  return (
    <>
      <PageHero
        eyebrow="Finance"
        title="School fees"
        lede="Collect, receipt, and follow up in Ghana cedis, with setup, payment history, and defaulters in one place."
      />
      <div className="tab-bar">
        <button className={`btn ${tab === "collect" ? "" : "btn-secondary"}`} onClick={() => setTab("collect")}>Collect</button>
        <button className={`btn ${tab === "setup" ? "" : "btn-secondary"}`} onClick={() => setTab("setup")}>Fee setup</button>
        <button className={`btn ${tab === "history" ? "" : "btn-secondary"}`} onClick={() => setTab("history")}>Receipts</button>
        <button className={`btn ${tab === "defaulters" ? "" : "btn-secondary"}`} onClick={() => setTab("defaulters")}>Defaulters</button>
      </div>
      <SectionCard title="Fee period" lede="Choose the academic year and term before you collect or review balances.">
        <div className="form-grid">
          <div className="field"><label>Academic year</label><input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2025/2026" /></div>
          <div className="field"><label>Term</label>
            <select value={term} onChange={(e) => setTerm(e.target.value)}>
              <option value="term1">Term 1</option>
              <option value="term2">Term 2</option>
              <option value="term3">Term 3</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>
      </SectionCard>
      {tab === "setup" && <FeeSetupTab readOnly={readOnly} academicYear={academicYear} term={term} />}
      {tab === "collect" && <CollectPaymentTab readOnly={readOnly} academicYear={academicYear} term={term} />}
      {tab === "history" && <PaymentHistoryTab />}
      {tab === "defaulters" && <DefaultersTab academicYear={academicYear} term={term} />}
    </>
  );
}

function FeeSetupTab({ readOnly, academicYear, term }: { readOnly: boolean; academicYear: string; term: string }) {
  const [items, setItems] = useState<FeeItem[]>([]);
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [form, setForm] = useState({ name: "", amount_ghs: "", class_level: "" });
  const [error, setError] = useState("");

  const load = () => api.listFeeItems(academicYear || undefined, term).then(setItems).catch(console.error);

  useEffect(() => {
    load();
    api.getClassLevels().then(setClassLevels).catch(console.error);
  }, [academicYear, term]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.addFeeItem({
        name: form.name,
        amount_ghs: parseFloat(form.amount_ghs),
        academic_year: academicYear,
        term,
        class_level: form.class_level || undefined,
      });
      setForm({ name: "", amount_ghs: "", class_level: "" });
      load();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const remove = async (id: string) => {
    setError("");
    try {
      await api.deleteFeeItem(id);
      load();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <>
      {!readOnly && (
        <SectionCard title="Add fee item" lede="Create a charge once, then reuse it when collecting payments.">
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field"><label>Fee name</label><input required placeholder="Tuition, PTA, etc." value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="field"><label>Amount (GHS)</label><input required type="number" step="0.01" min="0" value={form.amount_ghs} onChange={(e) => setForm({ ...form, amount_ghs: e.target.value })} /></div>
              <div className="field"><label>Class (optional)</label>
                <select value={form.class_level} onChange={(e) => setForm({ ...form, class_level: e.target.value })}>
                  <option value="">All classes</option>
                  {classLevels.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div className="actions"><button type="submit" className="btn">Add fee</button></div>
          </form>
        </SectionCard>
      )}
      <SectionCard title="Fee schedule" lede="Charges already defined for the selected year and term.">
        <PagedTable
          headers={["Fee", "Amount", "Class", "Term", !readOnly ? "Action" : ""]}
          rows={items.map((f) => [
            f.name,
            formatMoney(f.amount_ghs),
            f.class_level || "All",
            termLabel(f.term),
            !readOnly ? <button className="btn btn-secondary" onClick={() => remove(f.id)}>Remove</button> : "",
          ])}
          empty={<EmptyState title="No fees yet" body="Create the first fee item for this term." />}
        />
      </SectionCard>
    </>
  );
}

function CollectPaymentTab({ readOnly, academicYear, term }: { readOnly: boolean; academicYear: string; term: string }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [feeItems, setFeeItems] = useState<FeeItem[]>([]);
  const [receipt, setReceipt] = useState<FeePaymentDetail | null>(null);
  const [form, setForm] = useState({ student_id: "", fee_item_id: "", amount_ghs: "", method: "cash", reference: "", notes: "" });

  useEffect(() => {
    api.listStudents().then(setStudents).catch(console.error);
    api.listFeeItems(academicYear || undefined, term).then((items) => {
      setFeeItems(items);
      if (items.length) setForm((f) => ({ ...f, fee_item_id: items[0].id, amount_ghs: String(items[0].amount_ghs) }));
    }).catch(console.error);
  }, [academicYear, term]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payment = await api.recordFeePayment({
      student_id: form.student_id,
      fee_item_id: form.fee_item_id,
      amount_ghs: parseFloat(form.amount_ghs),
      method: form.method,
      reference: form.reference || undefined,
      notes: form.notes || undefined,
    });
    const student = students.find((s) => s.id === form.student_id);
    const fee = feeItems.find((f) => f.id === form.fee_item_id);
    setReceipt({
      payment,
      student_name: student ? `${student.first_name} ${student.last_name}` : "",
      admission_number: student?.admission_number || "",
      fee_name: fee?.name || "",
    });
  };

  if (readOnly) return <div className="alert error">Subscription expired — cannot record payments.</div>;

  return (
    <>
      <div className="card">
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field"><label>Student</label>
              <select required value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
                <option value="">Select student</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.admission_number} — {s.first_name} {s.last_name}</option>)}
              </select>
            </div>
            <div className="field"><label>Fee</label>
              <select required value={form.fee_item_id} onChange={(e) => {
                const item = feeItems.find((f) => f.id === e.target.value);
                setForm({ ...form, fee_item_id: e.target.value, amount_ghs: item ? String(item.amount_ghs) : form.amount_ghs });
              }}>
                {feeItems.map((f) => <option key={f.id} value={f.id}>{f.name} ({formatMoney(f.amount_ghs)})</option>)}
              </select>
            </div>
            <div className="field"><label>Amount (GHS)</label><input required type="number" step="0.01" min="0" value={form.amount_ghs} onChange={(e) => setForm({ ...form, amount_ghs: e.target.value })} /></div>
            <div className="field"><label>Method</label>
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                <option value="cash">Cash</option>
                <option value="mtn_momo">MTN MoMo</option>
                <option value="vodafone_cash">Vodafone Cash</option>
                <option value="airteltigo_money">AirtelTigo Money</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <div className="field"><label>Reference</label><input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="MoMo ref" /></div>
          </div>
          <div className="actions"><button type="submit" className="btn">Record & print receipt</button></div>
        </form>
      </div>
      {receipt && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Receipt {receipt.payment.receipt_number}</h3>
          <p><strong>Student:</strong> {receipt.student_name} ({receipt.admission_number})</p>
          <p><strong>Fee:</strong> {receipt.fee_name}</p>
          <p><strong>Amount:</strong> {formatMoney(receipt.payment.amount_ghs)}</p>
          <p><strong>Method:</strong> {methodLabel(receipt.payment.method)}</p>
          <p><strong>Date:</strong> {formatDate(receipt.payment.paid_at)}</p>
          <div className="actions">
            <button className="btn btn-secondary" onClick={() => window.print()}>Print</button>
            <button className="btn btn-secondary" onClick={() => setReceipt(null)}>Done</button>
          </div>
        </div>
      )}
    </>
  );
}

function PaymentHistoryTab() {
  const [payments, setPayments] = useState<FeePaymentDetail[]>([]);

  useEffect(() => {
    api.listFeePayments().then(setPayments).catch(console.error);
  }, []);

  return (
    <SectionCard title="Receipts" lede="Every collected fee payment and how it was paid.">
      <PagedTable
        headers={["Receipt", "Date", "Student", "Fee", "Amount", "Method"]}
        rows={payments.map((p) => [
          p.payment.receipt_number,
          formatDate(p.payment.paid_at),
          p.student_name,
          p.fee_name,
          formatMoney(p.payment.amount_ghs),
          methodLabel(p.payment.method),
        ])}
        empty={<EmptyState title="No payments recorded yet" body="The first receipt will appear after your first collection." />}
      />
    </SectionCard>
  );
}

function DefaultersTab({ academicYear, term }: { academicYear: string; term: string }) {
  const [balances, setBalances] = useState<StudentFeeBalance[]>([]);
  const [drafts, setDrafts] = useState<SmsDraft[]>([]);
  const [smsMessage, setSmsMessage] = useState("");

  useEffect(() => {
    if (academicYear) api.feeBalances(academicYear, term).then(setBalances).catch(console.error);
  }, [academicYear, term]);

  const defaulters = balances.filter((b) => b.balance > 0);

  const loadDrafts = async () => {
    setSmsMessage("");
    try {
      setDrafts(await api.feeReminderDrafts(academicYear, term));
    } catch (err) {
      setSmsMessage(String(err));
    }
  };

  const sendAll = async () => {
    setSmsMessage("");
    try {
      const result = await api.sendFeeReminders(academicYear, term, drafts.map((d) => d.student_id));
      setSmsMessage(`Sent ${result.sent}. Failed ${result.failed}. Skipped ${result.skipped}. ${result.errors.slice(0, 3).join(" ")}`);
    } catch (err) {
      setSmsMessage(String(err));
    }
  };

  return (
    <>
      <div className="actions" style={{ marginBottom: "1rem" }}>
        <button className="btn" onClick={loadDrafts}>Prepare SMS / WhatsApp reminders</button>
        {drafts.length > 0 && <button className="btn btn-secondary" onClick={sendAll}>Send SMS to all with numbers</button>}
      </div>
      {smsMessage && <div className={`alert ${smsMessage.startsWith("Sent") ? "success" : "error"}`}>{smsMessage}</div>}
      {drafts.length > 0 && (
        <SectionCard title="Reminder drafts" lede="Review the exact messages before you send SMS or open WhatsApp.">
          <PagedTable
            headers={["Student", "Phone", "Message", "Action"]}
            rows={drafts.map((d) => [
              d.student_name,
              d.phone || "—",
              <span style={{ fontSize: "0.88rem" }}>{d.message}</span>,
              d.whatsapp_url ? <a className="btn btn-secondary" style={{ textDecoration: "none" }} href={d.whatsapp_url} target="_blank" rel="noreferrer">WhatsApp</a> : "—",
            ])}
            empty={<EmptyState title="No reminder drafts" body="Prepare reminders to preview your SMS and WhatsApp message list." />}
          />
        </SectionCard>
      )}
      <SectionCard title="Outstanding balances" lede="Students who still owe money for the selected term.">
        <PagedTable
          headers={["Adm. No.", "Student", "Class", "Due", "Paid", "Balance"]}
          rows={defaulters.map((b) => [
            b.admission_number,
            b.student_name,
            b.class_level,
            formatMoney(b.total_due),
            formatMoney(b.total_paid),
            <strong>{formatMoney(b.balance)}</strong>,
          ])}
          empty={<EmptyState title="No defaulters" body="Either everyone has paid or no fee items are set up yet." />}
        />
      </SectionCard>
    </>
  );
}

function SettingsPage({
  license,
  user,
  onRenewed,
  onShowHowTo,
}: {
  license: LicenseStatus;
  user: AppUser;
  onRenewed: () => void;
  onShowHowTo: () => void;
}) {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [pinForm, setPinForm] = useState({ old_pin: "", new_pin: "" });
  const [pinMsg, setPinMsg] = useState("");
  const [resetForm, setResetForm] = useState({ user_id: "", new_pin: "" });
  const [users, setUsers] = useState<AppUser[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [userForm, setUserForm] = useState({ username: "", pin: "", display_name: "", role: "teacher", class_level: "" });
  const [userMsg, setUserMsg] = useState("");
  const [backupMsg, setBackupMsg] = useState("");
  const [restorePath, setRestorePath] = useState("");
  const [backups, setBackups] = useState<string[]>([]);
  const [licenseCode, setLicenseCode] = useState("");
  const [licenseCopied, setLicenseCopied] = useState(false);
  const [secondMsg, setSecondMsg] = useState("");
  const [schoolLogo, setSchoolLogo] = useState("");
  const [logoMsg, setLogoMsg] = useState("");
  const [syncForm, setSyncForm] = useState({ enabled: false, url: "", token: "" });
  const [syncMsg, setSyncMsg] = useState("");
  const [syncMeta, setSyncMeta] = useState<{ last_synced_at?: string; last_error?: string; last_summary?: string }>({});
  const [syncBusy, setSyncBusy] = useState(false);

  const loadUsers = () => api.listUsers().then(setUsers).catch(console.error);
  const loadBackups = () => api.listBackups().then(setBackups).catch(() => undefined);
  const loadSync = () =>
    api.getSyncSettings().then((s) => {
      setSyncForm({ enabled: s.enabled, url: s.url || "", token: s.token || "" });
      setSyncMeta({
        last_synced_at: s.last_synced_at || undefined,
        last_error: s.last_error || undefined,
        last_summary: s.last_summary || undefined,
      });
    }).catch(console.error);

  useEffect(() => {
    if (user.role === "headteacher") {
      loadUsers();
      loadBackups();
      api.getLicenseCode().then(setLicenseCode).catch(console.error);
      api.getUserRoles().then(setRoles).catch(console.error);
      api.getClassLevels().then(setClassLevels).catch(console.error);
      api.getSchoolLogo().then((logo) => setSchoolLogo(logo || "")).catch(console.error);
      loadSync();
    }
  }, [user.role]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.activateLicense(code);
      setMessage("Subscription updated.");
      setCode("");
      onRenewed();
    } catch (err) {
      setMessage(friendlyError(err));
    }
  };

  const changePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg("");
    try {
      await api.changePin(pinForm.old_pin, pinForm.new_pin);
      setPinMsg("PIN updated.");
      setPinForm({ old_pin: "", new_pin: "" });
    } catch (err) {
      setPinMsg(friendlyError(err));
    }
  };

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg("");
    try {
      await api.addUser({
        ...userForm,
        class_level: userForm.role === "teacher" ? userForm.class_level : undefined,
      });
      setUserForm({ username: "", pin: "", display_name: "", role: "teacher", class_level: "" });
      setUserMsg("User added.");
      loadUsers();
    } catch (err) {
      setUserMsg(friendlyError(err));
    }
  };

  const removeUser = async (id: string) => {
    setUserMsg("");
    try {
      await api.deleteUser(id);
      setUserMsg("User removed.");
      loadUsers();
    } catch (err) {
      setUserMsg(friendlyError(err));
    }
  };

  const resetUserPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg("");
    try {
      await api.resetUserPin(resetForm.user_id, resetForm.new_pin);
      const target = users.find((u) => u.id === resetForm.user_id);
      setUserMsg(`Temporary PIN reset for ${target?.display_name || "user"}.`);
      setResetForm({ user_id: "", new_pin: "" });
    } catch (err) {
      setUserMsg(friendlyError(err));
    }
  };

  const backup = async () => {
    setBackupMsg("");
    try {
      const path = await api.createBackup();
      setBackupMsg(`Saved to ${path}`);
      loadBackups();
    } catch (err) {
      setBackupMsg(friendlyError(err));
    }
  };

  const restore = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupMsg("");
    try {
      await api.restoreBackup(restorePath);
      setBackupMsg("Backup restored. Figures on screen may refresh after you change page.");
      loadBackups();
    } catch (err) {
      setBackupMsg(friendlyError(err));
    }
  };

  const onLogoFile = async (file: File | null) => {
    setLogoMsg("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoMsg("Choose a PNG or JPEG image.");
      return;
    }
    if (file.size > 220_000) {
      setLogoMsg("Logo is too large. Use a file under about 200 KB.");
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read the image."));
        reader.readAsDataURL(file);
      });
      await api.saveSchoolLogo(dataUrl);
      setSchoolLogo(dataUrl);
      setLogoMsg("School logo saved. It will appear on report cards and GES printouts.");
    } catch (err) {
      setLogoMsg(friendlyError(err));
    }
  };

  const clearLogo = async () => {
    setLogoMsg("");
    try {
      await api.saveSchoolLogo("");
      setSchoolLogo("");
      setLogoMsg("School logo removed.");
    } catch (err) {
      setLogoMsg(friendlyError(err));
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Control room"
        title="Settings"
        lede="School identity, renewal, second-computer setup, online sync, backups, users, and reminders."
        actions={<button type="button" className="btn btn-secondary" onClick={onShowHowTo}>How to use</button>}
      />
      <SectionCard title="Subscription" lede="This school license and the current academic year.">
        <p><strong>School:</strong> {license.school_name}</p>
        <p><strong>Plan:</strong> {planLabel(license.plan)} ({license.academic_year})</p>
        <p><strong>Expires:</strong> {new Date(license.expires_at).toLocaleDateString("en-GH")}</p>
        <p>This subscription works on two school computers. Paste the same code on the second laptop and it will show this license.</p>
      </SectionCard>
      {user.role === "headteacher" && (
        <SectionCard title="School logo" lede="Upload your crest or logo. It prints on terminal report cards and GES documents.">
          {logoMsg && <div className={`alert ${logoMsg.includes("saved") || logoMsg.includes("removed") ? "success" : "error"}`}>{logoMsg}</div>}
          {schoolLogo ? (
            <img className="print-logo" src={schoolLogo} alt="School logo" style={{ marginLeft: 0 }} />
          ) : (
            <p className="muted">No logo yet.</p>
          )}
          <div className="field" style={{ marginTop: "0.8rem" }}>
            <label>Logo image (PNG or JPEG)</label>
            <input
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => onLogoFile(e.target.files?.[0] || null)}
            />
          </div>
          <div className="actions">
            {schoolLogo && <button type="button" className="btn btn-secondary" onClick={clearLogo}>Remove logo</button>}
          </div>
        </SectionCard>
      )}
      {user.role === "headteacher" && (
        <SectionCard title="Second computer" lede="Move the same license to another school laptop.">
          <p className="muted">
            Copy the code or save a license file to USB. On the other laptop, install Limitless Management and paste the code (or open the .lm1 file). Both apps will see the same school license.
          </p>
          {secondMsg && <div className={`alert ${secondMsg.includes("Copied") || secondMsg.startsWith("Saved") ? "success" : "error"}`}>{secondMsg}</div>}
          {licenseCode && <div className="license-box">{licenseCode}</div>}
          <div className="actions">
            <button className="btn" onClick={async () => {
              try {
                await navigator.clipboard.writeText(licenseCode);
                setLicenseCopied(true);
                setSecondMsg("Copied. Send this to the second laptop.");
              } catch (err) {
                setSecondMsg(friendlyError(err));
              }
            }}>{licenseCopied ? "Copied" : "Copy license code"}</button>
            <button className="btn btn-secondary" onClick={async () => {
              setSecondMsg("");
              try {
                const path = await api.exportLicenseFile();
                setSecondMsg(`Saved ${path}. Copy that file to USB for the second laptop.`);
              } catch (err) {
                setSecondMsg(friendlyError(err));
              }
            }}>Save license file</button>
          </div>
          <p className="muted" style={{ fontSize: "0.9rem" }}>
            License is shared. Student and fee records stay on each laptop unless you turn on Online sync below, or restore a backup onto the second computer.
          </p>
        </SectionCard>
      )}
      {user.role === "headteacher" && (
        <SectionCard
          title="Online sync"
          lede="Optional. Keep this off if you only use one computer. When on, both licensed laptops can share students and fees over the internet."
        >
          {syncMsg && (
            <div className={`alert ${syncMsg.startsWith("Saved") || syncMsg.startsWith("Connected") || syncMsg.startsWith("Synced") ? "success" : "error"}`}>
              {syncMsg}
            </div>
          )}
          <p className="muted">
            Ask Limitless for a Sync URL and Token for this school. Paste them here, turn sync on, then tap Sync now on each laptop when online.
          </p>
          <div className="field" style={{ marginTop: "0.8rem" }}>
            <label>
              <input
                type="checkbox"
                checked={syncForm.enabled}
                onChange={(e) => setSyncForm({ ...syncForm, enabled: e.target.checked })}
              />{" "}
              Enable online sync for this school
            </label>
          </div>
          <div className="form-grid">
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Sync URL</label>
              <input
                value={syncForm.url}
                onChange={(e) => setSyncForm({ ...syncForm, url: e.target.value })}
                placeholder="libsql://your-school-xxx.turso.io"
                autoComplete="off"
              />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Sync token</label>
              <input
                type="password"
                value={syncForm.token}
                onChange={(e) => setSyncForm({ ...syncForm, token: e.target.value })}
                placeholder="Token from Limitless"
                autoComplete="off"
              />
            </div>
          </div>
          {syncMeta.last_summary && (
            <p className="muted" style={{ fontSize: "0.9rem" }}>Last: {syncMeta.last_summary}</p>
          )}
          {syncMeta.last_synced_at && (
            <p className="muted" style={{ fontSize: "0.9rem" }}>
              Synced {new Date(syncMeta.last_synced_at).toLocaleString("en-GH")}
            </p>
          )}
          {syncMeta.last_error && (
            <p className="muted" style={{ color: "var(--danger, #b00020)", fontSize: "0.9rem" }}>
              {syncMeta.last_error}
            </p>
          )}
          <div className="actions">
            <button
              type="button"
              className="btn"
              disabled={syncBusy}
              onClick={async () => {
                setSyncMsg("");
                setSyncBusy(true);
                try {
                  const saved = await api.saveSyncSettings(syncForm.enabled, syncForm.url, syncForm.token);
                  setSyncForm({ enabled: saved.enabled, url: saved.url, token: saved.token });
                  setSyncMsg("Saved. Online sync settings are stored on this computer.");
                  loadSync();
                } catch (err) {
                  setSyncMsg(friendlyError(err));
                } finally {
                  setSyncBusy(false);
                }
              }}
            >
              Save sync settings
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={syncBusy}
              onClick={async () => {
                setSyncMsg("");
                setSyncBusy(true);
                try {
                  await api.saveSyncSettings(syncForm.enabled, syncForm.url, syncForm.token);
                  const msg = await api.testSyncConnection();
                  setSyncMsg(msg);
                } catch (err) {
                  setSyncMsg(friendlyError(err));
                } finally {
                  setSyncBusy(false);
                }
              }}
            >
              Test connection
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={syncBusy || !syncForm.enabled}
              onClick={async () => {
                setSyncMsg("");
                setSyncBusy(true);
                try {
                  await api.saveSyncSettings(true, syncForm.url, syncForm.token);
                  const result = await api.runOnlineSync();
                  setSyncMsg(
                    `Synced. Students ↑${result.students_pushed} ↓${result.students_pulled} · Fees ↑${result.fee_items_pushed} ↓${result.fee_items_pulled} · Receipts ↑${result.fee_payments_pushed} ↓${result.fee_payments_pulled}`,
                  );
                  loadSync();
                } catch (err) {
                  setSyncMsg(friendlyError(err));
                  loadSync();
                } finally {
                  setSyncBusy(false);
                }
              }}
            >
              {syncBusy ? "Working…" : "Sync now"}
            </button>
          </div>
        </SectionCard>
      )}
      {user.role === "headteacher" && (
        <SectionCard title="Backups" lede="Keep a copy in Documents -> Limitless Management -> Backups before promotions or term-end.">
          {backupMsg && <div className={`alert ${backupMsg.startsWith("Saved") || backupMsg.startsWith("Backup") ? "success" : "error"}`}>{backupMsg}</div>}
          <div className="actions"><button className="btn" onClick={backup}>Create backup</button></div>
          {backups.length > 0 && (
            <p className="muted" style={{ fontSize: "0.9rem" }}>Latest: {backups[0]}</p>
          )}
          <form onSubmit={restore} style={{ marginTop: "1rem" }}>
            <div className="field"><label>Restore from file path</label><input value={restorePath} onChange={(e) => setRestorePath(e.target.value)} placeholder="Paste a .db backup path" /></div>
            <div className="actions"><button type="submit" className="btn btn-secondary">Restore</button></div>
          </form>
        </SectionCard>
      )}
      <SectionCard title="Change PIN" lede="Update the PIN for this account on this computer.">
        {pinMsg && <div className={`alert ${pinMsg.includes("updated") ? "success" : "error"}`}>{pinMsg}</div>}
        <form onSubmit={changePin}>
          <div className="form-grid">
            <div className="field"><label>Current PIN</label><input required type="password" value={pinForm.old_pin} onChange={(e) => setPinForm({ ...pinForm, old_pin: e.target.value })} /></div>
            <div className="field"><label>New PIN</label><input required type="password" minLength={6} value={pinForm.new_pin} onChange={(e) => setPinForm({ ...pinForm, new_pin: e.target.value })} /></div>
          </div>
          <div className="actions"><button type="submit" className="btn">Update PIN</button></div>
        </form>
      </SectionCard>
      <SectionCard title="Enter new code (renewal)" lede="Paste the fresh subscription code sent after payment.">
        {message && <div className={`alert ${message.includes("updated") ? "success" : "error"}`}>{message}</div>}
        <form onSubmit={submit}>
          <textarea value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste new subscription code" />
          <div className="actions"><button type="submit" className="btn">Update subscription</button></div>
        </form>
      </SectionCard>
      {user.role === "headteacher" && (
        <SectionCard title="Users" lede="Headteacher, teacher, and accountant access on this computer.">
          {userMsg && <div className={`alert ${userMsg.includes("added") || userMsg.includes("removed") || userMsg.includes("reset") ? "success" : "error"}`}>{userMsg}</div>}
          <form onSubmit={addUser}>
            <div className="form-grid">
              <div className="field"><label>Name</label><input required value={userForm.display_name} onChange={(e) => setUserForm({ ...userForm, display_name: e.target.value })} /></div>
              <div className="field"><label>Username</label><input required value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} /></div>
              <div className="field"><label>PIN</label><input required type="password" minLength={6} value={userForm.pin} onChange={(e) => setUserForm({ ...userForm, pin: e.target.value })} /></div>
              <div className="field">
                <label>Role</label>
                <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                  {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                </select>
              </div>
              {userForm.role === "teacher" && (
                <div className="field">
                  <label>Class</label>
                  <select value={userForm.class_level} onChange={(e) => setUserForm({ ...userForm, class_level: e.target.value })}>
                    <option value="">Select class</option>
                    {classLevels.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="actions"><button type="submit" className="btn">Add user</button></div>
          </form>
          <form onSubmit={resetUserPin} style={{ marginTop: "1rem" }}>
            <div className="form-grid">
              <div className="field">
                <label>Reset PIN for</label>
                <select required value={resetForm.user_id} onChange={(e) => setResetForm({ ...resetForm, user_id: e.target.value })}>
                  <option value="">Select user</option>
                  {users.filter((u) => u.id !== user.id).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.display_name} ({u.username})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Temporary PIN</label>
                <input required type="password" minLength={6} value={resetForm.new_pin} onChange={(e) => setResetForm({ ...resetForm, new_pin: e.target.value })} />
              </div>
            </div>
            <div className="actions"><button type="submit" className="btn btn-secondary">Reset selected PIN</button></div>
          </form>
          <div style={{ marginTop: "1rem" }}>
            <PagedTable
              headers={["Name", "Username", "Role", "Class", "Action"]}
              rows={users.map((u) => [
                u.display_name,
                u.username,
                roleLabel(u.role),
                u.class_level || "—",
                u.id !== user.id ? <button className="btn btn-secondary" onClick={() => removeUser(u.id)}>Remove</button> : "Current user",
              ])}
              empty={<EmptyState title="No extra users yet" body="Add a teacher or accountant when the office is ready." />}
            />
          </div>
        </SectionCard>
      )}
    </>
  );
}
