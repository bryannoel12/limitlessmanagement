import { formatDate, formatMoney, planLabel } from "./api";

export const LIST_PRICES = {
  term: { small: 500, standard: 800, large: 1200 },
  yearly: { small: 1200, standard: 2000, large: 3000 },
} as const;

export type SchoolSize = keyof typeof LIST_PRICES.term;

export function suggestedAmount(plan: string, size: SchoolSize = "standard") {
  return plan === "yearly" ? LIST_PRICES.yearly[size] : LIST_PRICES.term[size];
}

export type SchoolNoteInput = {
  schoolName: string;
  contactName?: string;
  plan: string;
  academicYear: string;
  amountGhs?: number;
  expiresAt?: string;
  licenseCode: string;
  syncUrl?: string;
  syncToken?: string;
};

export function schoolSubscriptionNote(input: SchoolNoteInput) {
  const greeting = input.contactName?.trim()
    ? `Good day ${input.contactName.trim()},`
    : "Good day,";
  const plan = planLabel(input.plan);
  const paid = input.amountGhs != null && !Number.isNaN(input.amountGhs)
    ? `\n• Amount paid: ${formatMoney(input.amountGhs)}`
    : "";
  const until = input.expiresAt
    ? `\n• Valid until: ${formatDate(input.expiresAt)}`
    : "";

  const hasSync = Boolean(input.syncUrl?.trim() && input.syncToken?.trim());
  const syncBlock = hasSync
    ? `

Online sync (optional — both laptops share students and fees)
1. Open Settings → Online sync.
2. Turn on Enable online sync.
3. Paste the Sync URL and Token below.
4. Tap Sync now on each laptop when internet is available.

SYNC URL
${input.syncUrl!.trim()}

SYNC TOKEN
${input.syncToken!.trim()}`
    : `

Online sync
• Off by default. Each laptop keeps its own records unless you restore a backup.
• Ask Limitless if you want both computers to share students and fees online.`;

  return `${greeting}

Thank you for choosing Limitless Management for ${input.schoolName || "your school"}.

Your subscription is now active:
• Plan: ${plan} · ${input.academicYear || "this academic year"}${paid}${until}
• Computers: this same code works on two laptops

ACTIVATION CODE
${input.licenseCode || "(paste the code here)"}

How to activate
1. Install Limitless Management (the Setup file I sent).
2. Open the app and paste the activation code. You can also open a .lm1 file if I sent one.
3. Create a staff PIN and start with students, fees, attendance, and marks.${syncBlock}

Important
• The same code can be used on a second computer.
• If the subscription expires, the app will lock until you renew. School data is not deleted.
• Keep a backup from Settings after you enter marks or fees.

I am on this WhatsApp if you need help installing or training staff.

Thank you.
Limitless Management`;
}

export const PITCH_WHATSAPP = `Good morning Sir/Madam,

I help private schools in Ghana run students, fees, attendance, marks, and GES reports on the computer — even when the internet is down.

Limitless Management is GH₵800 per term or GH₵2,000 per year for a typical school. You pay MoMo or cash, and I send a signed activation code the same day. The same code works on two laptops.

Smaller schools (up to 150 pupils): GH₵500 per term or GH₵1,200 per year.
Large / SHS (400+): GH₵1,200 per term or GH₵3,000 per year.

May I send a short demo, or visit the school this week?

Thank you.
Limitless Management`;

export const PITCH_VISIT = `Headteacher, thank you for the time.

Limitless Management is school software that lives on your computer. It does not need internet every day. You keep students, fees, attendance, marks, staff, timetable, and GES printouts in one place.

You pay GH₵800 per term or GH₵2,000 for the year. I take MoMo, I send the code, your office is live the same day. Two computers can use the same subscription.

When the term ends, you renew. If you do not, the app locks — your records stay on the machine until you pay again.

I can install it now and show fees and a report card in ten minutes.`;

export const PITCH_FOLLOW_UP = `Good day Sir/Madam,

Just checking in on Limitless Management for the school.

If it helps, we can start with one term at GH₵800. I install it, you try it with your current class list, and we renew only if the office is using it.

I can come this week or send the installer today after MoMo.

Thank you.`;

export const PITCH_IF_EXCEL = `Excel is fine for a class list. The problem is usually fees, who has paid, attendance, and GES reports when two people share the work.

Limitless keeps those together, with staff PINs, so the office and the head are not fighting over one spreadsheet. It still works when the Wi-Fi is down.`;

export const PITCH_IF_EXPENSIVE = `For a school collecting GH₵500 per pupil from 200 pupils, that is GH₵100,000 in one term. Limitless at GH₵800 is less than 1% of that.

You can also start at GH₵500 per term if you have under 150 pupils, or pay GH₵2,000 for the whole year and skip two extra collections.`;

export const PITCH_IF_CLOUD = `Some Ghana systems are websites with parent logins and online MoMo. They cost more, and they need internet.

Limitless is for the office: records, fees, marks, and printouts on the school computers. Parents still pay school fees the way they do now. We do not take a cut of fees.`;

export const PITCH_IF_WAIT = `I understand. The next term break is when offices feel it most — promotion, report cards, and who still owes fees.

If you pay now, the code covers this term (or the year). I can leave the installer and you activate when you are ready, as long as we are still inside the paid period.`;
