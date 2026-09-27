import { useState } from "react";
import { api, AppUser, friendlyError } from "./api";
import { getSchoolLoginTheme, timeGreeting } from "./loginThemes";
import { GatePage } from "./ui";

export function SetupPage({ onReady }: { onReady: (user: AppUser) => void }) {
  const theme = getSchoolLoginTheme();
  const [form, setForm] = useState({ display_name: "", username: "headteacher", pin: "", pin2: "" });
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.pin !== form.pin2) {
      setError("PINs do not match.");
      return;
    }
    try {
      const user = await api.setupHeadteacher(form.username, form.pin, form.display_name);
      onReady(user);
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <GatePage
      key={theme.id}
      badge="First school setup"
      title="Create headteacher login"
      lede="This is the first account on this school computer. Add teachers and the accountant later under Settings."
      heroTitle={timeGreeting()}
      heroCopy="Students, fees, attendance, marks, and GES printouts built for Ghana basic and SHS schools, with no daily internet dependency after activation."
      theme={theme}
    >
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={submit}>
        <div className="field"><label>Your name</label><input required value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} autoFocus /></div>
        <div className="field" style={{ marginTop: "0.75rem" }}><label>Username</label><input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
        <div className="field" style={{ marginTop: "0.75rem" }}><label>PIN (at least 6 characters)</label><input required type="password" minLength={6} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} /></div>
        <div className="field" style={{ marginTop: "0.75rem" }}><label>Confirm PIN</label><input required type="password" minLength={6} value={form.pin2} onChange={(e) => setForm({ ...form, pin2: e.target.value })} /></div>
        <div className="actions"><button type="submit" className="btn btn-gold">Create account</button></div>
      </form>
    </GatePage>
  );
}

export function LoginPage({ onReady }: { onReady: (user: AppUser) => void }) {
  const theme = getSchoolLoginTheme();
  const [mode, setMode] = useState<"login" | "recover">("login");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [recoveryForm, setRecoveryForm] = useState({
    recovery_code: "",
    display_name: "",
    username: "headteacher",
    pin: "",
    pin2: "",
  });
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const user = await api.login(username, pin);
      onReady(user);
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (recoveryForm.pin !== recoveryForm.pin2) {
      setError("PINs do not match.");
      return;
    }
    try {
      const user = await api.recoverHeadteacher(
        recoveryForm.recovery_code,
        recoveryForm.username,
        recoveryForm.pin,
        recoveryForm.display_name,
      );
      onReady(user);
    } catch (err) {
      setError(friendlyError(err));
    }
  };

  return (
    <GatePage
      key={theme.id}
      badge="Daily sign in"
      title="Sign in"
      lede={mode === "recover" ? "Use a signed recovery code from Limitless to create a fresh headteacher login." : ""}
      heroTitle={timeGreeting()}
      heroCopy="Sign in with the username and PIN given by your headteacher."
      theme={theme}
    >
      {error && <div className="alert error">{error}</div>}
      {mode === "recover" && (
        <div className="actions" style={{ marginBottom: "0.75rem" }}>
          <button type="button" className="btn btn-secondary" onClick={() => { setMode("login"); setError(""); }}>Back to sign in</button>
        </div>
      )}
      {mode === "login" ? (
        <form onSubmit={submit}>
          <div className="field"><label>Username</label><input required value={username} onChange={(e) => setUsername(e.target.value)} autoFocus placeholder="Enter your username" autoComplete="username" /></div>
          <div className="field" style={{ marginTop: "0.75rem" }}><label>PIN</label><input required type="password" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Enter your PIN" autoComplete="current-password" /></div>
          <div className="actions"><button type="submit" className="btn btn-gold btn-block">Sign in</button></div>
          <button type="button" className="gate-recover-link" onClick={() => { setMode("recover"); setError(""); }}>Recover headteacher</button>
        </form>
      ) : (
        <form onSubmit={submitRecovery}>
          <div className="field"><label>Recovery code</label><textarea required rows={4} value={recoveryForm.recovery_code} onChange={(e) => setRecoveryForm({ ...recoveryForm, recovery_code: e.target.value })} autoFocus placeholder="Paste code from Limitless" /></div>
          <div className="field" style={{ marginTop: "0.75rem" }}><label>Your name</label><input required value={recoveryForm.display_name} onChange={(e) => setRecoveryForm({ ...recoveryForm, display_name: e.target.value })} /></div>
          <div className="field" style={{ marginTop: "0.75rem" }}><label>New headteacher username</label><input required value={recoveryForm.username} onChange={(e) => setRecoveryForm({ ...recoveryForm, username: e.target.value })} /></div>
          <div className="field" style={{ marginTop: "0.75rem" }}><label>New PIN</label><input required type="password" minLength={6} value={recoveryForm.pin} onChange={(e) => setRecoveryForm({ ...recoveryForm, pin: e.target.value })} /></div>
          <div className="field" style={{ marginTop: "0.75rem" }}><label>Confirm new PIN</label><input required type="password" minLength={6} value={recoveryForm.pin2} onChange={(e) => setRecoveryForm({ ...recoveryForm, pin2: e.target.value })} /></div>
          <div className="actions"><button type="submit" className="btn btn-gold">Create recovery login</button></div>
        </form>
      )}
    </GatePage>
  );
}
