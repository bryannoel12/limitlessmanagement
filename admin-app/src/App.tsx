import { useEffect, useState } from "react";
import { api, DashboardStats, formatDate, formatMoney, IssuedLicense, methodLabel, PaymentRecord, planLabel, SchoolRecord } from "./api";

type Page = "dashboard" | "schools" | "payment" | "payments" | "licenses";

export default function App() {
  const [page, setPage] = useState<Page>("dashboard");

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <h1>Limitless Admin</h1>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#93c5fd" }}>Manual payments & licenses</p>
        </div>
        <nav>
          <button className={page === "dashboard" ? "active" : ""} onClick={() => setPage("dashboard")}>Dashboard</button>
          <button className={page === "schools" ? "active" : ""} onClick={() => setPage("schools")}>Schools</button>
          <button className={page === "payment" ? "active" : ""} onClick={() => setPage("payment")}>Record Payment</button>
          <button className={page === "payments" ? "active" : ""} onClick={() => setPage("payments")}>Payment History</button>
          <button className={page === "licenses" ? "active" : ""} onClick={() => setPage("licenses")}>Licenses</button>
        </nav>
      </aside>
      <main className="main">
        {page === "dashboard" && <DashboardPage />}
        {page === "schools" && <SchoolsPage />}
        {page === "payment" && <PaymentPage />}
        {page === "payments" && <PaymentsPage />}
        {page === "licenses" && <LicensesPage />}
      </main>
    </div>
  );
}

function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [publicKey, setPublicKey] = useState("");

  useEffect(() => {
    api.getDashboard().then(setStats).catch(console.error);
    api.exportPublicKey().then(setPublicKey).catch(console.error);
  }, []);

  return (
    <>
      <h2 className="page-title">Dashboard</h2>
      <div className="stats-grid">
        <div className="stat-card"><div className="label">Schools</div><div className="value">{stats?.total_schools ?? "—"}</div></div>
        <div className="stat-card"><div className="label">Payments</div><div className="value">{stats?.total_payments ?? "—"}</div></div>
        <div className="stat-card"><div className="label">Revenue</div><div className="value">{stats ? formatMoney(stats.total_revenue) : "—"}</div></div>
        <div className="stat-card"><div className="label">Active licenses</div><div className="value">{stats?.active_licenses ?? "—"}</div></div>
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Setup note</h3>
        <p>Copy the public key below to <code>school-app/src-tauri/public.key</code> (base64-decoded 32 bytes) after first run, then rebuild the school app so licenses validate offline.</p>
        {publicKey && (
          <div className="license-box">{publicKey}</div>
        )}
      </div>
    </>
  );
}

function SchoolsPage() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [form, setForm] = useState({ name: "", contact_name: "", phone: "", email: "", location: "" });
  const [message, setMessage] = useState("");

  const load = () => api.listSchools().then(setSchools).catch(console.error);
  useEffect(() => { load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createSchool({
        name: form.name,
        contact_name: form.contact_name,
        phone: form.phone,
        email: form.email || undefined,
        location: form.location || undefined,
      });
      setForm({ name: "", contact_name: "", phone: "", email: "", location: "" });
      setMessage("School added.");
      load();
    } catch (err) {
      setMessage(String(err));
    }
  };

  return (
    <>
      <h2 className="page-title">Schools</h2>
      {message && <div className="alert success">{message}</div>}
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Add school</h3>
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field"><label>School name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="field"><label>Contact person</label><input required value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="field"><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="field"><label>Location</label><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
          </div>
          <div className="actions"><button type="submit" className="btn">Save school</button></div>
        </form>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>School</th><th>Contact</th><th>Phone</th><th>Location</th></tr></thead>
          <tbody>
            {schools.map((s) => (
              <tr key={s.id}><td>{s.name}</td><td>{s.contact_name}</td><td>{s.phone}</td><td>{s.location || "—"}</td></tr>
            ))}
          </tbody>
        </table>
        {schools.length === 0 && <div className="empty">No schools yet.</div>}
      </div>
    </>
  );
}

function PaymentPage() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [academicYear, setAcademicYear] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [form, setForm] = useState({
    school_id: "",
    plan: "term1",
    amount_ghs: "",
    method: "mtn_momo",
    reference: "",
    notes: "",
  });

  useEffect(() => {
    api.listSchools().then(setSchools).catch(console.error);
    api.getDefaultAcademicYear().then(setAcademicYear).catch(console.error);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await api.recordPayment({
      school_id: form.school_id,
      plan: form.plan,
      academic_year: academicYear,
      amount_ghs: parseFloat(form.amount_ghs),
      method: form.method,
      reference: form.reference || undefined,
      notes: form.notes || undefined,
    });
    setGeneratedCode(result.license.license_code);
  };

  return (
    <>
      <h2 className="page-title">Record manual payment</h2>
      <div className="card">
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field">
              <label>School</label>
              <select required value={form.school_id} onChange={(e) => setForm({ ...form, school_id: e.target.value })}>
                <option value="">Select school</option>
                {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Plan</label>
              <select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
                <option value="term1">Term 1</option>
                <option value="term2">Term 2</option>
                <option value="term3">Term 3</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="field">
              <label>Academic year</label>
              <input required value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2025/2026" />
            </div>
            <div className="field">
              <label>Amount (GHS)</label>
              <input required type="number" step="0.01" min="0" value={form.amount_ghs} onChange={(e) => setForm({ ...form, amount_ghs: e.target.value })} />
            </div>
            <div className="field">
              <label>Payment method</label>
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                <option value="mtn_momo">MTN MoMo</option>
                <option value="vodafone_cash">Vodafone Cash</option>
                <option value="airteltigo_money">AirtelTigo Money</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="field">
              <label>MoMo / reference</label>
              <input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Notes</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          <div className="actions"><button type="submit" className="btn">Generate subscription code</button></div>
        </form>
      </div>
      {generatedCode && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Send this code to the school (WhatsApp)</h3>
          <div className="license-box">{generatedCode}</div>
          <div className="actions">
            <button className="btn btn-secondary" onClick={() => navigator.clipboard.writeText(generatedCode)}>Copy code</button>
          </div>
        </div>
      )}
    </>
  );
}

function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [schools, setSchools] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([api.listPayments(), api.listSchools()]).then(([p, s]) => {
      setPayments(p);
      setSchools(Object.fromEntries(s.map((x) => [x.id, x.name])));
    }).catch(console.error);
  }, []);

  return (
    <>
      <h2 className="page-title">Payment history</h2>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Date</th><th>School</th><th>Plan</th><th>Year</th><th>Amount</th><th>Method</th></tr></thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{formatDate(p.paid_at)}</td>
                <td>{schools[p.school_id] || p.school_id}</td>
                <td>{planLabel(p.plan)}</td>
                <td>{p.academic_year}</td>
                <td>{formatMoney(p.amount_ghs)}</td>
                <td>{methodLabel(p.method)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {payments.length === 0 && <div className="empty">No payments recorded yet.</div>}
      </div>
    </>
  );
}

function LicensesPage() {
  const [licenses, setLicenses] = useState<IssuedLicense[]>([]);

  useEffect(() => {
    api.listLicenses().then(setLicenses).catch(console.error);
  }, []);

  const isActive = (expires: string) => new Date(expires) >= new Date();

  return (
    <>
      <h2 className="page-title">Issued licenses</h2>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>School</th><th>Plan</th><th>Year</th><th>Expires</th><th>Status</th></tr></thead>
          <tbody>
            {licenses.map((l) => (
              <tr key={l.id}>
                <td>{l.school_name}</td>
                <td>{planLabel(l.plan)}</td>
                <td>{l.academic_year}</td>
                <td>{formatDate(l.expires_at)}</td>
                <td><span className={`badge ${isActive(l.expires_at) ? "active" : "expired"}`}>{isActive(l.expires_at) ? "Active" : "Expired"}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {licenses.length === 0 && <div className="empty">No licenses issued yet.</div>}
      </div>
    </>
  );
}
