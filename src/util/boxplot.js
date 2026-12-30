export const DAY_MS = 24 * 60 * 60 * 1000;

export const PERIOD_COLORS = {
  A: "#2c7fb8",
  B: "#d94801",
};

export function toInputDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return toInputDate(date);
}

/**
 * Compare the current month-to-date with the same number of elapsed days in
 * the previous month. If the previous month is shorter, both ranges are
 * capped to its length so they never overlap and always have equal duration.
 * End dates are exclusive, matching the API.
 */
export function getThisMonthComparison(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentStart = Date.UTC(year, month, 1);
  const previousStart = Date.UTC(year, month - 1, 1);
  const today = Date.UTC(year, month, now.getDate());
  const daysInPreviousMonth = Math.round(
    (currentStart - previousStart) / DAY_MS,
  );
  const elapsedDays = Math.round((today - currentStart) / DAY_MS) + 1;
  const matchedDays = Math.min(elapsedDays, daysInPreviousMonth);

  return {
    a: {
      start_date: toInputDate(new Date(currentStart)),
      end_date: toInputDate(new Date(currentStart + matchedDays * DAY_MS)),
    },
    b: {
      start_date: toInputDate(new Date(previousStart)),
      end_date: toInputDate(new Date(previousStart + matchedDays * DAY_MS)),
    },
  };
}

export function daysInMonthUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Shift a date back by whole calendar months/years (clamped to the target
 * month's length, so 31 March minus one month becomes 28/29 February) plus
 * optional whole weeks/days.
 */
export function shiftCalendarDate(
  dateString,
  { years = 0, months = 0, weeks = 0, days = 0 } = {},
) {
  const date = new Date(`${dateString}T00:00:00Z`);
  let year = date.getUTCFullYear() - years;
  let month = date.getUTCMonth() - months;
  year += Math.floor(month / 12);
  month = ((month % 12) + 12) % 12;
  const day = Math.min(date.getUTCDate(), daysInMonthUTC(year, month));
  const shifted = Date.UTC(year, month, day) - (weeks * 7 + days) * DAY_MS;
  return toInputDate(new Date(shifted));
}

export function daysInPeriod(period) {
  return Math.round(
    (Date.parse(`${period.end_date}T00:00:00Z`) -
      Date.parse(`${period.start_date}T00:00:00Z`)) /
      DAY_MS,
  );
}

/**
 * Period B for a custom comparison. Without an offset B is the equally long
 * period directly before A. With an offset B is the same calendar window
 * shifted back, capped so the periods never overlap and B never exceeds A's
 * length.
 */
export function comparePeriod(periodA, offset = null) {
  const durationA = daysInPeriod(periodA);
  if (!offset) {
    return {
      start_date: addDays(periodA.start_date, -durationA),
      end_date: periodA.start_date,
    };
  }
  const start = shiftCalendarDate(periodA.start_date, offset);
  const gap = daysInPeriod({
    start_date: start,
    end_date: periodA.start_date,
  });
  let end = shiftCalendarDate(periodA.end_date, offset);
  if (end > periodA.start_date) end = periodA.start_date;
  if (end <= start) {
    end = addDays(start, Math.max(1, Math.min(durationA, gap)));
  }
  return { start_date: start, end_date: end };
}

export const COMPARISON_PRESETS = [
  { id: "this_month", label: "Deze maand vs vorige maand" },
  { id: "last_7_days", label: "Afgelopen 7 dagen vs vorige 7 dagen" },
  { id: "last_30_days", label: "Afgelopen 30 dagen vs vorige 30 dagen" },
  { id: "previous_month", label: "Vorige maand vs maand ervoor" },
  { id: "this_month_last_year", label: "Deze maand vs vorig jaar" },
];

function monthStartUTC(now, monthOffset) {
  return Date.UTC(now.getFullYear(), now.getMonth() + monthOffset, 1);
}

/** One-click comparisons; end dates are exclusive, matching the API. */
export function getPresetComparison(presetId, now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  switch (presetId) {
    case "last_7_days":
    case "last_30_days": {
      const length = presetId === "last_7_days" ? 7 : 30;
      const a = {
        start_date: toInputDate(new Date(today - (length - 1) * DAY_MS)),
        end_date: toInputDate(new Date(today + DAY_MS)),
      };
      return { a, b: comparePeriod(a) };
    }
    case "previous_month":
      return {
        a: {
          start_date: toInputDate(new Date(monthStartUTC(now, -1))),
          end_date: toInputDate(new Date(monthStartUTC(now, 0))),
        },
        b: {
          start_date: toInputDate(new Date(monthStartUTC(now, -2))),
          end_date: toInputDate(new Date(monthStartUTC(now, -1))),
        },
      };
    case "this_month_last_year": {
      const a = getThisMonthComparison(now).a;
      return { a, b: comparePeriod(a, { years: 1 }) };
    }
    case "this_month":
    default:
      return getThisMonthComparison(now);
  }
}

export function formatPeriodRange(period) {
  const formatter = new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  const start = new Date(`${period.start_date}T00:00:00Z`);
  const inclusiveEnd = new Date(`${addDays(period.end_date, -1)}T00:00:00Z`);
  return `${formatter.format(start)} – ${formatter.format(inclusiveEnd)}`;
}

export function validPeriod(period) {
  if (!period?.start_date || !period?.end_date) return false;
  const start = Date.parse(`${period.start_date}T00:00:00Z`);
  const end = Date.parse(`${period.end_date}T00:00:00Z`);
  return Number.isFinite(start) && Number.isFinite(end) && end > start;
}

/** Maximum period length accepted by the API, in days. */
export const MAX_PERIOD_DAYS = 92;

export function exceedsMaxPeriodDays(period) {
  return validPeriod(period) && daysInPeriod(period) > MAX_PERIOD_DAYS;
}

/**
 * Convert API statistics into SVG coordinates. Outliers are deliberately not
 * used for the y-axis: the chart shows the box and 1.5×IQR whiskers, while the
 * summary table reports the outlier count.
 */
export function buildBoxplotLayout(periods) {
  const width = 1000;
  const height = 420;
  const margin = { top: 58, right: 24, bottom: 68, left: 66 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const groupWidth = plotWidth / 24;
  const colors = PERIOD_COLORS;

  const rawBoxes = [];
  periods.forEach((period, periodIndex) => {
    (period.hours ?? []).forEach((hour) => {
      if (!hour.box) return;
      rawBoxes.push({
        periodId: period.id,
        periodIndex,
        hour: hour.hour,
        selected: hour.selected,
        measured: hour.measured,
        stats: hour.box,
      });
    });
  });

  const largestWhisker = rawBoxes.reduce(
    (maximum, box) => Math.max(maximum, box.stats.upper_whisker, box.stats.q3),
    0,
  );
  const yMax = Math.max(60, Math.ceil((largestWhisker * 1.15) / 10) * 10);
  const y = (value) => margin.top + plotHeight - (value / yMax) * plotHeight;
  const periodCount = Math.max(1, periods.length);
  const boxWidth = periodCount > 1 ? 12 : 20;

  const boxes = rawBoxes.map((box) => {
    const center = margin.left + (box.hour + 0.5) * groupWidth;
    const offset = periodCount > 1 ? (box.periodIndex === 0 ? -8 : 8) : 0;
    const x = center + offset;
    const q1Y = y(box.stats.q1);
    const q3Y = y(box.stats.q3);
    const color = colors[box.periodId] ?? "#636363";
    const title = [
      `Periode ${box.periodId} · ${String(box.hour).padStart(2, "0")}:00`,
      `n=${box.stats.n}`,
      `mediaan ${box.stats.median.toFixed(1)} s`,
      `IQR ${box.stats.q1.toFixed(1)}–${box.stats.q3.toFixed(1)} s`,
      `whiskers ${box.stats.lower_whisker.toFixed(1)}–${box.stats.upper_whisker.toFixed(1)} s`,
    ].join(" · ");

    return {
      ...box,
      x,
      color,
      width: boxWidth,
      capWidth: boxWidth * 0.65,
      lowerY: y(box.stats.lower_whisker),
      upperY: y(box.stats.upper_whisker),
      rectY: q3Y,
      rectHeight: Math.max(1, q1Y - q3Y),
      medianY: y(box.stats.median),
      title,
    };
  });

  const yTicks = Array.from({ length: 6 }, (_, index) => {
    const value = (yMax * index) / 5;
    return { value, y: y(value), label: Math.round(value).toString() };
  });
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    x: margin.left + (hour + 0.5) * groupWidth,
    label: `${String(hour).padStart(2, "0")}:00`,
  }));
  const legends = periods.map((period) => ({
    id: period.id,
    label: `Periode ${period.id}`,
    color: colors[period.id] ?? "#636363",
  }));

  return {
    width,
    height,
    margin,
    plotWidth,
    plotHeight,
    yMax,
    yTicks,
    hours,
    boxes,
    legends,
    hasData: boxes.length > 0,
  };
}
