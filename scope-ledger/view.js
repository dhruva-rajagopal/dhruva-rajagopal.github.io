// What each screen shows, worked out from a workspace. Pure functions, no DOM.
//
// The ui*.js files only put these results on the page. Every number comes
// from totals.js (and the year in words from reports.js); nothing is added
// up a second way here. All fixed wording is in content.js (SCREEN).

import {
  SCREEN,
  TYPES,
  PHASES,
  IN_CATALOGUE,
  CLAUSE_NONE,
  CLAUSE_ALLOWANCE,
  REVIEWER_OWN_EFFORT_LINE,
  AI_SUGGESTION_LABEL,
  ROLES_LINE,
  NOT_GIVEN,
} from './content.js';
import { displayNumber, isLive, lineHours, baselineFor, activityCheckDate, logosOf, LOGO_BUILTINS, orNotGiven, isDateNotGiven, allowanceOf } from './model.js';
import { yearRanges, yearOf, termRange, daysInclusive, daysInMonth, isIsoDate } from './contractYears.js';
import { figuresWhere, breakdownWhere, datesWhere, activityTotals, cipPeriods } from './totals.js';
import { formatNumber, plural, monthLabel, contractYearInWords } from './reports.js';
import { includesReviewerOwnEffort, isSuggestionOutOfDate } from './history.js';

export const PAGE_SIZE = 20;
export const MIN_BAR_PX = 12;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const hoursText = (n) => `${formatNumber(n)} h`;
const activitiesText = (n) => plural(n, 'activity', 'activities');
const minDate = (a, b) => (a < b ? a : b);
const maxDate = (a, b) => (a > b ? a : b);

/**
 * The example page on the start page: five decided activities of the demo in
 * date order, the other extra hours of the year in one line, and the year's
 * absorbed hours, so the column adds up. Read from the demo itself, so it
 * always says what the demo says.
 * @param {number[]} numbers which activities to show
 */
export function startExampleView(workspace, numbers) {
  const rows = numbers
    .map((n) => workspace.activities.find((a) => a.number === n))
    .map((a) => {
      const only = { activityIds: [a.id] };
      const f = figuresWhere(workspace, only);
      const { last } = datesWhere(workspace, only);
      const inside = f.cipUsed + f.notExtra;
      const beyond = f.absorbed;
      return {
        sortBy: last,
        date: `${Number(last.slice(8, 10))} ${MONTHS[Number(last.slice(5, 7)) - 1].slice(0, 3)}`,
        title: a.title,
        inside: inside > 0 ? hoursText(inside) : '',
        beyond: beyond > 0 ? hoursText(beyond) : '',
      };
    })
    .sort((x, y) => (x.sortBy < y.sortBy ? -1 : x.sortBy > y.sortBy ? 1 : 0));
  const [year] = yearRanges(workspace.settings.contractStart, workspace.settings.termYears);
  const inYear = { from: year.start, to: year.end };
  const shown = new Set(numbers);
  const others = workspace.activities.filter((a) => !shown.has(a.number)).map((a) => a.id);
  return {
    rows: [...rows, { date: '', title: SCREEN.start.example.other, inside: '', beyond: hoursText(figuresWhere(workspace, { ...inYear, activityIds: others }).absorbed) }],
    totalLabel: `${SCREEN.start.example.total} ${year.start.slice(0, 4)}`,
    total: hoursText(figuresWhere(workspace, inYear).absorbed),
  };
}

// ---------------------------------------------------------------------------
// Addresses: #/activities, #/activities/ACT-0007 and #/data

/** What a location hash asks for: home, activities, one activity, data, or unknown. */
export function parseRoute(hash) {
  const h = String(hash ?? '').replace(/^#/, '');
  if (h === '' || h === '/') return { name: 'home' };
  if (h === '/activities' || h === '/activities/') return { name: 'activities' };
  if (h === '/data' || h === '/data/') return { name: 'data' };
  if (h === '/data/check') return { name: 'check' };
  if (h === '/review' || h === '/review/') return { name: 'review' };
  if (h === '/review/check') return { name: 'aiCheck' };
  const review = /^\/review\/ACT-(\d{4,})(\/edit)?$/i.exec(h);
  if (review) return { name: review[2] ? 'reviewEdit' : 'decide', number: Number(review[1]) };
  if (h === '/contract' || h === '/contract/') return { name: 'contract' };
  if (h === '/contract/draft') return { name: 'contractDraft' };
  if (h === '/contract/check') return { name: 'contractCheck' };
  if (h === '/contract/settings') return { name: 'contractSettings' };
  const version = /^\/contract\/version\/([1-9]\d{0,2})$/.exec(h);
  if (version) return { name: 'contractVersion', version: Number(version[1]) };
  if (h === '/reports' || h === '/reports/') return { name: 'reports', kind: null };
  const reportMonth = /^\/reports\/month\/(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(h);
  if (reportMonth) return { name: 'reports', kind: 'month', month: reportMonth[1] };
  const reportYear = /^\/reports\/(year|improvements\/year)\/([1-9])$/.exec(h);
  if (reportYear) return { name: 'reports', kind: reportYear[1] === 'year' ? 'year' : 'improvements', year: Number(reportYear[2]) };
  if (h === '/reports/contract') return { name: 'reports', kind: 'contract' };
  if (h === '/reports/improvements') return { name: 'reports', kind: 'improvements', year: null };
  if (h === '/reports/billing') return { name: 'reports', kind: 'billing' };
  if (h === '/start') return { name: 'start' };
  if (h === '/activities/new') return { name: 'new' };
  const match = /^\/activities\/ACT-(\d{4,})$/i.exec(h);
  if (match) return { name: 'activity', number: Number(match[1]) };
  return { name: 'unknown' };
}

export const activitiesHash = () => '#/activities';
export const newActivityHash = () => '#/activities/new';
export const startHash = () => '#/start';
export const dataHash = () => '#/data';
export const checkHash = () => '#/data/check';
export const activityHash = (number) => `#/activities/${displayNumber(number)}`;
export const reviewHash = () => '#/review';
export const contractHash = () => '#/contract';
export const contractVersionHash = (version) => `#/contract/version/${version}`;
export const contractDraftHash = () => '#/contract/draft';
export const contractCheckHash = () => '#/contract/check';
export const contractSettingsHash = () => '#/contract/settings';

/** The address of a report: #/reports/month/2026-11, #/reports/year/1, #/reports/contract and so on. */
export function reportsHash({ kind, month = null, year = null } = {}) {
  if (kind === 'month') return month ? `#/reports/month/${month}` : '#/reports';
  if (kind === 'year') return `#/reports/year/${year ?? 1}`;
  if (kind === 'improvements') return year ? `#/reports/improvements/year/${year}` : '#/reports/improvements';
  if (kind === 'contract' || kind === 'billing') return `#/reports/${kind}`;
  return '#/reports';
}

// ---------------------------------------------------------------------------
// Dates

/** "2026-12-21" → "21 December 2026". */
export function longDate(iso) {
  if (!isIsoDate(iso)) return SCREEN.activity.unknownDate;
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** The local time "14:05" of a moment, in a time zone (the browser's own when not given). */
export function clockTime(date, timeZone) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { ...(timeZone ? { timeZone } : {}), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.hour}:${parts.minute}`;
}

/** The local date "2026-12-21" of a moment, in a time zone (the browser's own when not given). */
export function localDate(date, timeZone) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { ...(timeZone ? { timeZone } : {}), year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Whether an approved baseline exists. Until one does, activities can be submitted but not approved. */
export const hasApprovedBaseline = (workspace) => workspace.baselines.some((b) => b.status === 'approved');

/** A UTC date-time shown as the local date and time in a time zone: "21 December 2026, 14:05". */
export function localDateTime(utc, timeZone) {
  const date = new Date(utc);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${Number(parts.day)} ${MONTHS[Number(parts.month) - 1]} ${parts.year}, ${parts.hour}:${parts.minute}`;
}

/** A change-window time as written ("2026-03-12T22:00") → "12 March 2026, 22:00". */
export function windowTime(value) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(String(value ?? ''));
  if (!match || !isIsoDate(match[1])) return String(value ?? '');
  return match[2] ? `${longDate(match[1])}, ${match[2]}` : longDate(match[1]);
}

/**
 * A change window in words. On one day the date is shown once:
 * "12 December 2026, 08:00 to 18:00". On different days both dates stay.
 */
export function windowRange(range) {
  if (!range) return '';
  const point = (v) => /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(String(v ?? ''));
  const s = point(range.start);
  const e = point(range.end);
  if (s && e && s[1] === e[1] && isIsoDate(s[1])) {
    if (s[2] && e[2]) return `${longDate(s[1])}, ${s[2]} to ${e[2]}`;
    if (!s[2] && !e[2]) return longDate(s[1]);
  }
  return `${windowTime(range.start)} to ${windowTime(range.end)}`;
}

// ---------------------------------------------------------------------------
// Contract view chart on a narrow screen

/**
 * Where to scroll the chart (not the page) so the chosen month is fully in
 * view. A month already in view does not move the chart. Never past either end.
 */
export function chartScrollLeft({ itemLeft, itemWidth, viewWidth, contentWidth, scrollLeft = 0 }) {
  const maxLeft = Math.max(0, contentWidth - viewWidth);
  let left = scrollLeft;
  if (itemLeft < left) left = itemLeft;
  else if (itemLeft + itemWidth > left + viewWidth) left = itemLeft + itemWidth - viewWidth;
  return Math.min(maxLeft, Math.max(0, Math.round(left)));
}

/** "Swipe the chart to see all months." shows only when the chart does not fit. */
export const chartNeedsSwipe = (contentWidth, viewWidth) => contentWidth > viewWidth;

// ---------------------------------------------------------------------------
// Who is viewing. Roles in this version are a demo switch, not access control.

/** "Ana, reviewer", "Ravi, contract owner", "Kai, lead of Linux". */
export function personLabel(person) {
  if (!person) return '';
  if (person.kind === 'reviewer') return `${person.name}, ${SCREEN.person.reviewer}`;
  if (person.kind === 'admin') return `${person.name}, ${SCREEN.person.admin}`;
  return `${person.name}, ${SCREEN.person.leadOf.toLowerCase()} ${person.team}`;
}

/**
 * The choices in "Switch person": each reviewer, the admin, and "Lead of
 * <team>" for every team (these need a name). A lead's name is suggested from
 * the last person of that team who created an activity or logged effort.
 */
export function peopleChoices(workspace) {
  const { reviewers, admin, teams } = workspace.settings;
  const reviewerNames = new Set(reviewers.map((r) => r.name.trim().toLowerCase()));
  const lastOfTeam = new Map();
  const ordered = [...workspace.activities].sort((a, b) => a.number - b.number);
  for (const a of ordered) {
    const people = [a.createdBy, ...workspace.effortLines.filter((l) => l.activityId === a.id).map((l) => l.enteredBy)];
    for (const p of people) {
      if (p?.name && p.team && !reviewerNames.has(p.name.trim().toLowerCase())) lastOfTeam.set(p.team, p.name);
    }
  }
  return [
    ...reviewers.map((r, i) => ({ value: `reviewer:${i}`, label: `${r.name}, ${SCREEN.person.reviewer}`, needsName: false })),
    { value: 'admin', label: `${admin.name}, ${SCREEN.person.admin}`, needsName: false },
    ...teams.map((team) => ({
      value: `lead:${team}`,
      label: `${SCREEN.person.leadOf} ${team}`,
      needsName: true,
      suggestedName: lastOfTeam.get(team) ?? '',
    })),
  ];
}

/** The person for a choice. A lead needs a name. Returns { ok, person } or { ok: false, problem }. */
export function choosePerson(workspace, value, name = '') {
  const { reviewers, admin, teams } = workspace.settings;
  if (typeof value === 'string' && value.startsWith('reviewer:')) {
    const r = reviewers[Number(value.slice('reviewer:'.length))];
    if (r) return { ok: true, person: { kind: 'reviewer', name: r.name, role: r.role, team: r.team ?? null } };
  }
  if (value === 'admin') return { ok: true, person: { kind: 'admin', name: admin.name, role: admin.role } };
  if (typeof value === 'string' && value.startsWith('lead:')) {
    const team = value.slice('lead:'.length);
    if (teams.includes(team)) {
      const trimmed = String(name ?? '').trim();
      if (trimmed === '' || trimmed.length > 80) return { ok: false, problem: SCREEN.person.needName };
      return { ok: true, person: { kind: 'lead', name: trimmed, team } };
    }
  }
  return { ok: false, problem: 'Choose a person from the list.' };
}

/**
 * "Page last updated on 22 December 2026.", from the date the web server gives for the page (the
 * browser passes it in), so nobody has to keep it up to date by hand.
 * A server that gives no date makes the browser use the current time instead.
 * That is not an update date, so it returns null and nothing is shown.
 */
export function updatedText(lastModified, now) {
  const date = new Date(lastModified);
  if (Number.isNaN(date.getTime()) || now.getTime() - date.getTime() < 10000) return null;
  return `${SCREEN.updated} ${longDate(localDate(date))}.`;
}

/** The first reviewer, who views a ledger until someone switches. */
export function defaultPerson(workspace) {
  return choosePerson(workspace, 'reviewer:0').person;
}

/**
 * The person remembered beside a saved ledger, checked against its settings.
 * A reviewer or admin who is no longer in Settings, or a lead of a team that
 * no longer exists, falls back to the first reviewer.
 */
export function restorePerson(workspace, viewer) {
  const { reviewers, admin, teams } = workspace.settings;
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();
  if (viewer?.kind === 'reviewer') {
    const i = reviewers.findIndex((r) => same(r.name, viewer.name));
    if (i >= 0) return choosePerson(workspace, `reviewer:${i}`).person;
  }
  if (viewer?.kind === 'admin' && same(admin.name, viewer.name)) return choosePerson(workspace, 'admin').person;
  if (viewer?.kind === 'lead' && teams.includes(viewer.team)) {
    const r = choosePerson(workspace, `lead:${viewer.team}`, viewer.name);
    if (r.ok) return r.person;
  }
  return defaultPerson(workspace);
}

/** What is remembered beside the saved ledger: kind, name and (for a lead) team. */
export function viewerOf(person) {
  if (!person) return null;
  return person.kind === 'lead' ? { kind: 'lead', name: person.name, team: person.team } : { kind: person.kind, name: person.name };
}

/** The choice value that matches a person, for the select in "Switch person". */
export function choiceValueOf(workspace, person) {
  if (person?.kind === 'reviewer') {
    const i = workspace.settings.reviewers.findIndex((r) => r.name === person.name);
    return i >= 0 ? `reviewer:${i}` : 'reviewer:0';
  }
  if (person?.kind === 'admin') return 'admin';
  if (person?.kind === 'lead') return `lead:${person.team}`;
  return 'reviewer:0';
}

/**
 * The status bar: who is viewing, and the save state on the right.
 * saveState: { kind: 'demo' } | { kind: 'saved', time: '14:05' } | { kind: 'loaded' } (opened, nothing changed yet)
 *   | { kind: 'problem', message } | { kind: 'none' }
 */
export function statusBarText(person, saveState = { kind: 'none' }) {
  const viewingAs = `${SCREEN.statusBar.viewingAs} ${personLabel(person)}`;
  switch (saveState?.kind) {
    case 'demo':
      return { viewingAs, save: SCREEN.demo.saveState, problem: false };
    case 'saved':
      return { viewingAs, save: `${SCREEN.statusBar.savedAt} ${saveState.time}`, problem: false };
    case 'loaded':
      return { viewingAs, save: SCREEN.statusBar.savedHere, problem: false };
    case 'problem':
      return { viewingAs, save: saveState.message, problem: true };
    default:
      return { viewingAs, save: '', problem: false };
  }
}

export const rolesLine = () => ROLES_LINE;

/**
 * The message at the top when a change could not be saved: what went wrong,
 * that the change is still on screen, "Export a backup", and "Reload the
 * latest" when another tab saved first. Null when there is no problem.
 */
export function saveProblemView(saveState) {
  if (saveState?.kind !== 'problem') return null;
  return {
    text: `${SCREEN.saving.notSavedPrefix} ${saveState.message} ${SCREEN.saving.stillOnScreen}`,
    exportLabel: SCREEN.saving.exportBackup,
    reloadLabel: saveState.conflict ? SCREEN.saving.reloadLatest : null,
  };
}

// ---------------------------------------------------------------------------
// Header

/** The two companies in the header: name, and a picture address or null (then the name only). */
export function companiesView(settings) {
  const logos = logosOf(settings);
  const picture = (value) => (value === null ? null : (LOGO_BUILTINS[value] ?? value));
  return [
    { key: 'client', role: SCREEN.header.customer, name: settings.clientName, logo: picture(logos.client) },
    { key: 'provider', role: SCREEN.header.provider, name: settings.providerName, logo: picture(logos.provider) },
  ];
}

// ---------------------------------------------------------------------------
// Contract-year position

/** How far today is into each contract year, and the day count. */
function yearPosition(settings, today) {
  const { contractStart, termYears } = settings;
  const ranges = yearRanges(contractStart, termYears);
  const term = termRange(contractStart, termYears);
  const year = yearOf(today, contractStart, termYears);
  const years = ranges.map((r) => {
    const days = daysInclusive(r.start, r.end);
    const passed = today < r.start ? 0 : today > r.end ? days : daysInclusive(r.start, today);
    return { ...r, days, passed, fraction: passed / days, started: today >= r.start, current: r.year === year };
  });
  const phase = year !== null ? 'during' : today < term.start ? 'notStarted' : 'ended';
  return { year, years, term, phase };
}

// ---------------------------------------------------------------------------
// Headline figures above the list

/**
 * The three headline figures for the current contract year, the year bars and
 * the day count. Waiting for review counts everything waiting, whatever its date.
 */
export function headlineView(workspace, today) {
  const { settings } = workspace;
  const pos = yearPosition(settings, today);
  const shownYear = pos.year ?? (pos.phase === 'notStarted' ? 1 : settings.termYears);
  const range = pos.years[shownYear - 1];
  const f = figuresWhere(workspace, { from: range.start, to: range.end });
  const waiting = figuresWhere(workspace).waitingForReview;
  const cip = cipHeadline(workspace, range, today);

  const parts = [{ kind: 'absorbed', text: `${plural(f.absorbed, 'hour')} absorbed` }];
  if (cip) parts.push({ kind: 'cip', text: cip.text });
  parts.push({ kind: 'waiting', text: `${plural(waiting, 'hour')} waiting for review` });

  let dayText;
  if (pos.phase === 'notStarted') dayText = SCREEN.list.notStarted;
  else if (pos.phase === 'ended') dayText = SCREEN.list.ended;
  else dayText = `Contract year ${pos.year} of ${settings.termYears}, day ${range.passed} of ${range.days}`;

  return {
    year: shownYear,
    figures: { absorbed: f.absorbed, cipUsed: cip?.used ?? f.cipUsed, allowance: cip?.available ?? 0, waiting },
    parts,
    text: parts.map((p) => p.text).join(', '),
    yearBars: pos.years.map((y) => ({ year: y.year, fraction: y.fraction, current: y.current })),
    dayText,
  };
}

/**
 * The CIP part of the headline: the allowance period that holds today (or the
 * nearest day of the year shown): "1,700 of 2,400 CIP hours used" for a year,
 * "150 of 200 CIP hours used in December 2026" for a shorter period, with
 * "available" when hours were carried in. Null when the contract has none.
 */
function cipHeadline(workspace, range, today) {
  const allowance = allowanceOf(workspace.settings);
  if (allowance.hours === 0) return null;
  const day = today < range.start ? range.start : today > range.end ? range.end : today;
  const period = cipPeriods(workspace).find((p) => day >= p.start && day <= p.end);
  const of = `${formatNumber(period.used)} of ${formatNumber(period.available)}${period.carriedIn > 0 ? ' available' : ''} CIP hours used`;
  return { used: period.used, available: period.available, text: allowance.per === 'year' ? of : `${of} in ${period.name}` };
}

// ---------------------------------------------------------------------------
// The activity list

/** The key of an activity's status in SCREEN.listStatus: draft, submitted, … or approved:<tag>. */
export function statusKey(activity) {
  return activity.status === 'approved' ? `approved:${activity.decision?.tag}` : activity.status;
}

/** "Waiting for review", "Approved, CIP", "Normal contract work" … */
export function statusLabel(activity) {
  return SCREEN.listStatus[statusKey(activity)] ?? 'Approved';
}

export const EMPTY_FILTERS = Object.freeze({ status: '', team: '', type: '', month: '', search: '' });

export function filtersActive(filters) {
  return Object.keys(EMPTY_FILTERS).some((k) => String(filters?.[k] ?? '').trim() !== '');
}

/** The choices in each filter, each list starting with "All …". */
export function filterOptions(workspace) {
  const months = [...new Set(workspace.effortLines.filter(isLive).map((l) => l.date.slice(0, 7)))].sort();
  return {
    status: [{ value: '', label: SCREEN.list.allStatuses }, ...Object.entries(SCREEN.listStatus).map(([value, label]) => ({ value, label }))],
    team: [{ value: '', label: SCREEN.list.allTeams }, ...workspace.settings.teams.map((t) => ({ value: t, label: t }))],
    type: [{ value: '', label: SCREEN.list.allTypes }, ...TYPES.map((t) => ({ value: t, label: t }))],
    month: [{ value: '', label: SCREEN.list.allMonths }, ...months.map((m) => ({ value: m, label: monthLabel(m) }))],
  };
}

function matches(activity, lines, filters) {
  const f = { ...EMPTY_FILTERS, ...filters };
  if (f.status && statusKey(activity) !== f.status) return false;
  if (f.type && activity.type !== f.type) return false;
  if (f.team && activity.createdBy?.team !== f.team && !lines.some((l) => l.team === f.team)) return false;
  if (f.month && !lines.some((l) => l.date.startsWith(`${f.month}-`))) return false;
  const query = f.search.trim().toLowerCase();
  if (query) {
    const number = /^(?:act-?)?0*(\d+)$/.exec(query);
    if (number && Number(number[1]) === activity.number) return true;
    const text = `${displayNumber(activity.number)} ${activity.title} ${activity.description ?? ''}`.toLowerCase();
    if (!text.includes(query)) return false;
  }
  return true;
}

/** Bar length in px on a shared scale, never under MIN_BAR_PX. */
const barPx = (hours, scale) => Math.max(MIN_BAR_PX, Math.round(hours * scale));

/**
 * The rows of the activity list, newest first, `limit` at a time.
 *
 * Each row has the hours beyond the contract (a bar from the contract line
 * outward: absorbed, with CIP above the allowance, passed to billing and
 * waiting), the hours in the contract (a plain bar inside the contract
 * column, touching the line: CIP inside the allowance and normal contract
 * work), or hours in draft (no bar: drafts do not count yet). An activity
 * partly above the allowance has both.
 *
 * Bars share one scale, set by the longest bar in view: the longest extra bar
 * is `maxPx` wide, unless the longest contract-side bar would then be wider
 * than `contractMaxPx`. No bar is under 12px.
 */
export function listView(workspace, { filters = EMPTY_FILTERS, limit = PAGE_SIZE, demo = false, maxPx = 300, contractMaxPx = 80, canCreate = true } = {}) {
  const linesOf = new Map();
  for (const l of workspace.effortLines) {
    if (!isLive(l)) continue;
    if (!linesOf.has(l.activityId)) linesOf.set(l.activityId, []);
    linesOf.get(l.activityId).push(l);
  }
  const all = [...workspace.activities].sort((a, b) => b.number - a.number);
  const found = all.filter((a) => matches(a, linesOf.get(a.id) ?? [], filters));
  const shown = found.slice(0, Math.max(1, limit));
  const counted = new Map(breakdownWhere(workspace, {}, 'activity').map((r) => [r.key, r.figures]));

  const rows = shown.map((a) => {
    const f = counted.get(a.id);
    const base = { id: a.id, number: displayNumber(a.number), href: activityHash(a.number), title: a.title, status: statusLabel(a) };
    if (a.status === 'draft' || !f) {
      const total = activityTotals(workspace, a.id).total;
      return { ...base, extra: null, inside: null, quiet: { hours: total, text: hoursText(total), label: SCREEN.bars.draft } };
    }
    // Beyond the red line: absorbed (with CIP above the allowance), billing, waiting.
    const segments = [
      ['absorbed', f.absorbed],
      ['billing', f.passedToBilling],
      ['waiting', f.waitingForReview],
    ]
      .filter(([, h]) => h > 0)
      .map(([kind, hours]) => ({ kind, hours }));
    const extraHours = segments.reduce((t, s) => t + s.hours, 0);
    // On the contract side: CIP hours inside the allowance, then normal contract work.
    const insideParts = [
      ['cip', f.cipUsed],
      ['normal', f.notExtra],
    ]
      .filter(([, h]) => h > 0)
      .map(([kind, hours]) => ({ kind, hours }));
    const insideHours = insideParts.reduce((t, s) => t + s.hours, 0);
    return {
      ...base,
      extra:
        extraHours > 0
          ? {
              hours: extraHours,
              text: hoursText(extraHours),
              segments,
              label: segments.map((s) => `${hoursText(s.hours)} ${SCREEN.bars[s.kind]}`).join(' and '),
            }
          : null,
      inside:
        insideHours > 0
          ? {
              hours: insideHours,
              text: hoursText(insideHours),
              segments: insideParts,
              label: insideParts.map((s) => `${hoursText(s.hours)} ${SCREEN.bars[s.kind]}`).join(' and '),
            }
          : null,
      quiet: extraHours === 0 && insideHours === 0 ? { hours: 0, text: hoursText(0), label: SCREEN.bars.draft } : null,
    };
  });

  // One scale for both sides of the line, set by the longest bar in view.
  const maxExtra = Math.max(0, ...rows.map((r) => r.extra?.hours ?? 0));
  const maxInside = Math.max(0, ...rows.map((r) => r.inside?.hours ?? 0));
  const scale = Math.min(maxExtra > 0 ? maxPx / maxExtra : Infinity, maxInside > 0 ? contractMaxPx / maxInside : Infinity);
  const finiteScale = Number.isFinite(scale) ? scale : 0;
  for (const r of rows) {
    if (r.extra) {
      r.extra.px = barPx(r.extra.hours, finiteScale);
      // The arrow end is part of the bar; the segments share the body in proportion.
      const body = Math.max(0, r.extra.px - MIN_BAR_PX);
      let left = body;
      r.extra.segments.forEach((s, i, list) => {
        s.px = i === list.length - 1 ? left : Math.round((s.hours / r.extra.hours) * body);
        left -= s.px;
      });
      r.extra.head = r.extra.segments[r.extra.segments.length - 1].kind;
    }
    if (r.inside) {
      r.inside.px = barPx(r.inside.hours, finiteScale);
      let left = r.inside.px;
      r.inside.segments.forEach((s, i, list) => {
        s.px = i === list.length - 1 ? left : Math.round((s.hours / r.inside.hours) * r.inside.px);
        left -= s.px;
      });
    }
  }

  const active = filtersActive(filters);
  const total = all.length;
  let emptyText = null;
  if (total === 0) emptyText = canCreate ? SCREEN.list.empty : SCREEN.list.emptyNoTeam;
  else if (found.length === 0) emptyText = SCREEN.list.noMatch;

  let shownText = '';
  if (found.length > 0) {
    if (!active) {
      shownText =
        rows.length < total
          ? `Showing the ${formatNumber(rows.length)} newest of ${activitiesText(total)}.`
          : total === 1
            ? 'Showing the only activity.'
            : `Showing all ${activitiesText(total)}.`;
    } else {
      shownText =
        rows.length < found.length
          ? `Showing the ${formatNumber(rows.length)} newest of the ${formatNumber(found.length)} found.`
          : `Showing ${found.length === 1 ? 'the 1 activity' : `all ${formatNumber(found.length)}`} found.`;
    }
    if (demo) shownText += ` ${SCREEN.demo.madeUp}`;
  }

  return {
    rows,
    total,
    found: found.length,
    filtersActive: active,
    foundText: active ? `Found ${formatNumber(found.length)} of ${activitiesText(total)}.` : '',
    shownText,
    emptyText,
    hasMore: found.length > rows.length,
    nextLimit: rows.length + PAGE_SIZE,
    scale: finiteScale,
  };
}

// ---------------------------------------------------------------------------
// One activity, to read

const personText = (p) => (p?.name ? [p.name, p.role ?? p.team].filter(Boolean).join(', ') : '');

/** The words for a clause: the item text, or what NONE and ALLOWANCE mean. */
export function clauseWords(workspace, activity, clause) {
  if (!clause) return '';
  if (clause === CLAUSE_NONE) return 'Not covered by any item in the contract list.';
  if (clause === CLAUSE_ALLOWANCE) return 'The CIP allowance (the contract list names no separate uses).';
  const baseline = baselineFor(workspace.baselines, activityCheckDate(activity, workspace.effortLines));
  const item = baseline?.items.find((i) => i.id === clause);
  if (item) return item.text;
  const ru = baseline?.resourceUnits.find((r) => r.id === clause);
  return ru ? `${ru.name}, counted per ${ru.unit}` : '';
}

const LINE_FIELD_WORDS = { team: 'team', phase: 'phase', date: 'date', people: 'people', hoursEach: 'hours each', note: 'note' };
const FIELD_WORDS = {
  title: 'the title',
  description: 'what was done',
  type: 'the type',
  serviceCategory: 'the service category',
  'trigger.requester': 'who asked',
  'trigger.date': 'the request date',
  'trigger.channel': 'how it was asked',
  inCatalogue: 'in the service catalogue',
  reasonCode: 'the reason',
  volume: 'the volume',
  'references.changeType': 'the change type',
  'references.rfcs': 'the change records',
  'references.window': 'the change window',
  'references.tickets': 'the tickets',
  'references.sprint': 'the sprint',
  sprintImpact: 'the sprint impact',
  evidence: 'the evidence',
};

const shortValue = (v) => {
  if (v === null || v === undefined || v === '') return 'empty';
  if (typeof v === 'string') return isIsoDate(v) ? longDate(v) : `"${v}"`;
  if (typeof v === 'number') return formatNumber(v);
  return null; // lists and objects are not quoted
};

/** One history entry as a plain sentence. */
function historySentence(workspace, entry) {
  const line = entry.effortLineId ? workspace.effortLines.find((l) => l.id === entry.effortLineId) : null;
  const lineName = line ? `the ${line.team}, ${line.phase} line of ${longDate(line.date)}` : 'an effort line';
  const statusWords = (s) => SCREEN.listStatus[s] ?? s;
  switch (entry.field) {
    case 'status':
      if (entry.to === 'submitted' && entry.from === 'draft') return 'Submitted for review.';
      if (entry.to === 'submitted' && entry.from === 'sentBack') return 'Submitted again after the question.';
      if (entry.to === 'submitted') return 'Reopened for review.';
      if (entry.to === 'approved') return 'Approved as extra work.';
      if (entry.to === 'notExtra') return 'Marked as normal contract work.';
      if (entry.to === 'sentBack') return 'Sent back with a question.';
      return `Status changed from ${statusWords(entry.from)} to ${statusWords(entry.to)}.`;
    case 'decision':
      return entry.from?.tag ? `Cleared the decision (${entry.from.tag}, ${entry.from.clause}).` : 'Cleared the decision.';
    case 'effortLine': {
      const t = entry.to ?? {};
      return `Added an effort line: ${t.team}, ${t.phase}, ${longDate(t.date)}, ${formatNumber(t.people)} × ${formatNumber(t.hoursEach)} h.`;
    }
    case 'removed':
      return `Removed ${lineName}.`;
    case 'suggestion':
      return 'Saved an AI suggestion.';
    case 'number':
      return `Renumbered from ${typeof entry.from === 'number' ? displayNumber(entry.from) : entry.from} to ${typeof entry.to === 'number' ? displayNumber(entry.to) : entry.to}.`;
    default: {
      if (entry.effortLineId) {
        const words = LINE_FIELD_WORDS[entry.field] ?? entry.field;
        return `Changed ${words} on ${lineName} from ${shortValue(entry.from) ?? 'the old value'} to ${shortValue(entry.to) ?? 'a new value'}.`;
      }
      const words = FIELD_WORDS[entry.field] ?? entry.field;
      const from = shortValue(entry.from);
      const to = shortValue(entry.to);
      if (from !== null && to !== null && String(entry.from ?? '').length <= 60 && String(entry.to ?? '').length <= 60) {
        return `Changed ${words} from ${from} to ${to}.`;
      }
      return `Changed ${words}.`;
    }
  }
}

/**
 * Everything on the page for one activity, to read. Null when there is no
 * activity with this number. timeZone is used for the times in the history.
 */
export function activityDetailView(workspace, number, { timeZone = 'UTC' } = {}) {
  const a = workspace.activities.find((x) => x.number === number);
  if (!a) return null;
  const S = SCREEN.activity;
  const none = S.none;
  const lines = workspace.effortLines.filter((l) => l.activityId === a.id);
  const live = lines.filter(isLive).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.team.localeCompare(y.team)));
  const removed = lines.filter((l) => !isLive(l));
  const totals = activityTotals(workspace, a.id);
  const refs = a.references ?? {};

  const details = [
    [S.type, a.type],
    [S.category, orNotGiven(a.serviceCategory)],
    [S.reason, orNotGiven(a.reasonCode)],
    [S.volume, a.volume ? `${formatNumber(a.volume.count)} ${a.volume.unit}` : ''],
    [S.changeType, refs.changeType ?? ''],
    [S.rfcs, (refs.rfcs ?? []).join(', ')],
    [S.window, windowRange(refs.window)],
    [S.tickets, (refs.tickets ?? []).join(', ')],
    [S.sprint, refs.sprint ?? ''],
    [S.sprintImpact, (a.sprintImpact ?? []).map((s) => `${s.story}: ${plural(s.points, 'point')}`).join('; ')],
    [S.createdBy, a.createdBy ? `${a.createdBy.name}, ${a.createdBy.team}` : ''],
  ]
    .filter(([, value]) => value !== '' && value !== null && value !== undefined)
    .map(([label, value]) => ({ label, value: String(value) }));

  let decision;
  if (a.status === 'approved' || a.status === 'notExtra') {
    decision = {
      kind: 'decision',
      heading: S.decision,
      statusText: statusLabel(a),
      tag: a.decision?.tag ?? '',
      clause: a.decision?.clause ?? '',
      clauseText: clauseWords(workspace, a, a.decision?.clause),
      by: personText(a.decision?.by),
      on: longDate(a.decision?.on),
      note: a.decision?.note ?? '',
    };
  } else if (a.status === 'sentBack') {
    decision = { kind: 'question', heading: S.reviewerQuestion, note: a.decision?.note ?? '', by: personText(a.decision?.by), on: longDate(a.decision?.on) };
  } else if (a.status === 'submitted') {
    decision = { kind: 'waiting', heading: S.decision, text: S.waiting };
  } else {
    decision = { kind: 'draft', heading: S.decision, text: S.draft };
  }

  const s = a.suggestion;
  const suggestion = s
    ? {
        label: AI_SUGGESTION_LABEL,
        tag: s.tag,
        clause: s.clause,
        clauseText: clauseWords(workspace, a, s.clause),
        reason: s.reason,
        summary: s.summary,
        quote: s.quote,
        missingEvidence: s.missingEvidence ?? [],
        checkedAt: localDateTime(s.checkedAt, timeZone),
        outOfDate: isSuggestionOutOfDate(workspace, a.id) ? S.outOfDate : null,
      }
    : null;

  const phaseOrder = PHASES[a.type] ?? [];
  const byPhase = Object.entries(totals.byPhase)
    .sort(([x], [y]) => phaseOrder.indexOf(x) - phaseOrder.indexOf(y))
    .map(([phase, h]) => ({ name: phase, hours: h, text: hoursText(h) }));
  const byTeam = Object.entries(totals.byTeam)
    .sort(([x, hx], [y, hy]) => hy - hx || x.localeCompare(y))
    .map(([team, h]) => ({ name: team, hours: h, text: hoursText(h) }));

  const history = workspace.history
    .filter((h) => h.activityId === a.id)
    .sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0))
    .map((h) => ({ when: localDateTime(h.at, timeZone), who: personText(h.by), text: historySentence(workspace, h), note: h.note ?? '' }));

  return {
    id: a.id,
    number: displayNumber(a.number),
    title: a.title,
    heading: `${displayNumber(a.number)} ${a.title}`,
    status: statusLabel(a),
    description: a.description ?? '',
    request: [
      { label: S.requester, value: a.trigger?.requester?.trim() ? a.trigger.requester : 'Not recorded' },
      { label: S.date, value: isDateNotGiven(a.trigger?.date) ? NOT_GIVEN : longDate(a.trigger.date) },
      { label: S.channel, value: orNotGiven(a.trigger?.channel) },
      { label: S.inCatalogue, value: IN_CATALOGUE.find((c) => c.value === a.inCatalogue)?.label ?? NOT_GIVEN },
    ],
    details,
    evidence: (a.evidence ?? []).map((e) => ({ type: e.type, reference: e.reference ?? '', note: e.note ?? '' })),
    effort: {
      lines: live.map((l) => ({
        date: longDate(l.date),
        team: l.team,
        phase: l.phase,
        people: formatNumber(l.people),
        hoursEach: formatNumber(l.hoursEach),
        hours: hoursText(lineHours(l)),
        note: l.note ?? '',
        enteredBy: l.enteredBy?.name ?? '',
      })),
      total: totals.total,
      totalText: hoursText(totals.total),
      byTeam,
      byPhase,
      removedCount: removed.length,
    },
    ownEffort: includesReviewerOwnEffort(workspace, a.id) ? REVIEWER_OWN_EFFORT_LINE : null,
    decision,
    contractLine: contractLineOf(workspace, a),
    suggestion,
    history,
  };
}

/**
 * One activity on the contract line, for its reading page: in the contract
 * (CIP inside the allowance, normal contract work) and beyond it (absorbed,
 * with CIP above the allowance; passed to billing; waiting). Null for a draft.
 * The parts come from totals.js, so they add up to the activity's counted hours.
 */
function contractLineOf(workspace, activity) {
  if (activity.status === 'draft') return null;
  const f = figuresWhere(workspace, { activityIds: [activity.id] });
  const parts = (list) => list.filter(([, h]) => h > 0).map(([kind, hours]) => ({ kind, hours, text: hoursText(hours), label: `${hoursText(hours)} ${SCREEN.bars[kind]}` }));
  const inside = parts([
    ['cip', f.cipUsed],
    ['normal', f.notExtra],
  ]);
  const beyond = parts([
    ['absorbed', f.absorbed],
    ['billing', f.passedToBilling],
    ['waiting', f.waitingForReview],
  ]);
  if (inside.length === 0 && beyond.length === 0) return null;
  return { inside, beyond, heading: SCREEN.activity.contractLine, insideHeading: SCREEN.list.contract, beyondHeading: SCREEN.list.beyond };
}

// ---------------------------------------------------------------------------
// Contract view

const CHART_MAX_PX = 147; // the tallest bar, above or below the line (one scale for both)
const CHART_TEXT_PX = 24; // room for the total beside a bar

/** Every calendar month a date range touches: { key: '2026-03', from, to } clipped to the range. */
function monthsOf(start, end) {
  const out = [];
  let [y, m] = start.split('-').map(Number);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const first = `${key}-01`;
    if (first > end) break;
    const last = `${key}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
    out.push({ key, from: maxDate(first, start), to: minDate(last, end), full: first >= start && last <= end });
    m += 1;
    if (m === 13) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** "2026" for a year inside one calendar year, "2026 to 2027" otherwise. */
const yearSpan = (r) => (r.start.slice(0, 4) === r.end.slice(0, 4) ? r.start.slice(0, 4) : `${r.start.slice(0, 4)} to ${r.end.slice(0, 4)}`);

/**
 * Everything in the Contract view for one contract year.
 * @param {{ today: string, year?: number, month?: string }} options
 *   year: the contract year chosen (default: the current one); month: 'YYYY-MM' chosen in the chart
 */
export function contractView(workspace, { today, year, month } = {}) {
  const { settings } = workspace;
  const pos = yearPosition(settings, today);
  const CV = SCREEN.contractView;

  let datesText = `${longDate(pos.term.start)} to ${longDate(pos.term.end)}.`;
  if (pos.phase === 'during') datesText += ` Today is day ${pos.years[pos.year - 1].passed} of year ${pos.year}.`;
  else if (pos.phase === 'notStarted') datesText += ` ${SCREEN.list.notStarted}`;
  else datesText += ` ${SCREEN.list.ended}`;

  const fallbackYear = pos.year ?? (pos.phase === 'ended' ? settings.termYears : 1);
  const chosen = Number.isInteger(year) && year >= 1 && year <= settings.termYears && pos.years[year - 1].started ? year : fallbackYear;
  const range = pos.years[chosen - 1];

  const years = pos.years.map((y) => {
    const absorbed = y.started ? figuresWhere(workspace, { from: y.start, to: y.end }).absorbed : 0;
    return {
      year: y.year,
      label: `Year ${y.year}, ${yearSpan(y)}: ${y.started ? `${formatNumber(absorbed)} h extra` : CV.notStarted}`,
      started: y.started,
      fraction: y.fraction,
      selected: y.year === chosen,
    };
  });

  // Months: every calendar month the year touches. Months that have not started have no bar.
  const months = monthsOf(range.start, range.end).map((m) => {
    const started = range.started && m.from <= today;
    const f = started ? figuresWhere(workspace, { from: m.from, to: m.to }) : null;
    const [yy, mm] = m.key.split('-').map(Number);
    const fullName = `${MONTHS[mm - 1]} ${yy}`;
    const partial = m.full ? null : `${Number(m.from.slice(8))} to ${Number(m.to.slice(8))} ${fullName}`;
    const base = { key: m.key, name: MONTHS[mm - 1].slice(0, 3), fullName, partial, started };
    if (!started) return { ...base, total: null, totalText: '', inside: null, insideText: '', above: [], below: [], aria: `${partial ?? fullName}: ${CV.notStarted}` };
    const values = { absorbed: f.absorbed, cip: f.cipUsed, billing: f.passedToBilling, waiting: f.waitingForReview, normal: f.notExtra };
    // Beyond the contract, above the line; in the contract (CIP inside the allowance and normal work), below it.
    const total = values.absorbed + values.billing + values.waiting;
    const inside = values.cip + values.normal;
    return {
      ...base,
      values,
      total,
      totalText: formatNumber(total),
      inside,
      insideText: formatNumber(inside),
      aria: `${partial ?? fullName}: ${CV.ariaBeyond} ${formatNumber(values.absorbed)} absorbed, ${formatNumber(values.billing)} passed to billing, ${formatNumber(values.waiting)} waiting; ${CV.ariaInside} ${formatNumber(values.cip)} CIP, ${formatNumber(values.normal)} normal`,
    };
  });

  // One scale for the chart, above and below the line, set by the tallest bar on either side.
  const maxAbove = Math.max(0, ...months.map((m) => m.total ?? 0));
  const maxBelow = Math.max(0, ...months.map((m) => m.inside ?? 0));
  const tallest = Math.max(maxAbove, maxBelow);
  const scale = tallest > 0 ? CHART_MAX_PX / tallest : 0;
  const px = (h) => (h > 0 ? Math.max(2, Math.round(h * scale)) : 0);
  for (const m of months) {
    if (!m.started) continue;
    // Top to bottom, as drawn: waiting, billing, absorbed on the line; under it CIP, then normal work.
    m.above = ['waiting', 'billing', 'absorbed'].filter((k) => m.values[k] > 0).map((k) => ({ kind: k, hours: m.values[k], px: px(m.values[k]) }));
    m.below = ['cip', 'normal'].filter((k) => m.values[k] > 0).map((k) => ({ kind: k, hours: m.values[k], px: px(m.values[k]) }));
  }
  const abovePx = Math.max(...months.map((m) => m.above.reduce((t, s) => t + s.px, 0)), 0) + CHART_TEXT_PX;
  const belowPx = Math.max(...months.map((m) => m.below.reduce((t, s) => t + s.px, 0)), 0) + CHART_TEXT_PX;
  const straddles = range.start.slice(0, 4) !== range.end.slice(0, 4);
  months.forEach((m, i) => {
    m.yearMark = straddles && (i === 0 || m.key.endsWith('-01')) ? m.key.slice(0, 4) : null;
  });

  // The chosen month: the one asked for, or the latest that has started.
  const startedMonths = months.filter((m) => m.started);
  const chosenMonth = startedMonths.find((m) => m.key === month) ?? startedMonths[startedMonths.length - 1] ?? null;
  months.forEach((m) => {
    m.selected = m === chosenMonth;
  });
  const monthPanel = chosenMonth
    ? {
        heading: chosenMonth.partial ?? chosenMonth.fullName,
        groups: [
          {
            heading: CV.beyond,
            rows: [
              { label: CV.absorbed, text: hoursText(chosenMonth.values.absorbed) },
              { label: CV.billing, text: hoursText(chosenMonth.values.billing) },
              { label: CV.waiting, text: hoursText(chosenMonth.values.waiting) },
            ],
          },
          {
            heading: CV.inContract,
            rows: [
              { label: CV.cip, text: hoursText(chosenMonth.values.cip) },
              { label: CV.normal, text: hoursText(chosenMonth.values.normal) },
            ],
          },
        ],
      }
    : null;

  // The same numbers as a table, in the same two groups.
  const table = {
    columns: [CV.month, CV.absorbed, CV.billing, CV.waiting, CV.total, CV.cip, CV.normal, CV.totalInside],
    rows: startedMonths.map((m) => [
      m.partial ?? m.fullName,
      formatNumber(m.values.absorbed),
      formatNumber(m.values.billing),
      formatNumber(m.values.waiting),
      formatNumber(m.total),
      formatNumber(m.values.cip),
      formatNumber(m.values.normal),
      formatNumber(m.inside),
    ]),
  };
  const yearFigures = range.started ? figuresWhere(workspace, { from: range.start, to: range.end }) : null;
  if (yearFigures) {
    table.totalRow = [
      `Year ${chosen}`,
      formatNumber(yearFigures.absorbed),
      formatNumber(yearFigures.passedToBilling),
      formatNumber(yearFigures.waitingForReview),
      formatNumber(yearFigures.absorbed + yearFigures.passedToBilling + yearFigures.waitingForReview),
      formatNumber(yearFigures.cipUsed),
      formatNumber(yearFigures.notExtra),
      formatNumber(yearFigures.cipUsed + yearFigures.notExtra),
    ];
  }

  // Where the absorbed hours went, by service category, largest first.
  const absorbed = yearFigures?.absorbed ?? 0;
  const categories = range.started
    ? breakdownWhere(workspace, { from: range.start, to: range.end }, 'category')
        .map((r) => ({ name: r.key, hours: r.figures.absorbed }))
        .filter((r) => r.hours > 0)
        .sort((x, y) => (x.name === NOT_GIVEN) - (y.name === NOT_GIVEN) || y.hours - x.hours || x.name.localeCompare(y.name))
    : [];
  const maxCategory = Math.max(0, ...categories.map((c) => c.hours));
  const where = {
    heading: `Where the ${formatNumber(absorbed)} absorbed ${absorbed === 1 ? 'hour' : 'hours'} went`,
    rows: categories.map((c) => ({ ...c, text: formatNumber(c.hours), widthPct: Math.max(2, Math.round((c.hours / maxCategory) * 78)) })),
    emptyText: categories.length === 0 ? CV.noAbsorbed : null,
  };

  const words = contractYearInWords(workspace, { year: chosen, asOf: maxDate(today, pos.term.start) });

  return {
    title: CV.title,
    datesText,
    year: chosen,
    years,
    monthsHeading: straddles ? `${CV.monthsHeading} year ${chosen} (${yearSpan(range)})` : `${CV.monthsHeading} ${yearSpan(range)}`,
    months,
    columns: months.length,
    abovePx,
    belowPx,
    monthPanel,
    pickMonthText: CV.pickMonth,
    table,
    legend: [
      {
        heading: CV.legendAbove,
        items: [
          { kind: 'absorbed', text: CV.legendAbsorbed },
          { kind: 'billing', text: CV.legendBilling },
          { kind: 'waiting', text: CV.legendWaiting },
        ],
      },
      {
        heading: CV.legendBelow,
        items: [
          { kind: 'cip', text: CV.legendCip },
          { kind: 'normal', text: CV.legendNormal },
        ],
      },
    ],
    where,
    wordsHeading: `Year ${chosen} in words`,
    words: words.ok ? words.sentences : [words.problem],
  };
}

// ---------------------------------------------------------------------------
// Reports (6a): which periods can be chosen

const R = SCREEN.reports;
const ym = (iso) => iso.slice(0, 7);
const nextMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
const monthLast = (month) => `${month}-${String(daysInMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7)))).padStart(2, '0')}`;

/**
 * The months of the contract that have started, newest first: every calendar
 * month the term touches, up to today's. "to date" on the one still running.
 */
export function reportMonths(workspace, today) {
  const { contractStart, termYears } = workspace.settings;
  const term = termRange(contractStart, termYears);
  if (today < term.start) return [];
  const months = [];
  for (let m = ym(term.start); m <= ym(minDate(today, term.end)); m = nextMonth(m)) {
    const end = minDate(monthLast(m), term.end);
    const running = today >= `${m}-01` && today < end;
    months.push({ value: m, label: running ? `${monthLabel(m)}, ${R.toDate}` : monthLabel(m), running });
  }
  return months.reverse();
}

/** The contract years that have started, newest first: "Year 1, 2026", "Year 2, 2027 to 2028, to date". */
export function reportYears(workspace, today) {
  const { contractStart, termYears } = workspace.settings;
  return yearRanges(contractStart, termYears)
    .filter((r) => r.start <= today)
    .map((r) => {
      const years = r.start.slice(0, 4) === r.end.slice(0, 4) ? r.start.slice(0, 4) : `${r.start.slice(0, 4)} to ${r.end.slice(0, 4)}`;
      const running = today < r.end;
      return { value: String(r.year), label: `${R.year} ${r.year}, ${years}${running ? `, ${R.toDate}` : ''}`, running };
    })
    .reverse();
}

/**
 * The monthly review #/reports opens: the last month that has ended, or the
 * current one in the contract's first month. Null before the contract starts.
 */
export function defaultReportMonth(workspace, today) {
  const months = reportMonths(workspace, today);
  if (months.length === 0) return null;
  const ended = months.find((m) => !m.running);
  return (ended ?? months[0]).value;
}

/**
 * What a Reports address shows, with the period filled in: the month or year
 * it names when that one can be chosen, otherwise the newest that can.
 * @returns {{ kind, month?: string|null, year?: number|null, periods: {value,label}[], fixed: boolean }}
 *   fixed: the address named a period that can't be chosen, so it was replaced
 */
export function reportChoice(workspace, route, today) {
  const kind = route.kind ?? 'month';
  if (kind === 'month') {
    const periods = reportMonths(workspace, today);
    const wanted = route.kind === null ? defaultReportMonth(workspace, today) : route.month;
    const month = periods.some((p) => p.value === wanted) ? wanted : (defaultReportMonth(workspace, today) ?? null);
    return { kind, month, periods, fixed: route.kind !== null && month !== route.month };
  }
  if (kind === 'year') {
    const periods = reportYears(workspace, today);
    const year = periods.some((p) => p.value === String(route.year)) ? route.year : periods[0] ? Number(periods[0].value) : null;
    return { kind, year, periods, fixed: year !== route.year };
  }
  if (kind === 'improvements') {
    const years = reportYears(workspace, today);
    const term = termRange(workspace.settings.contractStart, workspace.settings.termYears);
    const whole = { value: '', label: today < term.end ? `${R.wholeContract}, ${R.toDate}` : R.wholeContract };
    const periods = [whole, ...years];
    const year = route.year && years.some((p) => p.value === String(route.year)) ? route.year : null;
    return { kind, year, periods, fixed: (route.year ?? null) !== year };
  }
  return { kind, periods: [], fixed: false };
}

/** Who a report starts for: the whole contract for the customer, the others for our team. */
export const defaultAudience = (kind) => (kind === 'contract' ? 'customer' : 'internal');

/**
 * A bar's share of the longest bar in its list, from 0 to 1. The screen draws
 * it at that share of the room left beside its number, and never under 12px.
 */
export function barShare(hours, largest) {
  if (!(hours > 0) || !(largest > 0)) return 0;
  return Math.min(1, hours / largest);
}
