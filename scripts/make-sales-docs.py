from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt, RGBColor
from pptx import Presentation
from pptx.dml.color import RGBColor as PptRGB
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches as PInches
from pptx.util import Pt as PPt

OUT = Path(r"c:\Users\boaky\Downloads\LimitlessManagement\dist-installers")
OUT.mkdir(parents=True, exist_ok=True)

NAVY = RGBColor(0x0D, 0x21, 0x37)
GOLD = RGBColor(0xC6, 0x9A, 0x2A)


def make_word():
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    def heading(text, level=1):
        p = doc.add_heading(text, level=level)
        for run in p.runs:
            run.font.color.rgb = NAVY
        return p

    def quote_block(text):
        for line in text.strip().split("\n"):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(0.2)
            p.paragraph_format.space_after = Pt(2)
            run = p.add_run(line if line else " ")
            run.italic = True

    title = doc.add_heading("Limitless Management — Sales Script", 0)
    for run in title.runs:
        run.font.color.rgb = NAVY

    sub = doc.add_paragraph(
        "Private schools in Ghana · Students, fees, attendance, marks & GES reports · Works offline"
    )
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER

    heading("1. Pricing to quote")
    table = doc.add_table(rows=4, cols=3)
    table.style = "Table Grid"
    rows = [
        ("School size", "Per term", "Per year"),
        ("Small (up to 150 pupils)", "GHS 500", "GHS 1,200"),
        ("Standard / typical school", "GHS 800", "GHS 2,000"),
        ("Large / SHS (400+)", "GHS 1,200", "GHS 3,000"),
    ]
    for r, row in enumerate(rows):
        for c, val in enumerate(row):
            cell = table.rows[r].cells[c]
            cell.text = val
            if r == 0:
                for paragraph in cell.paragraphs:
                    for run in paragraph.runs:
                        run.bold = True
    doc.add_paragraph(
        "Same activation code works on two school computers. Payment: MoMo, cash, or bank."
    )

    heading("2. First WhatsApp message")
    quote_block(
        """Good morning Sir/Madam,

I help private schools in Ghana run students, fees, attendance, marks, and GES reports on the computer — even when the internet is down.

Limitless Management is GHS 800 per term or GHS 2,000 per year for a typical school. You pay MoMo or cash, and I send a signed activation code the same day. The same code works on two laptops.

Smaller schools (up to 150 pupils): GHS 500 per term or GHS 1,200 per year.
Large / SHS (400+): GHS 1,200 per term or GHS 3,000 per year.

May I send a short demo, or visit the school this week?

Thank you.
Limitless Management"""
    )

    heading("3. When you visit the school")
    quote_block(
        """Headteacher, thank you for the time.

Limitless Management is school software that lives on your computer. It does not need internet every day. You keep students, fees, attendance, marks, staff, timetable, and GES printouts in one place.

You pay GHS 800 per term or GHS 2,000 for the year. I take MoMo, I send the code, your office is live the same day. Two computers can use the same subscription.

When the term ends, you renew. If you do not, the app locks — your records stay on the machine until you pay again.

I can install it now and show fees and a report card in ten minutes."""
    )

    heading("4. Follow-up message")
    quote_block(
        """Good day Sir/Madam,

Just checking in on Limitless Management for the school.

If it helps, we can start with one term at GHS 800. I install it, you try it with your current class list, and we renew only if the office is using it.

I can come this week or send the installer today after MoMo.

Thank you."""
    )

    heading("5. Answers to common objections")
    objections = [
        (
            'If they say: "We use Excel"',
            "Excel is fine for a class list. The problem is usually fees, who has paid, attendance, and GES reports when two people share the work. Limitless keeps those together, with staff PINs, so the office and the head are not fighting over one spreadsheet. It still works when the Wi-Fi is down.",
        ),
        (
            'If they say: "It is too expensive"',
            "For a school collecting GHS 500 per pupil from 200 pupils, that is GHS 100,000 in one term. Limitless at GHS 800 is less than 1% of that. You can also start at GHS 500 per term if you have under 150 pupils, or pay GHS 2,000 for the whole year and skip two extra collections.",
        ),
        (
            'If they say: "We want a cloud / parent app"',
            "Some Ghana systems are websites with parent logins and online MoMo. They cost more, and they need internet. Limitless is for the office: records, fees, marks, and printouts on the school computers. Parents still pay school fees the way they do now. We do not take a cut of fees.",
        ),
        (
            'If they say: "Maybe later"',
            "I understand. The next term break is when offices feel it most — promotion, report cards, and who still owes fees. If you pay now, the code covers this term (or the year). I can leave the installer and you activate when you are ready, as long as we are still inside the paid period.",
        ),
    ]
    for title_text, body in objections:
        p = doc.add_paragraph()
        run = p.add_run(title_text)
        run.bold = True
        doc.add_paragraph(body)

    heading("6. How to close the sale")
    for step in [
        "Agree term or year and the amount from the price table.",
        "Take MoMo, cash, or bank transfer.",
        "Record the payment in Limitless Admin and copy the WhatsApp activation note.",
        "Send LimitlessManagement-Setup.exe plus the activation note.",
        "Offer a 10-minute install: add students, record one fee, print one report card.",
    ]:
        doc.add_paragraph(step, style="List Number")

    heading("7. What the school gets")
    for item in [
        "Students and class lists",
        "Fees and receipts",
        "Attendance",
        "Marks and report cards",
        "Staff, timetable, and GES printouts",
        "Works offline after activation",
        "Two computers on one subscription",
        "Optional online sync for both laptops",
    ]:
        doc.add_paragraph(item, style="List Bullet")

    foot = doc.add_paragraph(
        "Limitless Management · Keep this script on your phone or print one page for visits."
    )
    foot.runs[0].italic = True

    path = OUT / "Limitless-Management-Sales-Script.docx"
    doc.save(path)
    return path


def set_run(run, size=18, bold=False, color=(13, 33, 55)):
    run.font.size = PPt(size)
    run.font.bold = bold
    run.font.color.rgb = PptRGB(*color)
    run.font.name = "Calibri"


def add_title_slide(prs, title, subtitle):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, PInches(0), PInches(0), PInches(13.333), PInches(7.5)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = PptRGB(13, 33, 55)
    shape.line.fill.background()

    box = slide.shapes.add_textbox(PInches(0.8), PInches(2.2), PInches(11.5), PInches(1.5))
    tf = box.text_frame
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    run = p.add_run()
    run.text = title
    set_run(run, 40, True, (240, 224, 176))

    box2 = slide.shapes.add_textbox(PInches(0.8), PInches(3.8), PInches(11.5), PInches(1.5))
    tf2 = box2.text_frame
    tf2.word_wrap = True
    p2 = tf2.paragraphs[0]
    run2 = p2.add_run()
    run2.text = subtitle
    set_run(run2, 20, False, (255, 255, 255))
    return slide


def add_bullets_slide(prs, title, bullets, note=None):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, PInches(0), PInches(0), PInches(13.333), PInches(7.5)
    )
    bg.fill.solid()
    bg.fill.fore_color.rgb = PptRGB(245, 239, 228)
    bg.line.fill.background()

    bar = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, PInches(0), PInches(0), PInches(0.15), PInches(7.5)
    )
    bar.fill.solid()
    bar.fill.fore_color.rgb = PptRGB(198, 154, 42)
    bar.line.fill.background()

    title_box = slide.shapes.add_textbox(PInches(0.7), PInches(0.4), PInches(11.8), PInches(0.9))
    tp = title_box.text_frame.paragraphs[0]
    tr = tp.add_run()
    tr.text = title
    set_run(tr, 32, True, (13, 33, 55))

    body = slide.shapes.add_textbox(PInches(0.7), PInches(1.4), PInches(11.8), PInches(5.5))
    tf = body.text_frame
    tf.word_wrap = True
    for i, item in enumerate(bullets):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.level = 0
        p.space_after = PPt(10)
        run = p.add_run()
        run.text = "•  " + item
        set_run(run, 20, False, (18, 33, 50))

    if note:
        note_box = slide.shapes.add_textbox(PInches(0.7), PInches(6.7), PInches(11.8), PInches(0.5))
        np = note_box.text_frame.paragraphs[0]
        nr = np.add_run()
        nr.text = note
        set_run(nr, 14, False, (78, 94, 112))
    return slide


def make_pptx():
    prs = Presentation()
    prs.slide_width = PInches(13.333)
    prs.slide_height = PInches(7.5)

    add_title_slide(
        prs,
        "Limitless Management",
        "School software for Ghana private schools\nStudents · Fees · Attendance · Marks · GES reports — works offline",
    )

    add_bullets_slide(
        prs,
        "The problem schools feel",
        [
            "Class lists in Excel, fees in notebooks, marks somewhere else",
            "Two staff fighting over one spreadsheet",
            "Wi-Fi goes down and the office stops",
            "Term-end: promotion, report cards, and who still owes",
        ],
    )

    add_bullets_slide(
        prs,
        "What Limitless does",
        [
            "One app on the school computer for students, fees, attendance, marks",
            "Staff, timetable, and GES printouts in the same place",
            "Works every day without internet after activation",
            "Same code works on two laptops",
            "Optional online sync if both computers should share records",
        ],
    )

    add_bullets_slide(
        prs,
        "Pricing (Ghana Cedis)",
        [
            "Small school (up to 150 pupils): GHS 500 / term  or  GHS 1,200 / year",
            "Typical school: GHS 800 / term  or  GHS 2,000 / year",
            "Large / SHS (400+): GHS 1,200 / term  or  GHS 3,000 / year",
            "Pay MoMo, cash, or bank — activation code same day",
        ],
        note="Start with one term if they want to try before yearly.",
    )

    add_bullets_slide(
        prs,
        "What to say (short pitch)",
        [
            "Limitless lives on your computer — no daily internet needed.",
            "Students, fees, attendance, marks, and GES printouts in one place.",
            "GHS 800 per term or GHS 2,000 for the year for a typical school.",
            "I take MoMo, send the code, and your office can be live today.",
            "Two computers share one subscription.",
        ],
    )

    add_bullets_slide(
        prs,
        "If they object",
        [
            "Excel: fine for lists — fees, debtors, and GES break when shared.",
            "Expensive: GHS 800 is under 1% of term fee income for many schools.",
            "Cloud apps: cost more and need internet; Limitless is for the office.",
            "Later: term break is when promotion and debtors hurt most — start now.",
        ],
    )

    add_bullets_slide(
        prs,
        "How we close today",
        [
            "Agree term or year + amount",
            "Collect MoMo / cash / bank",
            "Issue signed activation code from Limitless Admin",
            "Send Setup.exe + WhatsApp activation note",
            "10-minute install: students → one fee → one report card",
        ],
        note="Ask: May I install it on this computer now?",
    )

    add_title_slide(
        prs,
        "Ready when you are",
        "Call or WhatsApp to book a visit or send the installer after payment.\nLimitless Management",
    )

    path = OUT / "Limitless-Management-Sales-Pitch.pptx"
    prs.save(path)
    return path


if __name__ == "__main__":
    word = make_word()
    ppt = make_pptx()
    print(word)
    print(ppt)
