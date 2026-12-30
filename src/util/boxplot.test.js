import test from "node:test";
import assert from "node:assert/strict";

import {
  buildBoxplotLayout,
  comparePeriod,
  exceedsMaxPeriodDays,
  formatPeriodRange,
  getPresetComparison,
  getThisMonthComparison,
  shiftCalendarDate,
  validPeriod,
} from "./boxplot.js";

test("this-month preset uses matching elapsed days", () => {
  const comparison = getThisMonthComparison(new Date(2026, 11, 30, 12));
  assert.deepEqual(comparison, {
    a: { start_date: "2026-12-01", end_date: "2026-12-31" },
    b: { start_date: "2026-11-01", end_date: "2026-12-01" },
  });
});

test("this-month preset caps both ranges when the previous month is shorter", () => {
  const comparison = getThisMonthComparison(new Date(2026, 2, 31, 12));
  assert.deepEqual(comparison, {
    a: { start_date: "2026-03-01", end_date: "2026-03-29" },
    b: { start_date: "2026-02-01", end_date: "2026-03-01" },
  });
});

test("period formatting treats the end date as exclusive", () => {
  const label = formatPeriodRange({
    start_date: "2026-12-01",
    end_date: "2026-12-31",
  });
  assert.match(label, /30-12-2026/);
  assert.doesNotMatch(label, /31-12-2026/);
});

test("period validation rejects missing and reversed ranges", () => {
  assert.equal(
    validPeriod({ start_date: "2026-12-01", end_date: "2026-12-31" }),
    true,
  );
  assert.equal(
    validPeriod({ start_date: "2026-12-31", end_date: "2026-12-01" }),
    false,
  );
  assert.equal(validPeriod({ start_date: "", end_date: "2026-12-01" }), false);
});

test("calendar shifting clamps to the target month length", () => {
  assert.equal(
    shiftCalendarDate("2026-03-31", { months: 1 }),
    "2026-02-28",
  );
  assert.equal(
    shiftCalendarDate("2024-02-29", { years: 1 }),
    "2023-02-28",
  );
  assert.equal(
    shiftCalendarDate("2026-01-15", { months: 2 }),
    "2025-11-15",
  );
});

test("comparePeriod without offset returns the equally long previous period", () => {
  assert.deepEqual(
    comparePeriod({ start_date: "2026-12-01", end_date: "2026-12-31" }),
    { start_date: "2026-11-01", end_date: "2026-12-01" },
  );
});

test("comparePeriod with month offset keeps the same window without overlap", () => {
  assert.deepEqual(
    comparePeriod(
      { start_date: "2026-12-01", end_date: "2027-01-01" },
      { months: 1 },
    ),
    { start_date: "2026-11-01", end_date: "2026-12-01" },
  );
});

test("comparePeriod caps the shifted window at the start of period A", () => {
  assert.deepEqual(
    comparePeriod(
      { start_date: "2026-12-01", end_date: "2026-12-31" },
      { weeks: 1 },
    ),
    { start_date: "2026-11-24", end_date: "2026-12-01" },
  );
});

test("comparePeriod handles a clamped start in a short month", () => {
  assert.deepEqual(
    comparePeriod(
      { start_date: "2026-03-31", end_date: "2026-04-30" },
      { months: 1 },
    ),
    { start_date: "2026-02-28", end_date: "2026-03-30" },
  );
});

test("comparePeriod with year offset compares the same window last year", () => {
  assert.deepEqual(
    comparePeriod(
      { start_date: "2026-12-01", end_date: "2026-12-31" },
      { years: 1 },
    ),
    { start_date: "2025-12-01", end_date: "2025-12-31" },
  );
});

test("last-7-days preset compares two adjacent weeks", () => {
  const comparison = getPresetComparison(
    "last_7_days",
    new Date(2026, 11, 30, 12),
  );
  assert.deepEqual(comparison, {
    a: { start_date: "2026-12-24", end_date: "2026-12-31" },
    b: { start_date: "2026-12-17", end_date: "2026-12-24" },
  });
});

test("previous-month preset compares two full calendar months", () => {
  const comparison = getPresetComparison(
    "previous_month",
    new Date(2026, 11, 30, 12),
  );
  assert.deepEqual(comparison, {
    a: { start_date: "2026-11-01", end_date: "2026-12-01" },
    b: { start_date: "2026-10-01", end_date: "2026-11-01" },
  });
});

test("this-month-last-year preset compares the same elapsed days", () => {
  const comparison = getPresetComparison(
    "this_month_last_year",
    new Date(2026, 11, 30, 12),
  );
  assert.deepEqual(comparison, {
    a: { start_date: "2026-12-01", end_date: "2026-12-31" },
    b: { start_date: "2025-12-01", end_date: "2025-12-31" },
  });
});

test("periods over 92 days are rejected, exactly 92 days is allowed", () => {
  assert.equal(
    exceedsMaxPeriodDays({ start_date: "2026-01-01", end_date: "2026-04-03" }),
    false,
  );
  assert.equal(
    exceedsMaxPeriodDays({ start_date: "2026-01-01", end_date: "2026-04-04" }),
    true,
  );
  assert.equal(
    exceedsMaxPeriodDays({ start_date: "", end_date: "2026-04-04" }),
    false,
  );
});

function stats(upperWhisker) {
  return {
    n: 10,
    min: 10,
    q1: 20,
    median: 25,
    q3: 30,
    max: 1000,
    lower_whisker: 15,
    upper_whisker: upperWhisker,
    p90: 35,
    outlier_count: 2,
  };
}

test("layout renders two period boxes and ignores extreme outliers for y-max", () => {
  const layout = buildBoxplotLayout([
    {
      id: "A",
      hours: [{ hour: 7, selected: 12, measured: 11, box: stats(35) }],
    },
    {
      id: "B",
      hours: [{ hour: 7, selected: 14, measured: 12, box: stats(41) }],
    },
  ]);
  assert.equal(layout.hasData, true);
  assert.equal(layout.boxes.length, 2);
  assert.equal(layout.hours.length, 24);
  assert.equal(layout.yTicks.length, 6);
  assert.equal(layout.legends.length, 2);
  assert.equal(layout.yMax, 60);
  assert.notEqual(layout.boxes[0].x, layout.boxes[1].x);
  assert.ok(layout.boxes[0].rectHeight >= 1);
  assert.match(layout.boxes[0].title, /mediaan 25.0 s/);
});

test("layout handles an empty response", () => {
  const layout = buildBoxplotLayout([{ id: "A", hours: [] }]);
  assert.equal(layout.hasData, false);
  assert.equal(layout.boxes.length, 0);
});
