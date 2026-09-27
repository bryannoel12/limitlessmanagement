# Limitless Management

Desktop school operations for Ghana — students, fees, marks, attendance, staff, timetable, promotion, and GES printouts — sold on **term or yearly subscriptions** with **manual MoMo / cash** payment.

Schools work **offline**. You keep the admin app. They get a Windows installer and a signed activation code.

## The two apps

| App | Who uses it | What it does |
|-----|-------------|--------------|
| **Limitless Admin** | You | Register schools, record payments, issue Ed25519 subscription codes |
| **Limitless Management** | Each school | Activate, then run the school: logins, students, fees, academics, GES exports |

Shared library: `crates/limitless-core` (license crypto, Ghana class levels, models).

## Prerequisites (build machine only)

- [Rust](https://rustup.rs/)
- [Node.js](https://nodejs.org/) 18+
- **Visual Studio Build Tools** with the **Desktop development with C++** workload
- Windows (primary target)

Schools never install Rust, Node, or C++. They only run the Setup.exe you send.

## First-time setup

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows.ps1
```

That checks the toolchain, writes a **unique** license keypair (never a shared development key), and installs npm dependencies.

## Run in development

Admin (you):

```powershell
cd admin-app
npm run tauri dev
```

Create an admin PIN on first launch. Add a school, record a payment, copy the code.

School app:

```powershell
cd school-app
npm run tauri dev
```

Paste the code, create the headteacher PIN (6+ characters), then sign in.

## Manual payment workflow

1. School pays via **MTN MoMo**, other mobile money, bank, or cash.
2. **Limitless Admin → Schools** → add the school (once).
3. **Record payment** → plan, year, amount → **Generate subscription code**.
4. Send the code on WhatsApp. The school may paste it on **two computers**.
5. Each laptop opens Limitless Management, pastes the code, and shows the same school license.

Expired subscription → the school app is **read-only** until you send a new code.

Plans: Term 1 / 2 / 3 (GES default end dates) or Yearly.

## Client installer (what the school uses)

On the build PC:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-with-msvc.ps1
```

That produces:

```
dist-installers\LimitlessManagement-Setup.exe
dist-installers\How-to-install.txt
```

Send only the Setup.exe. Keep **Limitless Admin** and `keys/private.key` on your machine.

## Admin exe (what you keep)

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-admin-exe.ps1
```

That produces:

```
dist-installers\LimitlessAdmin.exe
dist-installers\How-to-use.md
```

## How to use both apps

See **[docs/HOW-TO-USE.md](docs/HOW-TO-USE.md)** for school install steps, daily modules, logo on report cards, editable timetable times, and recovery.

If you rotate keys (`cargo run --release --manifest-path scripts\keygen\Cargo.toml -- --force`), rebuild the school installer so `public.key` matches.

## iPhone app

The school app is the same product on iPhone: same subscription code, logins, students, fees, and attendance. The phone uses a bottom tab bar.

**You cannot build an iPhone app on Windows.** Apple requires a Mac with Xcode.

On a Mac (after this project is copied over):

```bash
cd school-app
npm install
npm run ios:init
npm run ios:dev
```

Or:

```bash
chmod +x scripts/build-ios.sh
./scripts/build-ios.sh
```

Then open `school-app/src-tauri/gen/apple` in Xcode, sign with an Apple ID, and install on the iPhone.

The school pastes **the same license code** they use on the Windows laptop. Phone data is stored on the phone (it does not automatically copy students from the laptop unless they restore a backup).

To put it on the App Store you need an Apple Developer account.

## Security

- License codes are Ed25519-signed (`LM1.payload.signature`) and verified offline.
- Admin is PIN-locked; school commands require a logged-in role (headteacher / teacher / accountant).
- PINs are stored with Argon2id. Failed logins lock for two minutes after five tries.
- Backups write to **Documents → Limitless Management → Backups**.

## School modules

- **Logins** — headteacher, class teacher, accountant
- **Students** — admission, class, guardian contacts
- **Fees** — term setup, collection, receipts, defaulters, SMS / WhatsApp reminders
- **Academics** — GES subjects, class + exam marks, terminal reports
- **Staff** — records and class-teacher assignment
- **Timetable** — 8 periods, Monday–Friday
- **Attendance** — weekly register (P / A / L / E)
- **Promotion** — year-end (uncheck repeaters; SHS 3 graduates)
- **GES exports** — class register, attendance, staff list, timetable, defaulters, term reports

## Project layout

```
LimitlessManagement/
├── admin-app/                 # Tauri admin
├── school-app/                # Tauri school desktop + iPhone
├── crates/limitless-core/     # licenses + Ghana domain
├── scripts/                   # keys, Windows install, client Setup.exe
└── keys/                      # private.key is gitignored — keep it here
```
