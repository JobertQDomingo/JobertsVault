# Roadmap: Jobert's Vault

| | |
|---|---|
| **Status** | Active |
| **Last updated** | 2026-12-02 |
| **Current focus** | Phase 8 done: `v1.2.0` is out |
| **Related docs** | [PRD.md](docs/PRD.md) (requirements and IDs), [ARCHITECTURE.md](docs/ARCHITECTURE.md), [CLAUDE.md](CLAUDE.md) (definition of done) |

This file is the progress tracker.
- **Tick a box** (`[x]`) when its task meets the definition of done in CLAUDE.md.
- **IDs in brackets** are PRD requirements, such as `[TXN-1]`. Mention them in the commit message.
- **Each task is about one pull request.** Within a phase, work top to bottom: later tasks build on earlier ones.
- **Update "Current focus"** above when you move to the next milestone.

## Overview

| Phase | Goal | Version | Exit criteria | Progress |
|---|---|---|---|---|
| **0 · Setup** | An empty app that builds, runs and passes all checks | — | `npm run tauri dev` opens the fixed 1440 × 900 window, and every check in CLAUDE.md passes | 11 / 11 |
| **1 · MVP** | Log transactions and see cashflow by period | `v0.1.0` | Every item in PRD §10 is ticked on Windows 11, and an installed `v0.1.0` has updated itself | 53 / 53 |
| **2 · Reports & backups** | Understand spending, never lose data | `v0.2.0` | All P2 requirements done, a backup restored successfully | 14 / 14 |
| **3 · Planning** | Recurring transactions, budgets, goals | `v0.3.0` | All P3 requirements done | 16 / 16 |
| **4 · Loans & forecast** | Never miss a loan payment, and know what's safe to spend | `v0.4.0` | All P4 requirements done, and the real loans and paydays are set up in the installed app | 17 / 17 |
| **5 · Check-in & polish** | Review every week and month, level up for real, and be ready for daily use for years | `v1.0.0` | All P5 requirements done, and a real weekly and monthly check-in finished in the installed app | 29 / 29 |
| **6 · Borderless window** | No Windows title bar: the app's own minimize and close, and drag areas to move the window | `v1.1.0` | All P6 requirements done, and the installed `v1.1.0` is borderless, moves and minimizes and closes from its own buttons | 3 / 3 |
| **7 · Backlog fixes** | Never locked behind a failing check-in, toasts clear of Finish, clearer wording, and previews that match the app | `v1.1.1` | All P7 requirements done, and the installed `v1.1.1` updated itself with its data intact | 7 / 7 |
| **8 · Card statements** | The card reminder and Pay bill follow the latest statement, never the whole amount owed | `v1.2.0` | All P8 requirements done, and the installed `v1.2.0` shows no card banner once a statement is paid | 4 / 4 |

---

## Phase 0 · Project setup

- [x] Create the GitHub repository and commit the planning docs (`README.md`, `CLAUDE.md`, `ROADMAP.md`, `docs/`, `assets/brand/`)
- [x] Scaffold with `npm create tauri-app@latest` from a path with no apostrophe ([ARCHITECTURE §11](docs/ARCHITECTURE.md)): Tauri 2, React, TypeScript, Vite. Set `productName` to `Jobert’s Vault` (curly apostrophe) and `identifier` to `com.jobertsvault.app`. Remove `tauri-plugin-opener` and its permission if the template adds them.
- [x] Set up the window in `tauri.conf.json`: 1440 × 900, `resizable: false`, `maximizable: false`, `center: true`, `visible: false`. Also set the content security policy and keep `capabilities/default.json` to the minimum ([ARCHITECTURE §10](docs/ARCHITECTURE.md), [ADR 0008](docs/decisions/0008-fixed-window-size.md))
- [x] Frontend libraries: Tailwind CSS 4, shadcn/ui and its helpers, lucide-react, TanStack Query, React Router, react-hook-form, zod, `@hookform/resolvers`, `react-day-picker`, `date-fns`, `cmdk`, `sonner`, `@dnd-kit`, `@fontsource/sora` ([ARCHITECTURE §2](docs/ARCHITECTURE.md))
- [x] Rust crates: `rusqlite` `0.40` (with the `bundled` feature), `rusqlite_migration` `2.6`, `chrono`, `serde`, `thiserror`, `ts-rs`
- [x] Tooling: ESLint, Prettier, `rustfmt`, `clippy`, and the npm scripts `lint`, `typecheck`, `test`
- [x] Testing: set up Vitest, Testing Library and jsdom, plus one example test on each side (frontend and Rust)
- [x] Type generation: ts-rs writes to `src/bindings/` when `cargo test` runs, `i64` fields generate `number` ([ARCHITECTURE §4.6](docs/ARCHITECTURE.md)), and a check confirms the generated files are committed
- [x] App icon: `npm run tauri icon assets/brand/app-icon-1024.png`
- [x] CI: a GitHub Actions workflow on `windows-latest` that runs every check from CLAUDE.md and the bindings check on each push and pull request, without building the installer
- [x] Decision records 0001–0009 written ([docs/decisions/](docs/decisions/README.md))

---

## Phase 1 · MVP (`v0.1.0`)

### 1.0 How changes ship
The same process as NBSBuddy ([ARCHITECTURE §11.1](docs/ARCHITECTURE.md), [ADR 0010](docs/decisions/0010-automatic-updates.md)). This comes first because every later task ships through it.
- [x] Align `ci.yml`: run on pull requests and pushes to `main`, cancel older runs on the same branch, and name the job `check`, keeping all our checks
- [x] Set up GitHub: a **Protect Main** ruleset (PR required, `check` must pass, no force pushes or deleting), squash merging only, and delete branches on merge
- [x] Write the "every change" loop in `RELEASING.md`, make `package.json` the only version number (`"version": "../package.json"`), and set it to `0.0.0` so the first release is a real version bump

### 1.1 Backend foundations
- [x] `AppError`, `AppState` (one connection behind a `Mutex`), the error log ([ARCHITECTURE §4.4](docs/ARCHITECTURE.md)), and `api/client.ts` with its typed errors
- [x] Database startup: open the database (debug builds use `jobertsvault-dev.db`), apply the connection settings (PRAGMAs), refuse a database from a newer app version, and report any failure through `get_startup_status`, with `open_data_folder` ([ARCHITECTURE §6](docs/ARCHITECTURE.md))
- [x] Migration `0001_initial.sql`, exactly as in DATA_MODEL §3
- [x] Seed data: the Cash account, payment methods, and the preset categories with their colors (DATA_MODEL §7)
- [x] Back up an existing database before running pending migrations, and stop if the backup fails, with tests for both cases and for a new database, which skips it (DATA_MODEL §8) [BAK-5]
- [x] Domain: the `Money` type, plus parsing and formatting in Rust and in `money.ts`, with tests
- [x] Domain: periods (day, Monday-start week, month with `month_start_day`, calendar year, custom range), with previous/next and edge-case tests ([DATA_MODEL §5.3](docs/DATA_MODEL.md))
- [x] Domain: credit card statement cycle and next due date, with tests (DATA_MODEL §5.5)

### 1.2 Settings
- [x] Commands `get_settings` and `update_settings`: currency (₱ default), symbol position, decimals (locked once any amount is stored), week start, month start day, payment method field, `onboarding_completed`, `auto_update_enabled` [SET-1] [SET-2] [SET-6] [ONB-1] [UPD-3]

### 1.3 Accounts
- [x] Create, edit, list and reorder accounts, with opening balances of 0 or more [ACC-1] [ACC-2]
- [x] Credit card fields and validation [CC-1] [CC-8]
- [x] Balances calculated when requested, the net balance, and the card's amount owed, available credit, utilization, cycle spending and due date [ACC-4] [ACC-5] [CC-2] [CC-6]
- [x] Archive and unarchive, with a warning when the balance isn't 0. Delete unused accounts, and block archiving or deleting the last active one [ACC-3]

### 1.4 Categories and payment methods
- [x] Categories: list, create, edit (name, 12-color palette, curated icons), reorder, archive, unarchive, and block archiving the last active one of a kind [CAT-1] [CAT-2] [CAT-3]
- [x] Merge categories, and delete a category that has no transactions [CAT-4]
- [x] Payment methods: list, create, edit, reorder, archive, unarchive, delete unused [TXN-7]

### 1.5 Transactions
- [x] Create, edit and delete income, expense and transfer, with every validation rule from DATA_MODEL §6, including rejecting future dates [TXN-1] [TXN-2]
- [x] Duplicate: the form opens pre-filled with today's date, and saving creates the copy [TXN-2]
- [x] The list: grouped by day, filters, search, pages of 100, with the summary and day totals from the backend. An account's list includes incoming transfers [TXN-3] [TXN-4]
- [x] `get_transaction_defaults` and `get_pay_bill_defaults` ([DATA_MODEL §5.8](docs/DATA_MODEL.md)) [TXN-1] [CC-9]
- [x] Card purchases, bill payments and refunds behave as specified, with service tests, including "a card payment never changes the expense total" [CC-3] [CC-4] [CC-5] [RPT-6]

### 1.6 Dashboard backend
- [x] `get_period`, and `get_dashboard`: period, totals, balances, net balance, card summary, the 5 most recent transactions and `today`, all in one call [DSH-1] [DSH-2] [DSH-4] [DSH-5] [DSH-8]

### 1.7 Design system in code
- [x] Tokens in `globals.css` for light and dark, following the Windows setting, plus the `glass` and `glass-raised` utilities and the reduced-transparency fallback ([DESIGN_SYSTEM §2–3](docs/DESIGN_SYSTEM.md))
- [x] `AuroraBackground` and `GlassPanel`
- [x] Restyle the shadcn/ui basics: Button, Input, Select/Combobox, Dialog, Toast, Tabs, Segmented control, Date picker (follows `week_start`, US dates)
- [x] `MoneyText`, `AmountInput`, `CategoryChip`, `AccountRow`, `TransactionRow`, `StatCard`, `ProgressBar`
- [x] Empty states, skeletons (shown after 150 ms) and the startup error screen

### 1.8 App shell
- [x] Sidebar with the logo, top bar with + Add, routes, `PeriodSwitcher` with the period saved in the URL
- [x] TanStack Query hooks, where every money-related key starts with `['ledger', …]`, refreshed after every write
- [x] Shortcuts: `Ctrl+N`, `Ctrl+F`, `Ctrl+1`–`3`, `Ctrl+,`, `Alt+←/→`, `Alt+Home`

### 1.9 Screens
- [x] Dashboard ([UI_FLOWS §2](docs/UI_FLOWS.md))
- [x] Transactions screen with the filter toolbar ([UI_FLOWS §3](docs/UI_FLOWS.md))
- [x] Quick-add and edit dialog, including Save & add another and the keyboard path that saves in under 5 seconds [TXN-5]
- [x] Accounts list, new/edit account dialog, and account and credit card details. After **Delete** on the details view, remove that account's query (`queryKeys.account(id)`) and go back to `/accounts` before the ledger refresh, so the deleted account isn't fetched again and shown as "not found"
- [x] Pay bill: a transfer pre-filled with the full amount owed [CC-9]
- [x] Settings: the General, Categories and Payment methods tabs, with drag and keyboard reordering [SET-4]
- [x] First-launch setup form at `/welcome`: currency and first accounts, skippable [ONB-1]
- [x] Fixed-window fallback: open at 1280 × 800, zoomed to 88.9%, if 1440 × 900 doesn't fit the screen ([ADR 0008](docs/decisions/0008-fixed-window-size.md), [ARCHITECTURE §11](docs/ARCHITECTURE.md))

### 1.10 Automatic updates and releases
- [x] The owner generates the signing key, backs it up off this PC, and adds the two GitHub secrets. The public key goes in `tauri.conf.json` ([ARCHITECTURE §11.1](docs/ARCHITECTURE.md)) [UPD-4]
- [x] Updater backend: `tauri-plugin-updater` and its config, `check_update` and `install_update` with the 3-second check and no limit on the download, `get_app_version`, `AppError::Update`, and nothing happens in debug builds [UPD-1] [UPD-2] [UPD-4] [UPD-7]
- [x] Startup flow: "Checking for updates…" and "Updating Jobert's Vault to X…", and a failed check starts the app normally [UPD-1] [UPD-2]
- [x] Settings: the version, **Check for updates**, **Update now**, the automatic updates switch, and **Check for updates** on the startup error screen ([UI_FLOWS §6](docs/UI_FLOWS.md)) [UPD-3] [UPD-6]
- [x] `.github/workflows/release.yml`, adapted from NBSBuddy: every check from CI, plain ASCII asset names, and `JobertsVault-setup.exe`
- [x] The `/release` command (`.claude/skills/release/SKILL.md`) and the rest of `RELEASING.md`: a release, what to do when something goes wrong, the signing key, and the rehearsal. Leave out NBSBuddy's "What's new" check.
- [x] Rehearse on this PC with a separate app: starting offline, automatic update, **Update now**, a swapped installer (refused), a relabelled old release (refused), and an update that brings a migration (backup made, data intact) [UPD-1] [UPD-2] [UPD-3] [UPD-4] [UPD-5]

### 1.11 Release `v0.1.0`
- [x] Go through PRD §10 by hand on Windows 11, on both monitors
- [x] Check performance: cold start under 2 s, and the dashboard and transaction list under 300 ms with 50,000 test transactions. The glass must scroll smoothly.
- [x] `/release 0.1.0`, install it from the GitHub release, and confirm the data is in `%APPDATA%\com.jobertsvault.app\`
- [x] Prove the real path: `/release 0.1.1` with a small fix, and confirm the installed `v0.1.0` updates itself with all its data
- [x] Reminder until Phase 2: now and then, close the app and copy `jobertsvault.db`, `jobertsvault.db-wal` and `jobertsvault.db-shm` somewhere safe by hand

---

## Phase 2 · Reports & backups (`v0.2.0`)

### 2.1 Reports
- [x] Income vs expense chart over time, grouped by the period [RPT-1]
- [x] Category breakdown (8 largest plus Other) and the ranked list, with clicking through to the transactions [RPT-2] [RPT-3]
- [x] Period comparison with the "same days so far" rule and the comparison setting [RPT-4] [RPT-4a] [SET-7]
- [x] % change on the dashboard stat cards [DSH-3]
- [x] Account filter on reports [RPT-5]
- [x] Reports screen ([UI_FLOWS §8.1](docs/UI_FLOWS.md)), its sidebar item and the `Ctrl+4` shortcut
- [x] Payee suggestions that fill in the last category used [TXN-6]

### 2.2 Backups and export
- [x] Add `tauri-plugin-dialog`, scoped to folder and file pickers only
- [x] Back up now (`VACUUM INTO`, then rename the finished file) [BAK-1]
- [x] Daily automatic backup, keeping the newest 30 [BAK-2] [BAK-3]
- [x] Restore: check the file, make a safety copy, swap the database, reopen [BAK-4]
- [x] Export to CSV (UTF-8 with BOM) [BAK-6]
- [x] Backup settings tab, plus a warning when the last backup is more than 7 days old [BAK-7] [SET-3]
- [x] Release `v0.2.0` with `/release`, and test a real restore on a second Windows user account

---

## Phase 3 · Planning (`v0.3.0`)

- [x] Migration `0002_planning.sql` (DATA_MODEL §4)
- [x] Domain: recurrence dates calculated from `start_date`, with the end-of-month and Feb 29 tests (DATA_MODEL §4.1)
- [x] Recurring rules: create, edit, pause, delete, with auto or confirm mode [REC-1] [REC-2] [REC-3] [REC-5]
- [x] Process recurring rules at startup and when the date changes, never creating a date twice [REC-4]
- [x] Review due items: Post, Edit & post, Skip (UI_FLOWS F10)
- [x] Recurring screen
- [x] Future-dated transactions and the Upcoming section: lift the Phase 1 date rule, and keep them out of every total until their date arrives ([DATA_MODEL §5.2](docs/DATA_MODEL.md)) [TXN-8]
- [x] Budgets for a category or all spending, weekly, monthly or yearly [BUD-1] [BUD-4]
- [x] Budget progress with amber and red thresholds, the Budgets screen, and budgets on the dashboard [BUD-2] [BUD-3] [DSH-6]
- [x] Goals linked to an account, with progress and the monthly amount needed [GOL-1] [GOL-2] [GOL-3]
- [x] Mark goals achieved and archive them, plus the Goals screen [GOL-4]
- [x] Coming up in the next 7 days on the dashboard [DSH-7]
- [x] Card due-date banner with Pay bill [CC-7]
- [x] The Recurring, Budgets and Goals items appear in the sidebar
- [x] Recurring service tests: none missed and none duplicated after the app was closed for 3 months
- [x] Release `v0.3.0` with `/release`

---

## Phase 4 · Loans & forecast (`v0.4.0`)

- [x] Docs first:
  - DATA_MODEL: the loans, loan payments, payslip and payday-flag schema, migration `0003`, the seeded categories and their colors, validation, and the rules for pay windows, Safe to spend and the Debt-free figures
  - UI_FLOWS: the sidebar, the dashboard's Phase 4 additions, the Debt-free and Forecast screens, and flows for adding a loan, paying one and recording a payslip
  - ARCHITECTURE: the command catalog, routes and query keys
  - DESIGN_SYSTEM: the Overdue state and any new component
  - `docs/design/` previews, kept in sync (docs/README)
  - CLAUDE.md's "Domain rules that are easy to get wrong"
  - ADR 0011 (loans are lists of scheduled payments, not accounts), with the decision record list in `docs/decisions/README.md`, `docs/README.md` and `README.md`
- [x] Migration `0003_loans_payroll.sql` (DATA_MODEL), which also adds the Loan and deduction categories a database doesn't have yet (PRD Appendix A) [PAY-3]
- [x] Loans: create, edit, archive and delete, with payments typed row by row, "a loan I already have" and "paid before" rows [LOAN-1] [LOAN-2]
- [x] Mark paid: records the expense, unpaid payments never count, Overdue after the date, with service tests [LOAN-3]
- [x] Debt-free figures: debt-free date, totals, progress per loan, interest cost, money freed up and the loan-free streak, with domain tests [LOAN-5] [LOAN-6] [LOAN-7] [LOAN-8]
- [x] Debt-free screen, the Add loan form and its sidebar item [LOAN-1] [LOAN-5] [LOAN-6] [LOAN-7] [LOAN-8]
- [x] Dashboard: loan banners with Pay and the "move money first" hint, and "Loans left" under the net balance [LOAN-4] [LOAN-11]
- [x] Paydays and payslips: the payday switch on income rules, the payslip form with deduction lines, and Record now up to 3 days early [PAY-1] [PAY-2] [PAY-4]
- [x] Domain: pay windows, expected pay and the 12-month look-ahead, with tests for bills on a payday, card statements, a window that runs short and the lowest-of-3 rule [SAFE-1] [SAFE-2] [SAFE-3] [SAFE-4] [SAFE-5]
- [x] `get_forecast` and the dashboard Safe to spend card [SAFE-6]
- [x] Forecast screen with Pay windows and Months, and its sidebar item [SAFE-7]
- [x] Before you borrow, and the confirm step when adding a new loan [LOAN-9] [LOAN-10]
- [x] Smart goal target dates: the monthly room from the forecast, the suggested earliest date, and refusing a sooner one [GOL-5] [GOL-6]
- [x] Goals follow the forecast: a save that makes a goal's date unrealistic moves it by itself, with a note, and Behind on the goal card [GOL-7]
- [x] Credit card spending levels: soft, mid and hard per statement cycle, migration `0004`, the warnings, and "Spend anyway?" at the hard level [CC-10] [CC-11]
- [x] Test every Phase 4 feature on a copy of the installed app's data with the owner's real pay schedule, log every bug and issue, and fix them. The copy and the log stay out of the repo.
- [x] Release `v0.4.0` with `/release`, then set up the real loans and paydays in the installed app and delete the old Loan-category upcoming transactions and recurring rules, so no payment counts twice

---

## Phase 5 · Check-in & polish (`v1.0.0`)

### 5.0 Appearance
These come first, so every screen built after them is checked in both themes and with transparency off.
- [x] Theme switch: system, light or dark [SET-5]
- [x] Reduce transparency switch [SET-8]
- [x] Overdue banner in dark mode: its `--danger` tint reads as plain glass over the aurora, with only the icon red, while the amber warning banner is clearly tinted. Fix the tint in DESIGN_SYSTEM §9.1 first, and re-check its contrast (left from Phase 4) [LOAN-4]

### 5.1 Check-in and Vault level
The owner approved the plan on 2026-11-17 ([ADR 0012](docs/decisions/0012-required-check-in.md), [ADR 0013](docs/decisions/0013-levels-are-milestones.md)), and tuned the stats and levels the same day (DATA_MODEL §9 items 128–135). The rules are DATA_MODEL §4.9 and §5.19–5.23, and the screens are UI_FLOWS §8.7–8.8. The first ten tasks make the feature work. The five after them each stand alone, so one can slip without breaking the rest.

- [x] Docs first:
  - PRD: goal 8, §7.17 Check-in (CHK-1 to CHK-9), §7.18 Vault level (LVL-1 to LVL-8), the non-goals, user stories and decision log
  - DATA_MODEL: the `checkins` table and migration `0005`, `goals.moved_on` and `moved_from`, the rules for due periods, the six stats, the levels and the next best move, focus offers and grading, wins, personal bests and streaks, and validation
  - UI_FLOWS: the Check-in and Level screens, the dashboard's focus strip, the sidebar item and level chip, and flows F17 and F18
  - ARCHITECTURE: the command catalog, routes, the check-in guard, query keys, the startup order and the tests that must exist
  - DESIGN_SYSTEM: the `StepIndicator`, `StatHexagon`, `LevelBadge`, `LevelPath`, `FocusStrip` and focus offer card, the icons and the level-up moment
  - ADR 0012 (the check-in is required, and never blocks a save) and ADR 0013 (levels are milestones, not points), with the decision record lists
  - CLAUDE.md's "Domain rules that are easy to get wrong", and README.md
- [x] `docs/design/` previews: draw the Check-in screen (the Card, Balance check, Stats and level, and Pick a focus steps), the Level screen, the dashboard's focus strip and the sidebar's level chip in `ui-flows.html`, and the six new components in `design-system.html`, in light and dark (docs/README)
- [x] Migration `0005_checkins.sql` (DATA_MODEL §4.9, §4.4), and the domain rule for which periods are due, with tests: a Monday week start, `month_start_day` above 1, a week and a month due together, January and the year, three weeks unopened, a period already finished, and a database with no transactions [CHK-1] [CHK-5]
- [x] Domain: the six stats and their reason codes, with a test at both ends of every scale and for each "none" case (DATA_MODEL §5.20) [LVL-1]
- [x] Domain: the level ladder, the ring and the next best move, with a test for every level, for a drop, and for a condition about something the user doesn't have (DATA_MODEL §5.21) [LVL-2] [LVL-4]
- [x] Domain: focus offers, grading and the cap state, with tests for each of the five kinds, a `void` loan focus and the 80% and over boundaries (DATA_MODEL §5.22) [CHK-7] [CHK-8]
- [x] Domain: the win, personal bests, both streaks, the trend history and the focus record, with tests (DATA_MODEL §5.23) [CHK-6] [LVL-7] [LVL-8]
- [x] Service, repo and commands: `get_checkin`, `complete_checkin` and `get_vault_status`, `focuses` on `get_dashboard`, a focus counted as using its category or card and moved by a category merge, the `currency_decimals` lock, and GOL-7 recording `moved_on` and `moved_from`. Service tests: Finish writes every row in one database transaction, a second Finish is refused, a focus that isn't an offer is refused, a cap counts everyday spending only (no loan payments, recurring dates or payslip deductions), and a graded focus keeps its grade after an old transaction is edited [CHK-1] [CHK-3] [CHK-4] [CHK-5] [CHK-7] [LVL-1] [LVL-2]
- [x] Check-in screen at `/check-in` with the `StepIndicator`, every step, the route guard and the startup order. It can't be closed, Ctrl+N opens over it and its figures refresh after a save, a failed load opens the app normally, and a failed Finish reloads the offers and offers "Open the app anyway" for that session, with the check-in also asked for at midnight (UI_FLOWS §8.7, F17, ADR 0014) [CHK-2] [CHK-3] [CHK-4] [CHK-5] [CHK-6] [CHK-7]
- [x] Level screen at `/level` with the `LevelBadge`, `LevelPath` and `StatHexagon`, the next best move and the streaks, plus its sidebar item (UI_FLOWS §8.8) [LVL-3] [LVL-4] [LVL-7]
- [x] Sidebar level chip with its ring [LVL-5]
- [x] Dashboard focus strip, and the warning toast when a save takes a cap to 80% of its target or past it. Count the dashboard's blurred panels with every banner showing first: past the budget, the rows go flat in the Safe to spend card instead (UI_FLOWS §2, F18). It was past the budget, so the rows were built in the card [CHK-8]
- [x] Focus record and stat trend lines on the Level screen [LVL-8]
- [x] Level-up moment in the check-in's Stats and level step, skipped with `prefers-reduced-motion` [LVL-6]
- [x] Pay bill, Pay and Record now inside the check-in, opening the existing forms over it [CHK-9]
- [x] Test the check-in and the Vault level on a copy of the installed app's data: finish a merged, a weekly and a monthly check-in (the January step is covered by service tests, since the real app can't be given a January date), and check that every stat and the level read right for the real figures (a formula that doesn't is changed in DATA_MODEL §5.20–5.21 first). If the monthly check-in feels long, fold Card into Loans and bills. Log every bug and issue, and fix them. The copy and the log stay out of the repo.

### 5.2 Polish
The first four were found while testing Phase 4 on the owner's data and left for this phase, like the overdue banner in 5.0. None is a bug that loses or miscounts money. Each one updates its doc first.
- [x] Card edit form: "Amount owed now" shows the opening amount, not what the card owes today, and UI_FLOWS §5.2 says otherwise. Settle which is right with the owner, then make the doc and the form agree. The edit form now says "Opening amount owed", with what's owed today under it [CC-1] [CC-8]
- [x] Add loan form: a running total of the typed payment rows, worked out by the backend, to check against the lender app before saving. It shows what's still to pay too, once any row counts as paid [LOAN-1]
- [x] Goal dialog and goal card show two monthly figures for one date: the too-soon message's "saving about ₱X a month" (the monthly room) and the card's "Save ₱Y/month" (what the date needs). Make the wording tell them apart. The dialog and the too-soon message now call the room "the most you could set aside", and the card says "to reach it on time" [GOL-3] [GOL-6]
- [x] HMO preset deduction category, added by a new migration to a database that doesn't have one yet, like Phase 4's categories. Migration `0006_hmo_category.sql` leaves one the user made as it is, and the payslip form lists HMO with the other deductions [PAY-3]
- [x] `?` opens the keyboard shortcut help dialog, and every shortcut is reviewed, the check-in's included. `?` works on the check-in too. The review found one wrong key: Alt+← on Pick a focus also moved the pick
- [x] Accessibility pass: focus order, screen reader labels, contrast re-check of any changed tokens. It covers the check-in, the hexagon's hidden table, the level path and the level chip
- [x] Performance pass on the glass UI with a full year of data, with `get_checkin` and `get_vault_status` added to the 50,000-transaction check ([ARCHITECTURE §12](docs/ARCHITECTURE.md))
- [x] Level chip takes over the sidebar's Level item, which is removed: the chip always shows (a placeholder while the status loads or fails), is tinted on `/level` like the current screen, and has a "Vault level" tooltip (UI_FLOWS §1, item 101). It replaces installer polish, which the owner dropped on 2026-11-23 (PRD decision log) [LVL-5]
- [x] Review all docs against the shipped app, and update any that drifted
- [x] Release `v1.0.0` with `/release`, then finish a real weekly and monthly check-in in the installed app. Released on 2026-11-23, and the installed app updated itself with its data intact. The weekly check-in for Nov 16–22 is finished. The owner closed the phase before the first monthly one, which can't come due before Dec 1 (2026-11-23)

---

## Phase 6 · Borderless window (`v1.1.0`)

The owner planned it on 2026-12-01 ([ADR 0015](docs/decisions/0015-borderless-window.md)). The rules are PRD §7.19, UI_FLOWS §1 and DESIGN_SYSTEM §9.2 (`WindowControls`). The content stays 1440 × 900, and nothing touches money, the database or the check-in's rules.

- [x] No Windows title bar: `decorations: false`, `WindowControls` (Minimize and Close) at the end of the top bar, the drag areas, the three window permissions, and the window-fit tests measured without a title bar [WIN-1] [WIN-2]
- [x] Review every doc against the shipped app, and update any that drifted [WIN-1] [WIN-2]
- [x] Release `v1.1.0` with `/release`, then use it in the installed app: it opens borderless, moves by the top bar, sidebar header and aurora, and minimizes and closes from its own buttons. Released on 2026-12-01, and the installed app updated itself with its data intact. The owner checked it opens with no title bar and keeps its shadow and rounded corners, moves by the top bar, sidebar header and aurora, and minimizes and closes from its own buttons (2026-12-01)

---

## Phase 7 · Backlog fixes (`v1.1.1`)

The owner planned it on 2026-12-01 from the whole Backlog ([ADR 0016](docs/decisions/0016-check-in-escape-on-failed-load.md)). The rules are PRD §7.17 (CHK-10, CHK-11) and §14, UI_FLOWS §8.7 and §11 items 104–106, and DESIGN_SYSTEM §9.1. Nothing touches money, the database or a Rust command. A Rust panic is left out (ADR 0016).

- [x] The check-in's way out when it can't load or draw: **Open the app anyway** beside Retry on its error state, and a route error page on `/check-in` with the top bar, **Reload** and **Open the app anyway** [CHK-10]
- [x] Toasts over the check-in open bottom centre, and a Windows Narrator check that an error toast is read once [CHK-11]
- [x] Check-in and focus wording: "You paid what's due.", "spent this week so far", and a card-level focus named by its week or month with "highest cycle" progress [CHK-3] [CHK-7] [CHK-8]
- [x] Match `docs/design/design-system.html` and `vault.css` to the shipped app, measured in the running dev app
- [x] Match `docs/design/ui-flows.html` to the shipped app, screen by screen, Phase 7's changes included
- [x] Review every doc against the shipped app, and update any that drifted [CHK-10] [CHK-11]
- [x] Release `v1.1.1` with `/release`, then use it in the installed app: it updated itself with its data intact, and the next check-in opens its toasts bottom centre. Released on 2026-12-02, and the installed app updated itself with its data intact. The owner checked that it shows 1.1.1, and that a real check-in on it opened its toasts bottom centre (2026-12-02)

---

## Phase 8 · Card statements (`v1.2.0`)

The owner planned it on 2026-12-02, after paying a statement in full and still seeing the rest of the card's balance as "payment due in 2 days". The rules are PRD §7.2 (CC-12 to CC-14) and §14, DATA_MODEL §5.5, §5.8, §5.19 and §9 item 150, UI_FLOWS §2, §5, F2, §8.7 and §11 item 107, DESIGN_SYSTEM §6 and §9.1, and [ADR 0017](docs/decisions/0017-card-bills-follow-the-statement.md). No schema change and no migration: the latest statement is worked out from the balances with the forecast's `latest_bill` (DATA_MODEL §5.14), and nothing is stored.

- [x] The latest statement in the backend: each card summary's `statement` and its next due date, `cardsDue` from the statement with overdue ones, Pay bill's amount from the statement, and the Bills stat's overdue cards read from the same `statement` [CC-12] [CC-13] [CC-14]
- [x] The statement in the app: the card banners' "to pay" wording and the overdue `danger` banner, the Last statement row and overdue due date on the card's details, "Overdue since" on the account rows, the statement line on the check-in's Card step, and the `docs/design/` previews to match [CC-12] [CC-14]
- [x] Review every doc against the shipped app, and update any that drifted [CC-12] [CC-13] [CC-14]
- [x] Release `v1.2.0` with `/release`, then use it in the installed app: it updated itself with its data intact, the paid Maribank Credit statement shows as Paid with no card banner, and Pay bill fills in the amount owed. Released on 2026-12-02, and the installed app updated itself with its data intact. The owner checked that the paid Maribank Credit statement shows as Paid with no card banner, and that Pay bill fills in the amount owed (2026-12-02)

---

## Backlog

Found but not planned yet. `/cycle` reads this list first, and an item moves into a phase when the owner picks it.

Nothing yet: Phase 7 took every item.

---

## Not planned

The PRD §3 non-goals stay out of scope unless the PRD is changed first: bank sync, statement import, receipts, multiple users, cloud sync, multiple currencies, investments, tax, other platforms, and split transactions. The same goes for the check-in's non-goals: points for using the app, reminders while the app is closed, editable stat formulas, and reopening a past check-in. The polished onboarding (ONB-2) was dropped on 2026-11-17.
