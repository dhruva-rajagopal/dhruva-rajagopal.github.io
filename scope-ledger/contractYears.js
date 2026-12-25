// Contract term → Year 1..N date ranges, and contract quarters.
// Pure functions, no DOM access.
//
// Dates are plain ISO strings (YYYY-MM-DD). All arithmetic happens in UTC, so
// results never depend on the computer's time zone. Two ISO dates compare
// correctly as strings, which the code relies on.
//
// Year n runs from (start + (n−1) years) to the day before (start + n years).
// Adding years or months keeps the day of the month, except when that day does
// not exist in the target month: then it rolls back to the month's last day
// (a 29 Feb start becomes 28 Feb in a non-leap year).

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** Number of days in a month. `month` is 1–12. */
export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value) {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return year >= 1000 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

function parts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

function format(y, m, d) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function requireDate(value, label) {
  if (!isIsoDate(value)) throw new RangeError(`${label} must be a real date written as YYYY-MM-DD.`);
}

function requireTerm(start, termYears) {
  requireDate(start, 'Contract start');
  if (!Number.isInteger(termYears) || termYears < 1 || termYears > 5) {
    throw new RangeError('Contract term must be a whole number of years from 1 to 5.');
  }
}

/** Add whole months, rolling back to the last day of the month when needed. */
export function addMonths(iso, months) {
  requireDate(iso, 'Date');
  const { y, m, d } = parts(iso);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return format(year, month, Math.min(d, daysInMonth(year, month)));
}

export function addYears(iso, years) {
  return addMonths(iso, 12 * years);
}

export function addDays(iso, days) {
  requireDate(iso, 'Date');
  const { y, m, d } = parts(iso);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return format(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Number of days from `start` to `end`, counting both days. */
export function daysInclusive(start, end) {
  requireDate(start, 'Start date');
  requireDate(end, 'End date');
  const a = parts(start);
  const b = parts(end);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / DAY_MS) + 1;
}

/**
 * The date range of every contract year.
 * @returns {{ year: number, start: string, end: string }[]}
 */
export function yearRanges(start, termYears) {
  requireTerm(start, termYears);
  return Array.from({ length: termYears }, (_, i) => ({
    year: i + 1,
    start: addYears(start, i),
    end: addDays(addYears(start, i + 1), -1),
  }));
}

/** First and last day of the whole contract term. */
export function termRange(start, termYears) {
  const years = yearRanges(start, termYears);
  return { start: years[0].start, end: years[years.length - 1].end };
}

/** Which contract year a date falls in (1..N), or null outside the term. */
export function yearOf(date, start, termYears) {
  requireDate(date, 'Date');
  for (const range of yearRanges(start, termYears)) {
    if (date >= range.start && date <= range.end) return range.year;
  }
  return null;
}

/** True when the date is a real date inside the contract term. */
export function isInTerm(date, start, termYears) {
  return isIsoDate(date) && yearOf(date, start, termYears) !== null;
}

/**
 * The four quarters of one contract year. Quarter q starts (q−1)×3 months
 * after the year starts and ends the day before the next quarter starts.
 */
export function quarterRanges(start, year) {
  requireDate(start, 'Contract start');
  if (!Number.isInteger(year) || year < 1) throw new RangeError('Contract year must be a whole number of 1 or more.');
  return [1, 2, 3, 4].map((quarter) => {
    const offset = 12 * (year - 1) + 3 * (quarter - 1);
    return {
      year,
      quarter,
      label: `Y${year} Q${quarter}`,
      start: addMonths(start, offset),
      end: addDays(addMonths(start, offset + 3), -1),
    };
  });
}

/**
 * The contract quarter a date falls in: { year, quarter, label, start, end }.
 * Returns null before the contract start. When `termYears` is given, also
 * returns null after the term ends.
 */
export function quarterOf(date, start, termYears) {
  requireDate(date, 'Date');
  requireDate(start, 'Contract start');
  if (termYears !== undefined) requireTerm(start, termYears);
  if (date < start) return null;

  let year = 1;
  while (date > addDays(addYears(start, year), -1)) year += 1;
  if (termYears !== undefined && year > termYears) return null;

  return quarterRanges(start, year).find((q) => date <= q.end);
}

// ---------------------------------------------------------------------------
// CIP allowance periods

const MONTH_WORDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PERIOD_MONTHS = Object.freeze({ month: 1, quarter: 3, halfYear: 6, year: 12 });

/** "15 January 2026". */
export function dayWords(iso) {
  const { y, m, d } = parts(iso);
  return `${d} ${MONTH_WORDS[m - 1]} ${y}`;
}

/** "15 January to 14 February 2026", or with both years when they differ. */
export function rangeWords(start, end) {
  const a = parts(start);
  const b = parts(end);
  if (a.y !== b.y) return `${dayWords(start)} to ${dayWords(end)}`;
  return `${a.d} ${MONTH_WORDS[a.m - 1]} to ${dayWords(end)}`;
}

/**
 * The CIP allowance periods of the whole contract, in order. They count from
 * the contract start, like the contract years they sit inside: 12, 4, 2 or 1
 * in each year, so every period lies in one contract year and together they
 * cover the term exactly once. Each has a name: "December 2026" when it is a
 * whole calendar month, "Year 1" for a year, otherwise "Year 1, quarter 4",
 * "Year 1, second half" or its dates.
 * @param {'month'|'quarter'|'halfYear'|'year'} per
 * @returns {{ index: number, year: number, number: number, start: string, end: string, name: string, firstOfYear: boolean, lastOfYear: boolean }[]}
 */
export function allowancePeriods(start, termYears, per) {
  requireTerm(start, termYears);
  const months = PERIOD_MONTHS[per];
  if (!months) throw new RangeError('CIP hours must come round each month, quarter, half-year or year.');
  const perYear = 12 / months;
  const out = [];
  for (let year = 1; year <= termYears; year += 1) {
    for (let k = 0; k < perYear; k += 1) {
      const offset = 12 * (year - 1) + k * months;
      const from = addMonths(start, offset);
      const to = addDays(addMonths(start, offset + months), -1);
      out.push({
        index: out.length,
        year,
        number: k + 1,
        start: from,
        end: to,
        name: periodName(per, year, k + 1, from, to),
        firstOfYear: k === 0,
        lastOfYear: k === perYear - 1,
      });
    }
  }
  return out;
}

function periodName(per, year, number, from, to) {
  if (per === 'year') return `Year ${year}`;
  if (per === 'quarter') return `Year ${year}, quarter ${number}`;
  if (per === 'halfYear') return `Year ${year}, ${number === 1 ? 'first' : 'second'} half`;
  const a = parts(from);
  const b = parts(to);
  if (a.d === 1 && a.y === b.y && a.m === b.m && b.d === daysInMonth(b.y, b.m)) return `${MONTH_WORDS[a.m - 1]} ${a.y}`;
  return rangeWords(from, to);
}

/** The allowance period a date falls in, or null outside the term. */
export function allowancePeriodOf(date, start, termYears, per) {
  requireDate(date, 'Date');
  return allowancePeriods(start, termYears, per).find((p) => date >= p.start && date <= p.end) ?? null;
}
