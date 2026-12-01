# 0016. A check-in that can't load or draw doesn't lock the app

| | |
|---|---|
| **Status** | Accepted |
| **Date** | 2026-12-01 |
| **Related** | [ADR 0014](0014-check-in-escape-on-failed-finish.md) (this record amends its rule), [ADR 0012](0012-required-check-in.md), PRD CHK-2 and CHK-10, UI_FLOWS §8.7, ARCHITECTURE §5.4 |

## Context

ADR 0014 lets the owner past a due check-in for the session when **Finish** fails. Two other failures still leave no way out.

- **A list fails to load.** The check-in needs the categories, accounts, loans and settings to show its steps. If one of them fails, the panel shows the error state with only **Retry**. If Retry keeps failing, Settings (backup and restore), Accounts and Reports are out of reach.
- **The screen fails while drawing.** No route has an `errorElement`, so a render error shows React Router's bare default error page, with no top bar, no window buttons (WIN-1) and no way on.

A Rust panic was considered too. The release build sets `panic = "abort"`, so a panic closes the app on any screen, not only the check-in, and only an update can fix it. The owner left it out (PRD §14).

## Decision

- **A failed load offers "Open the app anyway".** The check-in's error state shows **Retry** and **Open the app anyway** together.
- **A crash while drawing shows an error page.** `/check-in` gets a route `errorElement`. It shows the top bar (titled "Check-in" with the logo, as the check-in's is, and its window buttons) and one panel saying "The check-in couldn't be shown.", with **Reload** (reloads the window) and **Open the app anyway**. It doesn't say the details are in the error log, since a render error isn't logged.
- **Both lift the guard exactly as a failed Finish does** (ADR 0014): for this session only, held in memory and never stored, so the next start, or a reload, brings a due check-in back. Nothing is saved.

This amends ADR 0014's rule, which now reads: **only a finished check-in, or a failed attempt to load, draw or save one, may clear the redirect, and the last three only until the next start.** The rest of ADR 0012 and ADR 0014 stands.

## Alternatives considered

| Option | Why not |
|---|---|
| **Offer the escape only after a Retry fails** | A one-off blip already clears on Retry, so the extra step guards against nothing. It would only add a click when something really is broken. |
| **An error page for every screen** | Every other screen has the sidebar, so it can already be left. Only the check-in traps the user. |
| **A safe start after a panic** | A panic closes the app wherever it happens, so it isn't a check-in problem, and the domain code returns None instead of panicking. It would add a marker file and a startup rule for a case no test has hit. |

## Consequences

- **Good:** no failure of the check-in itself can stand between the owner and their data or their backups.
- **Trade-off:** there are now three ways past a due check-in. Each shows only after something has failed, so it can't become a habit.
- **Accepted gaps:** a crash in the top bar itself, or in a dialog opened over the check-in (quick-add, the pay forms, `?`), isn't caught by this page, since the page reuses the top bar and the dialogs sit above the guard. Both fall back to React Router's default error page; a reload brings the app back.
- **Rule:** frontend tests check that the escape appears on a failed load and on the error page, that it doesn't appear while everything loads, and that remounting `Root` (as a reload does) brings the check-in back.
