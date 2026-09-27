import { useEffect, useMemo, useState } from "react";
import { api, formatMoney, planLabel, SchoolRecord } from "./api";
import {
  LIST_PRICES,
  PITCH_FOLLOW_UP,
  PITCH_IF_CLOUD,
  PITCH_IF_EXCEL,
  PITCH_IF_EXPENSIVE,
  PITCH_IF_WAIT,
  PITCH_VISIT,
  PITCH_WHATSAPP,
  schoolSubscriptionNote,
  suggestedAmount,
} from "./salesCopy";
import { MetricCard, MetricGrid, PageHero, SectionCard, SegmentedTabs } from "./ui";

type Tab = "canvas" | "school" | "pitch";

async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

function CopyNote({
  title,
  lede,
  text,
  button = "Copy",
}: {
  title: string;
  lede?: string;
  text: string;
  button?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await copyText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      {lede && <p className="muted">{lede}</p>}
      <pre className="copy-note">{text}</pre>
      <div className="actions">
        <button type="button" className="btn" onClick={copy}>{copied ? "Copied" : button}</button>
      </div>
    </div>
  );
}

export default function SalesPage() {
  const [tab, setTab] = useState<Tab>("canvas");

  return (
    <>
      <PageHero
        eyebrow="Sales"
        title="Sales canvas"
        lede="The price board, the school note after payment, and the words you use when you pitch Limitless to buyers."
      />
      <SegmentedTabs
        value={tab}
        onChange={setTab}
        options={[
          { id: "canvas", label: "Price board" },
          { id: "school", label: "Note to school" },
          { id: "pitch", label: "Pitch wording" },
        ]}
      />
      {tab === "canvas" && <PriceBoard />}
      {tab === "school" && <SchoolNoteBuilder />}
      {tab === "pitch" && <PitchCopy />}
    </>
  );
}

function PriceBoard() {
  return (
    <>
      <MetricGrid>
        <MetricCard label="Typical school / term" value={formatMoney(LIST_PRICES.term.standard)} />
        <MetricCard label="Typical school / year" value={formatMoney(LIST_PRICES.yearly.standard)} accent="green" />
        <MetricCard label="Included" value="2 PCs" accent="blue" detail="Same code on both" />
        <MetricCard label="Payment" value="MoMo" detail="Cash or bank also works" />
      </MetricGrid>

      <div className="price-board">
        <article className="price-tier">
          <p className="price-kicker">Small · up to 150 pupils</p>
          <h3>₵{LIST_PRICES.term.small.toLocaleString("en-GH")}</h3>
          <p className="muted">per term</p>
          <p className="price-year">₵{LIST_PRICES.yearly.small.toLocaleString("en-GH")} / year</p>
          <p>Creche, nursery, or a small basic school.</p>
        </article>
        <article className="price-tier featured">
          <p className="price-kicker">Standard · 151–400 pupils</p>
          <h3>₵{LIST_PRICES.term.standard.toLocaleString("en-GH")}</h3>
          <p className="muted">per term · lead with this</p>
          <p className="price-year">₵{LIST_PRICES.yearly.standard.toLocaleString("en-GH")} / year</p>
          <p>Most private basic and JHS schools. Use this if you sell one price only.</p>
        </article>
        <article className="price-tier">
          <p className="price-kicker">Large / SHS · 400+ pupils</p>
          <h3>₵{LIST_PRICES.term.large.toLocaleString("en-GH")}</h3>
          <p className="muted">per term</p>
          <p className="price-year">₵{LIST_PRICES.yearly.large.toLocaleString("en-GH")} / year</p>
          <p>Busy SHS or multi-stream JHS.</p>
        </article>
      </div>

      <SectionCard title="What the fee covers" lede="Keep your sales message simple and clear.">
        <p>Licence for the term or year. Same activation code on two Windows computers. WhatsApp support from you. Records stay on the school’s machine — no internet needed for daily work.</p>
        <p className="muted">Optional extras: USB on-site install ₵200–₵300. Staff training ₵300–₵500. Do not add a large setup fee. First 10 schools: ₵1,200 for the year.</p>
      </SectionCard>
    </>
  );
}

function SchoolNoteBuilder() {
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [contactName, setContactName] = useState("");
  const [plan, setPlan] = useState("term1");
  const [academicYear, setAcademicYear] = useState("");
  const [amount, setAmount] = useState(String(LIST_PRICES.term.standard));
  const [expiresAt, setExpiresAt] = useState("");
  const [licenseCode, setLicenseCode] = useState("");

  useEffect(() => {
    api.listSchools().then(setSchools).catch(console.error);
    api.getDefaultAcademicYear().then(setAcademicYear).catch(console.error);
  }, []);

  const pickSchool = (id: string) => {
    setSchoolId(id);
    const school = schools.find((s) => s.id === id);
    if (school) {
      setSchoolName(school.name);
      setContactName(school.contact_name);
    }
  };

  const applySize = (size: "small" | "standard" | "large") => {
    setAmount(String(suggestedAmount(plan, size)));
  };

  const note = useMemo(
    () => {
      const school = schools.find((s) => s.id === schoolId);
      return schoolSubscriptionNote({
        schoolName,
        contactName,
        plan,
        academicYear,
        amountGhs: amount ? parseFloat(amount) : undefined,
        expiresAt: expiresAt || undefined,
        licenseCode,
        syncUrl: school?.sync_url,
        syncToken: school?.sync_token,
      });
    },
    [schoolName, contactName, plan, academicYear, amount, expiresAt, licenseCode, schoolId, schools],
  );

  return (
    <>
      <SectionCard
        title="Fill, then copy"
        lede="After you record a payment, the same note is also waiting on Record payment. Use this when you need to resend or personalise."
      >
        <form onSubmit={(e) => e.preventDefault()}>
          <div className="form-grid">
            <div className="field">
              <label>School on file</label>
              <select value={schoolId} onChange={(e) => pickSchool(e.target.value)}>
                <option value="">Type the name below</option>
                {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>School name</label>
              <input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
            </div>
            <div className="field">
              <label>Contact person</label>
              <input value={contactName} onChange={(e) => setContactName(e.target.value)} />
            </div>
            <div className="field">
              <label>Plan</label>
              <select value={plan} onChange={(e) => {
                const next = e.target.value;
                setPlan(next);
                setAmount(String(suggestedAmount(next, "standard")));
              }}>
                <option value="term1">Term 1</option>
                <option value="term2">Term 2</option>
                <option value="term3">Term 3</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="field">
              <label>Academic year</label>
              <input value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="2025/2026" />
            </div>
            <div className="field">
              <label>Amount (GHS)</label>
              <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="field">
              <label>Valid until (optional)</label>
              <input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Activation code</label>
              <textarea rows={3} value={licenseCode} onChange={(e) => setLicenseCode(e.target.value)} placeholder="Paste LM1 code from Record payment or Licenses" />
            </div>
          </div>
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={() => applySize("small")}>Small price</button>
            <button type="button" className="btn btn-secondary" onClick={() => applySize("standard")}>Standard price</button>
            <button type="button" className="btn btn-secondary" onClick={() => applySize("large")}>Large price</button>
          </div>
        </form>
      </SectionCard>
      <CopyNote
        title={`WhatsApp to ${schoolName || "the school"}`}
        lede={`${planLabel(plan)} · ${academicYear || "year not set"}`}
        text={note}
        button="Copy note to school"
      />
    </>
  );
}

function PitchCopy() {
  return (
    <>
      <CopyNote
        title="First WhatsApp to a buyer"
        lede="Send this to a headteacher or proprietor before you visit."
        text={PITCH_WHATSAPP}
        button="Copy pitch"
      />
      <CopyNote
        title="When you are in the office"
        lede="Say this. Do not read the price board out loud — close with MoMo and a demo."
        text={PITCH_VISIT}
        button="Copy visit script"
      />
      <CopyNote
        title="Follow-up if they went quiet"
        text={PITCH_FOLLOW_UP}
        button="Copy follow-up"
      />
      <CopyNote title="If they say they use Excel" text={PITCH_IF_EXCEL} />
      <CopyNote title="If they say it is too expensive" text={PITCH_IF_EXPENSIVE} />
      <CopyNote title="If they want a parent app or website" text={PITCH_IF_CLOUD} />
      <CopyNote title="If they say they will wait" text={PITCH_IF_WAIT} />
    </>
  );
}
