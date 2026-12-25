// Effort totals and consolidation. Pure functions, no DOM access.
// The page does the arithmetic, never the AI.
//
// What counts:
// - Only approved activities count. Submitted and sent-back hours are shown
//   separately as "waiting for review"; not-extra hours separately again.
//   Drafts and removed lines are left out.
// - Hours belong to the month, quarter and contract year of the effort-line
//   date, not the trigger date.
// - The tags are never lumped together:
//     absorbed          = Out of contract hours + CIP hours over the allowance of their period (the headline)
//     CIP used          = CIP hours up to the allowance, per allowance period
//     passed to billing = Resource unit hours (never part of absorbed)
// - The CIP allowance is so many hours a month, a quarter, a half-year or a
//   year (settings.allowance.per). Periods count from the contract start and
//   are worked out from the first one on. With a carry-over, unused hours move
//   on to the next period: until the contract year ends (contractYear) or
//   until the contract ends (contract). Available = hours + carried in;
//   carried on = available − used, never below 0. Hours above the allowance
//   are never taken from a later period.
// - CIP fills each period's allowance in date order, ties broken by line id.
//   The line that crosses the limit is split, so every breakdown adds up.
// - Nothing is stored: totals are worked out again from all approved work,
//   so work approved late with an earlier date is counted where it belongs.
//
// Everything is built from "portions": one per live effort line, or two when
// a CIP line crosses the allowance. Every total and breakdown sums the same
// portions, which is why they always agree.
//
// The functions assume a workspace that passes validateWorkspace(). A line
// dated outside the contract term (which validation refuses) is left out.

import { yearOf, quarterOf, yearRanges, allowancePeriods } from './contractYears.js';
import { lineHours, isLive, allowanceOf } from './model.js';
import { NOT_GIVEN } from './content.js';

/** An empty reason or category is its own group, "Not given", so breakdowns still add up. */
const given = (value) => (typeof value === 'string' && value.trim() !== '' ? value : NOT_GIVEN);

/** The separate figures hours can fall into. */
export const BUCKETS = Object.freeze({
  absorbed: 'absorbed', // Out of contract + CIP over the allowance
  cipUsed: 'cipUsed', // CIP within the allowance
  billing: 'billing', // Resource unit
  waiting: 'waiting', // submitted or sent back
  notExtra: 'notExtra', // reviewer decided In scope
});

/** Bucket names that make up all approved hours. */
const APPROVED_BUCKETS = [BUCKETS.absorbed, BUCKETS.cipUsed, BUCKETS.billing];

/** What a breakdown can group by, and how to read that value from a portion. */
const DIMENSIONS = Object.freeze({
  tag: (p) => p.tag ?? 'No decision yet',
  type: (p) => p.type,
  team: (p) => p.team,
  reason: (p) => given(p.reason),
  category: (p) => given(p.category),
  phase: (p) => p.phase,
  activity: (p) => p.activityId,
  bucket: (p) => p.bucket,
});

/** How each period is named in the results. */
const PERIODS = Object.freeze({
  month: (p) => p.month, // "2026-03"
  quarter: (p) => p.quarter, // "Y1 Q1"
  year: (p) => `Year ${p.year}`, // "Year 1"
  term: () => 'Whole term',
});

const sum = (portions) => portions.reduce((total, p) => total + p.hours, 0);

/**
 * Every counted piece of effort: one portion per live line on a non-draft
 * activity, split in two when a CIP line crosses the allowance of its period.
 */
export function effortPortions(workspace) {
  return countEffort(workspace).portions;
}

/** Line order for filling the allowance: by date, ties broken by line id. */
const byDateThenLine = (a, b) => (a.date === b.date ? (a.lineId < b.lineId ? -1 : a.lineId > b.lineId ? 1 : 0) : a.date < b.date ? -1 : 1);

/**
 * The portions, and the CIP allowance period by period:
 * { portions, periods: [{ index, year, number, name, start, end, firstOfYear,
 *   lastOfYear, included, carriedIn, available, used, above, carriedOn }] }.
 */
function countEffort(workspace) {
  const { contractStart, termYears } = workspace.settings;
  const allowance = allowanceOf(workspace.settings);
  const activities = new Map(workspace.activities.map((a) => [a.id, a]));
  const portions = [];
  const cipLines = [];

  for (const line of workspace.effortLines) {
    if (!isLive(line)) continue;
    const activity = activities.get(line.activityId);
    if (!activity || activity.status === 'draft') continue;
    const year = yearOf(line.date, contractStart, termYears);
    if (year === null) continue;

    const portion = {
      lineId: line.id,
      activityId: activity.id,
      number: activity.number,
      date: line.date,
      month: line.date.slice(0, 7),
      quarter: quarterOf(line.date, contractStart, termYears).label,
      year,
      team: line.team,
      phase: line.phase,
      type: activity.type,
      reason: activity.reasonCode,
      category: activity.serviceCategory,
      status: activity.status,
      tag: activity.decision?.tag ?? null,
      clause: activity.decision?.clause ?? null,
      hours: lineHours(line),
    };

    if (activity.status === 'submitted' || activity.status === 'sentBack') {
      // A sent-back activity carries the reviewer's question, not a decision.
      portions.push({ ...portion, tag: null, clause: null, bucket: BUCKETS.waiting });
    } else if (activity.status === 'notExtra') {
      portions.push({ ...portion, bucket: BUCKETS.notExtra });
    } else if (activity.status === 'approved') {
      if (portion.tag === 'Out of contract') portions.push({ ...portion, bucket: BUCKETS.absorbed, part: 'outOfContract' });
      else if (portion.tag === 'Resource unit') portions.push({ ...portion, bucket: BUCKETS.billing });
      else if (portion.tag === 'CIP') cipLines.push(portion);
      // Approved as In scope or Unclear is refused by validation, so it is not counted.
    }
  }

  // CIP: periods from the first one on; in each, lines in date order fill
  // what is available (the period's hours and what was carried in).
  const periods = allowancePeriods(contractStart, termYears, allowance.per).map((p) => ({
    ...p,
    included: allowance.hours,
    carriedIn: 0,
    available: allowance.hours,
    used: 0,
    above: 0,
    carriedOn: 0,
  }));
  cipLines.sort(byDateThenLine);
  let next = 0; // the first CIP line not yet placed
  let carried = 0;
  for (const period of periods) {
    if (allowance.carryOver === 'none' || (allowance.carryOver === 'contractYear' && period.firstOfYear)) carried = 0;
    period.carriedIn = carried;
    period.available = allowance.hours + carried;
    while (next < cipLines.length && cipLines[next].date <= period.end) {
      const portion = { ...cipLines[next], period: period.index, periodName: period.name };
      next += 1;
      const within = Math.min(portion.hours, Math.max(0, period.available - period.used));
      const over = portion.hours - within;
      period.used += within;
      period.above += over;
      if (within > 0) portions.push({ ...portion, hours: within, bucket: BUCKETS.cipUsed });
      if (over > 0) portions.push({ ...portion, hours: over, bucket: BUCKETS.absorbed, part: 'cipOverAllowance' });
    }
    period.carriedOn = Math.max(0, period.available - period.used);
    carried = period.carriedOn;
  }

  return { portions, periods, allowance };
}

/**
 * The CIP allowance period by period, for the whole contract: included,
 * carried in, available, used (inside the allowance), above, carried on.
 * With `asOf`, periods that have not started are left out, and a period that
 * has not ended says so: what it would carry on is only "left so far".
 * @param {{ asOf?: string }} [options]
 */
export function cipPeriods(workspace, { asOf } = {}) {
  return periodsAsOf(countEffort(workspace), asOf);
}

function selectBuckets(bucket) {
  if (bucket === 'approved') return APPROVED_BUCKETS;
  if (bucket === 'all') return Object.values(BUCKETS);
  const list = Array.isArray(bucket) ? bucket : [bucket];
  for (const b of list) {
    if (!Object.values(BUCKETS).includes(b)) throw new RangeError(`Unknown total "${b}".`);
  }
  return list;
}

/** The headline figures for a set of portions. */
function figures(portions) {
  const inBucket = (b) => portions.filter((p) => p.bucket === b);
  const absorbed = inBucket(BUCKETS.absorbed);
  return {
    // Approved hours of every tag together. Only for one activity at a time:
    // across activities the tags are never lumped together.
    approvedHours: sum(portions.filter((p) => APPROVED_BUCKETS.includes(p.bucket))),
    // Every hour in the selection, whatever its bucket. Also for one activity at a time.
    allHours: sum(portions),
    absorbed: sum(absorbed),
    outOfContract: sum(absorbed.filter((p) => p.part === 'outOfContract')),
    cipOverAllowance: sum(absorbed.filter((p) => p.part === 'cipOverAllowance')),
    cipUsed: sum(inBucket(BUCKETS.cipUsed)),
    passedToBilling: sum(inBucket(BUCKETS.billing)),
    waitingForReview: sum(inBucket(BUCKETS.waiting)),
    notExtra: sum(inBucket(BUCKETS.notExtra)),
  };
}

/**
 * Whole-term figures, the CIP allowance period by period, and each contract
 * year's CIP: { year, start, end, allowance, used, remaining, overAllowance }.
 * With a yearly allowance, `allowance` is what was available that year (its
 * hours and any carried in) and `remaining` what is left. With shorter periods
 * a year has no single allowance (null); it has a remaining only with a
 * carry-over, and that is what is left in its last period, never a sum.
 */
export function computeTotals(workspace) {
  const { portions, periods, allowance } = countEffort(workspace);
  const { contractStart, termYears } = workspace.settings;
  const cipByYear = yearRanges(contractStart, termYears).map(({ year, start, end }) => {
    const ofYear = portions.filter((p) => p.year === year);
    const used = sum(ofYear.filter((p) => p.bucket === BUCKETS.cipUsed));
    const last = periods.filter((p) => p.year === year).at(-1);
    const yearly = allowance.per === 'year';
    return {
      year,
      start,
      end,
      allowance: yearly ? last.available : null,
      used,
      remaining: yearly || allowance.carryOver !== 'none' ? last.carriedOn : null,
      overAllowance: sum(ofYear.filter((p) => p.part === 'cipOverAllowance')),
    };
  });
  return { ...figures(portions), cipByYear, cipPeriods: periods };
}

/**
 * The headline figures for each month, quarter, contract year or the whole term.
 * @param {'month'|'quarter'|'year'|'term'} period
 * @returns {Record<string, ReturnType<typeof figures>>}
 */
export function totalsByPeriod(workspace, period) {
  const periodKey = PERIODS[period];
  if (!periodKey) throw new RangeError(`Unknown period "${period}". Use month, quarter, year or term.`);
  const groups = groupBy(effortPortions(workspace), periodKey);
  return Object.fromEntries(Object.entries(groups).map(([key, list]) => [key, figures(list)]));
}

/**
 * Hours grouped by period and then by one dimension.
 * @param {object} options
 * @param {'month'|'quarter'|'year'|'term'} options.period
 * @param {'tag'|'type'|'team'|'reason'|'category'|'phase'|'activity'|'bucket'} options.by
 * @param {string|string[]} [options.bucket] one bucket, a list, 'approved' (default) or 'all'
 * @returns {Record<string, Record<string, number>>}
 */
export function breakdown(workspace, { period = 'term', by, bucket = 'approved' } = {}) {
  const periodKey = PERIODS[period];
  const dimension = DIMENSIONS[by];
  if (!periodKey) throw new RangeError(`Unknown period "${period}". Use month, quarter, year or term.`);
  if (!dimension) throw new RangeError(`Unknown breakdown "${by}". Use ${Object.keys(DIMENSIONS).join(', ')}.`);
  const buckets = selectBuckets(bucket);
  const portions = effortPortions(workspace).filter((p) => buckets.includes(p.bucket));
  const byPeriod = groupBy(portions, periodKey);
  return Object.fromEntries(
    Object.entries(byPeriod).map(([key, list]) => [
      key,
      Object.fromEntries(Object.entries(groupBy(list, dimension)).map(([k, items]) => [k, sum(items)])),
    ]),
  );
}

/**
 * One activity's live effort, whatever its status: total, by phase and by team.
 */
export function activityTotals(workspace, activityId) {
  const lines = workspace.effortLines.filter((l) => isLive(l) && l.activityId === activityId);
  const add = (map, key, hours) => ({ ...map, [key]: (map[key] ?? 0) + hours });
  return lines.reduce(
    (acc, line) => {
      const hours = lineHours(line);
      return {
        total: acc.total + hours,
        byPhase: add(acc.byPhase, line.phase, hours),
        byTeam: add(acc.byTeam, line.team, hours),
      };
    },
    { total: 0, byPhase: {}, byTeam: {} },
  );
}

function groupBy(list, keyOf) {
  const groups = {};
  for (const item of list) {
    const key = keyOf(item);
    (groups[key] ??= []).push(item);
  }
  return groups;
}

// ---------------------------------------------------------------------------
// For reports (reports.js reads every figure from here and adds nothing up itself)

/**
 * The portions that match a filter.
 * @param {{ from?: string, to?: string, activityIds?: Iterable<string> }} filter
 *   from / to: effort-line dates, inclusive (YYYY-MM-DD); activityIds: only these activities
 */
function filterPortions(portions, { from, to, activityIds } = {}) {
  const ids = activityIds ? new Set(activityIds) : null;
  return portions.filter(
    (p) => (from === undefined || p.date >= from) && (to === undefined || p.date <= to) && (ids === null || ids.has(p.activityId)),
  );
}

function breakdownOf(portions, by) {
  const dimension = by === 'month' ? (p) => p.month : DIMENSIONS[by];
  if (!dimension) throw new RangeError(`Unknown breakdown "${by}". Use month or ${Object.keys(DIMENSIONS).join(', ')}.`);
  return Object.entries(groupBy(portions, dimension))
    .map(([key, list]) => ({ key, figures: figures(list) }))
    // Largest first, then by name; "Not given" always comes last.
    .sort(
      (x, y) =>
        (x.key === NOT_GIVEN) - (y.key === NOT_GIVEN) ||
        y.figures.approvedHours - x.figures.approvedHours ||
        (x.key < y.key ? -1 : x.key > y.key ? 1 : 0),
    );
}

function datesOf(portions) {
  const dates = portions.map((p) => p.date).sort();
  return dates.length > 0 ? { first: dates[0], last: dates[dates.length - 1] } : null;
}

/** Hours dated after `asOf` are not counted yet, as everywhere else in a report "to date". */
function periodsAsOf({ periods, allowance, portions }, asOf) {
  return periods
    .filter((p) => asOf === undefined || p.start <= asOf)
    .map((p) => {
      const ended = asOf === undefined || asOf >= p.end;
      if (ended) return { ...p, per: allowance.per, carryOver: allowance.carryOver, ended, leftSoFar: null };
      const f = figures(portions.filter((x) => x.period === p.index && x.date <= asOf));
      return { ...p, used: f.cipUsed, above: f.cipOverAllowance, per: allowance.per, carryOver: allowance.carryOver, ended, carriedOn: null, leftSoFar: Math.max(0, p.available - f.cipUsed) };
    });
}

function allowanceTo(workspace, counted, date) {
  const { contractStart, termYears } = workspace.settings;
  const year = yearOf(date, contractStart, termYears);
  if (year === null) return null;
  const { periods, allowance, portions } = counted;
  const period = periods.find((p) => date >= p.start && date <= p.end);
  const f = figures(filterPortions(portions, { from: period.start, to: date }));
  const y = yearRanges(contractStart, termYears)[year - 1];
  const fy = figures(filterPortions(portions, { from: y.start, to: date }));
  return {
    per: allowance.per,
    carryOver: allowance.carryOver,
    period: { name: period.name, start: period.start, end: period.end, index: period.index },
    year,
    start: period.start,
    end: period.end,
    included: period.included,
    carriedIn: period.carriedIn,
    allowance: period.available,
    used: f.cipUsed,
    remaining: Math.max(0, period.available - f.cipUsed),
    overAllowance: f.cipOverAllowance,
    ended: date >= period.end,
    yearStart: y.start,
    yearEnd: y.end,
    yearUsed: fy.cipUsed,
    yearOver: fy.cipOverAllowance,
  };
}

/** The headline figures (absorbed, CIP used, passed to billing, waiting, not extra…) for the portions that match a filter. */
export function figuresWhere(workspace, filter = {}) {
  return figures(filterPortions(effortPortions(workspace), filter));
}

/**
 * The headline figures for each value of one dimension, for the portions that
 * match a filter, largest approved hours first, then by name.
 * @returns {{ key: string, figures: ReturnType<typeof figures> }[]}
 */
export function breakdownWhere(workspace, filter, by) {
  return breakdownOf(filterPortions(effortPortions(workspace), filter), by);
}

/** The earliest and latest effort-line dates of the portions that match a filter, or null. */
export function datesWhere(workspace, filter = {}) {
  return datesOf(filterPortions(effortPortions(workspace), filter));
}

/**
 * Where the CIP allowance stands on `date`, in the allowance period that
 * contains it, counting work from the start of that period up to and including
 * `date`: { per, carryOver, period: { name, start, end, index }, year, start,
 * end, included, carriedIn, allowance (what is available: included + carried
 * in), used, remaining, overAllowance, ended, yearUsed, yearOver }.
 * yearUsed and yearOver add up the contract year from its start to `date`.
 * Null outside the term.
 */
export function cipAllowanceTo(workspace, date) {
  return allowanceTo(workspace, countEffort(workspace), date);
}

/**
 * The ledger counted once, with the same questions as the functions above, so
 * a report that asks hundreds of them does not count the ledger each time.
 * Take a new snapshot after any change. Also gives, for one allowance period,
 * its CIP hours in the order they filled the allowance (`cipFill`): one entry
 * per line, { lineId, activityId, number, date, inside, above }.
 */
export function totalsSnapshot(workspace) {
  const counted = countEffort(workspace);
  const where = (filter) => filterPortions(counted.portions, filter);
  return {
    figuresWhere: (filter = {}) => figures(where(filter)),
    breakdownWhere: (filter, by) => breakdownOf(where(filter), by),
    datesWhere: (filter = {}) => datesOf(where(filter)),
    cipPeriods: ({ asOf } = {}) => periodsAsOf(counted, asOf),
    cipAllowanceTo: (date) => allowanceTo(workspace, counted, date),
    allowance: counted.allowance,
    cipFill(periodIndex, asOf) {
      const out = [];
      // CIP portions are added in the order they fill the allowance; a split line gives two, inside first.
      for (const p of counted.portions) {
        if (asOf !== undefined && p.date > asOf) continue;
        if (p.period !== periodIndex || !(p.bucket === BUCKETS.cipUsed || p.part === 'cipOverAllowance')) continue;
        const last = out.at(-1);
        const entry = last && last.lineId === p.lineId ? last : null;
        const target = entry ?? { lineId: p.lineId, activityId: p.activityId, number: p.number, date: p.date, inside: 0, above: 0 };
        if (p.bucket === BUCKETS.cipUsed) target.inside += p.hours;
        else target.above += p.hours;
        if (!entry) out.push(target);
      }
      return out;
    },
  };
}

/**
 * Recorded volumes added up per unit, never across different units.
 * Units are compared ignoring case and spaces at the ends; the first spelling is kept.
 * @param {{ count: number, unit: string }[]} volumes
 * @returns {{ unit: string, count: number }[]}
 */
export function addVolumes(volumes) {
  const byUnit = new Map();
  for (const v of volumes) {
    if (!v || typeof v.count !== 'number' || typeof v.unit !== 'string') continue;
    const key = v.unit.trim().toLowerCase();
    const known = byUnit.get(key) ?? { unit: v.unit.trim(), count: 0 };
    known.count += v.count;
    byUnit.set(key, known);
  }
  return [...byUnit.values()];
}

/**
 * Reference value, indicative = absorbed hours × rate, rounded to cents.
 * CIP within the allowance and resource-unit hours are never given a value,
 * so only absorbed hours go in. No rate means no value (null).
 */
export function referenceValue(absorbedHours, rate) {
  if (!rate || typeof rate.amount !== 'number' || !(rate.amount > 0)) return null;
  return { hours: absorbedHours, rate: rate.amount, currency: rate.currency, amount: Math.round(absorbedHours * rate.amount * 100) / 100 };
}
