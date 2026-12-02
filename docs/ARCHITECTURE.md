# Architecture: Jobert's Vault

| | |
|---|---|
| **Status** | Approved v1.3 |
| **Last updated** | 2026-12-02 |
| **Related docs** | [PRD.md](PRD.md), [DATA_MODEL.md](DATA_MODEL.md) |

---

## 1. System overview

Jobert's Vault is a single **Tauri 2** desktop app. The window shows a React UI inside Windows' built-in browser engine (WebView2). The UI talks to a Rust backend through Tauri's **IPC** (inter-process communication) layer. The Rust backend owns the SQLite database file.

```
┌───────────────────────────── Jobert's Vault.exe ─────────────────────────────┐
│                                                                              │
│  ┌──────────── Frontend (WebView2) ────────────┐                             │
│  │ React + TypeScript                          │                             │
│  │  screens ─▶ hooks (TanStack Query) ─▶ api/  │                             │
│  └───────────────────────────│─────────────────┘                             │
│                              │ invoke("create_transaction", {...})  JSON     │
│                              ▼                                               │
│  ┌──────────── Backend (Rust) ─────────────────────────────────────────────┐ │
│  │ commands/   thin Tauri command handlers (one place for parsing and      │ │
│  │             error mapping)                                              │ │
│  │     │                                                                   │ │
│  │ services/   business rules: validation, database transactions,          │ │
│  │     │       working out balances and totals                             │ │
│  │     ├──────▶ domain/  pure logic with no database: Money, Period,       │ │
│  │     │                 comparison, card cycle, recurrence                │ │
│  │ repo/       SQL only (rusqlite)                                         │ │
│  └─────│───────────────────────────────────────────────────────────────────┘ │
│        ▼                                                                     │
│   %APPDATA%\com.jobertsvault.app\jobertsvault.db   (SQLite, WAL mode)        │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Core rules**
1. **The frontend never runs SQL** and never calculates money totals. It displays what the backend returns.
2. **All business logic lives in Rust**: the `services` layer, plus the pure `domain` layer, which has no database access.
3. **No network, with one exception.** The only connection is the updater, running in Rust, to this project's GitHub releases ([ADR 0010](decisions/0010-automatic-updates.md)). No HTTP plugin is installed, and the content security policy (CSP) blocks all outgoing connections from the UI (§10).

## 2. Technology choices

| Layer | Choice | Why |
|---|---|---|
| App shell | **Tauri 2** | Small installer (about 10 MB), low memory use, Rust backend, uses the WebView2 engine that ships with Windows 10 and 11 |
| UI framework | **React 19 + TypeScript** | Largest library ecosystem (charts, forms, accessible components), and the best supported by AI coding tools |
| Build tool | **Vite**, with `@vitejs/plugin-react` | Default for Tauri projects; fast reloading while developing |
| Styling | **Tailwind CSS 4**, with `@tailwindcss/vite` | Design tokens map directly to CSS variables. The style is Glassmorphism 2.0, built from `glass` / `glass-raised` utilities and `backdrop-filter` (see DESIGN_SYSTEM.md) |
| Font | **@fontsource/sora** (400, 600, 700) | The UI typeface, bundled into the app so no font is ever downloaded. It has tabular digits. It has no ₱ sign, so ₱ comes from the Segoe UI fallback (DESIGN_SYSTEM §4). |
| Components | **shadcn/ui** (built on the `radix-ui` package), with `clsx`, `tailwind-merge` and `class-variance-authority` | Accessible, keyboard-friendly building blocks that are copied into the repo, so they're ours to change. shadcn's toast asks for `next-themes`: don't add it, because the app sets the `.dark` class itself (DESIGN_SYSTEM §3.5). |
| Date picker | **react-day-picker + date-fns** | The shadcn/ui calendar. `Date` objects stay inside the picker: `lib/dates.ts` converts them to `'YYYY-MM-DD'` strings before anything else sees them. |
| Combobox | **cmdk** | The shadcn/ui combobox, with type-to-filter |
| Toasts | **sonner** | The shadcn/ui toast |
| Reordering | **@dnd-kit** (`core`, `sortable`, `utilities`) | Drag with the mouse, plus built-in keyboard and screen reader support |
| Icons | **lucide-react** | Matches the icon names stored on categories |
| Server state | **TanStack Query** | Caching, loading and error states, and refreshing data after changes |
| Routing | **React Router** | Simple routes, with the selected period kept in the URL |
| Forms | **react-hook-form + zod**, joined by `@hookform/resolvers` | Fast, keyboard-friendly forms with type-safe validation |
| Frontend tests | **Vitest, Testing Library** (`@testing-library/react`, `@testing-library/dom`), **jsdom** | Fast unit and component tests (§9) |
| Linting | **ESLint** (`@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`), **Prettier** | Consistent TypeScript and catches common mistakes (§13) |
| Charts (Phase 2) | **Recharts** | Built for React, and covers the bar, line and donut charts we need |
| Database driver | **rusqlite** (`bundled` feature) | SQLite is compiled into the app, so its version is always the same. It's synchronous, simple and fast. Pin it to the version `rusqlite_migration` supports, currently `0.40`. Newer releases fail to build alongside it. |
| Migrations | **rusqlite_migration** (`2.6`) | Tracks the schema version in `PRAGMA user_version` |
| Dates | **chrono** | Date arithmetic and the local "today" |
| Errors | **thiserror** | A typed `AppError` enum |
| Serialization | **serde** | Converts data to and from JSON for IPC. Fields are renamed from `snake_case` to `camelCase` for the frontend. **serde_json** is a direct dependency only because `tauri::generate_context!()` needs it once `tauri.conf.json` has a `plugins` section. |
| Rust → TS types | **ts-rs** | Generates TypeScript types from Rust structs, so the two sides can't drift apart |
| Updates | **tauri-plugin-updater** (`2`, with default features off and `native-tls`, `system-proxy` and `zip` on) | Downloads and verifies signed updates (§11.1). Stay on version `2`, because crates.io's newest is a `3.0.0` alpha. |
| Release builds | **tauri-apps/tauri-action** (`v0`, GitHub Actions only) | Builds and signs the installer, and writes `latest.json` (§11.1) |
| File dialogs (Phase 2) | **tauri-plugin-dialog** (`2`) and its JavaScript half **@tauri-apps/plugin-dialog** | Folder and file pickers for backup, restore and export. The frontend may use only the open and save pickers (§10). After a pick, the plugin adds the path to two scopes: the fs plugin's, which does nothing because that plugin is never registered (its crate is only a dependency, so no fs command exists), and the asset protocol's, which is off (no `protocol-asset` feature or `assetProtocol` setting). Turning the asset protocol on would let the page read every picked path, so don't. |

Exact versions are pinned in `Cargo.lock` and `package-lock.json`, and upgraded on purpose rather than automatically.

## 3. Repository layout

```
jobertsvault/
├─ README.md  CLAUDE.md  ROADMAP.md  RELEASING.md  WORKFLOW.md
├─ docs/                           # PRD, DATA_MODEL, ARCHITECTURE, DESIGN_SYSTEM, UI_FLOWS
│  ├─ decisions/                   # decision records 0001–0017 (see docs/decisions/README.md)
│  └─ design/                      # visual previews of the design system and UI flows
├─ assets/brand/                   # logo.svg, one-color marks, app-icon-1024.png
├─ .cargo/config.toml              # tells ts-rs to write to src/bindings/ (§4.6)
├─ .claude/skills/                 # release/ (the /release command, §11.1); cycle/ and task/ (how a release cycle is planned and each task is built, with the dev-app driver in task/tools/)
├─ .github/workflows/              # ci.yml (the checks in §9), release.yml (§11.1)
├─ package.json  package-lock.json  components.json  eslint.config.js  .prettierignore
├─ vite.config.ts  tsconfig.json  tsconfig.node.json
├─ src/                            # ── Frontend ──
│  ├─ main.tsx  App.tsx  routes.tsx
│  ├─ api/                         # one typed wrapper per Tauri command (the only place that calls invoke)
│  │  ├─ accounts.ts  transactions.ts  categories.ts  paymentMethods.ts  dashboard.ts  period.ts
│  │  ├─ settings.ts  system.ts  reports.ts  backup.ts  recurring.ts  budgets.ts  goals.ts
│  │  ├─ loans.ts  payslips.ts  forecast.ts  checkin.ts
│  │  ├─ window.ts                 # Phase 6: minimize, close (getCurrentWindow), the only other @tauri-apps/api import
│  │  └─ client.ts                 # invoke wrapper + AppError handling
│  ├─ bindings/                    # ⚙ generated by ts-rs; never edit by hand
│  ├─ hooks/                       # useAccounts, useTransactions, useDashboard, … (TanStack Query)
│  ├─ features/                    # screens, one folder each; categories and payment methods are Settings tabs
│  │  ├─ dashboard/  transactions/  accounts/  settings/  onboarding/
│  │  ├─ reports/  recurring/  budgets/  goals/  loans/  forecast/
│  │  ├─ check-in/  level/         # Phase 5: the required check-in and the Level screen
│  ├─ components/                  # From Phase 5 also StatHexagon.tsx, LevelBadge.tsx, LevelPath.tsx, FocusRows.tsx, ShortcutHelp.tsx and FollowReduceTransparency.tsx; from Phase 6 WindowControls.tsx; from Phase 8 StatementText.tsx
│  │  ├─ ui/                       # shadcn/ui building blocks
│  │  └─ MoneyText.tsx  AmountInput.tsx  PeriodSwitcher.tsx  QuickAddDialog.tsx …
│  ├─ lib/
│  │  ├─ money.ts                  # parse and format minor units (the only place that does this)
│  │  ├─ dates.ts                  # formatting 'YYYY-MM-DD' for display, and date picker conversion
│  │  ├─ categoryIcons.ts          # the curated icon list (DESIGN_SYSTEM §6)
│  │  ├─ vault.ts                  # Phase 5: the level names and the move, reason and level-drop wording
│  │  ├─ shortcuts.ts              # Phase 5: the keyboard shortcuts (UI_FLOWS §10), read by useShortcuts and the ? dialog
│  │  ├─ queryKeys.ts  queryClient.ts  theme.ts  …
│  │  └─ utils.ts                  # cn(), the class name helper shadcn/ui expects
│  ├─ styles/globals.css           # design tokens (CSS variables)
│  └─ test/                        # Vitest setup.ts, plus render.tsx and fixtures.ts for tests
└─ src-tauri/                      # ── Backend ──
   ├─ Cargo.toml  tauri.conf.json
   ├─ capabilities/default.json    # the minimum permissions the frontend needs
   ├─ migrations/                  # 0001_initial.sql  0002_planning.sql  0003_loans_payroll.sql  0004_card_spend_levels.sql  0005_checkins.sql  0006_hmo_category.sql
   └─ src/
      ├─ main.rs                   # entry point
      ├─ lib.rs                    # builds the app, registers commands, startup steps
      ├─ state.rs                  # AppState { db: Mutex<Connection>, … }
      ├─ error.rs                  # AppError, and how it's serialized
      ├─ log.rs                    # appends to the error log (§4.4)
      ├─ updater.rs                # check and install through tauri-plugin-updater (§11.1); Tauri-specific, so not a service
      ├─ test_support.rs           # TempDir and the fixed now() for tests (§9)
      ├─ db/  mod.rs  migrations.rs  seed.rs
      ├─ domain/                   # pure, unit-tested, no database
      │  ├─ money.rs  period.rs (with the comparison window)  card_cycle.rs  account.rs  category.rs
      │  ├─ report.rs  csv.rs  backup.rs  recurrence.rs  budget.rs  goal.rs  window.rs
      │  ├─ loan.rs  forecast.rs   # Phase 4: loan figures, pay windows, card bills, safe to spend
      │  ├─ checkin.rs  stats.rs  levels.rs  focus.rs   # Phase 5: due periods, wins and streaks; the six stats; the ladder; focus offers and grading
      ├─ repo/                     # SQL only, one module per table; recurring.rs has both recurring tables
      │  ├─ accounts.rs  categories.rs  payment_methods.rs  transactions.rs  settings.rs
      │  ├─ recurring.rs  budgets.rs  goals.rs  loans.rs (both loan tables)  checkins.rs
      ├─ services/                 # rules + database transactions
      │  ├─ accounts.rs  categories.rs  payment_methods.rs  transactions.rs  dashboard.rs  period.rs
      │  ├─ settings.rs  system.rs  reports.rs  backup.rs  export.rs  recurring.rs  budgets.rs  goals.rs
      │  ├─ loans.rs  payslips.rs  forecast.rs  vault.rs (the stats, level and focus state)  checkin.rs
      │  ├─ perf.rs                # the 50,000-transaction check (§12)
      └─ commands/                 # #[tauri::command(async)] wrappers, one module per area
```

## 4. Backend design

### 4.1 Layers

| Layer | Allowed to | Not allowed to |
|---|---|---|
| `commands` | Convert input data (DTOs), call one service function, return `Result<T, AppError>` | Contain business rules or SQL |
| `services` | Validate input, open a database transaction, call the repo and domain layers, build response DTOs | Contain raw SQL text or anything Tauri-specific |
| `domain` | Do pure calculations on plain values | Do any input/output: no database, files or clock (the date `today` is passed in) |
| `repo` | Run parameterized SQL and map rows to structs | Contain business rules |

`domain` and `services` never read the system clock directly. "Today" and, for `created_at` / `updated_at`, the current time `now` are passed in as values, so tests can fix them. The command layer gets them from `chrono::Local::now().date_naive()` and `chrono::Utc::now()`.

### 4.2 Key domain types

```rust
pub struct Money(pub i64);             // minor units; checked arithmetic, never f64
pub enum Decimals { Zero, Two }        // currency_decimals, for Money::parse and Money::to_plain
pub enum PeriodKind { Day, Week, Month, Year, Custom }
pub struct Period { kind: PeriodKind, start: NaiveDate, end: NaiveDate }   // inclusive; private fields, read by kind()/start()/end()
pub struct PeriodSettings { week_start: Weekday, month_start_day: u32 }
impl Period {
    fn containing(kind, anchor, &PeriodSettings) -> Option<Period>;   // DATA_MODEL §5.3; None for Custom
    fn custom(start, end) -> Option<Period>;                          // None when end < start
    fn previous(&self, &PeriodSettings) -> Option<Period>;            // every fn is None past chrono's date range
    fn next(&self, &PeriodSettings, today) -> Option<Period>;         // None when it would start after today
}
fn comparison_window(current: &Period, &PeriodSettings, today, mode: ComparisonMode) -> Option<Period>; // §5.4
fn percent_change(current: Money, compare: Money) -> Option<i64>;  // tenths of a percent; None when compare is 0 (§5.4)
pub struct CardCycle { start: NaiveDate, end: NaiveDate, due: NaiveDate }  // end = statement closing date
fn card_cycle(statement_day: u8, due_day: u8, today: NaiveDate) -> Option<CardCycle>;     // §5.5; None past chrono's range
fn card_statement(card: &CardState, added_on, active: bool, today) -> Option<CardStatement>;  // Phase 8 (domain/card_cycle.rs), §5.5: from latest_bill, C₀, D₀ and the cycle's end: closed_on, due_on, amount, left, known, overdue, and (never sent) owing and the card's due date. It replaces reminder_days
fn card_figures(balance: Money, credit_limit: Money) -> CardFigures;  // amount owed, available credit, utilization % (§5.1)
fn bars(period: &Period, &PeriodSettings) -> Option<(Grain, Vec<(NaiveDate, NaiveDate)>)>;  // the chart's bars (DATA_MODEL §5.9)
fn share(part: Money, total: Money) -> i64;                       // tenths of a percent, rounded half up (§5.10)
fn slices(ranked: &[(i64, Money)]) -> Option<Vec<(Option<i64>, Money)>>;  // the 8 largest, then Other

// Phase 4 (domain/loan.rs and domain/forecast.rs; the rules are DATA_MODEL §5.11–5.16)
fn figures(payments: &[Payment], amount_borrowed: Option<Money>) -> LoanFigures;      // one loan: left, paid, % paid, next, interest
fn summary(loans: &[LoanInput], today, &PeriodSettings) -> Option<LoanSummary>;        // §5.11: every loan together, the debt-free date and the streak
fn horizon_end(today) -> Option<NaiveDate>;                                              // §5.12: the day before the same date a year on
fn pay_windows(paydays: &[NaiveDate], today, horizon_end: NaiveDate) -> Vec<PayWindow>;  // §5.12
fn expected_pay(recent_nets: &[Money], estimate: Money) -> Money;                       // §5.13: the lowest
fn effect(flow: Flow, from: Place) -> Option<Effect>;   // §5.15: what a future row or recurring date does (in, out, a card charge or refund)
fn first_statement(statement_day, due_day, today) -> Option<(NaiveDate, NaiveDate)>;    // §5.14: D₀ and C₀, the latest statement
fn latest_bill(card: &CardState) -> Money;                                               // §5.14: what's left to pay on the latest statement (Phase 8: §5.5's left)
fn card_bills(card: &CardState, charges: &[(NaiveDate, Money)], today, horizon_end) -> Vec<Movement>; // §5.14
fn rows(money_now, today, spans: &[PayWindow], movements: &[Movement]) -> Vec<Row>;     // start, in, out and left per window or month
fn forecast(money_now, today, windows: &[PayWindow], movements: &[Movement]) -> Option<Forecast>; // §5.15: safe to spend, per day, held back, short

// Phase 5 (domain/checkin.rs, stats.rs, levels.rs and focus.rs; the rules are DATA_MODEL §5.19–5.23)
fn due_periods(today, &PeriodSettings, done: &[(PeriodKind, NaiveDate)], earliest_transaction: Option<NaiveDate>) -> DuePeriods; // §5.19: the week, month and year due; shown() is the one on screen
fn stats(input: &StatInputs) -> Stats;                         // §5.20: Habit and five Option<Stat>, each a score and its reason code; plain numbers in, no database
fn levels(facts: &LevelFacts, input: &StatInputs) -> Levels;   // §5.21: the level, the next level's conditions, the ring and the next best move
fn offers(facts: &OfferFacts, stats: &Stats) -> Vec<Focus>;    // §5.22: 1 to 3, lowest stat first
fn grade(ended: &Ended) -> FocusResult;                        // §5.22: kept, missed or void, from what the focus's kind measured
fn cap(actual: Money, target: Money) -> CapProgress;           // §5.22: the percent, and ok, near or over
fn win(facts: &WinFacts) -> Option<Win>;                       // §5.23
fn personal_best(shown: PeriodTotals, earlier: &[PeriodTotals]) -> Option<PersonalBest>; // §5.23, over best_periods()
fn on_time(period_end, completed_on) -> bool;                  // §5.20, §5.23: completed_on ≤ period_end + 3
fn checkin_streak(today, &PeriodSettings, week_rows: &[(NaiveDate, NaiveDate)]) -> i64;  // §5.23: each week row's start and completed_on
fn focus_streak(latest_first: impl IntoIterator<Item = FocusResult>) -> i64;            // §5.23, passing over void
fn focus_record<T>(latest_first, result) -> Vec<T>;            // LVL-8: the 8 latest graded, void left out
fn history<T>(rows, completed_on) -> Vec<T>;                   // LVL-8: one per completed_on, the 12 latest, oldest first
```

### 4.3 Database access

- **One SQLite connection** stored in `AppState` behind a `Mutex`. With a single user and queries that take milliseconds, this is simpler than a connection pool and avoids write conflicts.
- **Every command is declared `#[tauri::command(async)]`**, and a test in `commands/` fails if one isn't. Tauri runs a plain command on the main thread, which also draws the window, so a slow query, or a wait for the connection's `Mutex`, would freeze it. With `async`, a normal `fn` runs on a worker thread of Tauri's async runtime and can still borrow `State`. (An `async fn` that borrows `State` must return a `Result`.) Database calls take milliseconds, so briefly holding a worker is fine. Work that can take seconds, such as backup and restore (Phase 2), runs inside `tauri::async_runtime::spawn_blocking` so it doesn't hold up the runtime's few workers.
- Settings applied when the connection opens: `foreign_keys = ON`, `journal_mode = WAL`, `busy_timeout = 5000`, `synchronous = NORMAL`.
- **Every write runs inside a database transaction.** One change, such as merging categories or posting a recurring occurrence, is always one transaction.
- Queries always use **bound parameters**. Values are never pasted into SQL text.
- Balances and totals are calculated **when they're requested**, using the indexes (DATA_MODEL §3.4). Nothing is cached in the database, so a balance can never go stale. 50,000 rows add up in a few milliseconds.

### 4.4 Errors

```rust
#[derive(thiserror::Error, Debug, Serialize)]
#[serde(tag = "code", rename_all = "snake_case")]
pub enum AppError {
    Validation { field: String, message: String },  // shown next to the form field
    NotFound   { entity: String, id: i64 },
    Conflict   { message: String },                 // e.g. "category is in use"
    Database   { message: String },                 // logged in full; the user sees a generic message
    Io         { message: String },
    Update     { message: String },                 // a failed update check or install; says why, and that nothing changed
}
```

The frontend's `api/client.ts` converts these into a typed `ApiError`:
- `validation` errors are shown on the matching form field (via react-hook-form's `setError`).
- Other errors are shown as a toast notification. For `database` errors, the toast text is generic ("Something went wrong with the database…"), and SQLite's own text stays in `ApiError.detail`.
- Anything Tauri itself rejects with (an unknown command, bad arguments) becomes code `unknown`.

**Error log:** Rust appends `Database`, `Io` and `Update` errors and startup failures to `<app data>\jobertsvault.log`, using only the standard library. When the file passes 1 MB, it's renamed to `jobertsvault.log.1`, replacing the older copy, so the log never takes more than about 2 MB. If that rename fails, the entry is skipped rather than let the log grow. **It never records amounts, payees, notes, or account and category names.**
- A startup failure of any other kind (`validation`, `conflict`, `not_found`) is logged by its code only, because those messages can hold what the user typed. `startup_failures_never_record_user_text` guards this.
- Converting a rusqlite error drops the stored values that some of its messages carry. SQL text can still appear, but it never holds user data, because every query binds its values. `the_log_never_records_user_data` guards this.
- Each entry is one line, and a failure to write the log is ignored, so it can't stop the app.

### 4.5 Command catalog

All commands use `camelCase` parameter names in TypeScript and `snake_case` in Rust. Tauri converts between them automatically.

| Phase | Area | Commands |
|---|---|---|
| 1 | System | `get_startup_status` → `ok`, or the error message and database path; `open_data_folder`; `get_app_version` |
| 1 | Updates | `check_update` → the newer version, or none (always none in debug builds); `install_update` (doesn't return on success, because the app restarts) |
| 1 | Period | `get_period(query)` → start, end, previous query, next query (none when it would start after today), the Today query (DATA_MODEL §5.3), whether it's the current period, `today` |
| 1 | Accounts | `list_accounts` → every account (archived included) and the net balance; `get_account(id)`; `create_account(account)`; `update_account(id, account)` (the kind can't change); `archive_account(id, acknowledge_balance)`; `unarchive_account(id)`; `delete_account(id)` (unused accounts only); `reorder_accounts(ids)`. Each account carries its signed `balance` as of today, `inUse` (from Phase 4, a loan counts too), and for a credit card a `card` summary: amount owed, available credit, utilization as a whole percent, the current cycle, its spending so far and the next due date. From Phase 8 the due date is the next bill still to pay, and the summary carries `statement`, the latest statement as `closedOn`, `dueOn`, `amount`, `left`, `known` and `overdue` (DATA_MODEL §5.5, CC-14). The Bills stat reads its `overdue` too |
| 1 | Categories | `list_categories` → every category (archived included) and each kind's default color for a new one (DATA_MODEL §7); `create_category(category)`; `update_category(id, category)` (name, color and icon; the kind can't change); `archive_category(id)`; `unarchive_category(id)`; `delete_category(id)` (only with no transactions, recurring rules or loans; its budgets go with it); `reorder_categories(ids)`; `merge_categories(from_id, into_id)` (moves every transaction, recurring rule and loan to the active category `into_id` of the same kind, then deletes `from_id` and its budgets). Each category carries its `transactionCount` and `inUse` (a transaction, recurring rule or loan uses it). The last active category of a kind can't be archived or deleted |
| 1 | Payment methods | `list_payment_methods` → every method, archived included; `create_payment_method(name)`; `update_payment_method(id, name)`; `archive_payment_method(id)`; `unarchive_payment_method(id)`; `delete_payment_method(id)` (unused methods only); `reorder_payment_methods(ids)`. Each method carries `inUse` |
| 1 | Transactions | `list_transactions(filter, page)` (below); `get_transaction(id)`; `create_transaction(transaction)` (also saves `last_used_account_id`); `update_transaction(id, transaction)` (the kind can change, except on a loan payment's expense: `Conflict`); `delete_transaction(id)`; `get_transaction_defaults` → account and today (DATA_MODEL §5.8); `get_pay_bill_defaults(card_id)` → From account, amount (from Phase 8, what's left to pay on the latest statement when it's `known` and something is left, else the amount owed, CC-13, DATA_MODEL §5.8; none when nothing is owed) and today, and a `Conflict` for an account that isn't a credit card. A transaction carries ids only: the screens take names, colors and icons from the account, category and payment method lists. From Phase 4 it also carries `payslipId` (its payslip's gross row, or none) and `loanPaymentId` (the loan payment it pays, or none). `update_transaction` refuses a payslip row (`Conflict`), and `delete_transaction` on any payslip row deletes the whole payslip (DATA_MODEL §4.7). Deleting a loan payment's expense makes the payment unpaid and unarchives its loan (DATA_MODEL §4.5–4.6) |
| 1 | Dashboard | `get_dashboard(query)` → the period (as `get_period` returns it); income, expense and net for the period, counting only rows dated today or earlier; from Phase 2, the income-vs-expense chart (`series`, as `get_timeseries` returns it) and the cards' % change (`comparison`, as `get_comparison` returns it with no mode, so by the setting, DSH-3); from Phase 2, `backupDue`, the backup warning (BAK-7); from Phase 3, `recurringDue`, how many dates wait in the Due list, for its banner (UI_FLOWS F10), and `budgets`, as `list_budgets` returns them, whatever the period (DSH-6), and `upcoming`, every date an active rule falls on after today and up to 7 days on, soonest first, each with its `ruleId`, `mode` and the `transaction` its template makes for that date (DSH-7), and `cardsDue`, each active card whose payment is due within 5 days with something owed, soonest first, as its `accountId`, `amountOwed` and `days` (CC-7). From Phase 8 instead, each active card whose latest statement is `owing` and due within 5 days or overdue, soonest first (overdue first, then the accounts' order), as its `accountId`, `amount` (what's left to pay, replacing `amountOwed`), `dueDate` and `days` (below 0 when overdue) (CC-12, DATA_MODEL §5.5); from Phase 4, `safeToSpend`, the summary `get_forecast` returns with no `rows` (SAFE-6), `loansDue`, one per active loan whose next unpaid payment is due within 5 days or overdue, soonest first, with its `loanId`, `name`, `accountId`, `paymentId`, `amount`, `dueDate`, `days` (below 0 when overdue), `moreOverdue` and `moveFirst` (what its account lacks, or none) (LOAN-4, DATA_MODEL §5.11), and `loansLeft`, the `totalLeft`, `debtFreeOn` and `overdue` (everything left is overdue), or none when nothing is left (LOAN-11); every account (archived included) with its balance and card summary, as `list_accounts` returns them; the net balance; the 20 newest transactions whatever the period (the dashboard shows as many as fit, at least 5); `today` |
| 1 | Settings | `get_settings` → every Phase 1 key (and from Phase 2, `comparisonMode`; from Phase 5, `theme` and `reduceTransparency`) and whether decimals are locked; `update_settings(settings)` saves the whole set and returns it the same way, then gives the window the saved theme. `restore_backup` gives it the restored one (DESIGN_SYSTEM §3.5) |
| 2 | Reports | Every report takes `accountId`: none counts every account, an id counts only that account's own rows (RPT-5, DATA_MODEL §5.2). `get_timeseries(query, accountId)` → the chart's `grain` (day, week or month), its `bars` (each one's start, end, income, expense and net, counting only rows dated today or earlier) and `today` (RPT-1, DATA_MODEL §5.9); `get_category_breakdown(query, kind, accountId)` → its `kind` (expense or income), the `total`, every category with an amount as `categories` (id, amount and `share` in tenths of a percent, largest first) and the donut's `slices` (the 8 largest, then Other with no category) (RPT-2, DATA_MODEL §5.10); `get_comparison(query, mode, accountId)` → `inProgress` (whether today is in the period) and the `mode` used (`full` for a period that's over), the dates counted on each side (`currentStart`/`currentEnd`, `compareStart`/`compareEnd`), `income`, `expense` and `net` lines, and `incomeCategories` and `expenseCategories` (each line: current, compare, difference, and `change` in tenths of a percent or none when the comparison is 0), plus `today`. `mode` none means the `comparison_mode` setting (RPT-4, RPT-4a, DATA_MODEL §5.4); `suggest_payees(prefix, kind)` → up to 8 `{ payee, categoryId }` used before on rows of `kind` (expense or income) that start with `prefix`, most recent first, with `categoryId` none when that payee's last category is archived (TXN-6, DATA_MODEL §3.4) |
| 2 | Backup | `backup_now` → the `fileName` of the copy it wrote into the backup folder (BAK-1, §7); `open_backup_folder` (opens Explorer there, taking no path from the frontend); `inspect_backup(path)` → the file's last-written local time as `modified` (`YYYY-MM-DDTHH:MM`), after the same checks a restore makes, changing nothing; `restore_backup(path)` (BAK-4, §7); `export_csv(range, path)` → `rows`, the number written (BAK-6, DATA_MODEL §8), where `range` is `{ start, end }` as `YYYY-MM-DD` and `path` the absolute `.csv` path the save dialog chose; `get_backup_status` → the backup `folder` and `folderIsDefault`, `autoBackup`, `lastBackupAt` (local `YYYY-MM-DDTHH:MM`, or none) and `due` (BAK-7); `set_backup_folder(path)` (an existing folder the app can write in, or none for the default) and `set_auto_backup(enabled)`, each returning the status (SET-3) |
| 3 | Recurring | `list_recurring_rules` → every rule, each with its template (a transaction's fields, whose `date` is the start date), schedule, mode, `paused` and `nextDate` (none once it has ended); `create_recurring_rule(rule)`; `update_recurring_rule(id, rule)` (a schedule change starts again from the given start date, DATA_MODEL §4.1); `pause_recurring_rule(id, paused)` (resuming skips the dates it was paused for); `delete_recurring_rule(id)` (keeps the transactions it created). Creating, editing and resuming a rule also process it (§8). `process_recurring` → how many dates it posted or queued (§8), which the frontend calls when the window regains focus, refreshing every `['ledger']` query when it's more than 0. The Due list (UI_FLOWS F10): `list_due_occurrences` → each date a Confirm rule queued, oldest first, as its `id` and the `transaction` that Post would create (the rule's template as it is now, dated the day it fell due); `post_occurrence(id, transaction)` → the transaction it created: none posts that template, and edited fields (Edit & post) follow the transaction rules, keeping the template's archived records (DATA_MODEL §4.2); `skip_occurrence(id)`. A date already posted or skipped is a `Conflict`. From Phase 4, each rule carries `isPayday` (PAY-1: an income rule in Confirm mode only), and each Due list item carries its `ruleId`, `isPayday` and `early`; `list_due_occurrences` also returns, after the due dates, each payday 1–3 days ahead with no occurrence yet, soonest first, as an `early` item with no `id` (PAY-4). A payday recorded early moves the rule's `nextDate` on to the payday after it. `post_occurrence` on a payday is a `Conflict`: a payday is settled with `record_payslip` |
| 4 | Loans | `list_loans` → every loan in the order it was added, archived ones included, each with its `name`, `accountId`, `categoryId`, `isNew`, `amountBorrowed`, `borrowedOn`, `addedOn` and `archived`, its `payments` (each with `id`, `dueDate`, `amount`, `status` (`unpaid`, `paid` or `paidBefore`), `overdue`, and `transactionId`, `paidAmount` and `paidOn` (its transaction's date) once paid), and its figures (`left`, `paid`, `percentPaid`, `next` (the payment), `interest`, `paidOff`), plus a `summary` across every loan: `totalLeft`, `totalPaid`, `percentPaid`, `debtFreeOn`, `daysToGo`, `interest`, `streakDays` and `freedUp` (each month's `start`, `end`, `due` and `freed`) (LOAN-5 to LOAN-8, DATA_MODEL §5.11); `create_loan(loan)`, with `isNew` and its payments as `{ id, dueDate, amount }` rows (`id` none for a new row); `update_loan(id, loan)` (`isNew` can't change, and the payments without a transaction are replaced by the rows given, each keeping its `id` when it has one, DATA_MODEL §4.6); `archive_loan(id)` (a paid-off loan only); `unarchive_loan(id)`; `delete_loan(id)` (none marked paid); `mark_loan_payment_paid(payment_id, transaction)` → the transaction it created (LOAN-3); `mark_loan_payment_unpaid(payment_id)` (deletes that transaction, and unarchives the loan); `preview_loan(draft)` → `debtFreeBefore`, `debtFreeAfter`, `daysLater`, `safeBefore`, `safeAfter` (none with no payday rule) and each pay window's `start`, `end`, `leftBefore`, `leftAfter` and `shortBy` (set when the draft makes it short), saving nothing, where `draft` is `{ payments }` (the typed rows, as `create_loan` takes them) or `{ amount, count, firstDate }` (LOAN-9, LOAN-10, DATA_MODEL §5.16); from Phase 5, `total_loan_payments(rows)` → `total` and `left`, the Add and Edit loan forms' running total, where each row is `{ amount, paid }` as the form shows it (a locked paid row or a "Paid before" one), `left` leaves the paid rows out, and nothing is read or saved, so the form shows it as the user types without adding it up itself (CLAUDE.md rule 2, UI_FLOWS F12) |
| 4 | Payroll | `get_payslip_defaults(rule_id, date)` → where the payslip form starts: the rule's `accountId` and `categoryId`, the `date` (the payday, or today when it's early), and the `gross` and `deductions` (each `{ categoryId, amount }`) of the rule's last payslip, else the last one in that category, else no `gross` (null) and no lines (PAY-2); `preview_payslip(payslip)` → its `net`, so the form shows it as the user types without working it out itself (CLAUDE.md rule 2); `record_payslip(rule_id, date, payslip)` → the gross transaction, where `date` is a `pending` payday date or one 1–3 days ahead (PAY-4, DATA_MODEL §4.8); `get_payslip(id)` → the whole payslip, from any of its rows' ids; `update_payslip(id, payslip)` (DATA_MODEL §4.7). A payslip is `{ date, accountId, gross, deductions, note }`. One is deleted with `delete_transaction` on any of its rows |
| 4 | Forecast | `get_forecast(grain)` → `today` and `moneyNow`, and, when there's a payday rule: `safeToSpend`, `perDay`, `windowEnd` (the current window's last day), `daysLeft` (from today to `windowEnd`, both included), `heldBack` and `heldFor` (the `start` and `end` of the window it's for, or none), `short` (`amount` and `date`, or none), `nextPayday` (`ruleId` and `date`), `earlyPayday` (the same, when one can be recorded early now), and `rows`, one per pay window (`grain` `window`) or month (`month`), each with its `start`, `end`, `startAmount`, `in`, `out`, `left`, `short` (some day in it has the running total below 0), `lowest` (it holds the lowest day, the first on a tie, when something is held back: in the Months view, the month holding that day), `received` (the payslips already recorded in it, each with its `payslipId`, `date` and `net`) and `movements` (each with its `date`, `kind` (`loan`, `card`, `recurring`, `transaction` or `payday`), `id` (of the loan payment, card, rule or transaction), `amount`, `moneyIn`, `label` (the loan's name, "Credit card payment", "Category · Payee", "Transfer to Savings" or "Salary (expected)") and `accountId` (the loan's account, the card, or the counted side of a transfer)) (SAFE-1 to SAFE-7, DATA_MODEL §5.12–5.15). With no payday rule, everything but `today` and `moneyNow` is none and `rows` is empty |
| 4 | Smart goals (GOL-5, GOL-6) | `suggest_goal(draft: { targetAmount, accountId, goalId })` → `monthlyRoom` and `earliestDate` (DATA_MODEL §5.17; `earliestDate` is none while something is left to save and the room is 0), or none with no payday rule; it checks the target and the account like `create_goal`; `goalId` is the goal being edited, so it doesn't count against itself. `create_goal` and `update_goal` refuse, as a Validation error on `targetDate`: no date (both); no payday rule (add, and an edit that changes the date); a too-soon date (add, and an edit that changes the date); **GOL-7:** `list_goals` adds `behind` to each goal: none, or `{ earliestDate }`, which is none when nothing can be set aside (DATA_MODEL §5.17). `create_transaction`, `update_transaction`, `mark_loan_payment_paid`, `create_recurring_rule` and `update_recurring_rule` (an expense or transfer rule), `create_loan` and `update_loan` move goals in the same database transaction and return their usual result with `goalsMoved` beside its fields (`#[serde(flatten)]`), each with the goal's `id`, `name`, `from` and `to` dates (`Saved<T>`), so existing callers keep working and `useLedgerMutation` shows the note |
| 4 | Card spending levels (CC-10, CC-11) | Accounts carry `spendSoft`, `spendMid` and `spendHard` (cards only), and a card's details, `list_accounts` and `get_dashboard`'s card summary carry `spendLevel` (`none`, `soft`, `mid` or `hard`); `preview_card_spend({ accountId, amount, date, transactionId })` → `spent` (after the save), `levelBefore` and `levelAfter` for the expense the form is about to save, or none when the save asks nothing (DATA_MODEL §5.18) |
| 5 | Check-in (CHK-1 to CHK-9) | `get_checkin` → none when nothing is due, or the whole check-in in one response, like `get_dashboard`: `kinds` (the kinds it settles, in the order `week`, `month`, `year`), the shown `period` and the `compare` period (each a `start` and `end`), `today`, and one object per step (DATA_MODEL §5.19): `start` (the `win`, tagged by its `code` with its figures, the `personalBest` code, and `lastFocus`, the ended focus with its `result` and `actual`, each none when there isn't one), `money` (the `comparison` as `get_comparison` returns it in full, `topCategories`, the 3 largest expense categories as its lines, and `budgets`, each with `budgetId`, `categoryId`, `spent`, `amount`, `kept` and `over`, how far `spent` went past `amount`, 0 when kept), `cards` (every active card as `list_accounts` returns it), `loans` (`paid`, the payments whose expense is dated in the period, each with `loanId`, `paymentId`, `amount` and `paidOn`, and `paidTotal`, their sum; the dashboard's `loansDue` and `loansLeft`; `debtFreeMoved` as its `from` and `to`, or none; and the `forecast` summary with its next 3 rows), `goals` (none when the step is skipped, else the active goals as `list_goals` returns them, with each one's `movedOn` and `movedFrom`), `balances` (none unless the month is due, else each account's `accountId`, `balance` and, for a card, `amountOwed`), `year` (none unless the year is due, else its `comparison`, `topCategories`, the yearly `budgets`, `loansPaidOff` (loan ids) and the `firstLevel` and `lastLevel` of its check-ins), `status` (as `get_vault_status` returns it, counting this check-in as finished today, plus `levelChange`, `up`, `down` or `same`) and `offers` (1 to 3 focuses, each with `kind`, `categoryId`, `accountId`, `loanPaymentId`, `target`, `start` and `end`, and what its sentence needs: `loanId` and `dueDate` for `loan_on_time`, `level` (`soft`, `mid` or `hard`) for `card_level`, `basis`, the figure a cap is based on (the earlier period's spending, or `perDay`), and `spent` for `spending_cap`, the week's everyday spending already recorded, which its target includes). Names come from `list_categories`, `list_accounts` and `list_loans`, and **Record now** on a due payday uses `list_due_occurrences`, as the dashboard does; `complete_checkin({ focus })` → the rows it wrote, each with its `id`, `kind`, `periodStart`, `periodEnd` and `completedOn`, where `focus` is one of the offers. In one database transaction it works out again what's due, grades every ended focus not yet graded, and writes one row per due kind, the focus on the shown period's row (DATA_MODEL §4.9, §5.22). Nothing due is a `Conflict`, and a focus that isn't one of the current offers is a `Validation` error on `focus` |
| 5 | Vault level (LVL-1 to LVL-8) | `get_vault_status` → `today`; `stats`, the six scores in DATA_MODEL §5.20's order, each with its `stat` name, its `score` (none when it doesn't apply) and its `reason` code; `level`, and `nextLevel`: the level above it (level 10 at the top) with its `conditions` (each a `code`, `met`, its `gap` where it's a figure, and `accountId`, the failing card, for `card_under_mid`) and the ring's `met` and `total`; `levelReason`, the condition code a drop names, or none (DATA_MODEL §5.21); `nextMove`, by its `kind`: `pay_overdue_loan` (`paymentId`, `loanId`, `amount`), `pay_overdue_card` (`accountId`, `amount`), `condition` (the `condition`, as in `nextLevel`) or `lowest_stat` (the stat's `reason` code, none when every stat is 100) (DATA_MODEL §5.21); `previous`, the latest check-in's snapshot (`completedOn`, `level`, the six `stats` in order, none where one didn't apply, and `debtFreeOn`), or none; `focuses`, each active focus with its fields as an offer has them (`kind`, `categoryId`, `accountId`, `loanPaymentId`, `target`, `start` and `end`), its `actual` so far, `paidOn` for `loan_on_time` (none until paid) and, for a cap, its `percent` and `state` (`ok`, `near` or `over`, DATA_MODEL §5.22); `checkinStreak`, `focusStreak` and `loanFreeDays` (DATA_MODEL §5.11's loan-free streak, or none); `focusRecord`, the 8 latest graded focuses, latest first, each with those fields, its `result` and its `actual`; and `history`, the 12 latest snapshots, oldest first (DATA_MODEL §5.23). It writes no check-in row; like `list_goals`, it marks a goal achieved the first time it finds it there (GOL-4). From Phase 5, `get_dashboard` also carries `focuses`, the same list, for its focus rows (CHK-8). Accounts and categories count a check-in focus toward `inUse`, `delete_category` and `delete_account` refuse one a focus uses, and `merge_categories` moves a focus with the rest (DATA_MODEL §4.9) |
| 3 | Budgets | `list_budgets` → every budget, all spending first, then in the categories' order, each weekly, monthly, then yearly, with its `categoryId` (none for all spending), `period` and `amount`, and its progress in the week, month or year that contains today: that period's `start` and `end`, `spent` (its expenses dated today or earlier), `remaining` (below 0 once it's over) and `percent` (whole, rounded down) (BUD-2, BUD-3, DATA_MODEL §5.6). It is the progress command the plan called `get_budget_progress`; `create_budget(budget)`; `update_budget(id, budget)` (every field can change); `delete_budget(id)`. A category, or all spending, has one budget per period, and a new budget needs an active expense category (BUD-1, DATA_MODEL §4.3) |
| 3 | Goals | `list_goals` → every goal in the order it was created, archived ones included, with its `name`, `targetAmount`, `targetDate` (none, or `YYYY-MM-DD`), `accountId`, `achievedAt` (none, or the day this command first found its progress at the target and stored it; archived goals aren't checked, GOL-4) and `archived`, and its progress as of today: `progress` (the account's balance, never below 0), `remaining` (never below 0), `percent` (whole, rounded down, at most 100), `monthsLeft` (none without a target date, 0 once it's today or has passed) and `monthlyNeeded` (rounded up; none once achieved, when nothing is left, no month is, or there's no target date) (GOL-3, DATA_MODEL §5.7). It is the progress command the plan called `get_goal_progress`; `create_goal(goal)`; `update_goal(id, goal)` (every field can change; a higher target amount or another account clears `achievedAt`); `archive_goal(id)` and `unarchive_goal(id)` (any goal, GOL-4); `delete_goal(id)`. A goal's account can't be a credit card, a new goal needs an active account, and a goal puts its account in use (GOL-1, GOL-2, DATA_MODEL §4.4). From Phase 5 each goal also carries `movedOn` and `movedFrom`: when GOL-7 last moved its date by itself, and the date it had before, both none once the date is set by hand (CHK-3) |

**Dashboard data comes from one command.** `get_dashboard` returns everything the dashboard needs in a single response, so the screen loads in one round trip and every number on it is consistent with the others.

**Period queries.** `query` is `{ kind, anchor }` for Day, Week, Month and Year, with no anchor meaning today, or `{ kind: "custom", start, end }` for Custom. The frontend never works out period dates. ◀ and ▶ use the previous and next queries that `get_period` returns (DATA_MODEL §5.3).

**The transaction list.** `filter` is a period query plus optional `kind`, `accountId` (which also matches transfers into the account), `categoryId`, `paymentMethodId` and `search` (payee or note, ignoring case for ASCII letters, with `%` and `_` matched literally). `page` counts from 0. `list_transactions` returns:
- `items`, the page of 100 rows, and whether there's another page. While the period hasn't ended, they start with every matching row dated after today, whatever its date, for the Upcoming section (TXN-8).
- `summary`: the number of matches and their income and expense totals, across all pages, counting only rows dated today or earlier (DATA_MODEL §5.2).
- `dayNets`: the net for every date up to today on the page, covering all of that date's matching rows, even when a date continues on the next page.

**Duplicating.** There's no duplicate command. The form loads the row with `get_transaction`, uses today's date from `get_transaction_defaults`, and saves with `create_transaction`, so nothing is created until the user saves (TXN-2).

### 4.6 Rust ↔ TypeScript types

- Every struct that crosses IPC derives `Serialize/Deserialize` and `ts_rs::TS` with `#[serde(rename_all = "camelCase")]`.
- Running `cargo test` regenerates the files in `src/bindings/` (the folder is set by `TS_RS_EXPORT_DIR` in `.cargo/config.toml`). These files are committed to git, and CI fails if they're out of date. ts-rs doesn't delete old files, so delete the file by hand when you remove a type.
- **Money crosses IPC as a plain integer of minor units.** JavaScript numbers are exact up to 2⁵³ (about 9 × 10¹⁵), far above the app's maximum amount (DATA_MODEL §6).
- **Mark `i64` as `number`.** ts-rs generates `bigint` for `i64` by default, but the JSON holds a plain number. Add `#[ts(type = "number")]` to `Money` and to every `i64` field, including IDs.
- **Dates cross IPC as `'YYYY-MM-DD'` strings**, never as JavaScript `Date` objects, which can shift a date across midnight because of time zones.

## 5. Frontend design

### 5.1 State

| What | Where |
|---|---|
| Data from the backend (accounts, transactions, totals, settings) | TanStack Query cache |
| The selected period and filters | URL search parameters, e.g. `/?period=month&anchor=2026-10-26` or `/?period=custom&start=2026-10-01&end=2026-10-10`, so the back button and reloads work |
| Open dialogs, form drafts | Local component state |

There's no global state library. With TanStack Query plus the URL, none is needed.

### 5.2 Query keys and refreshing data

- Every query key that involves money starts with `['ledger', …]`, e.g. `['ledger','dashboard',period]` or `['ledger','transactions',filter]`.
- **After any successful change, all `['ledger']` queries are refreshed.** This is a deliberately blunt rule: any transaction can affect every balance and total, and reloading the data is cheap.
- Phase 4 added `['ledger','loans']`, `['ledger','forecast',grain]`, `['ledger','loanPreview',draft]`, `['ledger','payslip',id]`, `['ledger','payslipDefaults',ruleId,date]` and `['ledger','payslipNet',payslip]`. They're all under `ledger`: a loan, a payslip or any transaction changes what each one shows.
- Phase 5 added `['ledger','checkin']`, `['ledger','vaultStatus']` and `['ledger','loanRowsTotal',rows]` (the loan form's total, like `payslipNet`). Being under `ledger` is what makes the check-in's figures refresh after a quick-add save over it (CHK-2), and lets the frontend compare a focus's `state` before and after a save for the focus nudge (CHK-8). Finishing a check-in refreshes every `['ledger']` query, like any other write.
- The startup status and the app version use their own keys, `['startup']` and `['appVersion']`, because neither changes while the app runs.
- The backup status uses `['backup']` (Phase 2): it describes this computer's backups, not the money data, and a restore keeps it. Back up now refreshes it and every `['ledger','dashboard']` query, for the dashboard's warning.
- Settings use their own key `['settings']`. Changing settings also refreshes `['ledger']`, because things like the week start change the totals.
- `refetchOnWindowFocus` stays on, so "today" moves forward if the app is left open past midnight. From Phase 5 the check-in is also asked for at local midnight (§5.4).

### 5.3 Money in the UI

- `lib/money.ts` is the **only** place that converts between text and minor units:
  - `parseAmount("1,234.5", decimals) → 123450`
  - `formatMoney(123450, settings) → "₱1,234.50"`
- `<AmountInput>` and `<MoneyText>` use these functions. Components never format money themselves.
- `<MoneyText>` marks income and expenses with a **sign or icon as well as color** (PRD accessibility rule).

### 5.4 Routes

| Path | Screen | Phase |
|---|---|---|
| `/` | Dashboard | 1 |
| `/transactions` | Transaction list and filters | 1 |
| `/accounts`, `/accounts/:id` | Accounts and account details (card details for a credit card) | 1 |
| `/settings` (tabs kept in `?tab=`: `general`, the default, `categories`, `methods`, from Phase 2 `backup` and from Phase 5 `appearance`, e.g. `/settings?tab=backup`) | Settings | 1 |
| `/welcome` | First-launch form, shown while `onboarding_completed` is false | 1 |
| `/reports` | Reports | 2 |
| `/recurring`, `/budgets`, `/goals` | Planning | 3 |
| `/debt-free` | Loans and the Debt-free screen | 4 |
| `/forecast` | Safe to spend and the forecast (`?view=months` for the Months view) | 4 |
| `/check-in` | The required check-in, shown without the sidebar while one is due (`?step=` keeps the step) | 5 |
| `/level` | The Vault level: the level path, the stats and the focus | 5 |

Quick-add (**Ctrl+N**) is a dialog that can be opened from any route, `/check-in` included. It isn't a page of its own.

**The check-in guard (Phase 5, CHK-2).** While `get_checkin` returns a check-in, every route except `/welcome` redirects to `/check-in`, and `/check-in` redirects to `/` when it returns none. It's a route like `/welcome`, not a dialog, so quick-add and the pay forms open over it as ordinary dialogs and glass never sits inside glass (DESIGN_SYSTEM §2.3, [ADR 0012](decisions/0012-required-check-in.md)). On every window focus, `useProcessOnFocus` runs `process_recurring` first and then refreshes `['ledger','checkin']`, whatever it posted, so a date that changes while the app is open brings the check-in up with the recurring dates already in (§8). The same runs at local midnight while the app is open, so a period that comes due overnight shows without the window losing focus ([ADR 0014](decisions/0014-check-in-escape-on-failed-finish.md)). TanStack Query's own refetch on focus doesn't do this: it listens to `visibilitychange`, which switching windows may not fire. `useProcessOnFocus`, the quick-add provider and Ctrl+N are mounted above `AppShell`, since `/check-in` sits outside it like `/welcome`. Finish sets `['ledger','checkin']` to none as soon as the save returns, before the ledger refresh, and tells the guard where to go (the dashboard, or the account left as Doesn't match), so the guard is the one that navigates and never sends the user back. `Root` in `components/AppShell.tsx` is that guard, mounted above both the shell and `/check-in`. A failed first load opens the app normally; a reload that fails while a check-in is on screen keeps it, since the query keeps its data. **A failed Finish** refetches `['ledger','checkin']` at once and clears a focus pick that's no longer among the offers, and its error toast offers **Open the app anyway**, which lifts the guard for this session only. That flag lives in memory, never in storage or the database, so the next start brings a due check-in back (ADR 0014). **From Phase 7 (CHK-10, [ADR 0016](decisions/0016-check-in-escape-on-failed-load.md))** the same `openAnyway` is offered in two more places: the check-in's error state, beside Retry, when its categories, accounts, loans or settings fail to load; and the `/check-in` route's `errorElement`, which catches a render error in the check-in and shows `TopBar` (title "Check-in") and one panel with **Reload** (`window.location.reload()`, which brings the check-in back, since the flag is in memory) and **Open the app anyway**. The `errorElement` sits inside `Root`'s `Outlet`, so it reads `GuardContext` with `useOutletContext` like the check-in does. A render error isn't written to the error log: there's no frontend log command, and none is added. **Toasts on the check-in (CHK-11):** `<Toaster>` is in `App.tsx`, outside the router, and `notify` is a plain module, so neither can read the route. `CheckinScreen`, and the route's error page, set a module-level toast position in `components/ui/toast.tsx` to `bottom-center` on mount and put it back to `bottom-right` on unmount, and every `notify` call stamps the current one on its toast (always a real value, since Sonner stacks only toasts whose positions are equal), so a toast keeps the place it opened in. Setting `bottom-center` also dismisses every toast still open at another place, an error included, so none covers Next or Finish. The `Toaster`'s own `position` stays `bottom-right`, and `notify.error`'s old rule (bottom centre only with an action) goes. Finish's success toast passes `bottom-right` itself, since it's shown before the guard navigates away.

## 6. Startup sequence

```
1. Resolve the app data folder           (%APPDATA%\com.jobertsvault.app\)
2. Open jobertsvault.db, apply the connection settings
3. Check user_version  ── newer than the app knows? ─▶ error screen, stop
4. If an existing database has pending migrations: back it up first (BAK-5) ── fails? ─▶ error screen, stop
5. Run migrations
6. If the database is new: add the seed data (DATA_MODEL §7), inside migration 0001's transaction, so it lands with the schema or not at all
7. [P2] Start the daily auto-backup, if it's on and not done yet today (BAK-2), then delete old ones (BAK-3). It runs on its own thread, started before the window shows so it takes the connection's lock before any command, and the window doesn't wait for it: a slow or unreachable backup folder delays the data, never the window. A failure is logged and doesn't stop startup
8. [P3] Process recurring rules due up to today (REC-4, §8), on step 7's thread right after the backup, still holding the connection's lock, so no screen reads the data from before it. A failure is logged and doesn't stop startup
9. Store AppState, give the window the `theme` setting (SET-5, DESIGN_SYSTEM §3.5; read before step 7's thread takes the connection), apply the window size (§11) and show the main window
```

**Development builds use their own files.** Debug builds (`cfg!(debug_assertions)`, which includes `npm run tauri dev`) open `jobertsvault-dev.db`, write to `jobertsvault-dev.log`, put their pre-migration backups in `backups-dev\pre-migration` (DATA_MODEL §8) and, from Phase 2, default to a `backups-dev` folder. An unreleased migration can therefore never reach real data. Release builds use the real names.

The window starts hidden and is shown in step 9, even if an earlier step failed. A failure is logged (§4.4) and stored in `AppState` in place of the connection, and every data command then returns an error.

**On exit**, the app runs `PRAGMA wal_checkpoint(TRUNCATE)` (`AppState::close`). WAL mode keeps recent changes in `jobertsvault.db-wal`, and the process exits without closing the connection, so without this step `jobertsvault.db` on its own can be missing everything. It runs on `RunEvent::Exit` (closing the window) and once an update has downloaded, because on Windows the updater then ends the process without that event. A shutdown, logoff, crash or killed process skips it, and a write that lands after it goes back into `-wal`. Nothing is lost either way, since SQLite reads `-wal` at the next start, but `jobertsvault.db` alone isn't guaranteed complete: a hand-made copy takes all three files, and code must never delete a `-wal` file it hasn't checkpointed. A failed checkpoint is logged.

The frontend calls `get_startup_status` first:
- **On failure:** it shows an error screen with the database path and the error message, plus "Open data folder" and "Check for updates" buttons (UPD-6). It never shows a blank window.
- **On success:** it reads the settings. If `auto_update_enabled` is true, it runs the update check (§11.1) before anything else. Then it goes to `/welcome` if `onboarding_completed` is false. From Phase 5, once onboarding is done it asks `get_checkin`, and goes to `/check-in` when one is due (§5.4). Step 8 has already processed the recurring rules by then, so the check-in's figures include everything due.

`open_data_folder` opens Explorer at the app data folder with `std::process::Command`. It takes no path from the frontend, and needs no plugin.

## 7. Backup and restore (Phase 2)

**The pre-migration backup (BAK-5) is in Phase 1**, because automatic updates can carry a migration. It uses the same `VACUUM INTO` and rename steps, runs in startup step 4, and is kept as DATA_MODEL §8 describes. Everything else in this section is Phase 2.

- **The backup folder** is the one the user chose in Settings → Backup (SET-3), else `<app data>\backups` (debug builds: `backups-dev`). Only a chosen folder is stored in `backup_folder`, so the default follows whichever Windows account opens the data. A chosen folder must exist and take a new file. Pre-migration copies always stay in the app data folder (DATA_MODEL §8). A successful manual or automatic backup sets `last_backup_at`, and the Backup tab and the dashboard warn when it's more than 7 days old by local date, or there's none (BAK-7, `domain::backup::is_due`).
- **Backup:** run `VACUUM INTO '<folder>/jobertsvault-YYYY-MM-DD_HHMM.db.tmp'`, then rename the file to `.db`. Renaming at the end means a half-written file never looks like a real backup. `VACUUM INTO` produces a consistent, compacted copy even while the app has the database open.
  - **Automatic** backups go in `<backup_folder>/auto/`, and the newest 30 are kept. One is made the first time the app starts on each local day (startup step 7, §6), and `last_auto_backup_date` records it. A failed one records nothing, so the next start tries again. "Newest" goes by the time in the file name, never the file's own dates, and only files named exactly like an automatic backup (`<name>-YYYY-MM-DD_HHMM.db`, or `-2`, `-3` …) are ever deleted, so anything else in the folder stays (`domain::backup::to_prune`).
  - **Manual** backups go in `<backup_folder>/` and are never deleted automatically. A second one in the same minute is named `…_HHMM-2.db`, then `-3`, so it never replaces the first.
- **Restore** (`services::backup::restore`). It holds the connection's lock from start to end, so no other command reads or writes in between, and runs on a blocking thread (§4.3). The path from the frontend must be an absolute path to a file, and not the open database itself.
  1. Copy the chosen file, and its `-wal` if it has one (a copy made by hand, PRD §11), to `<app data>\<name>-restore.db.tmp`, so the user's file is never changed. Open the copy and refuse it unless `PRAGMA integrity_check` passes, `user_version` is at least 1 and the five tables of migration 0001 are there ("This file isn't a Jobert's Vault backup"), and its `user_version` is no newer than the app's ("…made by a newer version…"). A refusal is a `validation` error on `path`, and nothing changes.
  2. Run any pending migrations on the copy. It needs no pre-migration backup of its own (BAK-5): the chosen file is never changed, so it already is that copy. Give it this computer's `backup_folder`, `auto_backup_enabled`, `last_backup_at` and `last_auto_backup_date`, deleting any the current data doesn't have (DATA_MODEL §9). Checkpoint and close it, so the file alone holds everything.
  3. Make a safety copy of the current data with `VACUUM INTO`, `-wal` included: `<backup_folder>\<name>-pre-restore-YYYY-MM-DD_HHMM.db`, never deleted automatically. If it fails, stop: nothing has changed.
  4. Checkpoint (`TRUNCATE`) and close the connection. **A `-wal` that still holds changes is never deleted:** if the checkpoint is blocked, or `-wal` isn't empty after closing, reopen the original and stop. Otherwise rename the copy over `jobertsvault.db` and delete the empty `-wal` and `-shm`. A failed rename also reopens the original.
  5. Reopen the database. The frontend then refreshes every `['ledger']` and settings query and goes to the dashboard.
  The scratch copy and its `-wal` and `-shm` are removed whatever happens. `inspect_backup` makes the checks of step 1 on its own scratch copy, for the confirm message.
- **CSV export:** done by the backend (DATA_MODEL §8), which writes the file to a path the user chooses in a save dialog. Rust accepts only an absolute path ending in `.csv` in a folder that exists, so it can never write over the database. It writes the whole file as `<path>.tmp` and then renames it, so a failure never leaves half a file or spoils one the user chose to replace.

## 8. Recurring transactions (Phase 3)

For each rule that isn't paused, in one database transaction per rule (`services::recurring::process_due`):

```
while occurrence(rule, next_index) ≤ today and the rule hasn't ended (end_date / max_occurrences):
    INSERT a recurring_occurrences row (rule_id, date)   -- the UNIQUE key blocks duplicates
    if the row was added:
        if mode = auto:    create the transaction, status = 'posted'
        else:              status = 'pending'
    next_index += 1
```

- **When it runs:** at startup (§6 step 8), and when the window regains focus, so a date that changed while the app was open is caught (`process_recurring`). Creating, editing or resuming a rule also processes that rule, in the same database transaction as the save, so a rule that starts today posts or queues today's date at once (DATA_MODEL §9). A focus on the same day therefore finds nothing.
- **A date already recorded** (the insert hits the UNIQUE key) is passed over: no transaction is created and it isn't counted again.
- **The transaction** is the template with the occurrence's date. It keeps the template's account, category and payment method even if they've since been archived (DATA_MODEL §4.2), and it doesn't change `last_used_account_id`.
- **A rule that fails** (a bad stored value, say) rolls back on its own and is logged. The other rules are still processed, and the next run tries it again.
- **Paydays (Phase 4)** are processed like any Confirm rule, so their dates queue as `pending`. They're settled with a payslip (`services::payslips`). A payday recorded up to 3 days early already has its occurrence row, so processing passes over that date when it arrives (DATA_MODEL §4.8).

## 9. Testing strategy

| Level | Tool | What's covered |
|---|---|---|
| **Domain unit tests** (most important) | `cargo test` | Period boundaries for every kind of period, week start and month start day, including leap years and month ends; the comparison window; the card cycle and due date; recurrence dates (31st → end of month, Feb 29); converting money to and from text |
| **Service tests** | `cargo test` with an in-memory SQLite database and migrations applied | Balances after creating, editing and deleting transactions; transfers left out of totals; validation errors; archive and merge rules; recurring transactions not duplicated |
| **Frontend unit tests** | Vitest + Testing Library | `money.ts` parsing and formatting, `AmountInput`, `PeriodSwitcher`, form validation |
| **Manual acceptance tests** | A checklist | The PRD §10 acceptance criteria, run on Windows 11 before each release |

**Files, clock and build in tests.** Tests that need real files (startup, backups, the log) use `test_support::TempDir`, a folder under the system temp directory that's wiped afterwards, never the app data folder. Wherever code takes the time as a value, tests pass the fixed `test_support::now()` (2026-11-03 14:05 local). The log is the one exception: it stamps its own entries. A test that needs a file name the app itself uses builds it from `db::NAME` and `db::BACKUPS_DIR`, so it passes in both debug and release builds. No `.db` file or backup is ever committed.

**Example tests that must exist:** "Paying the card bill doesn't change the month's expense total", "Week of 2026-10-26 (a Monday) is Oct 26 to Nov 1", "Month start day 25: Oct 2026 is Sep 25 to Oct 24", "Comparing Oct 1–26 uses Sep 1–26".

From Phase 4: "An unpaid loan payment changes no balance or total", "Deleting a loan payment's expense makes it unpaid again", "A bill due on a payday falls in the window that starts that day", "A card statement is billed once, on its due date", "Safe to spend holds back money for a later window that would run short", "Expected pay is the lowest of the last 3 payslips and the estimate", and "A payday recorded early is never created again".

From Phase 5: "The week of Nov 9–15 is due on Mon, Nov 16, and not once its row exists", "A month and a week due together make one check-in with two rows", "Three weeks unopened leaves only the newest due", "A new database has no check-in", "Each stat at both ends of its scale", "A loan payment going overdue drops the level below 3", "A cap leaves out loan payments, recurring dates and payslip deductions", "A focus is graded once and keeps its grade after an old transaction is edited", "Finishing the same check-in twice is refused", and, on the frontend, "The check-in can't be closed, and Ctrl+N opens over it", "A failed Finish offers Open the app anyway, and a reload brings the check-in back", and "A refused Finish reloads the offers and clears a pick that's gone".

From Phase 6: "The top bar has Minimize and Close after + Add, and they minimize and close the window", and `the_frontend_gets_only_the_window_and_the_file_pickers` lists the three window permissions WIN-1 and WIN-2 need and no more. `window_fit`'s tests use the measured undecorated size (1456 × 909 at 100%), and add that 1080p at 125% now gets the fallback with room to spare and that a work area 909 to 938 px high now fits.

From Phase 7, on the frontend: (CHK-10) "A list that fails to load offers Open the app anyway beside Retry, for this session only", where the button is absent while the lists load and a remounted `Root` brings the check-in back, and "A step that throws while drawing shows the error page with Reload and Open the app anyway"; and (CHK-11) "Toasts open where the check-in placed them and keep that place", "Arriving on the check-in closes the toasts still open bottom right, an error included", and "A toast opened over the check-in sits bottom centre, and bottom right once it's gone".

From Phase 8 (CC-12 to CC-14): "A statement paid in full has no reminder and Pay bill fills in the rest" (the owner's case: a Nov 15 statement paid in full on Dec 2, with spending since), "An unpaid statement goes overdue, then carries into the next one", "A due day on the closing day is never due today or overdue", "A statement that closed before the card was added is unknown", and "Cards due come overdue first, then soonest, then in the accounts' order".

**CI (required from Phase 0, GitHub Actions):** on every pull request and every push to `main`, two jobs run side by side. `rust`, on `windows-latest`, runs `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` and a check that the bindings are up to date. `frontend`, on `ubuntu-latest` because none of it depends on Windows and it's faster there, runs `npm run lint`, `npm run typecheck` and `npm test`. A third job, `check`, passes only when both do, and it's the status the `main` ruleset requires. A newer run on the same branch cancels the older one. CI doesn't build the installer. The Release workflow does that (§11.1), after running the same checks.

## 10. Security and privacy

- **Tauri capabilities:** the frontend is granted only the core window permissions (`core:window:default`, plus from Phase 6 `core:window:allow-minimize`, `core:window:allow-close` and `core:window:allow-start-dragging` for the app's own window buttons and drag areas, WIN-1, WIN-2) and, from Phase 2, the dialog plugin's open and save pickers (`dialog:allow-open`, `dialog:allow-save`, not its message boxes). `the_frontend_gets_only_the_window_and_the_file_pickers` guards this. There's **no** `fs`, `shell`, `http` or `opener` plugin. If the Tauri project template adds `tauri-plugin-opener`, remove it and its permission during Phase 0. All file work happens in Rust, which validates the paths it's given.
- **Updates run in Rust.** The frontend gets no updater permissions, and calls only our own `check_update` and `install_update` commands.
- **Content security policy:** `default-src 'self'; connect-src ipc: http://ipc.localhost; img-src 'self' data:; style-src 'self' 'unsafe-inline'`. With this, the UI can't load anything from the internet.
- **The updater is the only network use.** It requests `latest.json` and the installer from GitHub, and sends nothing from the database ([ADR 0010](decisions/0010-automatic-updates.md)).
- **No telemetry or crash reporting.** The error log (§4.4) stays on the computer and holds no financial details.
- **Update signing:** the app holds only the public key. The private key is kept by the owner and in GitHub's secrets, and it's never committed (§11.1).
- **The data is not encrypted.** It's protected by your Windows account and disk encryption, such as BitLocker. Encrypting the database could be added later (e.g. with SQLCipher) if needed. This is recorded as a known limitation.

## 11. Build and distribution

- `npm run tauri dev` starts the app for development, with hot reload.
- **App icon:** `npm run tauri icon assets/brand/app-icon-1024.png` generates `src-tauri/icons/` (the `.ico` and every size) from the logo (DESIGN_SYSTEM §6.1).
- `npm run tauri build` produces an **NSIS `.exe` installer** (recommended for a single user, as it doesn't need administrator rights) and, optionally, an `.msi`.
- `productName`: `Jobert’s Vault`, with a **curly apostrophe** (U+2019) · `identifier`: `com.jobertsvault.app` · WebView2 is installed by the installer if it's missing.
- **Apostrophes break the build:** a straight apostrophe (`'`) in `productName` makes the NSIS installer fail, and one in the project's path makes the Rust build fail at the Windows resource step. Keep the repository at a short path with no apostrophe, such as `C:\Projects\JobertsVault`. Paths past 260 characters also fail to link. Text inside the app, including the window title, can use a straight apostrophe.
- **Window:** a normal opaque window with no Windows title bar (`"decorations": false`, from Phase 6, [ADR 0015](decisions/0015-borderless-window.md)). Tauri keeps Windows 11's shadow and rounded corners for it (`shadow` is on by default). The app's own Minimize and Close are in the top bar (`components/WindowControls.tsx`, calling `api/window.ts`), and the drag areas carry `data-tauri-drag-region` (UI_FLOWS §1 lists which elements). `api/window.ts` calls `getCurrentWindow()` inside each function, never when the module loads, so jsdom tests that render `TopBar` can import it; tests mock `@/api/window`. Close is `close()`, never `destroy()`: it goes through Windows' close request to `RunEvent::Exit`, where `AppState::close` checkpoints the database exactly as the title bar's close did, so Rust's exit path doesn't change. No `windowEffects` (Mica or Acrylic) and no transparent window. The app paints its own aurora background (DESIGN_SYSTEM §2.2), so the desktop wallpaper never affects readability.
- **Fixed size:** `tauri.conf.json` sets the window to `"width": 1440, "height": 900, "resizable": false, "maximizable": false, "decorations": false, "center": true, "visible": false`. At startup, Rust checks the current monitor's work area (`current_monitor()?.work_area()`). If the window's measured outer size (`outer_size()`, which from Phase 6 has no title bar in it: measured on 2026-12-01 in a dev build at 100% as 1456 × 909, Windows 11's shadow borders still counted, and that figure is in `domain/window.rs`'s tests) doesn't fit, it switches to 1280 × 800 and sets the webview zoom to 8/9 (about 88.9%) before showing the window. No window-state plugin is needed.
  - **The layout doesn't change:** at that zoom, the page still measures 1440 × 900 CSS pixels, so there's no second layout and no breakpoints.
  - **Trying it on a big screen:** debug builds read `JV_WORK_AREA` (e.g. `JV_WORK_AREA=1600x860 npm run tauri dev`) in place of the monitor's usable area, to see the fallback. Release builds ignore it.
  - **The 125% limit, gone from Phase 6:** on a 1080p monitor at 125% scaling, only about 816 px of height is usable, and the fallback needed about 839 px with the title bar. That limit was accepted because both of the owner's monitors run at 100% ([ADR 0008](decisions/0008-fixed-window-size.md)). Without the title bar the fallback needs about 809 px, so it fits, and so does the full size on a work area 909 to 938 px high.
- **Updates are automatic** (§11.1). Your data is kept because it's in `%APPDATA%`, not the install folder.
- **Code signing:** the installer isn't signed for Windows, so Windows SmartScreen shows a "More info → Run anyway" warning on a first install. That's acceptable for a personal app. The separate update signature (§11.1) is what protects updates.

### 11.1 Releases and updates

The process is the same as NBSBuddy's. [RELEASING.md](../RELEASING.md) has the step-by-step guide.

```
a change:   branch → PR → CI ✓ → squash-merge → main                   (nothing released)
a release:  release/vX.Y.Z → PR → CI ✓ → merge → Release workflow → installed copies update
```

**The rules**
- `main` is always ready to ship. A **Protect Main** ruleset allows changes only through a PR with green CI, and blocks force pushes and deleting the branch.
- `package.json` holds the app's **only version number**, and `tauri.conf.json` reads it (`"version": "../package.json"`).
- **Merging a change releases nothing. Merging a version bump releases that version.**
- **Never push a tag by hand.** Publishing a release creates its tag.
- **Forward only:** a published release or tag is never deleted or moved. A bad release is fixed by a newer one.
- The `/release` command runs a release, and always asks before the merge that publishes it.

**The Release workflow** (`.github/workflows/release.yml`) runs when `package.json` changes on `main`, or by hand after a failed run:
1. **`version`** reads `package.json`. If that version's tag already exists, it stops, which is why ordinary merges release nothing. It also stops at `0.0.0` (nothing has been released yet) and when run by hand from any branch but `main`. A version lower than the newest release fails the run, because releases only move forward.
2. **`checks`** runs every check from §9 by calling `ci.yml` itself, so its `frontend`, `rust` and `check` jobs run just as they do on a pull request.
3. **`release`**, on Windows, once both have passed:
   - Removes any draft left by a failed run.
   - Uses `tauri-action` to build and sign the installer into a **hidden draft**.
   - Uploads `JobertsVault-setup.exe`, a stable name for a direct download.
   - Checks that all 4 files are there: `latest.json`, `JobertsVault_X.Y.Z_x64-setup.exe`, its `.sig` and `JobertsVault-setup.exe`.
   - Writes the notes from the PR titles, then publishes.

A failed release stays a hidden draft, so no installed copy ever sees it.

**Asset names must be plain ASCII.** The curly apostrophe and space in the product name don't survive as GitHub asset names, and `latest.json` would then point at a file that doesn't exist. So `tauri-action` gets `assetNamePattern: JobertsVault_[version]_[arch][setup][ext]`. This is the one real difference from NBSBuddy's workflow. `tauri-action` only runs on GitHub, so the rehearsal can't test it. The workflow's check for all 4 files is what catches a wrong name, and the release then stays a draft.

**Configuration**

```json
"bundle": {
  "targets": ["nsis"],
  "createUpdaterArtifacts": true,
  "publisher": "Jobert Domingo",
  "windows": { "nsis": { "installMode": "currentUser" } }
},
"plugins": {
  "updater": {
    "pubkey": "<the public key>",
    "endpoints": ["https://github.com/JobertQDomingo/JobertsVault/releases/latest/download/latest.json"],
    "requireSignedVersion": true,
    "windows": { "installMode": "passive" }
  }
}
```

**In the app**
- **At startup:** if `auto_update_enabled` is true, the frontend calls `check_update`, then `install_update` if there's a newer version. "Checking for updates…" appears only if the check takes more than 150 ms. Any failure is logged, and the app carries on (UPD-2).
- **Timeouts:** the check gives up after 3 seconds. The plugin's builder timeout also limits the download, so `install_update` must clear it (`update.timeout = None`) or a slow connection would fail every install. A download that stops sending data for 30 seconds still fails (a read timeout), so a dropped connection can't leave the app on "Updating…" forever. `install_update` installs the update the last `check_update` found, without checking again.
- **Debug builds:** `check_update` returns nothing and `install_update` refuses, checked in Rust with `cfg!(debug_assertions)` (UPD-7).
- **Only at safe moments:** the app updates at startup or when the user clicks **Update now**, never in the background, so it can't restart while a transaction is being typed. Every write is a database transaction, so closing for the installer can't leave data half-saved.
- **The installer doesn't touch `%APPDATA%`.** The uninstaller's "delete the application data" checkbox doesn't apply during an update.

**The signing key**
- **Private key:** `~/.tauri/jobertsvault.key`, protected by a password and backed up off the PC. GitHub holds copies in the secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. It's never committed, and `*.key` is in `.gitignore`.
- **Public key:** `plugins.updater.pubkey` in `tauri.conf.json`. It's safe to share.
- **Local builds:** once `createUpdaterArtifacts` is on, a local `npm run tauri build` needs both variables set. `npm run tauri dev` doesn't.
- **If the key or its password is lost:** no installed copy can accept a new update. Make a new key, replace the public key and both secrets, release, and reinstall by hand once.
- **Never** run `tauri signer generate -f` on that path, because it replaces the key.

**Rehearsal:** any change to the updater is first tested with two signed builds of a separate "Rehearsal" app, served from `localhost`. It has its own `identifier`, so it has its own data folder and can't touch real data. RELEASING.md lists the tests: starting offline, automatic update, **Update now**, a swapped installer, a relabelled old release, and an update that brings a migration.

## 12. Performance targets (from the PRD)

| Target | How it's met |
|---|---|
| Cold start < 2 s | Small Rust binary, bundled SQLite, migrations only run when needed, screens are loaded only when first opened |
| Smooth glass UI | Blur only on panels and raised elements (about 12 or fewer on screen), never on list rows. Lists scroll inside one panel, and nothing is blurred when Windows transparency is off (DESIGN_SYSTEM §11). |
| Each view loads in < 300 ms with 50,000 transactions | Date and account indexes; totals calculated with SQL `SUM` (never adding up rows in JS); one IPC call for the dashboard; the transaction list loads in pages of 100 |

**Checking the 300 ms target:** `cargo test --manifest-path src-tauri/Cargo.toml --release perf -- --ignored --nocapture` seeds 50,000 transactions into a database file and fails if a dashboard, transaction list or report query takes 300 ms or more. From Phase 4 it also times `list_loans`, `get_forecast` and `get_dashboard` (which now works out Safe to spend too), with a year of recurring rules and loan payments seeded. From Phase 5 it times `get_checkin` and `get_vault_status` too, over a year of history before today (24 payslips, 12 paid loan payments, 51 weekly and 11 monthly check-ins, each weekly one with a graded spending cap), with the newest week and month left due so `get_checkin` times the merged check-in. Measured on 2026-11-23 in a release build: `get_checkin` 92–98 ms and `get_vault_status` 87–95 ms (the slowest of 3 calls, over several runs), so the chip doesn't need the lighter command below. The sidebar's level chip puts `get_vault_status` on every screen, and it runs the forecast (level 5's condition), so if it comes near the limit the chip gets its own lighter command returning only the level and the ring.

## 13. Coding conventions

- **Rust:** `rustfmt`, `clippy -D warnings`. No `unwrap()` outside tests. Money is always `Money` or `i64`, never `f64`.
- **TypeScript:** `strict` mode, ESLint + Prettier, no `any`. Components use `PascalCase`, and hooks start with `use`.
- **Naming:** `snake_case` in SQL and Rust, `camelCase` in TypeScript (converted by serde).
- **Commits:** short, written in the imperative mood ("Add card cycle calculation").

## 14. Decision records

The reasoning behind the big decisions lives in [docs/decisions/](decisions/README.md):

| # | Decision |
|---|---|
| [0001](decisions/0001-tauri-and-react.md) | Tauri 2 with React, rather than Electron |
| [0002](decisions/0002-money-in-minor-units.md) | Money stored as integers in minor units |
| [0003](decisions/0003-logic-in-rust.md) | Business logic in Rust, and the frontend never runs SQL |
| [0004](decisions/0004-rusqlite-single-connection.md) | rusqlite with a single connection, rather than sqlx with a connection pool |
| [0005](decisions/0005-balances-calculated-on-request.md) | Balances calculated when requested, never stored |
| [0006](decisions/0006-credit-card-accounting.md) | Credit card purchases counted as expenses when made, and bill payments as transfers |
| [0007](decisions/0007-glassmorphism-2.md) | Visual style: Glassmorphism 2.0, with the aurora painted by the app |
| [0008](decisions/0008-fixed-window-size.md) | A fixed 1440 × 900 window |
| [0009](decisions/0009-offline-only.md) | Offline only: no network access. Superseded by 0010. |
| [0010](decisions/0010-automatic-updates.md) | Automatic updates: the one exception to offline |
| [0011](decisions/0011-loans-are-payment-schedules.md) | Loans are lists of scheduled payments, not accounts |
| [0012](decisions/0012-required-check-in.md) | The check-in is required, and still never blocks a save |
| [0013](decisions/0013-levels-are-milestones.md) | Levels are milestones worked out from the data, not points |
| [0014](decisions/0014-check-in-escape-on-failed-finish.md) | A check-in that can't be saved doesn't lock the app |
| [0015](decisions/0015-borderless-window.md) | A borderless window with the app's own minimize and close |
| [0016](decisions/0016-check-in-escape-on-failed-load.md) | A check-in that can't load or draw doesn't lock the app |
| [0017](decisions/0017-card-bills-follow-the-statement.md) | A card's bill is its latest statement, not the whole amount owed |
