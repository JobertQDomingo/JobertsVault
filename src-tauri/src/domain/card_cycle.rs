use chrono::{Datelike, Months, NaiveDate};
use serde::Serialize;
use ts_rs::TS;

use crate::domain::forecast::{CardState, first_statement, latest_bill};
use crate::domain::money::Money;

/// A credit card's current statement cycle and next payment due date (DATA_MODEL §5.5).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CardCycle {
    /// The day after the previous statement closing date.
    pub start: NaiveDate,
    /// The statement closing date: today or later.
    pub end: NaiveDate,
    /// The first due date on or after today.
    pub due: NaiveDate,
}

/// `statement_day` and `due_day` are 1–31; a shorter month uses its last day. `None` only for a
/// `today` within a month of either end of chrono's date range.
pub fn card_cycle(statement_day: u8, due_day: u8, today: NaiveDate) -> Option<CardCycle> {
    let end = on_or_after(today, statement_day)?;
    let previous_month = end.with_day(1)?.checked_sub_months(Months::new(1))?;
    Some(CardCycle {
        start: on_day(previous_month, statement_day)?.succ_opt()?,
        end,
        due: on_or_after(today, due_day)?,
    })
}

/// A card's latest statement (CC-12 to CC-14, DATA_MODEL §5.5): what was owed when it closed and
/// what's left of it to pay. Worked out from the balances, never stored.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct CardStatement {
    /// C₀: the latest closing date, today or earlier.
    pub closed_on: NaiveDate,
    /// D₀: the first due date after `closed_on`, the date that pays it.
    pub due_on: NaiveDate,
    /// What was owed when it closed.
    pub amount: Money,
    /// What's still to pay on it: never below 0, never more than owed now.
    pub left: Money,
    /// False when it closed before the card was added, so nothing says what was on it.
    pub known: bool,
    /// Unpaid past its due date, on an active card.
    pub overdue: bool,
    /// Still to pay and not past its due date, or overdue: the reminder's statement.
    #[serde(skip)]
    pub owing: bool,
    /// The card's due date: `due_on` while owing, else the one after the current cycle's close.
    #[serde(skip)]
    pub due_date: NaiveDate,
}

/// The latest statement of `card` as of `today` (§5.5). `added_on` is the local date the card was
/// added; an archived card is never overdue. `None` only near the ends of chrono's date range.
pub fn card_statement(
    card: &CardState,
    added_on: NaiveDate,
    active: bool,
    today: NaiveDate,
) -> Option<CardStatement> {
    let (due_on, closed_on) = first_statement(card.statement_day, card.due_day, today)?;
    let cycle_end = card_cycle(card.statement_day, card.due_day, today)?.end;
    let next_due = card_cycle(card.statement_day, card.due_day, cycle_end.succ_opt()?)?.due;
    let left = latest_bill(card);
    let known = closed_on >= added_on;
    let overdue = known && left > Money::ZERO && due_on < today && active;
    let owing = known && left > Money::ZERO && (due_on >= today || overdue);
    Some(CardStatement {
        closed_on,
        due_on,
        amount: card.owed_at_close,
        left,
        known,
        overdue,
        owing,
        due_date: if owing { due_on } else { next_due },
    })
}

/// That day of `d`'s month, or the month's last day when it's shorter.
pub(crate) fn on_day(d: NaiveDate, day: u8) -> Option<NaiveDate> {
    // The accounts table only allows 1–31 (DATA_MODEL §3.1); clamping keeps a 0 from panicking.
    d.with_day(u32::from(day).clamp(1, d.num_days_in_month().into()))
}

/// The first date on or after `today` that falls on `day`, using the last day of a shorter month.
fn on_or_after(today: NaiveDate, day: u8) -> Option<NaiveDate> {
    let this_month = on_day(today, day)?;
    if this_month >= today {
        return Some(this_month);
    }
    on_day(today.with_day(1)?.checked_add_months(Months::new(1))?, day)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).expect("a real test date")
    }

    fn cycle(statement: u8, due: u8, today: NaiveDate) -> (NaiveDate, NaiveDate, NaiveDate) {
        let c = card_cycle(statement, due, today).expect("a date inside chrono's range");
        (c.start, c.end, c.due)
    }

    #[test]
    fn the_cycle_runs_from_the_day_after_the_last_closing_to_the_next() {
        // UI_FLOWS card detail: statement closes Nov 20, payment due Nov 5.
        assert_eq!(
            cycle(20, 5, d(2026, 10, 26)),
            (d(2026, 10, 21), d(2026, 11, 20), d(2026, 11, 5))
        );
    }

    #[test]
    fn the_closing_day_itself_is_still_in_the_cycle() {
        assert_eq!(
            cycle(20, 5, d(2026, 10, 20)),
            (d(2026, 9, 21), d(2026, 10, 20), d(2026, 11, 5))
        );
    }

    #[test]
    fn the_due_day_itself_is_the_next_due_date() {
        assert_eq!(
            cycle(20, 5, d(2026, 11, 5)),
            (d(2026, 10, 21), d(2026, 11, 20), d(2026, 11, 5))
        );
    }

    #[test]
    fn a_cycle_crosses_the_year_end() {
        assert_eq!(
            cycle(20, 5, d(2026, 12, 26)),
            (d(2026, 12, 21), d(2027, 1, 20), d(2027, 1, 5))
        );
    }

    #[test]
    fn a_31st_statement_closes_on_the_last_day_of_short_months() {
        assert_eq!(
            cycle(31, 15, d(2026, 2, 10)),
            (d(2026, 2, 1), d(2026, 2, 28), d(2026, 2, 15))
        );
        assert_eq!(
            cycle(31, 15, d(2028, 2, 10)),
            (d(2028, 2, 1), d(2028, 2, 29), d(2028, 2, 15))
        );
        assert_eq!(
            cycle(31, 15, d(2026, 3, 1)),
            (d(2026, 3, 1), d(2026, 3, 31), d(2026, 3, 15))
        );
    }

    #[test]
    fn a_30th_statement_closes_on_feb_28_then_the_30th() {
        let (start, end, _) = cycle(30, 15, d(2026, 2, 15));
        assert_eq!((start, end), (d(2026, 1, 31), d(2026, 2, 28)));
        let (start, end, _) = cycle(30, 15, d(2026, 3, 1));
        assert_eq!((start, end), (d(2026, 3, 1), d(2026, 3, 30)));
    }

    #[test]
    fn a_due_day_past_the_month_end_falls_on_its_last_day() {
        assert_eq!(cycle(10, 31, d(2026, 4, 15)).2, d(2026, 4, 30));
        assert_eq!(cycle(10, 30, d(2026, 2, 1)).2, d(2026, 2, 28));
        assert_eq!(cycle(10, 30, d(2028, 2, 1)).2, d(2028, 2, 29));
        assert_eq!(cycle(10, 29, d(2026, 2, 1)).2, d(2026, 2, 28));
        assert_eq!(cycle(10, 31, d(2026, 5, 1)).2, d(2026, 5, 31));
    }

    #[test]
    fn a_passed_due_day_moves_to_next_month_even_into_a_short_one() {
        assert_eq!(cycle(10, 31, d(2026, 1, 31)).2, d(2026, 1, 31));
        assert_eq!(cycle(10, 30, d(2026, 1, 31)).2, d(2026, 2, 28));
    }

    #[test]
    fn a_date_at_the_calendar_limits_has_no_cycle_instead_of_panicking() {
        assert_eq!(card_cycle(20, 5, NaiveDate::MAX), None);
        assert_eq!(card_cycle(20, 5, NaiveDate::MIN), None);
    }

    /// Statement 20, due 5 (UI_FLOWS card detail), owing `at_close` when it closed, `paid` since
    /// and `now` today.
    fn card(statement_day: u8, due_day: u8, at_close: i64, paid: i64, now: i64) -> CardState {
        CardState {
            account_id: 1,
            statement_day,
            due_day,
            owed_now: Money(now),
            owed_at_close: Money(at_close),
            paid_since_close: Money(paid),
        }
    }

    /// Added Nov 3, before the Nov 20 statement; active.
    fn statement(c: &CardState, today: NaiveDate) -> CardStatement {
        card_statement(c, d(2026, 11, 3), true, today).expect("a date inside chrono's range")
    }

    #[test]
    fn a_part_paid_statement_is_due_with_what_is_left() {
        // ₱640 owed at the Nov 20 close, ₱200 paid since, ₱260 spent since.
        let s = statement(&card(20, 5, 64_000, 20_000, 70_000), d(2026, 11, 30));
        assert_eq!(
            s,
            CardStatement {
                closed_on: d(2026, 11, 20),
                due_on: d(2026, 12, 5),
                amount: Money(64_000),
                left: Money(44_000),
                known: true,
                overdue: false,
                owing: true,
                due_date: d(2026, 12, 5),
            }
        );
    }

    #[test]
    fn a_paid_statement_moves_the_due_date_to_the_next_one() {
        // Spending after the close belongs to the Dec 20 statement, due Jan 5.
        let s = statement(&card(20, 5, 64_000, 64_000, 26_000), d(2026, 11, 30));
        assert_eq!((s.left, s.owing, s.overdue), (Money::ZERO, false, false));
        assert_eq!(s.due_date, d(2027, 1, 5));
    }

    #[test]
    fn an_unpaid_statement_past_its_due_date_is_overdue_until_the_next_close() {
        let c = card(20, 5, 64_000, 0, 64_000);
        let on_the_day = statement(&c, d(2026, 12, 5));
        assert_eq!((on_the_day.owing, on_the_day.overdue), (true, false));
        let late = statement(&c, d(2026, 12, 6));
        assert_eq!((late.owing, late.overdue), (true, true));
        assert_eq!(late.due_date, d(2026, 12, 5));
        // Dec 20 closes the next statement, which carries what's left over.
        let next = statement(&card(20, 5, 64_000, 0, 64_000), d(2026, 12, 20));
        assert_eq!(
            (next.closed_on, next.due_on),
            (d(2026, 12, 20), d(2027, 1, 5))
        );
        assert!(next.owing && !next.overdue);
    }

    #[test]
    fn an_archived_card_is_never_overdue() {
        let c = card(20, 5, 64_000, 0, 64_000);
        let s = card_statement(&c, d(2026, 11, 3), false, d(2026, 12, 6)).unwrap();
        assert_eq!((s.left, s.owing, s.overdue), (Money(64_000), false, false));
        assert_eq!(s.due_date, d(2027, 1, 5));
        // Before its due date it's still the card's next bill.
        let s = card_statement(&c, d(2026, 11, 3), false, d(2026, 12, 1)).unwrap();
        assert_eq!((s.owing, s.due_date), (true, d(2026, 12, 5)));
    }

    #[test]
    fn on_the_closing_day_the_latest_statement_is_the_one_closing_today() {
        let s = statement(&card(20, 5, 64_000, 0, 64_000), d(2026, 11, 20));
        assert_eq!((s.closed_on, s.due_on), (d(2026, 11, 20), d(2026, 12, 5)));
        assert_eq!((s.owing, s.due_date), (true, d(2026, 12, 5)));
    }

    #[test]
    fn a_due_day_on_the_closing_day_is_never_due_today_or_overdue() {
        let c = card(20, 20, 64_000, 0, 64_000);
        let s = statement(&c, d(2026, 12, 19));
        assert_eq!((s.due_on, s.due_date), (d(2026, 12, 20), d(2026, 12, 20)));
        // On Dec 20 the next statement takes over, holding what's left of this one.
        let s = statement(&c, d(2026, 12, 20));
        assert_eq!((s.closed_on, s.due_on), (d(2026, 12, 20), d(2027, 1, 20)));
        assert!(!s.overdue);
        // 31 and 31: Feb 28 is both.
        let c = card(31, 31, 64_000, 0, 64_000);
        let s = statement(&c, d(2027, 2, 27));
        assert_eq!((s.closed_on, s.due_on), (d(2027, 1, 31), d(2027, 2, 28)));
        let s = statement(&c, d(2027, 2, 28));
        assert_eq!((s.closed_on, s.due_on), (d(2027, 2, 28), d(2027, 3, 31)));
        assert!(!s.overdue);
    }

    #[test]
    fn a_card_in_credit_at_the_close_has_nothing_to_pay() {
        let s = statement(&card(20, 5, 0, 0, -5_000), d(2026, 11, 30));
        assert_eq!(
            (s.amount, s.left, s.owing),
            (Money::ZERO, Money::ZERO, false)
        );
        assert_eq!(s.due_date, d(2027, 1, 5));
    }

    #[test]
    fn a_statement_that_closed_before_the_card_was_added_is_unknown() {
        let c = card(20, 5, 64_000, 0, 64_000);
        let added = |day| card_statement(&c, d(2026, 11, day), true, d(2026, 12, 6)).unwrap();
        let s = added(21);
        assert_eq!((s.known, s.owing, s.overdue), (false, false, false));
        assert_eq!((s.left, s.due_date), (Money(64_000), d(2027, 1, 5)));
        let s = added(20);
        assert_eq!(
            (s.known, s.overdue),
            (true, true),
            "added on the closing day"
        );
    }
}
