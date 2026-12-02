import type { CardStatement } from "@/bindings/CardStatement";

/**
 * A card's latest statement and its status (CC-14, DATA_MODEL §5.5, UI_FLOWS §5): "₱640.00 due
 * Nov 5 · ₱640.00 to pay", "· Paid" or "· ₱640.00 overdue" (in `--danger`), "Nothing owed when it
 * closed Oct 20", or "Closed before the card was added". It only words what the backend sends.
 */
export function StatementText({
  statement: s,
  money,
  date,
}: {
  statement: CardStatement;
  money: (amount: number) => string;
  date: (iso: string) => string;
}) {
  if (!s.known) return <>Closed before the card was added</>;
  if (s.amount === 0)
    return <>Nothing owed when it closed {date(s.closedOn)}</>;
  return (
    <>
      {money(s.amount)} due {date(s.dueOn)} ·{" "}
      {s.left === 0 ? (
        "Paid"
      ) : s.overdue ? (
        <span className="text-danger">{money(s.left)} overdue</span>
      ) : (
        `${money(s.left)} to pay`
      )}
    </>
  );
}
