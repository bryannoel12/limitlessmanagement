import { useEffect, useMemo, useState } from "react";
import {
  api,
  DashboardStats,
  formatDate,
  formatMoney,
  friendlyError,
  IssuedLicense,
  methodLabel,
  PaymentRecord,
  planLabel,
  SchoolRecord,
} from "./api";
import SalesPage from "./SalesPage";
import { LIST_PRICES, schoolSubscriptionNote, suggestedAmount } from "./salesCopy";
import { advanceAdminLoginTheme, getAdminLoginTheme, timeGreeting } from "./loginThemes";
import {
  AdminShell,
  EmptyState,
  GatePage,
  MetricCard,
  MetricGrid,
  PageHero,
  PagedTable,
  SectionCard,
} from "./ui";
import { ADMIN_WELCOME_STEPS, hasSeenWelcomeTour, WelcomeTour } from "./WelcomeTour";

type Page = "dashboard" | "schools" | "payment" | "payments" | "licenses" | "sales" | "vault";

export default function App() {
  const [ready, setReady] = useState(false);
  const [needsPin, setNeedsPin] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [page, setPage] = useState<Page>("dashboard");
  const [showTour, setShowTour] = useState(false);
  const navItems = [
    { id: "dashboard" as const, label: "Overview", caption: "Revenue, activity and renewal posture" },
    { id: "schools" as const, label: "Schools", caption: "Your active campus book" },
    { id: "payment" as const, label: "Record payment", caption: "Take MoMo and issue codes" },
    { id: "payments" as const, label: "Payment history", caption: "Track every collection" },
    { id: "licenses" as const, label: "Licenses", caption: "Resend codes and notes" },
    { id: "sales" as const, label: "Sales canvas", caption: "Pricing, notes and pitch copy" },
    { id: "vault" as const, label: "Vault", caption: "PIN, backups and signing key" },
  ];

  useEffect(() => {
    api.hasAdminPin().then((exists) => {
      setNeedsPin(!exists);
      setReady(true);
    }).catch(console.error);
  }, []);

  useEffect(() => {
    if (unlocked && !hasSeenWelcomeTour("admin")) {
      setShowTour(true);
    }
  }, [unlocked]);

  if (!ready) {
    return <div className="empty">Opening Limitless Admin…</div>;
  }

  if (needsPin) {
    return <SetupPin onReady={() => { setNeedsPin(false); setUnlocked(true); }} />;
  }

  if (!unlocked) {
    return <UnlockPin onReady={() => setUnlocked(true)} />;
  }

  const lock = async () => {
    advanceAdminLoginTheme();
    await api.lockAdmin();
    setUnlocked(false);
    setPage("dashboard");
  };

  return (
    <>
      <AdminShell page={page} items={navItems} onNavigate={setPage} onLock={lock}>
        {page === "dashboard" && <DashboardPage />}
        {page === "schools" && <SchoolsPage />}
        {page === "payment" && <PaymentPage />}
        {page === "payments" && <PaymentsPage />}
        {page === "licenses" && <LicensesPage />}
        {page === "sales" && <SalesPage />}
        {page === "vault" && <VaultPage onShowHowTo={() => setShowTour(true)} />}
      </AdminShell>
      <WelcomeTour
        open={showTour}
        steps={ADMIN_WELCOME_STEPS}
        scope="admin"
        onClose={() => setShowTour(false)}
      />
    </>
  );
}

function Gate({ title, lede, children }: { title: string; lede: string; children: React.ReactNode }) {
  const theme = getAdminLoginTheme();
  return (
    <GatePage
      key={theme.id}
      title={title}
      lede={lede}
      heroTitle={timeGreeting()}
      heroCopy="Record payments, issue signed subscriptions, and keep every school license on this machine only."
      theme={theme}
    >
      {children}
    </GatePage>
  );
}

function SetupPin({ onReady }: { onReady: () => void }) {
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin !== pin2) {
      setError("PINs do not match.");
      return;
    }
    try {
      await api.setupAdminPin(pin);
      onReady();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <Gate title="Create your admin PIN" lede="This PIN unlocks payments and license signing on this computer. Use at least 6 characters and do not share it.">
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={submit}>
        <div className="field"><label>PIN</label><input required type="password" minLength={6} value={pin} onChange={(e) => setPin(e.target.value)} autoFocus /></div>
        <div className="field" style={{ marginTop: "0.8rem" }}><label>Confirm PIN</label><input required type="password" minLength={6} value={pin2} onChange={(e) => setPin2(e.target.value)} /></div>
        <div className="actions"><button type="submit" className="btn btn-gold">Protect this app</button></div>
      </form>
    </Gate>
  );
}

function UnlockPin({ onReady }: { onReady: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.unlockAdmin(pin);
      onReady();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <Gate title="Unlock" lede="Enter your PIN to issue codes and review revenue.">
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={submit} className="unlock-form">
        <div className="field field-pin">
          <label className="sr-only">PIN</label>
          <input
            required
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            autoFocus
            inputMode="numeric"
            autoComplete="current-password"
            placeholder="••••••"
            className="pin-input"
          />
        </div>
        <div className="actions">
          <button type="submit" className="btn btn-unlock">
            Unlock →
          </button>
        </div>
      </form>
    </Gate>
  );
}

function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);

  useEffect(() => {
    api.getDashboard().then(setStats).catch(console.error);
  }, []);

  return (
    <>
      <PageHero
        eyebrow="Portfolio"
        title="Overview"
        lede="Your operating desk for Ghana schools: revenue, renewals, activation flow, and the notes you send after every payment."
      />
      <MetricGrid>
        <MetricCard label="Schools" value={stats?.total_schools ?? "—"} detail="Campuses on your book" />
        <MetricCard label="Payments" value={stats?.total_payments ?? "—"} accent="blue" detail="Collections recorded so far" />
        <MetricCard label="Revenue" value={stats ? formatMoney(stats.total_revenue) : "—"} accent="green" detail="Manual MoMo, cash and bank" />
        <MetricCard label="Active licenses" value={stats?.active_licenses ?? "—"} detail="Schools currently covered" />
      </MetricGrid>
      <SectionCard
        title="How a sale closes"
        lede="Keep the workflow simple so the school can pay and activate on the same day."
      >
        <div className="form-grid">
          <div>
            <strong>1. Receive payment</strong>
            <p className="muted">MoMo, bank or cash from the headteacher or proprietor.</p>
          </div>
          <div>
            <strong>2. Record the school</strong>
            <p className="muted">Add the campus once, then save the payment with the right plan and year.</p>
          </div>
          <div>
            <strong>3. Send the note</strong>
            <p className="muted">Copy the school note with the code and instructions already written for WhatsApp.</p>
          </div>
          <div>
            <strong>4. School activates</strong>
            <p className="muted">They install the Windows app and paste the code on one or two school laptops.</p>
          </div>
        </div>
      </SectionCard>
    </>
  );
}

function SchoolsPage() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState({ name: "", contact_name: "", phone: "", email: "", location: "" });
  const [syncSchoolId, setSyncSchoolId] = useState("");
  const [syncForm, setSyncForm] = useState({ sync_url: "", sync_token: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = () => api.listSchools().then(setSchools).catch(console.error);
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter((s) => `${s.name} ${s.contact_name} ${s.phone} ${s.location || ""}`.toLowerCase().includes(q));
  }, [schools, query]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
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
      setError(friendlyError(err));
    }
  };

  const saveSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!syncSchoolId) {
      setError("Select a school first.");
      return;
    }
    try {
      await api.saveSchoolSync(
        syncSchoolId,
        syncForm.sync_url || undefined,
        syncForm.sync_token || undefined,
      );
      setMessage("Online sync credentials saved. They will appear in the WhatsApp note after payment.");
      load();
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Directory"
        title="Schools"
        lede="Every subscription starts with a clean school record, contact person, and phone number you can work from."
      />
      {message && <div className="alert success">{message}</div>}
      {error && <div className="alert error">{error}</div>}
      <SectionCard
        title="Add school"
        lede="Create the campus once. Payments and licenses will reuse this record."
      >
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field"><label>School name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="field"><label>Contact person</label><input required value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="field"><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="field"><label>Location</label><input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
          </div>
          <div className="actions"><button type="submit" className="btn btn-gold">Save school</button></div>
        </form>
      </SectionCard>
      <SectionCard
        title="Online sync credentials"
        lede="Optional. Create a Turso database for the school, paste the URL and token here, then include them in the activation WhatsApp note."
      >
        <form onSubmit={saveSync}>
          <div className="form-grid">
            <div className="field">
              <label>School</label>
              <select
                value={syncSchoolId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSyncSchoolId(id);
                  const school = schools.find((s) => s.id === id);
                  setSyncForm({
                    sync_url: school?.sync_url || "",
                    sync_token: school?.sync_token || "",
                  });
                }}
              >
                <option value="">Select school</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{s.sync_url ? " · sync ready" : ""}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Sync URL</label>
              <input
                value={syncForm.sync_url}
                onChange={(e) => setSyncForm({ ...syncForm, sync_url: e.target.value })}
                placeholder="libsql://school-name-org.turso.io"
              />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Sync token</label>
              <input
                value={syncForm.sync_token}
                onChange={(e) => setSyncForm({ ...syncForm, sync_token: e.target.value })}
                placeholder="Turso auth token"
              />
            </div>
          </div>
          <div className="actions"><button type="submit" className="btn">Save sync credentials</button></div>
        </form>
      </SectionCard>
      <div className="toolbar">
        <div className="field"><label>Search</label><input className="search-field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, phone, town" /></div>
      </div>
      <SectionCard title="School book" lede="Search, review, and keep every active campus tidy.">
        <PagedTable
          headers={["School", "Contact", "Phone", "Location", "Online sync"]}
          rows={filtered.map((s) => [
            s.name,
            s.contact_name,
            s.phone,
            s.location || "—",
            s.sync_url ? "Ready" : "Off",
          ])}
          empty={<EmptyState title="No schools yet" body="Add the first campus after they pay." />}
        />
      </SectionCard>
    </>
  );
}

function PaymentPage() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [academicYear, setAcademicYear] = useState("");
  const [issued, setIssued] = useState<{
    schoolName: string;
    contactName: string;
    plan: string;
    academicYear: string;
    amountGhs: number;
    expiresAt: string;
    licenseCode: string;
    syncUrl?: string;
    syncToken?: string;
  } | null>(null);
  const [copied, setCopied] = useState<"code" | "note" | "">("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    school_id: "",
    plan: "term1",
    amount_ghs: String(LIST_PRICES.term.standard),
    method: "mtn_momo",
    reference: "",
    notes: "",
  });

  useEffect(() => {
    api.listSchools().then(setSchools).catch(console.error);
    api.getDefaultAcademicYear().then(setAcademicYear).catch(console.error);
  }, []);

  const schoolNote = issued ? schoolSubscriptionNote(issued) : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const result = await api.recordPayment({
        school_id: form.school_id,
        plan: form.plan,
        academic_year: academicYear,
        amount_ghs: parseFloat(form.amount_ghs),
        method: form.method,
        reference: form.reference || undefined,
        notes: form.notes || undefined,
      });
      const school = schools.find((s) => s.id === form.school_id);
      setIssued({
        schoolName: school?.name || result.license.school_name,
        contactName: school?.contact_name || "",
        plan: form.plan,
        academicYear,
        amountGhs: parseFloat(form.amount_ghs),
        expiresAt: result.license.expires_at,
        licenseCode: result.license.license_code,
        syncUrl: school?.sync_url,
        syncToken: school?.sync_token,
      });
      setCopied("");
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const copyCode = async () => {
    if (!issued) return;
    await navigator.clipboard.writeText(issued.licenseCode);
    setCopied("code");
  };

  const copyNote = async () => {
    if (!schoolNote) return;
    await navigator.clipboard.writeText(schoolNote);
    setCopied("note");
  };

  return (
    <>
      <PageHero
        eyebrow="Issue subscription"
        title="Record payment"
        lede="Take the payment, generate the signed code, and send a complete school note with activation instructions."
      />
      {error && <div className="alert error">{error}</div>}
      <SectionCard
        title="Payment details"
        lede="Pick the school, select the plan, and confirm the amount before you issue the code."
      >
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
              <select value={form.plan} onChange={(e) => {
                const plan = e.target.value;
                setForm({ ...form, plan, amount_ghs: String(suggestedAmount(plan, "standard")) });
              }}>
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
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={() => setForm({ ...form, amount_ghs: String(suggestedAmount(form.plan, "small")) })}>Small ₵{suggestedAmount(form.plan, "small")}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setForm({ ...form, amount_ghs: String(suggestedAmount(form.plan, "standard")) })}>Standard ₵{suggestedAmount(form.plan, "standard")}</button>
            <button type="button" className="btn btn-secondary" onClick={() => setForm({ ...form, amount_ghs: String(suggestedAmount(form.plan, "large")) })}>Large ₵{suggestedAmount(form.plan, "large")}</button>
            <button type="submit" className="btn btn-gold">Generate subscription code</button>
          </div>
        </form>
      </SectionCard>
      {issued && (
        <SectionCard
          title="Ready to send"
          lede="Copy the full note for WhatsApp. It already includes the amount, expiry, code, and second-computer instructions."
        >
          <div className="license-box">{issued.licenseCode}</div>
          <pre className="copy-note">{schoolNote}</pre>
          <div className="actions">
            <button className="btn btn-gold" onClick={copyNote}>{copied === "note" ? "Note copied" : "Copy note to school"}</button>
            <button className="btn btn-secondary" onClick={copyCode}>{copied === "code" ? "Code copied" : "Copy code only"}</button>
          </div>
        </SectionCard>
      )}
    </>
  );
}

function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [schools, setSchools] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");

  useEffect(() => {
    Promise.all([api.listPayments(), api.listSchools()]).then(([p, s]) => {
      setPayments(p);
      setSchools(Object.fromEntries(s.map((x) => [x.id, x.name])));
    }).catch(console.error);
  }, []);

  const filtered = payments.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${schools[p.school_id] || ""} ${p.academic_year} ${p.reference || ""}`.toLowerCase().includes(q);
  });

  return (
    <>
      <PageHero
        eyebrow="Ledger"
        title="Payment history"
        lede="Every issued code is backed by a recorded payment, plan, year, and payment method."
      />
      <div className="toolbar">
        <div className="field"><label>Search</label><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="School, year, reference" /></div>
      </div>
      <SectionCard title="Collections" lede="Search by school, year, or reference.">
        <PagedTable
          headers={["Date", "School", "Plan", "Year", "Amount", "Method"]}
          rows={filtered.map((p) => [
            formatDate(p.paid_at),
            schools[p.school_id] || p.school_id,
            planLabel(p.plan),
            p.academic_year,
            formatMoney(p.amount_ghs),
            methodLabel(p.method),
          ])}
          empty={<EmptyState title="No payments yet" body="Record the first one after MoMo lands." />}
        />
      </SectionCard>
    </>
  );
}

function LicensesPage() {
  const [licenses, setLicenses] = useState<IssuedLicense[]>([]);
  const [payments, setPayments] = useState<Record<string, PaymentRecord>>({});
  const [schools, setSchools] = useState<Record<string, SchoolRecord>>({});
  const [copied, setCopied] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([api.listLicenses(), api.listPayments(), api.listSchools()]).then(([l, p, s]) => {
      setLicenses(l);
      setPayments(Object.fromEntries(p.map((x) => [x.id, x])));
      setSchools(Object.fromEntries(s.map((x) => [x.id, x])));
    }).catch(console.error);
  }, []);

  const isActive = (expires: string) => new Date(expires) >= new Date();

  const noteFor = (license: IssuedLicense) => {
    const payment = payments[license.payment_id];
    const school = schools[license.school_id];
    return schoolSubscriptionNote({
      schoolName: license.school_name,
      contactName: school?.contact_name,
      plan: license.plan,
      academicYear: license.academic_year,
      amountGhs: payment?.amount_ghs,
      expiresAt: license.expires_at,
      licenseCode: license.license_code,
      syncUrl: school?.sync_url,
      syncToken: school?.sync_token,
    });
  };

  const copy = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
  };

  const copyRecoveryCode = async (license: IssuedLicense) => {
    setMessage("");
    try {
      const code = await api.generateRecoveryCode(license.school_id);
      await navigator.clipboard.writeText(code);
      setCopied(`recovery-${license.id}`);
      setMessage(`Recovery code copied for ${license.school_name}. It stays valid for 7 days and creates a fresh headteacher login on the school app.`);
    } catch (err) {
      setMessage(friendlyError(err));
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Subscriptions"
        title="Issued licenses"
        lede="Resend either the raw code or the full school note, and generate a signed recovery code if a school loses headteacher access."
      />
      {message && <div className={`alert ${message.includes("copied") ? "success" : "error"}`}>{message}</div>}
      <SectionCard title="Issued codes" lede="Active and expired licenses across your school portfolio.">
        <PagedTable
          headers={["School", "Plan", "Year", "Expires", "Status", "Actions"]}
          rows={licenses.map((l) => [
            l.school_name,
            planLabel(l.plan),
            l.academic_year,
            formatDate(l.expires_at),
            <span className={`badge ${isActive(l.expires_at) ? "active" : "expired"}`}>{isActive(l.expires_at) ? "Active" : "Expired"}</span>,
            <div className="actions" style={{ marginTop: 0 }}>
              <button className="btn btn-gold" onClick={() => copy(noteFor(l), `note-${l.id}`)}>{copied === `note-${l.id}` ? "Note copied" : "Copy note"}</button>
              <button className="btn btn-secondary" onClick={() => copy(l.license_code, l.id)}>{copied === l.id ? "Copied" : "Copy code"}</button>
              <button className="btn btn-secondary" onClick={() => copyRecoveryCode(l)}>{copied === `recovery-${l.id}` ? "Recovery copied" : "Copy recovery code"}</button>
            </div>,
          ])}
          empty={<EmptyState title="No licenses issued" body="They appear after you record a payment." />}
        />
      </SectionCard>
    </>
  );
}

function VaultPage({ onShowHowTo }: { onShowHowTo: () => void }) {
  const [publicKey, setPublicKey] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pins, setPins] = useState({ old_pin: "", new_pin: "" });
  const [restorePath, setRestorePath] = useState("");

  useEffect(() => {
    api.exportPublicKey().then(setPublicKey).catch(console.error);
  }, []);

  const backup = async () => {
    setError("");
    try {
      const path = await api.createBackup();
      setMessage(`Backup saved to ${path}`);
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const restore = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.restoreBackup(restorePath);
      setMessage("Backup restored.");
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const changePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.changeAdminPin(pins.old_pin, pins.new_pin);
      setMessage("Admin PIN updated.");
      setPins({ old_pin: "", new_pin: "" });
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Security"
        title="Vault"
        lede="Protect the admin machine, keep backups tidy, and verify the public key embedded in the school installer."
        actions={<button type="button" className="btn btn-secondary" onClick={onShowHowTo}>How to use</button>}
      />
      {message && <div className="alert success">{message}</div>}
      {error && <div className="alert error">{error}</div>}
      <SectionCard title="Change PIN" lede="Use a strong PIN you do not share with school staff.">
        <form onSubmit={changePin}>
          <div className="form-grid">
            <div className="field"><label>Current PIN</label><input required type="password" value={pins.old_pin} onChange={(e) => setPins({ ...pins, old_pin: e.target.value })} /></div>
            <div className="field"><label>New PIN</label><input required type="password" minLength={6} value={pins.new_pin} onChange={(e) => setPins({ ...pins, new_pin: e.target.value })} /></div>
          </div>
          <div className="actions"><button type="submit" className="btn">Update PIN</button></div>
        </form>
      </SectionCard>
      <SectionCard title="Backups" lede="Copies go to Documents -> Limitless Management -> Backups.">
        <div className="actions"><button className="btn" onClick={backup}>Create backup</button></div>
        <form onSubmit={restore} style={{ marginTop: "1rem" }}>
          <div className="field"><label>Restore from file path</label><input value={restorePath} onChange={(e) => setRestorePath(e.target.value)} placeholder="C:\\Users\\...\\admin-20260101-120000.db" /></div>
          <div className="actions"><button type="submit" className="btn btn-secondary">Restore</button></div>
        </form>
      </SectionCard>
      <SectionCard
        title="School public key"
        lede="The school installer verifies codes with school-app/src-tauri/public.key. Rebuild the school app if you rotate keys."
      >
        {publicKey && <div className="license-box">{publicKey}</div>}
      </SectionCard>
    </>
  );
}
