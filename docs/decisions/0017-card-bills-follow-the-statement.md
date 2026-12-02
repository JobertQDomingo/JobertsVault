# 0017. A card's bill is its latest statement, not the whole amount owed

| | |
|---|---|
| **Status** | Accepted |
| **Date** | 2026-12-02 |
| **Related** | [ADR 0006](0006-credit-card-accounting.md) (this record amends its Pay bill line), PRD CC-7, CC-9, CC-12 to CC-14, DATA_MODEL §5.5, §5.8, §5.14 and §9 items 144 and 150, UI_FLOWS §2 and §5 |

## Context

The card due banner (CC-7) used the card's whole amount owed and the first due date on or after today, and Pay bill (CC-9, ADR 0006) filled in the whole amount owed. A bank bills a statement: what was owed when it closed. After the owner paid a statement in full, the spending since it closed still showed as "payment due in 2 days", with that spending as the amount, though it belongs to the next statement. The forecast already billed each card its statement (§5.14, `latest_bill`), so the dashboard and Safe to spend disagreed.

## Decision

- **A card's bill is its latest statement:** what was owed when it closed, less the payments and refunds on the card since (DATA_MODEL §5.5). It's worked out from the balances with `latest_bill`, never stored.
- **The due banner** shows from 5 days before that statement's due date while some of it is left, with that amount, and as a `danger` overdue banner once the date has passed, until it's paid or the next statement closes and carries it over.
- **Pay bill** fills in what's left on the latest statement, else the whole amount owed, for paying early. This amends ADR 0006's "Pay bill pre-fills a transfer with the full amount owed". The rest of ADR 0006 stands.
- **The card's due date** everywhere is the next bill still to pay, and the card's details and the check-in show the latest statement.
- **A statement that closed before the card was added is unknown**: the app knows only what was owed on the day the card was added. It gets no banner and is never overdue, and Pay bill fills in the amount owed.

## Alternatives considered

| Option | Why not |
|---|---|
| **Keep the whole amount owed, but hide the banner once the statement is paid** | The banner's amount would still be wrong while the statement is unpaid, and Pay bill would still suggest paying spending that isn't billed yet. |
| **Store the statement balance, or let the owner type it in** | Two sources of truth for one figure, and a new table. The balances already give it (ADR 0005). |
| **Trust the day-added balance as the first statement** | It may include spending after the close, which is the fault this record fixes. |

## Consequences

- **Good:** the banner, Pay bill and Safe to spend use one figure, and a paid statement stops nagging.
- **Rule:** spending after a statement closes is never "due" until the next statement closes.
- **Trade-off:** for a card added after its statement closed, the app gives no reminder for that one statement. The forecast still holds the money back.
