import { useMemo, useState } from "react";

export type WelcomeStep = {
  title: string;
  body: string;
};

const STORAGE_KEY = "lm_welcome_tour_v1";

export function hasSeenWelcomeTour(scope = "admin") {
  try {
    return localStorage.getItem(`${STORAGE_KEY}:${scope}`) === "1";
  } catch {
    return false;
  }
}

export function markWelcomeTourSeen(scope = "admin") {
  try {
    localStorage.setItem(`${STORAGE_KEY}:${scope}`, "1");
  } catch {
    /* ignore */
  }
}

export function WelcomeTour({
  open,
  steps,
  onClose,
  scope = "admin",
}: {
  open: boolean;
  steps: WelcomeStep[];
  onClose: () => void;
  scope?: string;
}) {
  const [index, setIndex] = useState(0);
  const safeSteps = steps.length ? steps : [{ title: "Welcome", body: "You are ready to begin." }];
  const step = safeSteps[Math.min(index, safeSteps.length - 1)];
  const last = index >= safeSteps.length - 1;
  const progress = useMemo(
    () => `${Math.min(index + 1, safeSteps.length)} / ${safeSteps.length}`,
    [index, safeSteps.length],
  );

  if (!open) return null;

  const finish = () => {
    markWelcomeTourSeen(scope);
    setIndex(0);
    onClose();
  };

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-labelledby="welcome-tour-title">
      <div className="tour-card">
        <div className="tour-kicker">How to use Limitless</div>
        <h2 id="welcome-tour-title">{step.title}</h2>
        <p>{step.body}</p>
        <div className="tour-progress">
          <div className="tour-dots">
            {safeSteps.map((_, i) => (
              <span key={i} className={i === index ? "active" : ""} />
            ))}
          </div>
          <span>{progress}</span>
        </div>
        <div className="actions tour-actions">
          <button type="button" className="btn btn-secondary" onClick={finish}>
            Skip
          </button>
          {!last ? (
            <button type="button" className="btn btn-gold" onClick={() => setIndex((i) => i + 1)}>
              Next
            </button>
          ) : (
            <button type="button" className="btn btn-gold" onClick={finish}>
              Got it
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export const ADMIN_WELCOME_STEPS: WelcomeStep[] = [
  {
    title: "Welcome to Limitless Admin",
    body: "This is your private command centre. Add schools, record MoMo or cash payments, and issue signed subscription codes. Keep this app and your private key on your machine only.",
  },
  {
    title: "Close a sale",
    body: "Add the school once under Schools. After payment, open Record payment, choose the plan and year, then generate the code. Copy the WhatsApp note and send it to the school.",
  },
  {
    title: "Licenses and recovery",
    body: "Licenses lets you resend a code or copy a recovery code if a school loses the headteacher login. Vault holds your admin PIN, backups, and the public key for school installers.",
  },
];
