import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { CardStatement } from "@/bindings/CardStatement";
import { formatShortDate } from "@/lib/dates";
import { StatementText } from "./StatementText";

const DUE: CardStatement = {
  closedOn: "2026-10-20",
  dueOn: "2026-11-05",
  amount: 64000,
  left: 64000,
  known: true,
  overdue: false,
};
const money = (amount: number) => `₱${(amount / 100).toFixed(2)}`;
const show = (over: Partial<CardStatement>) =>
  render(
    <p>
      <StatementText
        statement={{ ...DUE, ...over }}
        money={money}
        date={formatShortDate}
      />
    </p>,
  ).container.textContent;

test.each([
  [{}, "₱640.00 due Nov 5 · ₱640.00 to pay"],
  [{ left: 20000 }, "₱640.00 due Nov 5 · ₱200.00 to pay"],
  [{ left: 0 }, "₱640.00 due Nov 5 · Paid"],
  [{ overdue: true }, "₱640.00 due Nov 5 · ₱640.00 overdue"],
  [{ amount: 0, left: 0 }, "Nothing owed when it closed Oct 20"],
  [{ known: false, amount: 0, left: 0 }, "Closed before the card was added"],
])("a statement's status (CC-14): %o", (over, text) => {
  expect(show(over)).toBe(text);
});

test("only an overdue status is red", () => {
  show({ overdue: true });
  expect(screen.getByText("₱640.00 overdue").className).toBe("text-danger");
  show({});
  expect(document.querySelectorAll(".text-danger")).toHaveLength(1);
});
