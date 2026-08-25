# Limitless Management

Ghana school management desktop system with **manual payment** subscriptions (per term or yearly).

## What's included

| App | Purpose |
|-----|---------|
| **admin-app** | Your private tool — register schools, record MoMo/cash payments, generate subscription codes |
| **school-app** | Installed at each school — activate license, manage students (more modules coming) |

Shared Rust library: `crates/limitless-core` (license signing, Ghana class levels, models).

## Prerequisites

- [Rust](https://rustup.rs/)
- [Node.js](https://nodejs.org/) 18+
- **Visual Studio Build Tools** (Windows) with the **Desktop development with C++** workload — required to compile Rust/Tauri
- Windows (primary target; Tauri also supports macOS/Linux)

## First-time setup

```powershell
# 1. Generate license keys (creates school-app/src-tauri/public.key)
.\scripts\setup-keys.ps1

# 2. Install admin app dependencies
cd admin-app
npm install

# 3. Install school app dependencies
cd ..\school-app
npm install
```

## Run in development

**Admin app** (you — record payments):

```powershell
cd admin-app
npm run tauri dev
```

**School app** (school desktop):

```powershell
cd school-app
npm run tauri dev
```

## Manual payment workflow

1. School pays you via **MTN MoMo** (or cash/bank).
2. Open **Limitless Admin** → **Schools** → add the school.
3. **Record Payment** → select school, term/year, amount, method → **Generate subscription code**.
4. Copy the code and send it on **WhatsApp**.
5. School opens **Limitless Management** → paste code → activated.

You see all payments under **Payment History** and active licenses under **Licenses**.

## Subscription plans

- **Term 1 / 2 / 3** — expires at default GES term end dates
- **Yearly** — covers full academic year

Expired subscription → school app is **read-only** until you send a new code.

## Project structure

```
Limitless Management/
├── admin-app/          # Tauri admin (manual payments)
├── school-app/         # Tauri school desktop
├── crates/limitless-core/
├── scripts/setup-keys.ps1
└── keys/               # Dev public key (private key gitignored)
```

## Build installers

```powershell
cd admin-app
npm run tauri build

cd ..\school-app
npm run tauri build
```

Installers appear in each app's `src-tauri/target/release/bundle/`.

## Important

- Keep **admin-app** and `keys/private.key` private — only you run the admin tool.
- Distribute only **school-app** to schools.
- If you regenerate keys, rebuild the school app so `public.key` matches.

## Next modules (planned)

- Marks & term reports
- Staff & timetable
- PDF exports for GES visits
