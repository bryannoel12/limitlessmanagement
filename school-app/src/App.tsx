import { useEffect, useState } from "react";
import { AcademicsPage } from "./Academics";
import {
  api,
  FeeItem,
  FeePaymentDetail,
  formatDate,
  formatMoney,
  LicenseStatus,
  methodLabel,
  planLabel,
  Student,
  StudentFeeBalance,
  termLabel,
} from "./api";

type Page = "dashboard" | "students" | "fees" | "academics" | "settings";
type FeeTab = "setup" | "collect" | "history" | "defaulters";

export default function App() {
  const [license, setLicense] = useState<LicenseStatus | null | undefined>(undefined);
  const [page, setPage] = useState<Page>("dashboard");

  const refreshLicense = () => api.getLicenseStatus().then(setLicense).catch(console.error);

  useEffect(() => {
    refreshLicense();
  }, []);

  if (license === undefined) {
    return <div className="empty">Loading...</div>;
  }

  if (!license || !license.valid) {
    return <ActivatePage onActivated={refreshLicense} expired={!!license && !license.valid} />;
  }

  const bannerClass = license.days_remaining <= 14 ? "warn" : "";

  return (
    <>
      <div className={`license-banner ${bannerClass}`}>
        {license.message} · {license.days_remaining} days remaining
      </div>
      <div className="app-shell">
        <aside className="sidebar">
          <div>
            <h1>Limitless Management</h1>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#93c5fd" }}>{license.school_name}</p>
          </div>
          <nav>
            <button className={page === "dashboard" ? "active" : ""} onClick={() => setPage("dashboard")}>Dashboard</button>
            <button className={page === "students" ? "active" : ""} onClick={() => setPage("students")}>Students</button>
            <button className={page === "fees" ? "active" : ""} onClick={() => setPage("fees")}>Fees</button>
            <button className={page === "academics" ? "active" : ""} onClick={() => setPage("academics")}>Academics</button>
            <button className={page === "settings" ? "active" : ""} onClick={() => setPage("settings")}>Subscription</button>
          </nav>
        </aside>
        <main className="main">
          {page === "dashboard" && <DashboardPage license={license} />}
          {page === "students" && <StudentsPage readOnly={license.read_only} />}
          {page === "fees" && <FeesPage readOnly={license.read_only} />}
          {page === "academics" && <AcademicsPage readOnly={license.read_only} />}
          {page === "settings" && <SettingsPage license={license} onRenewed={refreshLicense} />}
        </main>
      </div>
    </>
  );
}

function ActivatePage({ onActivated, expired }: { onActivated: () => void; expired: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.activateLicense(code);
      onActivated();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className="activate-screen">
      <h2>{expired ? "Subscription expired" : "Activate Limitless Management"}</h2>
      <p>
        {expired
          ? "Enter a new subscription code from Limitless Management to continue."
          : "Paste the subscription code sent to your school after payment."}
      </p>
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={submit}>
        <textarea required placeholder="LM1...." value={code} onChange={(e) => setCode(e.target.value)} />
        <div className="actions">
          <button type="submit" className="btn">Activate</button>
        </div>
      </form>
    </div>
  );
}

function DashboardPage({ license }: { license: LicenseStatus }) {
  const [studentCount, setStudentCount] = useState(0);
  const [collected, setCollected] = useState(0);

  useEffect(() => {
    api.listStudents().then((s) => setStudentCount(s.length)).catch(console.error);
    api.listFeePayments().then((p) => {
      setCollected(p.reduce((sum, x) => sum + x.payment.amount_ghs, 0));
    }).catch(console.error);
  }, []);

  return (
    <>
      <h2 className="page-title">Dashboard</h2>
      <div className="stats-grid">
        <div className="stat-card"><div className="label">Students</div><div className="value">{studentCount}</div></div>
        <div className="stat-card"><div className="label">Fees collected</div><div className="value" style={{ fontSize: "1.2rem" }}>{formatMoney(collected)}</div></div>
        <div className="stat-card"><div className="label">Plan</div><div className="value" style={{ fontSize: "1.2rem" }}>{planLabel(license.plan)}</div></div>
        <div className="stat-card"><div className="label">Academic year</div><div className="value" style={{ fontSize: "1.2rem" }}>{license.academic_year}</div></div>
      </div>
    </>
  );
}

function StudentsPage({ readOnly }: { readOnly: boolean }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [classLevels, setClassLevels] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    admission_number: "", first_name: "", last_name: "", gender: "Male",
    date_of_birth: "", class_level: "Primary 1", guardian_name: "", guardian_phone: "",
  });

  const load = () => api.listStudents().then(setStudents).catch(console.error);

  useEffect(() => {
    load();
    api.getClassLevels().then((levels) => {
      setClassLevels(levels);
      if (levels.length) setForm((f) => ({ ...f, class_level: levels[0] }));
    }).catch(console.error);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.addStudent({
        admission_number: form.admission_number,
        first_name: form.first_name,
        last_name: form.last_name,
        gender: form.gender,
        date_of_birth: form.date_of_birth || undefined,
        class_level: form.class_level,
        guardian_name: form.guardian_name || undefined,
        guardian_phone: form.guardian_phone || undefined,
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <>
      <h2 className="page-title">Students</h2>
      {readOnly && <div className="alert error">Subscription expired — viewing only.</div>}
      {!readOnly && (
        <div className="actions" style={{ marginBottom: "1rem" }}>
          <button className="btn" onClick={() => setShowForm(!showForm)}>{showForm ? "Cancel" : "Add student"}</button>
        </div>
      )}
      {showForm && (
        <div className="card">
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field"><label>Admission no.</label><input required value={form.admission_number} onChange={(e) => setForm({ ...form, admission_number: e.target.value })} /></div>
              <div className="field"><label>First name</label><input required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
              <div className="field"><label>Last name</label><input required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
              <div className="field"><label>Gender</label><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option>Male</option><option>Female</option></select></div>
              <div className="field"><label>Date of birth</label><input type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} /></div>
              <div className="field"><label>Class</label><select value={form.class_level} onChange={(e) => setForm({ ...form, class_level: e.target.value })}>{classLevels.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div className="field"><label>Guardian name</label><input value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} /></div>
              <div className="field"><label>Guardian phone</label><input value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} /></div>
            </div>
            <div className="actions"><button type="submit" className="btn">Save student</button></div>
          </form>
        </div>
      )}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Adm. No.</th><th>Name</th><th>Class</th><th>Guardian phone</th></tr></thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}><td>{s.admission_number}</td><td>{s.first_name} {s.last_name}</td><td>{s.class_level}</td><td>{s.guardian_phone || "—"}</td></tr>
            ))}
          </tbody>
        </table>
        {students.length === 0 && <div className="empty">No students yet.</div>}
      </div>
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
      <h2 className="page-title">School fees</h2>
      <div className="actions" style={{ marginBottom: "1rem" }}>
        <button className={`btn ${tab === "collect" ? "" : "btn-secondary"}`} onClick={() => setTab("collect")}>Collect payment</button>
        <button className={`btn ${tab === "setup" ? "" : "btn-secondary"}`} onClick={() => setTab("setup")}>Fee setup</button>
        <button className={`btn ${tab === "history" ? "" : "btn-secondary"}`} onClick={() => setTab("history")}>Receipts</button>
        <button className={`btn ${tab === "defaulters" ? "" : "btn-secondary"}`} onClick={() => setTab("defaulters")}>Defaulters</button>
      </div>
      <div className="card" style={{ marginBottom: "1rem" }}>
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
      </div>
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

  const load = () => api.listFeeItems(academicYear || undefined, term).then(setItems).catch(console.error);

  useEffect(() => {
    load();
    api.getClassLevels().then(setClassLevels).catch(console.error);
  }, [academicYear, term]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.addFeeItem({
      name: form.name,
      amount_ghs: parseFloat(form.amount_ghs),
      academic_year: academicYear,
      term,
      class_level: form.class_level || undefined,
    });
    setForm({ name: "", amount_ghs: "", class_level: "" });
    load();
  };

  return (
    <>
      {!readOnly && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Add fee item</h3>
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
        </div>
      )}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Fee</th><th>Amount</th><th>Class</th><th>Term</th></tr></thead>
          <tbody>
            {items.map((f) => (
              <tr key={f.id}><td>{f.name}</td><td>{formatMoney(f.amount_ghs)}</td><td>{f.class_level || "All"}</td><td>{termLabel(f.term)}</td></tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <div className="empty">No fees set up for this term.</div>}
      </div>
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
    <div className="card table-wrap">
      <table>
        <thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Fee</th><th>Amount</th><th>Method</th></tr></thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p.payment.id}>
              <td>{p.payment.receipt_number}</td>
              <td>{formatDate(p.payment.paid_at)}</td>
              <td>{p.student_name}</td>
              <td>{p.fee_name}</td>
              <td>{formatMoney(p.payment.amount_ghs)}</td>
              <td>{methodLabel(p.payment.method)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {payments.length === 0 && <div className="empty">No payments recorded yet.</div>}
    </div>
  );
}

function DefaultersTab({ academicYear, term }: { academicYear: string; term: string }) {
  const [balances, setBalances] = useState<StudentFeeBalance[]>([]);

  useEffect(() => {
    if (academicYear) api.feeBalances(academicYear, term).then(setBalances).catch(console.error);
  }, [academicYear, term]);

  const defaulters = balances.filter((b) => b.balance > 0);

  return (
    <div className="card table-wrap">
      <table>
        <thead><tr><th>Adm. No.</th><th>Student</th><th>Class</th><th>Due</th><th>Paid</th><th>Balance</th></tr></thead>
        <tbody>
          {defaulters.map((b) => (
            <tr key={b.student_id}>
              <td>{b.admission_number}</td>
              <td>{b.student_name}</td>
              <td>{b.class_level}</td>
              <td>{formatMoney(b.total_due)}</td>
              <td>{formatMoney(b.total_paid)}</td>
              <td><strong>{formatMoney(b.balance)}</strong></td>
            </tr>
          ))}
        </tbody>
      </table>
      {defaulters.length === 0 && <div className="empty">No defaulters — or no fees set up yet.</div>}
    </div>
  );
}

function SettingsPage({ license, onRenewed }: { license: LicenseStatus; onRenewed: () => void }) {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.activateLicense(code);
      setMessage("Subscription updated.");
      setCode("");
      onRenewed();
    } catch (err) {
      setMessage(String(err));
    }
  };

  return (
    <>
      <h2 className="page-title">Subscription</h2>
      <div className="card">
        <p><strong>School:</strong> {license.school_name}</p>
        <p><strong>Plan:</strong> {planLabel(license.plan)} ({license.academic_year})</p>
        <p><strong>Expires:</strong> {new Date(license.expires_at).toLocaleDateString("en-GH")}</p>
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Enter new code (renewal)</h3>
        {message && <div className={`alert ${message.includes("updated") ? "success" : "error"}`}>{message}</div>}
        <form onSubmit={submit}>
          <textarea value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste new subscription code" />
          <div className="actions"><button type="submit" className="btn">Update subscription</button></div>
        </form>
      </div>
    </>
  );
}
