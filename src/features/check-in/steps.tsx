import { Check, CreditCard, TriangleAlert, X } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import type { Account } from "@/bindings/Account";
import type { BudgetKept } from "@/bindings/BudgetKept";
import type { Category } from "@/bindings/Category";
import type { CategoryLine } from "@/bindings/CategoryLine";
import type { Checkin } from "@/bindings/Checkin";
import type { Comparison } from "@/bindings/Comparison";
import type { DueOccurrence } from "@/bindings/DueOccurrence";
import type { LoanPayment } from "@/bindings/LoanPayment";
import type { FocusFields } from "@/bindings/FocusFields";
import type { GradedFocus } from "@/bindings/GradedFocus";
import type { Offer } from "@/bindings/Offer";
import type { SettingsView } from "@/bindings/SettingsView";
import type { Win } from "@/bindings/Win";
import { ACCOUNT_ICONS } from "@/components/AccountRow";
import { CategoryChip } from "@/components/CategoryChip";
import { Change } from "@/components/Change";
import { LevelBadge } from "@/components/LevelBadge";
import { MoneyText } from "@/components/MoneyText";
import { ProgressBar } from "@/components/ProgressBar";
import {
  LEVEL_RANK,
  levelAmount,
  reachedOrPast,
  SpendLevelTag,
} from "@/components/SpendLevel";
import { StatCard } from "@/components/StatCard";
import { StatementText } from "@/components/StatementText";
import { StatHexagon, StatScores } from "@/components/StatHexagon";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { BudgetName } from "@/features/budgets/BudgetName";
import { ForecastTable } from "@/features/forecast/ForecastScreen";
import { behindText } from "@/features/goals/GoalsScreen";
import {
  addDays,
  formatDate,
  formatDue,
  formatOverdue,
  formatSpan,
  weekdayDate,
} from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  DROP_REASONS,
  focusText,
  focusUnit,
  nextMoveText,
  STAT_LABELS,
} from "@/lib/vault";

/** Everything a step needs: the check-in, the names it refers to, and the screen's own state. */
export type Ctx = {
  data: Checkin;
  settings: SettingsView;
  categories: Category[];
  accounts: Account[];
  loans: {
    id: number;
    name: string;
    payments: Pick<LoanPayment, "id" | "dueDate" | "paidAmount" | "paidOn">[];
  }[];
  /** The paydays `list_due_occurrences` gives, due ones first, for Record now (CHK-9). */
  paydays: DueOccurrence[];
  /** The loan payments Pay was clicked for in this check-in, so a paid one stays in place. */
  paidHere: number[];
  /** The dashboard's own forms, opened over the check-in (CHK-9). */
  payBill: (cardId: number) => void;
  pay: (paymentId: number) => void;
  recordPayslip: (payday: DueOccurrence) => void;
  /** The Balance check's answers, by account id. Held by the screen, never sent (CHK-4). */
  answers: Record<number, Answer>;
  answer: (accountId: number, value: Answer) => void;
  /** The picked offer, or none. */
  picked: Offer | undefined;
  pick: (offer: Offer) => void;
  /** The level rose and Stats and level hasn't been left yet, so the badge plays once (LVL-6). */
  levelUp: boolean;
};

export type Answer = "match" | "mismatch";

export type Step = { say: string; body: ReactNode };

/** The period shown: a merged check-in is the monthly one (UI_FLOWS §8.7). */
export const unitOf = (data: Checkin) =>
  data.kinds.includes("month") ? "month" : "week";

const money = (ctx: Ctx, amount: number) => formatMoney(amount, ctx.settings);
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const plural = (n: number, one: string, many: string) =>
  n === 1 ? `1 ${one}` : `${n} ${many}`;

/** A flat `--wash` card inside the panel (UI_FLOWS §8.7). */
function Flat({
  title,
  className,
  children,
}: {
  title?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn("grid gap-2 rounded-control bg-wash p-4", className)}
    >
      {title && <h3 className="flex items-center gap-2 text-h3">{title}</h3>}
      {children}
    </section>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground tabular-nums">{children}</p>
);

const categoryName = (ctx: Ctx, id: number | null) =>
  ctx.categories.find((c) => c.id === id)?.name ?? "A category";
const accountName = (ctx: Ctx, id: number | null) =>
  ctx.accounts.find((a) => a.id === id)?.name ?? "Your card";
const payment = (ctx: Ctx, id: number | null) =>
  ctx.loans
    .map((l) => ({ loan: l, p: l.payments.find((p) => p.id === id) }))
    .find((x) => x.p);
const loanName = (ctx: Ctx, id: number) =>
  ctx.loans.find((l) => l.id === id)?.name ?? "A loan";

// ── Start ────────────────────────────────────────────────────────────────────────────────

function winText(win: Win, ctx: Ctx) {
  const unit = unitOf(ctx.data);
  switch (win.code) {
    case "focus_kept":
      return "You kept your focus.";
    case "stat_rose":
      return `Your ${STAT_LABELS[win.stat]} stat rose from ${win.from} to ${win.to}.`;
    case "category_fell":
      return `${categoryName(ctx, win.categoryId)} fell by ${money(ctx, win.by)} from the ${unit} before.`;
    case "spending_fell":
      return `You spent less than the ${unit} before.`;
    case "loans_paid_on_time":
      return "Every loan payment was paid on time.";
  }
}

/** A focus as one sentence, capitalized and with no full stop (UI_FLOWS §8.7's offers). */
const focusSentence = (
  f: FocusFields & Partial<Pick<Offer, "level">>,
  ctx: Ctx,
) =>
  focusText(
    f,
    {
      money: (amount) => money(ctx, amount),
      category: (id) => categoryName(ctx, id),
      account: (id) => accountName(ctx, id),
      cards: ctx.data.cards.length,
      payment: (id) => {
        const due = payment(ctx, id);
        return due?.p && { loan: due.loan.name, dueDate: due.p.dueDate };
      },
      today: ctx.data.today,
    },
    f.level,
  );

function resultText(f: GradedFocus, ctx: Ctx) {
  const actual = f.actual ?? 0;
  if (f.result === "void")
    return "That loan payment was removed, so it doesn't count.";
  if (f.kind === "loan_on_time")
    return f.result === "kept"
      ? "You paid it on time."
      : "It wasn't paid on time.";
  if (f.kind === "logging")
    return f.result === "kept"
      ? `You kept it: ${days(actual)}.`
      : `You logged on ${days(actual)}.`;
  if (f.result === "kept") return `You kept it: ${money(ctx, actual)}.`;
  return f.kind === "card_level"
    ? `It reached ${money(ctx, actual)}.`
    : `You spent ${money(ctx, actual)}, past your ${money(ctx, f.target ?? 0)} target.`;
}

export function start(ctx: Ctx): Step {
  const { win, personalBest, lastFocus } = ctx.data.start;
  const unit = unitOf(ctx.data);
  const focus = lastFocus && (
    <Flat>
      <p className="flex items-start gap-2">
        {lastFocus.result === "kept" ? (
          <Check
            aria-label="Kept"
            className="mt-0.5 size-4 shrink-0 text-success"
          />
        ) : lastFocus.result === "missed" ? (
          <X
            aria-label="Missed"
            className="mt-0.5 size-4 shrink-0 text-danger"
          />
        ) : null}
        <span className="tabular-nums">
          {`Last ${addDays(lastFocus.start, 6) === lastFocus.end ? "week" : "month"}'s focus: `}
          {`${focusSentence(lastFocus, ctx).replace(/^./, (c) => c.toLowerCase())}. `}
          {resultText(lastFocus, ctx)}
        </span>
      </p>
    </Flat>
  );
  return {
    say: win ? winText(win, ctx) : `Here's how last ${unit} went.`,
    body: (
      <>
        {personalBest && (
          <Muted>
            {personalBest === "lowest_expense"
              ? `Your lowest-spending ${unit} of the last 12.`
              : `Your highest net cashflow ${unit} of the last 12.`}
          </Muted>
        )}
        {focus}
      </>
    ),
  };
}

// ── Money in and out, and Your year ─────────────────────────────────────────────────────────

function Totals({
  ctx,
  comparison: c,
  top,
  budgets,
  unit,
}: {
  ctx: Ctx;
  comparison: Comparison;
  top: CategoryLine[];
  budgets: BudgetKept[];
  unit: string;
}) {
  const vs = formatSpan(c.compareStart, c.compareEnd, ctx.data.today);
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          flat
          label="Income"
          amount={c.income.current}
          kind="income"
          change={c.income.change}
          vs={vs}
        />
        <StatCard
          flat
          label="Expense"
          amount={c.expense.current}
          kind="expense"
          change={c.expense.change}
          vs={vs}
        />
        <StatCard
          flat
          label="Net cashflow"
          amount={c.net.current}
          kind="net"
          change={c.net.change}
          vs={vs}
        />
      </div>
      <Flat title="Largest categories">
        {top.length === 0 ? (
          <Muted>{`No spending this ${unit}.`}</Muted>
        ) : (
          <ul className="grid gap-2">
            {top.map((line) => {
              const category = ctx.categories.find(
                (x) => x.id === line.categoryId,
              );
              return (
                <li
                  key={line.categoryId}
                  className="grid grid-cols-[32px_minmax(0,1fr)_auto_72px] items-center gap-3"
                >
                  <CategoryChip
                    color={category?.color ?? "cat-11"}
                    icon={category?.icon ?? "ellipsis"}
                  />
                  <span className="truncate font-semibold">
                    {category?.name}
                  </span>
                  <MoneyText amount={line.current} kind="expense" />
                  <span className="text-right text-small">
                    <Change tenths={line.change} upIsGood={false} />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Flat>
      <Flat title="Budgets">
        {budgets.length === 0 ? (
          <Muted>{`No ${unit === "year" ? "yearly" : `${unit}ly`} budgets.`}</Muted>
        ) : (
          <ul className="grid gap-2">
            {budgets.map((b) => (
              <li
                key={b.budgetId}
                className="flex items-center justify-between gap-3"
              >
                <BudgetName
                  categoryId={b.categoryId}
                  categories={ctx.categories}
                />
                {b.kept ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-success">
                    <Check aria-hidden className="size-4" />
                    kept
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-danger tabular-nums">
                    <TriangleAlert aria-hidden className="size-4" />
                    {`${money(ctx, b.over)} over`}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Flat>
    </>
  );
}

export function moneyStep(ctx: Ctx): Step {
  const { comparison: c, topCategories, budgets } = ctx.data.money;
  const unit = unitOf(ctx.data);
  const net = c.net.current;
  return {
    say:
      net > 0
        ? `You earned ${money(ctx, net)} more than you spent.`
        : net < 0
          ? `You spent ${money(ctx, -net)} more than you earned.`
          : c.income.current === 0
            ? `Nothing came in or went out this ${unit}.`
            : "You spent exactly what you earned.",
    body: (
      <Totals
        ctx={ctx}
        comparison={c}
        top={topCategories}
        budgets={budgets}
        unit={unit}
      />
    ),
  };
}

export function yearStep(ctx: Ctx): Step {
  const y = ctx.data.year;
  if (!y) return { say: "", body: null };
  const c = y.comparison;
  const paidOff = y.loansPaidOff.map((id) => loanName(ctx, id));
  return {
    say: `${c.currentStart.slice(0, 4)}: you earned ${money(ctx, c.income.current)} and spent ${money(ctx, c.expense.current)}.`,
    body: (
      <>
        <Totals
          ctx={ctx}
          comparison={c}
          top={y.topCategories}
          budgets={y.budgets}
          unit="year"
        />
        <Flat title="Loans paid off">
          <Muted>
            {paidOff.length
              ? paidOff.join(", ")
              : "No loans paid off this year."}
          </Muted>
        </Flat>
        {y.firstLevel !== null && y.lastLevel !== null && (
          <Muted>{`You started the year at level ${y.firstLevel} and ended it at level ${y.lastLevel}.`}</Muted>
        )}
      </>
    ),
  };
}

// ── Card ─────────────────────────────────────────────────────────────────────────────────────

export function cardStep(ctx: Ctx): Step {
  const cards = ctx.data.cards.filter((a) => a.card);
  if (cards.length === 0) return { say: "No credit card.", body: null };
  // The card furthest along names the sentence (the first on a tie).
  const top = cards.reduce((a, b) =>
    LEVEL_RANK[b.card!.spendLevel] > LEVEL_RANK[a.card!.spendLevel] ? b : a,
  );
  const level = top.card!.spendLevel;
  const one = cards.length === 1;
  let say: string;
  if (level === "none")
    say = one
      ? "You're under your soft level this cycle."
      : "Your cards are under their soft levels this cycle.";
  else {
    const past =
      reachedOrPast(top.card!.cycleSpending, levelAmount(top, level)) ===
      "past";
    say = one
      ? past
        ? `You're past your ${level} level this cycle.`
        : `You've reached your ${level} level this cycle.`
      : past
        ? `${top.name} is past its ${level} level this cycle.`
        : `${top.name} has reached its ${level} level this cycle.`;
  }
  return {
    say,
    body: cards.map((a) => {
      const card = a.card!;
      return (
        <Flat
          key={a.id}
          title={
            <>
              <span className="grid size-8 place-items-center rounded-chip bg-wash [&_svg]:size-4">
                <CreditCard aria-hidden />
              </span>
              {a.name}
            </>
          }
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="flex items-baseline gap-2">
              <MoneyText
                amount={card.cycleSpending}
                kind="balance"
                size="display"
              />
              <span className="text-muted-foreground">this cycle</span>
            </span>
            <SpendLevelTag level={card.spendLevel} />
          </div>
          {a.spendSoft !== null && (
            <Muted>
              {`Soft ${money(ctx, a.spendSoft)} · Mid ${money(ctx, a.spendMid ?? 0)} · Hard ${money(ctx, a.spendHard ?? 0)}`}
            </Muted>
          )}
          <div className="flex items-center justify-between gap-3">
            <Muted>
              {[
                `${money(ctx, card.amountOwed)} owed`,
                a.creditLimit !== null &&
                  `${card.utilizationPercent}% of your limit`,
              ]
                .filter(Boolean)
                .join(" · ")}
              {" · "}
              {card.statement.overdue ? (
                <span className="text-danger">
                  {formatOverdue(card.dueDate, ctx.data.today)}
                </span>
              ) : (
                formatDue(card.dueDate, ctx.data.today)
              )}
            </Muted>
            {/* Secondary, since Next is the step's main button (CHK-9). */}
            {card.amountOwed > 0 && (
              <Button
                size="sm"
                aria-label={`Pay bill for ${a.name}`}
                onClick={() => ctx.payBill(a.id)}
              >
                Pay bill
              </Button>
            )}
          </div>
          <Muted>
            Last statement:{" "}
            <StatementText
              statement={card.statement}
              money={(amount) => money(ctx, amount)}
              date={(iso) => weekdayDate(iso, ctx.data.today)}
            />
          </Muted>
        </Flat>
      );
    }),
  };
}

// ── Loans and bills ──────────────────────────────────────────────────────────────────────────

export function loansStep(ctx: Ctx): Step {
  const { paid, paidTotal, loansDue, loansLeft, debtFreeMoved, forecast } =
    ctx.data.loans;
  const { today } = ctx.data;
  const unit = unitOf(ctx.data);
  // Each row is a loan's earliest overdue payment; its others are `moreOverdue` (a count, not money).
  const overdue = loansDue
    .filter((d) => d.days < 0)
    .reduce((n, d) => n + 1 + d.moreOverdue, 0);
  const paidLine = `${plural(paid.length, "loan payment", "loan payments")} paid, ${money(ctx, paidTotal)}.`;
  // Paid from this check-in after the period, so not in its `paid`, but kept in place as paid.
  // One dated back into the period is already in `paid`.
  const paidNow = ctx.paidHere
    .map((id) => payment(ctx, id))
    .filter(
      (x) =>
        x?.p?.paidOn &&
        x.p.paidOn > ctx.data.period.end &&
        !loansDue.some((d) => d.paymentId === x.p!.id),
    )
    .map((x) => ({ name: x!.loan.name, ...x!.p! }));
  const say = overdue
    ? overdue === 1
      ? "A loan payment is overdue."
      : `${overdue} loan payments are overdue.`
    : paidNow.some((p) => p.dueDate < today)
      ? "You paid what was overdue."
      : paidNow.length
        ? "You paid what's due."
        : paid.length
          ? paidLine
          : loansLeft
            ? `No loan payments were paid this ${unit}.`
            : "No loans to pay.";
  const short = forecast.short;
  const payday = ctx.paydays[0];
  return {
    say,
    body: (
      <>
        {(loansLeft ||
          loansDue.length > 0 ||
          paid.length > 0 ||
          paidNow.length > 0) && (
          <Flat title="Loans">
            {say !== paidLine && paid.length > 0 && <Muted>{paidLine}</Muted>}
            {paidNow.map((p) => (
              <p key={p.id} className="flex items-center gap-1.5 tabular-nums">
                <Check aria-hidden className="size-4 shrink-0 text-success" />
                {`${p.name}: ${money(ctx, p.paidAmount ?? 0)} paid ${p.paidOn === today ? "today" : weekdayDate(p.paidOn!, today)}`}
              </p>
            ))}
            {loansDue.map((d) => {
              const account = ctx.accounts.find((a) => a.id === d.accountId);
              return (
                <div
                  key={d.paymentId}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="grid gap-0.5">
                    <p
                      className={cn(
                        "flex items-center gap-1.5 tabular-nums",
                        d.days < 0 && "font-semibold text-danger",
                      )}
                    >
                      {d.days < 0 && (
                        <TriangleAlert
                          aria-hidden
                          className="size-4 shrink-0"
                        />
                      )}
                      {`${d.name}: ${money(ctx, d.amount)} ${d.days < 0 ? formatOverdue(d.dueDate, today) : formatDue(d.dueDate, today)}`}
                    </p>
                    {/* What the dashboard's banner says when the account is short (LOAN-4). */}
                    {d.moveFirst !== null && account && (
                      <p className="text-small text-muted-foreground tabular-nums">
                        {`${account.name} has ${money(ctx, account.balance)}. Move ${money(ctx, d.moveFirst)} there first.`}
                      </p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    aria-label={`Pay ${d.name}`}
                    onClick={() => ctx.pay(d.paymentId)}
                  >
                    Pay
                  </Button>
                </div>
              );
            })}
            {loansLeft && (
              <Muted>
                {`Loans left: ${money(ctx, loansLeft.totalLeft)} · `}
                {loansLeft.overdue
                  ? "all overdue"
                  : `debt-free ${formatDate(loansLeft.debtFreeOn)}`}
              </Muted>
            )}
            {debtFreeMoved && (
              <Muted>{`It moved from ${formatDate(debtFreeMoved.from)}.`}</Muted>
            )}
          </Flat>
        )}
        <Flat title="Coming up">
          {forecast.safeToSpend === null || forecast.windowEnd === null ? (
            <Muted>Mark your pay as a payday to see what's coming.</Muted>
          ) : (
            <>
              {payday ? (
                // A due payday first, else one 1–3 days ahead, as the Due dialog lists them (F14).
                <div className="flex items-center justify-between gap-3">
                  <p>
                    {payday.early
                      ? `Payday ${weekdayDate(payday.transaction.date, today)}. Paid early?`
                      : `Payday ${payday.transaction.date === today ? "today" : weekdayDate(payday.transaction.date, today)}`}
                  </p>
                  <Button size="sm" onClick={() => ctx.recordPayslip(payday)}>
                    Record now
                  </Button>
                </div>
              ) : (
                forecast.nextPayday && (
                  <p>{`Next payday: ${weekdayDate(forecast.nextPayday.date, today)}`}</p>
                )
              )}
              <Muted>
                {`${money(ctx, forecast.safeToSpend)} safe to spend until ${forecast.windowEnd === today ? "today" : weekdayDate(forecast.windowEnd, today)} · ${money(ctx, forecast.perDay ?? 0)} a day`}
              </Muted>
              {short && (
                <p className="flex items-center gap-1 font-semibold text-danger tabular-nums">
                  <TriangleAlert aria-hidden className="size-4 shrink-0" />
                  {`Short by ${money(ctx, short.amount)} on ${weekdayDate(short.date, today)}`}
                </p>
              )}
              <div className="-mx-4 -mb-2">
                <ForecastTable
                  forecast={forecast}
                  grain="window"
                  accounts={ctx.accounts}
                  settings={ctx.settings}
                />
              </div>
            </>
          )}
        </Flat>
      </>
    ),
  };
}

// ── Goals ────────────────────────────────────────────────────────────────────────────────────

export function goalsStep(ctx: Ctx): Step {
  const goals = ctx.data.goals ?? [];
  const behind = goals.filter((g) => g.behind).length;
  return {
    // The backend leaves the step out when there's no active goal (DATA_MODEL §5.19).
    say: behind
      ? behind === 1
        ? "1 goal is behind."
        : `${behind} goals are behind.`
      : "Your goals are on track.",
    body: goals.map((g) => {
      // Named when it moved by itself since the period shown began (DATA_MODEL §5.19).
      const moved =
        g.movedOn !== null &&
        g.movedOn >= ctx.data.period.start &&
        g.movedFrom &&
        g.targetDate;
      const late = behindText(g);
      return (
        <Flat key={g.id} title={g.name}>
          <ProgressBar
            percent={g.percent}
            tone="goal"
            done={g.achievedAt !== null}
            aria-label={`${g.name} saved`}
          />
          <Muted>{`${money(ctx, g.progress)} of ${money(ctx, g.targetAmount)} · ${money(ctx, g.remaining)} left`}</Muted>
          {moved && (
            <p>{`Now aims for ${formatDate(g.targetDate!)} (was ${formatDate(g.movedFrom!)})`}</p>
          )}
          {late && (
            <p className="text-small font-semibold text-warning">{late}</p>
          )}
        </Flat>
      );
    }),
  };
}

// ── Balance check ────────────────────────────────────────────────────────────────────────────

export function balanceStep(ctx: Ctx): Step {
  return {
    say: "Do these match your real accounts?",
    body: (
      <Flat className="gap-0 py-1">
        {(ctx.data.balances ?? []).map((b, i) => {
          const account = ctx.accounts.find((a) => a.id === b.accountId);
          const Icon = account ? ACCOUNT_ICONS[account.kind] : CreditCard;
          const off = ctx.answers[b.accountId] === "mismatch";
          return (
            <div
              key={b.accountId}
              className={cn(
                "grid grid-cols-[32px_minmax(0,1fr)_auto_auto] items-center gap-3 py-2.5",
                i > 0 && "border-t border-hairline",
              )}
            >
              <span className="grid size-8 place-items-center rounded-chip bg-wash [&_svg]:size-4">
                <Icon aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{account?.name}</p>
                {off && (
                  <p className="text-small text-muted-foreground">
                    Add what's missing with + Add. The balance updates here.
                  </p>
                )}
              </div>
              {b.amountOwed !== null ? (
                <span className="font-semibold tabular-nums">{`${money(ctx, b.amountOwed)} owed`}</span>
              ) : (
                <MoneyText amount={b.balance} kind="balance" />
              )}
              <Segmented
                aria-label={account?.name ?? "Account"}
                value={ctx.answers[b.accountId] ?? null}
                onChange={(v) => ctx.answer(b.accountId, v)}
                options={[
                  { value: "match", label: "Matches" },
                  { value: "mismatch", label: "Doesn't match" },
                ]}
              />
            </div>
          );
        })}
      </Flat>
    ),
  };
}

// ── Stats and level ──────────────────────────────────────────────────────────────────────────

export function statsStep(ctx: Ctx): Step {
  const s = ctx.data.status;
  const prev = s.previous?.stats;
  const say =
    s.levelChange === "up"
      ? `You reached level ${s.level}.`
      : s.levelChange === "down"
        ? s.levelReason
          ? `Level ${s.level} now: ${DROP_REASONS[s.levelReason]}.`
          : `Level ${s.level} now.`
        : s.previous
          ? `You're still at level ${s.level}.`
          : `You're at level ${s.level}.`;
  const move = nextMoveText(s.nextMove, {
    money: (amount) => money(ctx, amount),
    loan: (id) => loanName(ctx, id),
    account: (id) => accountName(ctx, id),
  });
  return {
    say,
    body: (
      <>
        <Flat className="grid-cols-[280px_minmax(0,1fr)] items-center gap-10 px-6 py-5">
          <StatHexagon stats={s.stats} previous={prev} />
          <div className="grid content-center">
            <StatScores stats={s.stats} previous={prev} />
            {s.previous && (
              <p className="mt-2 text-small text-muted-foreground">
                {`Against the last check-in, ${weekdayDate(s.previous.completedOn, ctx.data.today)}`}
              </p>
            )}
          </div>
        </Flat>
        <Flat className="gap-2.5 px-6">
          <LevelBadge level={s.level} levelUp={ctx.levelUp} />
          <p className="tabular-nums">{move}</p>
          <p className="text-small text-muted-foreground">
            {`${plural(s.checkinStreak, "check-in", "check-ins")} in a row on time · ${plural(s.focusStreak, "focus", "focuses")} kept in a row`}
          </p>
        </Flat>
      </>
    ),
  };
}

// ── Pick a focus ─────────────────────────────────────────────────────────────────────────────

const HELPS: Record<Offer["kind"], string> = {
  category_cap: "",
  spending_cap: "",
  card_level: "Helps your Card stat",
  loan_on_time: "Helps your Bills stat",
  logging: "Helps your Habit stat",
};

export function focusStep(ctx: Ctx): Step {
  const { offers } = ctx.data;
  const unit = unitOf(ctx.data);
  const at = ctx.picked ? offers.indexOf(ctx.picked) : -1;
  // ↑ ↓ move the pick between the cards, like a radio group.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
      e.key
    ];
    // Alt+← is Back (CheckinScreen), not a move.
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const next = at < 0 ? 0 : (at + step + offers.length) % offers.length;
    ctx.pick(offers[next]);
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };
  return {
    say: `Pick one focus for this ${unit}.`,
    body: (
      <div
        role="radiogroup"
        aria-label="Focus"
        onKeyDown={onKeyDown}
        className="grid gap-3"
      >
        {offers.map((o, i) => {
          const on = o === ctx.picked;
          const basis =
            o.kind === "category_cap"
              ? `That's what you spent the ${unit} before`
              : o.kind === "spending_cap"
                ? (o.spent ?? 0) > 0
                  ? `${money(ctx, o.spent ?? 0)} spent this ${focusUnit(o)} so far, then your Safe to spend, ${money(ctx, o.basis ?? 0)} a day`
                  : `Your Safe to spend, ${money(ctx, o.basis ?? 0)} a day`
                : HELPS[o.kind];
          return (
            <div
              key={i}
              role="radio"
              aria-checked={on}
              tabIndex={on || (at < 0 && i === 0) ? 0 : -1}
              onClick={() => ctx.pick(o)}
              onKeyDown={(e) => {
                if (e.key === " ") {
                  e.preventDefault();
                  ctx.pick(o);
                }
              }}
              className={cn(
                "relative grid cursor-pointer gap-0.5 rounded-control border-2 bg-wash py-3 pr-12 pl-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
                on ? "border-primary" : "border-transparent",
              )}
            >
              <b className="font-semibold tabular-nums">
                {focusSentence(o, ctx)}
              </b>
              <span className="text-small text-muted-foreground tabular-nums">
                {basis}
              </span>
              <span
                aria-hidden
                className={cn(
                  "absolute top-3 right-3 grid size-5 place-items-center rounded-full border",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : // Not --field-edge (1.4:1): the circle is what says it isn't picked (A11Y-07).
                      "border-muted-foreground",
                )}
              >
                {on && <Check className="size-3" />}
              </span>
            </div>
          );
        })}
      </div>
    ),
  };
}
