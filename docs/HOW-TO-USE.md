# How to use Limitless Management

This guide covers both apps: **Limitless Admin** (you) and **Limitless Management** (each school).

---

## 1. Build what you send and keep

### School Setup.exe (for schools)

On your Windows build PC:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-with-msvc.ps1
```

Result:

- `dist-installers\LimitlessManagement-Setup.exe`
- `dist-installers\How-to-install.txt`

Send only the Setup.exe to the school.

### Admin exe (for you)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-admin-exe.ps1
```

Result:

- `dist-installers\LimitlessAdmin.exe`
- optional installer under `dist-installers\LimitlessAdmin-Setup.exe` if NSIS build succeeds

Keep Admin and `keys\private.key` on your machine only.

---

## 2. Your workflow (Admin)

1. Open **Limitless Admin** and unlock with your PIN.
2. **Schools** → add the campus once (name, contact, phone).
3. Receive payment (MoMo / bank / cash).
4. **Record payment** → choose school, plan, year, amount → **Generate subscription code**.
5. Copy the school note / code and send on WhatsApp.
6. If the school loses the headteacher login: **Licenses** → **Copy recovery code** for that school, then send it. The code works for 7 days.

---

## 3. School workflow (first day)

1. Double-click `LimitlessManagement-Setup.exe` → Next → Install.
2. Open **Limitless Management**.
3. Paste the subscription code (starts with `LM1.`).
4. Create the headteacher username and PIN (6+ characters).
5. Sign in.

Same code works on a **second school laptop**. On the first computer: **Settings → Second computer** → copy code or save `.lm1` file to USB → paste/open on the other laptop.

---

## 4. Daily use by role

### Headteacher

- Add teachers and accountant under **Settings → Users**
- Reset a forgotten staff PIN under **Settings → Users → Reset selected PIN**
- Upload school crest under **Settings → School logo** (shows on report cards)
- Edit period start/end times under **Timetable → Period times**
- Students, fees overview, staff, promotion, backups, GES exports

### Class teacher

- Own class students, attendance, marks, timetable for that class

### Accountant

- Fees: schedule, collect, receipts, defaulters, SMS/WhatsApp reminders

---

## 5. Core modules (school)

| Module | What to do |
|--------|------------|
| **Students** | Admit learners with class and guardian phone |
| **Fees** | Create fee items, collect payments, print receipts, chase defaulters |
| **Academics** | Subjects → enter marks → open **Term reports** → Print |
| **Timetable** | Set period times, then click cells to assign subject + teacher |
| **Attendance** | Mark P / A / L / E by class for the week |
| **Staff** | Keep staff records |
| **Promotion** | Year-end move classes (uncheck repeaters) |
| **GES exports** | Print registers, attendance, staff list, timetable, defaulters, reports |
| **Settings** | Renew code, logo, users, PIN, backups, SMS keys |

---

## 6. Forgotten logins

- **Staff forgot PIN:** headteacher resets it in **Settings → Users**.
- **Headteacher locked out:** ask Limitless for a recovery code → school login screen → **Recover headteacher** → paste `LMR1...` code → create a new headteacher login.

---

## 7. Report cards with school logo

1. Headteacher opens **Settings → School logo**.
2. Upload a PNG or JPEG under about 200 KB.
3. Print from **Academics → Term reports** or **GES exports → Reports**.
4. The logo and school name appear at the top of each report.

---

## 8. Backups

**Settings → Backups → Create backup** before promotions or term-end.

Files save under:

`Documents\Limitless Management\Backups`

---

## 9. Renewal

When the term/year ends, school pays again. You record payment in Admin, send a new code. School pastes it in **Settings → Enter new code**.
