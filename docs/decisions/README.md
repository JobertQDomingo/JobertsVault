# Decision records

Short records of the big decisions behind Jobert's Vault: what was decided, why, and what it costs. They exist so that six months from now nobody, human or AI, has to re-argue a settled question or quietly undo it.

## Index

| # | Decision | Status | Date |
|---|---|---|---|
| [0001](0001-tauri-and-react.md) | Tauri 2 with React, rather than Electron | Accepted | 2026-10-26 |
| [0002](0002-money-in-minor-units.md) | Money stored as integers in minor units (centavos) | Accepted | 2026-10-26 |
| [0003](0003-logic-in-rust.md) | Business logic in Rust; the frontend never runs SQL | Accepted | 2026-10-26 |
| [0004](0004-rusqlite-single-connection.md) | rusqlite with one connection, rather than sqlx with a pool | Accepted | 2026-10-26 |
| [0005](0005-balances-calculated-on-request.md) | Balances calculated when requested, never stored | Accepted | 2026-10-26 |
| [0006](0006-credit-card-accounting.md) | Card purchases are expenses when made; bill payments are transfers | Accepted, amended by 0017 | 2026-10-26 |
| [0007](0007-glassmorphism-2.md) | Visual style: Glassmorphism 2.0, with the aurora painted by the app | Accepted | 2026-10-26 |
| [0008](0008-fixed-window-size.md) | A fixed 1440 × 900 window that can't be resized | Accepted, amended by 0015 | 2026-10-26 |
| [0009](0009-offline-only.md) | Offline only: no network access at all | Superseded by 0010 | 2026-10-26 |
| [0010](0010-automatic-updates.md) | Automatic updates: the one exception to offline | Accepted | 2026-11-03 |
| [0011](0011-loans-are-payment-schedules.md) | Loans are lists of scheduled payments, not accounts | Accepted | 2026-11-13 |
| [0012](0012-required-check-in.md) | The check-in is required, and still never blocks a save | Accepted, amended by 0014 | 2026-11-17 |
| [0013](0013-levels-are-milestones.md) | Levels are milestones worked out from the data, not points | Accepted | 2026-11-17 |
| [0014](0014-check-in-escape-on-failed-finish.md) | A check-in that can't be saved doesn't lock the app | Accepted, amended by 0016 | 2026-11-19 |
| [0015](0015-borderless-window.md) | A borderless window with the app's own minimize and close | Accepted | 2026-12-01 |
| [0016](0016-check-in-escape-on-failed-load.md) | A check-in that can't load or draw doesn't lock the app | Accepted | 2026-12-01 |
| [0017](0017-card-bills-follow-the-statement.md) | A card's bill is its latest statement, not the whole amount owed | Accepted | 2026-12-02 |

## When to write one

Write a new record when a decision:
- is hard or expensive to reverse (a library, a storage format, a data rule),
- changes one of the rules in CLAUDE.md, or
- reverses an earlier record. **Never edit an accepted record to change its decision.** Write a new one, set the old one's status to "Superseded by NNNN", and link both ways.

Small choices (a component's padding, a variable name) don't need one.

## Template

Copy this into `NNNN-short-title.md`, using the next free number.

```markdown
# NNNN. Title in a few words

| | |
|---|---|
| **Status** | Proposed / Accepted / Superseded by NNNN |
| **Date** | YYYY-MM-DD |
| **Related** | PRD, DATA_MODEL, ARCHITECTURE sections; other records |

## Context
What problem or question forced a decision, and which facts matter.

## Decision
What was decided, stated plainly.

## Alternatives considered
Each serious option, and why it lost.

## Consequences
What gets easier, what gets harder, and what we now have to keep doing.
```
