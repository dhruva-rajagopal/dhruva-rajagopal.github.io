// Reports (CLAUDE.md section 6, "Reports", and section 7A, "Reports (6a)").
// Pure functions, no DOM.
//
// Every report returns plain data: numbers, lists and sentences, never HTML.
// Every figure comes from totals.js; nothing is added up a second way here.
// Sentences come from fixed templates filled with computed numbers: no AI
// and no judgement words. Dates are written in words ("7 December 2026").
//
// A report is { title, subtitle, audienceLine, lead, sections, … }. Each
// section has a layout that says how it is drawn: the Reports screen
// (uiReports.js), the plain text (reportText) and the Excel file (csv.js,
// from the section named by `activityList`) all read the same sections, so
// they always say the same thing.
//
// Every report has an audience:
// - internal ("For our team only") shows everything;
// - customer says "Extra hours delivered" where internal says "Absorbed". It
//   leaves out people's names (in descriptions too: "a team member"), notes,
//   AI suggestions, history, evidence references, waiting and not-extra hours,
//   and CIP hours inside the allowance. Who asked is shown by role only.
//   Reference value is off unless the person turns it on. Team names stay.
// The whole-contract report never shows or counts CIP hours inside the
// allowance, whatever the audience. When CIP hours went above the allowance,
// it proves them with every CIP activity of that period, in order.
//
// Each function returns { ok: true, report } or { ok: false, problem }.

import {
  REPORT_FOOTER,
  REFERENCE_VALUE_TITLE,
  BILLING_FLAGS_LINE,
  REVIEWER_OWN_EFFORT_LINE,
  AUDIENCES,
  REPORT_TITLES,
  REPORT_WORDS as W,
  AI_SUGGESTION_LABEL,
  ABSORBED_HEADING,
  CUSTOMER_ABSORBED_HEADING,
  CLAUSE_NONE,
  CLAUSE_ALLOWANCE,
  STATUSES,
  NOT_GIVEN,
  ALLOWANCE_PERIODS,
  ALLOWANCE_WORDS,
  EVIDENCE_WORDS,
} from './content.js';
import { totalsSnapshot, figuresWhere, breakdownWhere, addVolumes, referenceValue } from './totals.js';
import { yearRanges, termRange, quarterOf, yearOf, isIsoDate, addDays, daysInMonth, daysInclusive, dayWords, rangeWords } from './contractYears.js';
import { baselineFor, activityCheckDate, displayNumber, orNotGiven, isDateNotGiven, allowanceOf } from './model.js';
import { includesReviewerOwnEffort } from './history.js';
import { knownNames, hideNames, isRoleOnly } from './promptBuilder.js';

const AUDIENCE_VALUES = AUDIENCES.map((a) => a.value);
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TREND_MONTHS = 6; // this month and the 5 before it
const LARGEST = 10;

// ---------------------------------------------------------------------------
// Wording helpers

/** 87.5 → "87.5", 2400 → "2,400". Hours are multiples of a quarter hour. */
export const formatNumber = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const formatMoney = (amount, currency) =>
  `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

/** "36,295 USD" for a whole amount, "36,295.50 USD" otherwise. */
export function formatMoneyShort(amount, currency) {
  return Number.isInteger(amount) ? `${formatNumber(amount)} ${currency}` : formatMoney(amount, currency);
}

/** "1 activity", "2 activities", "0 activities". */
export function plural(n, one, many = `${one}s`) {
  return `${formatNumber(n)} ${n === 1 ? one : many}`;
}
const hours = (n) => plural(n, 'hour');
const activities = (n) => plural(n, 'activity', 'activities');
const h = (n) => `${formatNumber(n)} h`;

/**
 * A share as a whole-number percentage: "under 1%" rather than 0% when there
 * is some, and "over 99%" rather than 100% when it is not all. Null when the
 * whole is 0.
 */
export function percentText(part, whole) {
  if (!(whole > 0)) return null;
  const p = (part / whole) * 100;
  if (part > 0 && p < 1) return 'under 1%';
  if (part < whole && p > 99) return 'over 99%';
  return `${Math.round(p)}%`;
}

/** "2026-03" → "March 2026". */
export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** "Not given" stays as it is; anything else starts with a small letter, unless it is an abbreviation ("IT manager"). */
function lowerFirst(text) {
  const t = String(text ?? '');
  return t.length > 1 && t[1] === t[1].toLowerCase() ? t[0].toLowerCase() + t.slice(1) : t;
}

/** "March", "March and May", "March, May and June". */
function listWords(words) {
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * Who asked, by role only, for the customer: the part after the first comma,
 * as in "Marta, Client security lead" → "the client security lead". With no
 * comma, or nothing after it, "the client", unless the text is a role itself
 * ("Client security lead"). A role can hold a name ("assistant to Meera"), so
 * the caller hides names in it too.
 */
export function requesterRole(requester) {
  const text = String(requester ?? '').trim();
  const comma = text.indexOf(',');
  const role = comma < 0 ? (isRoleOnly(text) ? text : '') : text.slice(comma + 1).trim();
  if (role === '') return W.theClient;
  const lower = lowerFirst(role);
  return /^the\s/i.test(lower) ? lower : `the ${lower}`;
}

const monthOfDate = (date) => date.slice(0, 7);
const monthEnd = (month) => {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
};
const previousMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
const nextMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
const minDate = (a, b) => (a < b ? a : b);
const maxDate = (a, b) => (a > b ? a : b);
const statusLabel = (value) => STATUSES.find((s) => s.value === value)?.label ?? value;

/** "7 December", with the year only when it is not `year`. */
function dayInYear(iso, year) {
  const [y, m, d] = iso.split('-').map(Number);
  return y === year ? `${d} ${MONTH_NAMES[m - 1]}` : dayWords(iso);
}
/** "October", with the year only when it is not `year`. */
function monthInYear(month, year) {
  const [y, m] = month.split('-').map(Number);
  return y === year ? MONTH_NAMES[m - 1] : monthLabel(month);
}
/** "19 October to 24 November", without the year when `withYear` is false and both are in one year. */
function whenWords(first, last, withYear) {
  if (!first) return null;
  if (withYear || first.slice(0, 4) !== last.slice(0, 4)) return first === last ? dayWords(first) : rangeWords(first, last);
  const a = dayInYear(first, Number(first.slice(0, 4)));
  const b = dayInYear(last, Number(last.slice(0, 4)));
  return first === last ? a : `${a} to ${b}`;
}
/** "14 Jan to 18 Feb", for the narrow proof table. */
function shortWhen(first, last) {
  const one = (iso) => `${Number(iso.slice(8, 10))} ${SHORT_MONTHS[Number(iso.slice(5, 7)) - 1]}${first.slice(0, 4) === last.slice(0, 4) ? '' : ` ${iso.slice(0, 4)}`}`;
  return first === last ? one(first) : `${one(first)} to ${one(last)}`;
}

// ---------------------------------------------------------------------------
// The CIP allowance in words

function periodWords(workspace) {
  const per = allowanceOf(workspace.settings).per;
  return ALLOWANCE_PERIODS.find((p) => p.value === per) ?? ALLOWANCE_PERIODS.find((p) => p.value === 'year');
}

// ---------------------------------------------------------------------------
// Shared pieces

/** Check the options every report takes. Returns a problem or null. */
function optionsProblem(workspace, { audience, asOf }) {
  if (!AUDIENCE_VALUES.includes(audience)) return `The audience must be ${AUDIENCE_VALUES.join(' or ')}.`;
  if (!isIsoDate(asOf)) return 'The "as of" date is missing. It must be a real date written as YYYY-MM-DD.';
  const term = termRange(workspace.settings.contractStart, workspace.settings.termYears);
  if (asOf < term.start) return `The contract starts on ${dayWords(term.start)}, after the "as of" date ${dayWords(asOf)}. There is nothing to report yet.`;
  return null;
}

/**
 * A reporting period: { from, to, end, label, toDate, asOf }. `to` is the last
 * day counted (the period end, or the as-of date when the period has not ended).
 */
function period(from, end, asOf, label) {
  const toDate = asOf < end;
  return { from, to: toDate ? asOf : end, end, label: toDate ? `${label}, to date` : label, toDate, asOf };
}

/** The approved baseline versions in force at any time in a period. */
function baselinesUsed(workspace, from, to) {
  const approved = workspace.baselines.filter((b) => b.status === 'approved').sort((a, b) => a.version - b.version);
  return approved
    .filter((b, i) => b.effectiveFrom <= to && !(approved[i + 1] && approved[i + 1].effectiveFrom <= from))
    .map((b) => ({ version: b.version, effectiveFrom: b.effectiveFrom, source: b.source }));
}

/** "Contract version 2 (from 1 July 2026) was used." or with several versions. */
function versionsText(versions) {
  if (versions.length === 0) return 'No approved contract list was in force in this period.';
  const one = (v, word) => `${word} ${v.version} (from ${dayWords(v.effectiveFrom)})`;
  if (versions.length === 1) return `${one(versions[0], 'Contract version')} was used.`;
  return `Contract ${listWords(versions.map((v, i) => one(v, i === 0 ? 'version' : 'version')))} were used.`;
}

function footer(workspace, p) {
  const versions = baselinesUsed(workspace, p.from, p.to);
  const asOfLine = `As of ${dayWords(p.asOf)}.`;
  const lines = [REPORT_FOOTER, versionsText(versions), asOfLine];
  return { text: lines.join(' '), lines, printLine: `${W.printFooter} ${asOfLine}`, baselineVersions: versions, asOf: p.asOf };
}

/** The baseline item a decision names, from the version in force on the activity's date. */
function clauseItem(workspace, activity) {
  const clause = activity.decision?.clause;
  if (!clause || clause === CLAUSE_NONE || clause === CLAUSE_ALLOWANCE) return null;
  const baseline = baselineFor(workspace.baselines, activityCheckDate(activity, workspace.effortLines));
  return baseline?.items.find((i) => i.id === clause) ?? baseline?.resourceUnits.find((r) => r.id === clause) ?? null;
}

/** The text of the clause a decision uses. */
function clauseTextFor(workspace, activity) {
  const clause = activity.decision?.clause;
  if (!clause) return null;
  if (clause === CLAUSE_NONE) return W.noItem;
  if (clause === CLAUSE_ALLOWANCE) return W.allowanceItem;
  const item = clauseItem(workspace, activity);
  if (!item) return null;
  return item.text ?? `${item.name}, counted per ${item.unit}`;
}

/** The line under a title in a list: "A1 Small enhancements…", or the words for no item. */
function clauseLine(workspace, activity) {
  const clause = activity.decision?.clause;
  if (!clause) return null;
  if (clause === CLAUSE_NONE || clause === CLAUSE_ALLOWANCE) return clauseTextFor(workspace, activity);
  const text = clauseTextFor(workspace, activity);
  return text ? `${clause} ${text}` : clause;
}

/** What the contract says, as the final report puts it: "Excluded in the contract: cloud policy design and governance". */
function contractWords(workspace, activity, { cipAbove = false } = {}) {
  if (cipAbove || activity.decision?.tag === 'CIP') return W.cipAbove;
  const clause = activity.decision?.clause;
  if (activity.decision?.tag === 'Out of contract') {
    if (clause === CLAUSE_NONE) return W.notMentioned;
    const item = clauseItem(workspace, activity);
    return item?.text ? `${W.excluded} ${lowerFirst(item.text)}` : W.notMentioned;
  }
  return clauseLine(workspace, activity);
}

/** Context shared by the parts of one report. */
function context(workspace, audience) {
  const names = knownNames(workspace);
  const customer = audience === 'customer';
  const snap = totalsSnapshot(workspace);
  return {
    workspace,
    snap,
    audience,
    customer,
    absorbedHeading: customer ? CUSTOMER_ABSORBED_HEADING : ABSORBED_HEADING,
    absorbedWord: customer ? W.extra : W.absorbed,
    absorbedWords: customer ? CUSTOMER_ABSORBED_HEADING.toLowerCase() : ABSORBED_HEADING.toLowerCase(),
    // Customer reports hide every name the page knows, also inside free text.
    text: (value) => (customer ? hideNames(value ?? '', names, { replacement: W.teamMember }) : (value ?? '')),
    activity: (id) => workspace.activities.find((a) => a.id === id),
    // The hours a customer may see on one activity: extra and billing, never CIP inside the allowance.
    shown: (f) => (customer ? f.absorbed + f.passedToBilling : f.allHours),
  };
}

/** The activity with a display number ("ACT-0007"). Numbers are unique in a ledger. */
const byNumber = (workspace, number) => workspace.activities.find((a) => displayNumber(a.number) === number);

/** Which activities a report may list: approved, and for internal reports also not extra. */
const listable = (ctx, activity) => activity.status === 'approved' || (!ctx.customer && activity.status === 'notExtra');

function evidenceOf(ctx, activity) {
  const types = activity.evidence.map((e) => e.type);
  if (ctx.customer) return { count: types.length, types: [...new Set(types)] };
  return { count: types.length, types: [...new Set(types)], items: activity.evidence.map((e) => ({ type: e.type, reference: e.reference, note: e.note ?? '' })) };
}

const evidenceWords = (activity) => [...new Set(activity.evidence.map((e) => EVIDENCE_WORDS[e.type] ?? lowerFirst(e.type)))].join(', ');

/** The tag as a list shows it. */
function tagLabel(ctx, activity, f) {
  if (activity.status === 'notExtra') return W.tagNormal;
  if (ctx.customer && activity.decision?.tag === 'CIP') return W.tagCipAbove;
  if (activity.decision?.tag === 'CIP' && f.cipUsed === 0 && f.cipOverAllowance > 0) return W.tagCipAbove;
  return activity.decision?.tag ?? null;
}

/** One activity in a report, with only the hours that match `filter`. */
function activityRow(ctx, activity, filter) {
  const ws = ctx.workspace;
  const only = { ...filter, activityIds: [activity.id] };
  const f = ctx.snap.figuresWhere(only);
  const dates = ctx.snap.datesWhere(only);
  const cipAbove = ctx.customer && activity.decision?.tag === 'CIP';
  const row = {
    number: displayNumber(activity.number),
    title: ctx.text(activity.title),
    line: cipAbove ? W.cipAbove : clauseLine(ws, activity),
    tagLabel: tagLabel(ctx, activity, f),
    whatWasDone: ctx.text(activity.description),
    type: activity.type,
    category: orNotGiven(activity.serviceCategory),
    reason: orNotGiven(activity.reasonCode),
    tag: activity.decision?.tag ?? null,
    // The customer sees the clause text, not the word NONE.
    clause: ctx.customer && activity.decision?.clause === CLAUSE_NONE ? null : (activity.decision?.clause ?? null),
    clauseText: clauseTextFor(ws, activity),
    hours: ctx.shown(f),
    absorbed: f.absorbed,
    passedToBilling: f.passedToBilling,
    firstDate: dates?.first ?? null,
    lastDate: dates?.last ?? null,
    decidedOn: activity.decision?.on ?? null,
    includesReviewerOwnEffort: includesReviewerOwnEffort(ws, activity.id),
    evidence: evidenceOf(ctx, activity),
  };
  if (!ctx.customer) {
    Object.assign(row, {
      activityId: activity.id,
      cipUsed: f.cipUsed,
      cipOverAllowance: f.cipOverAllowance,
      status: statusLabel(activity.status),
      notExtra: f.notExtra,
      createdBy: activity.createdBy ? `${activity.createdBy.name} (${activity.createdBy.team})` : null,
      decidedBy: activity.decision?.by?.name ?? null,
      reviewerNote: activity.decision?.note ?? null,
      aiSuggestion: activity.suggestion
        ? { label: AI_SUGGESTION_LABEL, tag: activity.suggestion.tag, clause: activity.suggestion.clause, reason: activity.suggestion.reason }
        : null,
      history: ws.history
        .filter((x) => x.activityId === activity.id)
        .map((x) => ({ at: x.at, by: x.by?.name ?? null, field: x.field, from: x.from, to: x.to, note: x.note ?? null })),
    });
  }
  return row;
}

/** The activities with hours the audience may see in a filter, largest first. */
function activityRows(ctx, filter, { keep = (f) => ctx.shown(f) > 0, order = 'hours' } = {}) {
  const rows = ctx.snap
    .breakdownWhere(filter, 'activity')
    .filter(({ key, figures }) => {
      const a = ctx.activity(key);
      return a && listable(ctx, a) && keep(figures, a);
    })
    .map(({ key }) => activityRow(ctx, ctx.activity(key), filter));
  if (order === 'number') rows.sort((x, y) => (x.number < y.number ? -1 : 1));
  else rows.sort((x, y) => y.hours - x.hours || (x.number < y.number ? -1 : 1));
  return rows;
}

function activityColumns(ctx) {
  return [
    { key: 'number', heading: W.activity, kind: 'text' },
    { key: 'title', heading: 'Title', kind: 'text' },
    { key: 'type', heading: 'Type', kind: 'text' },
    { key: 'category', heading: 'Service category', kind: 'text' },
    { key: 'reason', heading: 'Reason', kind: 'text' },
    { key: 'tag', heading: 'Tag', kind: 'text' },
    { key: 'clause', heading: 'Clause', kind: 'text' },
    { key: 'clauseText', heading: 'Clause text', kind: 'text' },
    { key: 'hours', heading: W.hours, kind: 'number' },
    { key: 'absorbed', heading: ctx.absorbedHeading, kind: 'number' },
    ...(ctx.customer ? [] : [{ key: 'cipUsed', heading: 'CIP hours within the allowance', kind: 'number' }]),
    { key: 'passedToBilling', heading: 'Hours passed to billing', kind: 'number' },
    ...(ctx.customer ? [] : [{ key: 'notExtra', heading: 'Not extra hours', kind: 'number' }]),
    { key: 'firstDate', heading: 'First date', kind: 'date' },
    { key: 'lastDate', heading: 'Last date', kind: 'date' },
    { key: 'decidedOn', heading: 'Decided on', kind: 'date' },
    { key: 'whatWasDone', heading: W.whatWasDone, kind: 'text' },
    { key: 'includesReviewerOwnEffort', heading: REVIEWER_OWN_EFFORT_LINE, kind: 'yesno' },
    { key: 'evidence', heading: 'Evidence', kind: 'evidence' },
    ...(ctx.customer
      ? []
      : [
          { key: 'status', heading: 'Status', kind: 'text' },
          { key: 'createdBy', heading: 'Created by', kind: 'text' },
          { key: 'decidedBy', heading: 'Decided by', kind: 'text' },
          { key: 'reviewerNote', heading: 'Reviewer note', kind: 'text' },
          { key: 'aiSuggestion', heading: 'AI suggestion (the reviewer decides)', kind: 'suggestion' },
        ]),
  ];
}

/** A section. Sections with nothing in them are left out of a report (see keepSections). */
function section(id, title, layout, rows, extra = {}) {
  return { id, title, layout, rows, ...extra };
}

/** The headline figures for an audience. */
function headlineOf(ctx, f) {
  const out = { absorbed: f.absorbed, outOfContract: f.outOfContract, cipOverAllowance: f.cipOverAllowance, passedToBilling: f.passedToBilling };
  if (!ctx.customer) Object.assign(out, { cipUsed: f.cipUsed, waitingForReview: f.waitingForReview, notExtra: f.notExtra });
  return out;
}

/** The figures on the contract line: in the contract (internal only) and beyond it. */
function sidesSection(ctx, f) {
  const rows = ctx.customer
    ? [
        { label: W.extra, side: 'beyond', kind: 'absorbed', hours: f.absorbed },
        { label: W.billing, side: 'beyond', kind: 'billing', hours: f.passedToBilling },
      ]
    : [
        { label: W.normalWork, side: 'inside', kind: 'normal', hours: f.notExtra },
        { label: W.cipUsed, side: 'inside', kind: 'cip', hours: f.cipUsed },
        { label: W.absorbed, side: 'beyond', kind: 'absorbed', hours: f.absorbed },
        { label: W.billing, side: 'beyond', kind: 'billing', hours: f.passedToBilling },
        { label: W.waiting, side: 'beyond', kind: 'waiting', hours: f.waitingForReview },
      ];
  return section('contract-line', W.contractLine, 'sides', rows.some((r) => r.hours > 0) ? rows : []);
}

/** A bar list of absorbed (extra) hours by one dimension. */
function barsBy(ctx, filter, by, title, extra = {}) {
  const rows = ctx.snap
    .breakdownWhere(filter, by)
    .filter(({ figures }) => figures.absorbed > 0)
    .map(({ key, figures }) => ({ label: key, hours: figures.absorbed }))
    // Largest absorbed first; "Not given" always last.
    .sort((x, y) => (x.label === NOT_GIVEN) - (y.label === NOT_GIVEN) || y.hours - x.hours || (x.label < y.label ? -1 : 1));
  return section(`by-${by}`, title, 'bars', rows, {
    columns: [
      { key: 'label', heading: { team: 'Team', type: 'Type', reason: 'Reason', category: 'Service category' }[by], kind: 'text' },
      { key: 'hours', heading: ctx.absorbedHeading, kind: 'number', bar: 'absorbed' },
    ],
    ...extra,
  });
}

/** A table of months: absorbed (with a bar), CIP hours (internal only) and billing. */
function monthTable(ctx, id, title, months) {
  const columns = [
    { key: 'label', heading: W.month, kind: 'text' },
    { key: 'absorbed', heading: ctx.customer ? W.extra : W.absorbed, kind: 'number', bar: 'absorbed' },
    ...(ctx.customer ? [] : [{ key: 'cip', heading: 'CIP hours', kind: 'number' }]),
    { key: 'billing', heading: 'Billing', kind: 'number' },
  ];
  const rows = months.map(({ label, f }) => ({ label, absorbed: f.absorbed, ...(ctx.customer ? {} : { cip: f.cipUsed }), billing: f.passedToBilling }));
  const any = months.some(({ f }) => f.absorbed + f.passedToBilling + (ctx.customer ? 0 : f.cipUsed) > 0);
  return section(id, title, 'table', any ? rows : [], { columns });
}

/** The reference value, when the audience may see it and there is a rate. */
function referenceValueOf(ctx, absorbed, show) {
  const visible = show ?? !ctx.customer;
  if (!visible || !(absorbed > 0)) return null; // no absorbed hours: no value line
  const value = referenceValue(absorbed, ctx.workspace.settings.rate);
  return value ? { label: REFERENCE_VALUE_TITLE, ...value } : null;
}

function referenceSection(value) {
  if (!value) return section('reference-value', REFERENCE_VALUE_TITLE, 'paragraphs', []);
  return section('reference-value', REFERENCE_VALUE_TITLE, 'paragraphs', [
    {
      text: `${formatMoneyShort(value.amount, value.currency)}: ${hours(value.hours)} at ${formatMoneyShort(value.rate, value.currency)} an hour. CIP hours within the allowance and hours passed to billing have no value here.`,
    },
  ]);
}

/** Every sentence in a report, in order: the lead and the words of each section. For tests and checks. */
function sentencesOf(report) {
  const out = [];
  const add = (x) => {
    if (!x) return;
    if (typeof x === 'string') out.push(x);
    else if (Array.isArray(x)) x.forEach(add);
    else out.push([x.strong, x.text, x.end].filter(Boolean).join(' '));
  };
  add(report.lead);
  for (const s of report.sections) {
    add(s.intro);
    if (s.layout === 'paragraphs') s.rows.forEach(add);
    if (s.layout === 'items') s.rows.forEach((r) => add(itemText(r)));
    if (s.layout === 'allowance') s.rows.forEach((r) => add(r.text));
    if (s.layout === 'proof') add(s.crossing?.text);
    (Array.isArray(s.note) ? s.note : [s.note]).forEach(add);
  }
  return out;
}

function done(ctx, kind, fields) {
  const s = ctx.workspace.settings;
  const report = {
    kind,
    audience: ctx.audience,
    audienceLine: AUDIENCES.find((a) => a.value === ctx.audience).label,
    projectName: s.projectName,
    clientName: s.clientName,
    providerName: s.providerName,
    ...fields,
    sections: fields.sections.filter((x) => x.rows.length > 0),
  };
  const list = fields.sections.find((x) => x.id === fields.activityList);
  report.activityTable = { columns: list.columns, rows: list.rows };
  report.asOf = report.period.asOf;
  report.sentences = sentencesOf(report);
  return { ok: true, report };
}

const itemText = (r) => `${r.number} ${r.title}: ${h(r.hours)}${r.after ?? ''}`;

/** The text for an empty period, by audience. */
function leadFor(ctx, f, label, count) {
  if (f.approvedHours === 0) return { strong: `No approved work is recorded for ${label}.` };
  if (f.absorbed === 0) return { strong: ctx.customer ? `No extra hours delivered are recorded for ${label}.` : `No absorbed hours were approved for ${label}.` };
  return { strong: `${ctx.absorbedWord}: ${hours(f.absorbed)}, on ${activities(count)}.` };
}

// ---------------------------------------------------------------------------
// The CIP allowance: where it stands, period by period, and the proof of hours above it

/** The CIP allowance of the period that holds `date`, with a mark for how far it has run. Internal only. */
function allowanceSection(ctx, date, { heading, markLabel, note }) {
  const pos = ctx.snap.cipAllowanceTo(date);
  if (allowanceOf(ctx.workspace.settings).hours === 0) return noAllowanceSection();
  if (!pos) return section('cip-allowance', W.cipAllowance, 'allowance', []);
  const share = percentText(pos.used, pos.allowance) ?? '0%';
  const of = pos.carriedIn > 0 ? `${formatNumber(pos.allowance)} available` : formatNumber(pos.allowance);
  const notes = [W.shownToTrack];
  if (pos.overAllowance > 0) notes.push(`${hours(pos.overAllowance)} went above the allowance and count as absorbed.`);
  if (note) notes.unshift(note(pos));
  return section('cip-allowance', heading(pos), 'allowance', [
    {
      used: pos.used,
      available: pos.allowance,
      above: pos.overAllowance,
      share,
      text: `${formatNumber(pos.used)} of ${of} CIP hours used (${share})`,
      mark: daysInclusive(pos.start, date) / daysInclusive(pos.start, pos.end),
      markLabel: markLabel(pos),
      periodName: pos.period.name,
    },
  ], { note: notes });
}

const noAllowanceSection = () => section('cip-allowance', W.cipAllowance, 'paragraphs', [{ text: 'This contract has no CIP allowance.' }]);

/** The CIP periods of one contract year: included, carried over, available, used, above. Internal only. */
function periodsSection(ctx, year, asOf) {
  const words = periodWords(ctx.workspace);
  const carry = allowanceOf(ctx.workspace.settings).carryOver !== 'none';
  const rows = ctx.snap
    .cipPeriods({ asOf })
    .filter((p) => p.year === year.year)
    .map((p) => ({ label: p.name, included: p.included, carriedIn: p.carriedIn, available: p.available, used: p.used + p.above, inside: p.used, above: p.above, ended: p.ended, carriedOn: p.carriedOn, leftSoFar: p.leftSoFar }));
  const f = ctx.snap.figuresWhere({ from: year.start, to: minDate(year.end, asOf) });
  const all = f.cipUsed + f.cipOverAllowance;
  const intro =
    f.cipOverAllowance > 0
      ? { strong: `${hours(f.cipOverAllowance)} of CIP went above the allowance.`, text: `${formatNumber(f.cipUsed)} of the ${formatNumber(all)} hours were inside it.` }
      : { strong: `All ${formatNumber(all)} CIP hours were inside the allowance.` };
  const last = rows.at(-1);
  let tail;
  const noun = words.noun;
  if (!carry) tail = `Hours left in one ${noun} are not added to the next.`;
  else if (last && !last.ended) tail = `${hours(last.leftSoFar)} ${last.leftSoFar === 1 ? 'is' : 'are'} left so far in ${last.label}.`;
  else if (last && allowanceOf(ctx.workspace.settings).carryOver === 'contractYear') tail = `The ${hours(last.carriedOn)} left in ${last.label} end with the contract year.`;
  else if (last && year.year < ctx.workspace.settings.termYears) tail = `The ${hours(last.carriedOn)} left in ${last.label} carry over into contract year ${year.year + 1}.`;
  else if (last) tail = `The ${hours(last.carriedOn)} left in ${last.label} end with the contract.`;
  const label = noun.charAt(0).toUpperCase() + noun.slice(1);
  return section('cip-periods', `CIP hours, contract year ${year.year}`, 'periods', all > 0 || rows.length > 0 ? rows : [], {
    intro,
    carry,
    columns: [
      { key: 'label', heading: label, kind: 'text' },
      { key: 'included', heading: W.included, kind: 'number' },
      ...(carry
        ? [
            { key: 'carriedIn', heading: W.carriedOver, kind: 'number' },
            { key: 'available', heading: W.available, kind: 'number' },
          ]
        : []),
      { key: 'used', heading: W.used, kind: 'number', unit: 'h' },
      { key: 'above', heading: W.aboveTheAllowance, kind: 'number', unit: 'h' },
    ],
    total: { label: W.total, included: rows.reduce((t, r) => t + r.included, 0), used: all, above: f.cipOverAllowance },
    note: [W.periodsGreen, tail].filter(Boolean).join(' '),
  });
}

/**
 * The proof of CIP hours above the allowance in one period: every CIP
 * activity of the period once, in the order the work was done, with the
 * running total, the point where the allowance ran out and the hours above.
 * With a carry-over, what was available and why, and a table of the periods
 * up to there (figures only).
 */
function proofSection(ctx, p, asOf) {
  const ws = ctx.workspace;
  const words = periodWords(ws);
  const allowance = allowanceOf(ws.settings);
  const fill = ctx.snap.cipFill(p.index, asOf);
  const to = minDate(p.end, asOf);
  // One row per activity, in the order of its first hours in the period.
  const byActivity = new Map();
  for (const entry of fill) {
    const known = byActivity.get(entry.activityId) ?? { activityId: entry.activityId, number: entry.number, inside: 0, above: 0, first: entry.date, last: entry.date };
    known.inside += entry.inside;
    known.above += entry.above;
    if (entry.date > known.last) known.last = entry.date;
    byActivity.set(entry.activityId, known);
  }
  const crossingEntry = fill.find((e) => e.above > 0) ?? null;
  let crossed = false;
  const rows = [...byActivity.values()].map((x) => {
    const a = ctx.activity(x.activityId);
    const f = ctx.snap.figuresWhere({ from: p.start, to, activityIds: [x.activityId] });
    const running = ctx.snap.figuresWhere({ from: p.start, to, activityIds: [...byActivity.keys()].slice(0, [...byActivity.keys()].indexOf(x.activityId) + 1) });
    // The line stands where the running total passes what was available. An activity can have
    // hours on both sides of the day the allowance ran out, so the note below the table says which.
    const crossesHere = !crossed && running.cipUsed + running.cipOverAllowance > p.available;
    if (crossesHere) crossed = true;
    return {
      number: displayNumber(a.number),
      title: ctx.text(a.title),
      when: shortWhen(x.first, x.last),
      hours: f.cipUsed + f.cipOverAllowance,
      running: running.cipUsed + running.cipOverAllowance,
      inside: f.cipUsed,
      above: f.cipOverAllowance,
      crossesHere,
    };
  });
  const total = ctx.snap.figuresWhere({ from: p.start, to });
  const all = total.cipUsed + total.cipOverAllowance;
  const name = allowance.per === 'year' ? `contract year ${p.year}` : p.name;
  const intro = [
    {
      text: `${formatNumber(all)} CIP hours were delivered. The contract includes ${formatNumber(p.included)} ${words.label}${p.carriedIn > 0 ? `, and ${formatNumber(p.carriedIn)} were carried over from earlier ${words.plural}` : ''}, so`,
      end: `${hours(total.cipOverAllowance)} ${total.cipOverAllowance === 1 ? 'is' : 'are'} extra.`,
    },
    { text: W.runningOrder },
  ];
  // The proof of the hours carried in: only when some were.
  const carryRows =
    allowance.carryOver === 'none' || !(p.carriedIn > 0)
      ? []
      : ctx.snap
          .cipPeriods({ asOf })
          .filter((q) => q.index <= p.index && (allowance.carryOver === 'contract' || q.year === p.year))
          .map((q) => ({ label: q.name, included: q.included, carriedIn: q.carriedIn, available: q.available, used: q.used + q.above, above: q.above }));
  const crossing = crossingEntry
    ? { text: `The allowance of ${hours(p.available)} was used up here, in ${monthLabel(monthOfDate(crossingEntry.date))}` }
    : null;
  const partly = rows.filter((r) => r.inside > 0 && r.above > 0);
  const oneCrossing = partly.length === 1 && partly[0].crossesHere;
  return section(`cip-proof-${p.index}`, `All CIP hours, ${name}`, 'proof', rows, {
    periodName: p.name,
    included: p.included,
    carriedIn: p.carriedIn,
    available: p.available,
    bandText: p.carriedIn > 0 ? `${h(p.included)} for ${p.name} and ${h(p.carriedIn)} carried over from earlier ${words.plural}` : `${h(p.included)} included in the contract`,
    intro,
    carryRows,
    carryColumns: [
      { key: 'label', heading: words.noun.charAt(0).toUpperCase() + words.noun.slice(1), kind: 'text' },
      { key: 'included', heading: W.included, kind: 'number' },
      { key: 'carriedIn', heading: W.carriedOver, kind: 'number' },
      { key: 'available', heading: W.available, kind: 'number' },
      { key: 'used', heading: W.used, kind: 'number' },
      { key: 'above', heading: W.aboveTheAllowance, kind: 'number' },
    ],
    columns: [
      { key: 'number', heading: W.number, kind: 'text' },
      { key: 'title', heading: W.improvement, kind: 'text' },
      { key: 'when', heading: W.when, kind: 'text' },
      { key: 'hours', heading: W.hours, kind: 'number' },
      { key: 'running', heading: W.running, kind: 'number' },
      { key: 'above', heading: W.above, kind: 'number', unit: 'h', blankZero: true },
    ],
    crossing,
    total: { label: W.total, hours: all, above: total.cipOverAllowance },
    note: partly.map((r) => `${r.number} ${oneCrossing ? 'crossed the allowance part of the way through' : `has hours from before and after the allowance ran out on ${dayWords(crossingEntry.date)}`}: ${formatNumber(r.inside)} of its ${formatNumber(r.hours)} hours were inside it and ${formatNumber(r.above)} ${r.above === 1 ? 'is' : 'are'} above it.`),
  });
}

/** Proof sections for every period that went above the allowance between from and to. */
function proofSections(ctx, from, to, asOf) {
  return ctx.snap
    .cipPeriods({ asOf })
    .filter((p) => p.above > 0 && p.start <= to && p.end >= from)
    .map((p) => proofSection(ctx, p, asOf));
}

// ---------------------------------------------------------------------------
// Monthly review

/**
 * @param {{ month: string, asOf: string, audience?: 'internal'|'customer', showReferenceValue?: boolean }} options
 *   month: "YYYY-MM". asOf: the caller's local date (YYYY-MM-DD).
 */
export function serviceReviewPack(workspace, { month, asOf, audience = 'internal', showReferenceValue } = {}) {
  const problem = optionsProblem(workspace, { audience, asOf });
  if (problem) return { ok: false, problem };
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, problem: 'The month must be written as YYYY-MM, such as 2026-03.' };
  const { contractStart, termYears } = workspace.settings;
  const term = termRange(contractStart, termYears);
  const label = monthLabel(month);
  if (monthEnd(month) < term.start || `${month}-01` > term.end) {
    return { ok: false, problem: `${label} is outside the contract term (${dayWords(term.start)} to ${dayWords(term.end)}).` };
  }
  if (`${month}-01` > asOf) return { ok: false, problem: `${label} has not started yet (as of ${dayWords(asOf)}).` };

  const ctx = context(workspace, audience);
  const year = Number(month.slice(0, 4));
  const p = period(maxDate(`${month}-01`, term.start), minDate(monthEnd(month), term.end), asOf, label);
  const filter = { from: p.from, to: p.to };
  const f = ctx.snap.figuresWhere(filter);
  const rows = activityRows(ctx, filter);

  // The lead, with last month's figure.
  const lead = leadFor(ctx, f, p.label, rows.filter((r) => r.absorbed > 0).length);
  const prev = previousMonth(month);
  if (monthEnd(prev) >= term.start) {
    const before = ctx.snap.figuresWhere({ from: maxDate(`${prev}-01`, term.start), to: monthEnd(prev) });
    lead.text = `In ${monthInYear(prev, year)} it was ${formatNumber(before.absorbed)}.`;
  }

  // The CIP allowance of the period this month is in (our team only).
  const allowance = ctx.customer
    ? section('cip-allowance', W.cipAllowance, 'allowance', [])
    : allowanceSection(ctx, p.to, {
        heading: (pos) => (pos.per === 'year' ? `${W.cipAllowance}, contract year ${pos.year}` : `${W.cipAllowance}, ${pos.period.name}`),
        markLabel: () => (p.toDate ? dayInYear(p.to, year) : `End of ${MONTH_NAMES[Number(month.slice(5, 7)) - 1]}`),
      });

  // This month and the 5 before it, inside the contract term.
  const trend = [];
  for (let m = month, i = 0; i < TREND_MONTHS && monthEnd(m) >= term.start; m = previousMonth(m), i += 1) {
    const from = maxDate(`${m}-01`, term.start);
    const to = minDate(monthEnd(m), asOf);
    trend.unshift({ label: m === month && p.toDate ? `${monthLabel(m)}, to date` : monthLabel(m), f: ctx.snap.figuresWhere({ from, to }) });
  }

  // Added to earlier months: hours dated before this month on activities decided this month.
  const earlier = { to: addDays(p.from, -1) };
  const decidedHere = workspace.activities.filter((a) => listable(ctx, a) && a.decision?.on >= `${month}-01` && a.decision?.on <= monthEnd(month));
  const added = decidedHere
    .map((a) => {
      const months = ctx.snap
        .breakdownWhere({ ...earlier, activityIds: [a.id] }, 'month')
        .filter(({ figures }) => ctx.shown(figures) > 0)
        .map(({ key }) => key)
        .sort();
      if (months.length === 0) return null;
      const row = activityRow(ctx, a, earlier);
      return { number: row.number, title: row.title, hours: row.hours, months, decidedOn: row.decidedOn, after: ` in ${listWords(months.map((m) => monthInYear(m, year)))}, decided on ${dayInYear(row.decidedOn, year)}` };
    })
    .filter(Boolean)
    .sort((x, y) => (x.number < y.number ? -1 : 1));
  const addedMonths = [...new Set(added.flatMap((x) => x.months))].sort();
  const addedTotal = ctx.shown(ctx.snap.figuresWhere({ ...earlier, activityIds: decidedHere.map((a) => a.id) }));
  const addedIntro =
    addedMonths.length === 1
      ? `Decisions made in ${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} added ${hours(addedTotal)} to ${monthInYear(addedMonths[0], year)}. The ${monthInYear(addedMonths[0], year)} figures now include them.`
      : `Decisions made in ${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} added ${hours(addedTotal)} to ${listWords(addedMonths.map((m) => monthInYear(m, year)))}. The figures for those months now include them.`;

  // Still waiting for a decision (our team only), whatever its date, oldest first.
  const waiting = ctx.customer ? [] : waitingItems(ctx, asOf);
  const waitingHours = waiting.length > 0 ? ctx.snap.figuresWhere({ to: asOf, activityIds: waiting.map((w) => w.activityId) }).waitingForReview : 0;

  const value = referenceValueOf(ctx, f.absorbed, showReferenceValue);
  const reportFooter = footer(workspace, p);
  return done(ctx, 'serviceReviewPack', {
    title: `${REPORT_TITLES.serviceReviewPack}: ${p.label}`,
    subtitle: null,
    period: p,
    headline: { ...headlineOf(ctx, f) },
    noApprovedWork: f.approvedHours === 0,
    lead,
    sections: [
      sidesSection(ctx, f),
      allowance,
      section('activities', W.whatWasDone, 'list', rows, { columns: activityColumns(ctx) }),
      monthTable(ctx, 'trend', W.trend, trend),
      barsBy(ctx, filter, 'team', W.byTeam, { pair: 'breakdowns' }),
      barsBy(ctx, filter, 'category', W.byCategory, { pair: 'breakdowns' }),
      section('added-to-earlier-months', W.addedEarlier, 'items', added, { intro: added.length > 0 ? addedIntro : null }),
      section('waiting', `${W.stillWaiting}: ${hours(waitingHours)}`, 'items', waiting),
      referenceSection(value),
    ],
    activityList: 'activities',
    referenceValue: value,
    footer: reportFooter,
    printTitle: `${workspace.settings.clientName}, monthly review, ${p.toDate ? `${label} to ${dayWords(asOf)}` : label}`,
  });
}

/** Everything waiting for review (submitted or sent back), whatever its date, oldest first. Internal only. */
function waitingItems(ctx, asOf) {
  const ws = ctx.workspace;
  return ws.activities
    .filter((a) => a.status === 'submitted' || a.status === 'sentBack')
    .map((a) => ({ a, date: activityCheckDate(a, ws.effortLines) }))
    .sort((x, y) => (x.date ?? '9999-12-31').localeCompare(y.date ?? '9999-12-31') || x.a.number - y.a.number)
    .map(({ a, date }) => ({
      activityId: a.id,
      number: displayNumber(a.number),
      title: a.title,
      status: statusLabel(a.status),
      date: isDateNotGiven(a.trigger?.date) ? null : date,
      hours: ctx.snap.figuresWhere({ to: asOf, activityIds: [a.id] }).waitingForReview,
      after: a.status === 'sentBack' ? `, sent back with a question to ${a.createdBy?.name ?? 'the lead'}` : `, submitted by ${a.createdBy?.name ?? 'the lead'}`,
      question: a.status === 'sentBack' ? (a.decision?.note ?? null) : null,
    }));
}

// ---------------------------------------------------------------------------
// Contract year

/**
 * @param {{ year: number, asOf: string, audience?: 'internal'|'customer', showReferenceValue?: boolean }} options
 */
export function contractYearSummary(workspace, { year, asOf, audience = 'internal', showReferenceValue } = {}) {
  const problem = optionsProblem(workspace, { audience, asOf });
  if (problem) return { ok: false, problem };
  const { contractStart, termYears } = workspace.settings;
  const range = Number.isInteger(year) ? yearRanges(contractStart, termYears)[year - 1] : undefined;
  if (!range) return { ok: false, problem: `The contract has ${plural(termYears, 'year')}. Choose a year from 1 to ${termYears}.` };
  if (range.start > asOf) return { ok: false, problem: `Contract year ${year} starts on ${dayWords(range.start)}. It has not started yet (as of ${dayWords(asOf)}).` };

  const ctx = context(workspace, audience);
  const p = period(range.start, range.end, asOf, `Contract year ${year}`);
  const filter = { from: p.from, to: p.to };
  const f = ctx.snap.figuresWhere(filter);
  const all = activityRows(ctx, filter);
  const count = all.filter((r) => r.absorbed > 0).length;
  const label = `contract year ${year}${p.toDate ? ' to date' : ''}`;
  const lead =
    f.approvedHours === 0
      ? { strong: `No approved work is recorded for ${label}.` }
      : f.absorbed === 0
        ? { strong: ctx.customer ? `No extra hours delivered are recorded for ${label}.` : `No absorbed hours were approved for ${label}.` }
        : { strong: ctx.customer ? `${formatNumber(f.absorbed)} extra ${f.absorbed === 1 ? 'hour' : 'hours'} delivered, on ${activities(count)}.` : `${hours(f.absorbed)} absorbed, on ${activities(count)}.` };

  // The CIP allowance (our team only): one bar for a yearly allowance, a table of periods otherwise.
  const per = allowanceOf(workspace.settings).per;
  let cip = section('cip-allowance', W.cipAllowance, 'allowance', []);
  if (!ctx.customer && per === 'year') {
    cip = allowanceSection(ctx, p.to, {
      heading: () => W.cipAllowance,
      markLabel: () => dayInYear(p.to, Number(p.to.slice(0, 4))),
      note: (pos) => {
        if (!p.toDate) return `${hours(pos.remaining)} ${pos.remaining === 1 ? 'was' : 'were'} not used.`;
        const left = daysInclusive(p.to, range.end) - 1;
        return `${hours(pos.remaining)} ${pos.remaining === 1 ? 'is' : 'are'} left, with ${plural(left, 'day')} to go.`;
      },
    });
    cip.note = cip.note?.filter((n) => n !== W.shownToTrack);
  } else if (!ctx.customer) cip = allowanceOf(workspace.settings).hours === 0 ? noAllowanceSection() : periodsSection(ctx, range, asOf);

  const months = [];
  for (let m = monthOfDate(p.from); `${m}-01` <= p.to; m = nextMonth(m)) {
    months.push({ label: monthLabel(m), f: ctx.snap.figuresWhere({ from: maxDate(`${m}-01`, p.from), to: minDate(monthEnd(m), p.to) }) });
  }

  // Top 10: beyond the contract, and (our team only) by CIP hours.
  const topBeyond = activityRows(ctx, filter, { keep: (x) => x.absorbed > 0 })
    .map((r) => ({ ...r, hours: r.absorbed, line: r.tag === 'CIP' ? W.cipAbove : r.line }))
    .sort((x, y) => y.hours - x.hours || (x.number < y.number ? -1 : 1))
    .slice(0, LARGEST);
  const sameYear = new Set(all.flatMap((r) => [r.firstDate, r.lastDate]).filter(Boolean).map((d) => d.slice(0, 4))).size <= 1;
  const topCip = ctx.customer
    ? []
    : activityRows(ctx, filter, { keep: (x) => x.cipUsed + x.cipOverAllowance > 0 })
        .map((r) => {
          const all2 = r.cipUsed + r.cipOverAllowance;
          return { ...r, hours: all2, line: `${whenWords(r.firstDate, r.lastDate, !sameYear)}, ${r.cipOverAllowance > 0 ? `${h(r.cipOverAllowance)} ${W.aboveAllowance}` : W.withinAllowance}` };
        })
        .sort((x, y) => y.hours - x.hours || (x.number < y.number ? -1 : 1))
        .slice(0, LARGEST);

  // How well it is proven: approved activities (not normal contract work) with evidence beyond the request.
  const proven = all.filter((r) => (ctx.customer ? true : r.status === statusLabel('approved')));
  const withMore = proven.filter((r) => r.evidence.types.some((t) => t !== 'Request')).length;

  const value = referenceValueOf(ctx, f.absorbed, showReferenceValue);
  const heading = ctx.customer ? W.extraBy : W.absorbedBy;
  return done(ctx, 'contractYearSummary', {
    title: `${REPORT_TITLES.contractYearSummary} ${year}${p.toDate ? ', to date' : ''}`,
    subtitle: rangeWords(p.from, p.to),
    period: p,
    headline: headlineOf(ctx, f),
    noApprovedWork: f.approvedHours === 0,
    lead,
    evidenceCoverage: { activities: proven.length, withEvidenceBeyondRequest: withMore, share: percentText(withMore, proven.length) },
    sections: [
      sidesSection(ctx, f),
      cip,
      monthTable(ctx, 'by-month', W.monthByMonth, months),
      barsBy(ctx, filter, 'category', heading.category, { pair: 'breakdowns' }),
      barsBy(ctx, filter, 'reason', heading.reason, { pair: 'breakdowns' }),
      barsBy(ctx, filter, 'team', heading.team, { pair: 'more-breakdowns', more: W.showTeamType }),
      barsBy(ctx, filter, 'type', heading.type, { pair: 'more-breakdowns', more: W.showTeamType }),
      section('top-beyond', W.topTen, 'list', topBeyond, { columns: activityColumns(ctx), choice: ctx.customer ? null : { group: 'top', label: W.topBeyond }, compact: true }),
      section('top-cip', W.topTen, 'list', topCip, { columns: activityColumns(ctx), choice: { group: 'top', label: W.topCip }, compact: true }),
      section('activities', W.everyActivity, 'list', all, { columns: activityColumns(ctx), more: W.showEveryActivity }),
      ...(ctx.customer ? proofSections(ctx, p.from, p.to, asOf) : []),
      section('proven', W.proven, 'paragraphs', proven.length > 0 ? [{ text: `${formatNumber(withMore)} of ${formatNumber(proven.length)} approved ${proven.length === 1 ? 'activity' : 'activities'} (${percentText(withMore, proven.length) ?? '0%'}) ${withMore === 1 ? 'has' : 'have'} evidence beyond the request, such as an approval or a change record.` }] : []),
      referenceSection(value),
    ],
    activityList: 'activities',
    referenceValue: value,
    footer: footer(workspace, p),
    printTitle: `${workspace.settings.clientName}, contract year ${year}, ${p.toDate ? `to ${dayWords(asOf)}` : rangeWords(p.from, p.to)}`,
  });
}

// ---------------------------------------------------------------------------
// One contract year in words (the Contract view, internal)

/**
 * Up to four sentences about one contract year, for the Contract view:
 * absorbed hours and the month with the most, CIP used against the allowance
 * with how much of the year is gone, billing and waiting, and the reference
 * value. Internal wording. Fixed templates, computed numbers.
 * @param {{ year: number, asOf: string }} options
 * @returns {{ ok: true, sentences: string[] } | { ok: false, problem: string }}
 */
export function contractYearInWords(workspace, { year, asOf } = {}) {
  const problem = optionsProblem(workspace, { audience: 'internal', asOf });
  if (problem) return { ok: false, problem };
  const { contractStart, termYears, rate } = workspace.settings;
  const range = Number.isInteger(year) ? yearRanges(contractStart, termYears)[year - 1] : undefined;
  if (!range) return { ok: false, problem: `The contract has ${plural(termYears, 'year')}. Choose a year from 1 to ${termYears}.` };
  if (range.start > asOf) return { ok: true, sentences: [`Contract year ${year} starts on ${dayWords(range.start)}. It has not started yet.`] };

  const to = minDate(range.end, asOf);
  const ended = asOf >= range.end;
  const filter = { from: range.start, to };
  const snap = totalsSnapshot(workspace);
  const f = snap.figuresWhere(filter);
  const sentences = [];

  // 1. Absorbed hours and the month with the most
  if (f.absorbed === 0) {
    sentences.push(`No absorbed hours were approved in contract year ${year}${ended ? '' : ' to date'}.`);
  } else {
    const months = snap.breakdownWhere(filter, 'month').filter((m) => m.figures.absorbed > 0);
    const most = Math.max(...months.map((m) => m.figures.absorbed));
    const top = months.filter((m) => m.figures.absorbed === most).map((m) => m.key).sort();
    const names = top.map((m) => MONTH_NAMES[Number(m.slice(5, 7)) - 1]);
    const verb = f.absorbed === 1 ? 'was' : 'were';
    let line = `${hours(f.absorbed)} of work outside the contract ${verb} absorbed.`;
    if (months.length > 1) line += ` ${listWords(names)} had the most, with ${hours(most)}${top.length > 1 ? ' each' : ''}.`;
    sentences.push(line);
  }

  // 2. CIP used against the allowance, and how much of the year is gone
  const allowance = allowanceOf(workspace.settings);
  const words = periodWords(workspace);
  if (allowance.hours === 0) {
    sentences.push('This contract has no CIP allowance.');
  } else {
    const gone = ended ? null : percentText(daysInclusive(range.start, asOf), daysInclusive(range.start, range.end));
    if (allowance.per === 'year') {
      const limit = snap.cipAllowanceTo(to).allowance;
      const share = percentText(f.cipUsed, limit) ?? '0%';
      sentences.push(
        ended
          ? `${formatNumber(f.cipUsed)} of ${formatNumber(limit)} CIP hours were used (${share}).`
          : `${formatNumber(f.cipUsed)} of ${formatNumber(limit)} CIP hours are used (${share}), with ${gone} of the year gone.`,
      );
    } else {
      const all = f.cipUsed + f.cipOverAllowance;
      sentences.push(
        ended
          ? `${formatNumber(all)} CIP hours were used, against ${formatNumber(allowance.hours)} ${words.label}.`
          : `${formatNumber(all)} CIP hours are used, against ${formatNumber(allowance.hours)} ${words.label}, with ${gone} of the year gone.`,
      );
    }
    if (f.cipOverAllowance > 0) {
      sentences.push(`${hours(f.cipOverAllowance)} of CIP went over the ${words.adjective} allowance and count as absorbed.`);
    }
  }

  // 3. Billing and waiting
  const billing = f.passedToBilling === 0 ? 'No hours were passed to billing' : `${hours(f.passedToBilling)} ${f.passedToBilling === 1 ? 'was' : 'were'} passed to billing`;
  const waiting = f.waitingForReview === 0 ? 'none are waiting for review' : `${hours(f.waitingForReview)} ${f.waitingForReview === 1 ? 'is' : 'are'} waiting for review`;
  sentences.push(`${billing}, and ${waiting}.`);

  // 4. Reference value, only for absorbed hours and only with a rate
  const value = f.absorbed > 0 ? referenceValue(f.absorbed, rate) : null;
  if (value) {
    sentences.push(`${REFERENCE_VALUE_TITLE}: ${formatMoneyShort(value.amount, value.currency)} (${hours(value.hours)} at ${formatMoneyShort(value.rate, value.currency)}).`);
  }
  return { ok: true, sentences };
}

// ---------------------------------------------------------------------------
// Whole contract (the final report; for the customer by default)

/**
 * Each contract year side by side, the 10 largest activities by extra hours,
 * then every activity beyond the contract in full, largest first, and the
 * proof of CIP hours above the allowance. CIP hours inside the allowance are
 * never shown or counted here, whatever the audience.
 * @param {{ asOf: string, audience?: 'internal'|'customer', showReferenceValue?: boolean }} options
 */
export function contractSummary(workspace, { asOf, audience = 'customer', showReferenceValue } = {}) {
  const problem = optionsProblem(workspace, { audience, asOf });
  if (problem) return { ok: false, problem };
  const { contractStart, termYears, clientName } = workspace.settings;
  const term = termRange(contractStart, termYears);
  const ctx = context(workspace, audience);
  const p = period(term.start, term.end, asOf, `${dayWords(term.start)} to ${dayWords(term.end)}`);
  const filter = { from: p.from, to: p.to };
  const f = ctx.snap.figuresWhere(filter);
  const words = periodWords(workspace);
  const allowance = allowanceOf(workspace.settings);

  // Every activity beyond the contract, largest first: only its extra hours.
  const extraRows = activityRows(ctx, filter, { keep: (x) => x.absorbed > 0 })
    .map((r) => ({ ...r, hours: r.absorbed }))
    .sort((x, y) => y.hours - x.hours || (x.number < y.number ? -1 : 1));
  const full = extraRows.map((r) => fullRow(ctx, byNumber(workspace, r.number), filter));
  const lead =
    f.absorbed === 0
      ? { strong: ctx.customer ? `No extra hours delivered are recorded for the contract${p.toDate ? ' to date' : ''}.` : `No absorbed hours were approved for the contract${p.toDate ? ' to date' : ''}.` }
      : {
          strong: ctx.customer
            ? `${formatNumber(f.absorbed)} extra ${f.absorbed === 1 ? 'hour was' : 'hours were'} delivered, on ${activities(full.length)}.`
            : `${formatNumber(f.absorbed)} ${f.absorbed === 1 ? 'hour was' : 'hours were'} absorbed, on ${activities(full.length)}.`,
          text: W.notBilled,
        };

  // Each contract year side by side.
  const years = yearRanges(contractStart, termYears).map((y) => {
    if (y.start > asOf) return { label: `Year ${y.year}`, notStarted: true, absorbed: null, billing: null };
    const to = minDate(y.end, asOf);
    const fy = ctx.snap.figuresWhere({ from: y.start, to });
    return { label: asOf < y.end ? `Year ${y.year}, to ${dayInYear(asOf, Number(y.start.slice(0, 4)))}` : `Year ${y.year}`, absorbed: fy.absorbed, billing: fy.passedToBilling };
  });
  const yearsSection = section('years', W.years, 'table', f.absorbed + f.passedToBilling > 0 ? years : [], {
    columns: [
      { key: 'label', heading: W.contractYear, kind: 'text' },
      { key: 'absorbed', heading: ctx.customer ? W.extraHours : W.absorbed, kind: 'number', bar: 'absorbed' },
      { key: 'billing', heading: W.billing, kind: 'number' },
    ],
    total: years.filter((y) => !y.notStarted).length > 1 ? { label: W.total, absorbed: f.absorbed, billing: f.passedToBilling } : null,
  });

  // Where the extra hours come from, when CIP went above the allowance.
  const split = section('split', W.split, 'bars', f.cipOverAllowance > 0 ? [
    { label: W.outOrNotMentioned, hours: f.outOfContract },
    { label: W.cipAbove, hours: f.cipOverAllowance },
  ] : [], { columns: [{ key: 'label', heading: '', kind: 'text' }, { key: 'hours', heading: ctx.absorbedHeading, kind: 'number', bar: 'absorbed' }] });

  const proofs = proofSections(ctx, p.from, p.to, asOf);
  const largest = full.slice(0, LARGEST).map((r, i) => ({ ...r, rank: i + 1, line: r.contract }));
  const largestNote = full.length === 0 ? null : `All ${activities(full.length)} follow in full${proofs.length > 0 ? ', then all CIP hours' : ''}.`;

  // How the hours are counted.
  const versions = baselinesUsed(workspace, p.from, p.to);
  const cipAbove = f.cipOverAllowance > 0;
  const counted = [
    { strong: ctx.customer ? W.extraHours : 'Absorbed hours', text: `are work the contract excludes or does not mention, and CIP hours above the ${words.adjective} allowance.` },
    allowance.hours === 0
      ? { text: 'This contract has no CIP allowance.' }
      : {
          strong: 'CIP hours',
          text: `are continual improvement work, included up to ${formatNumber(allowance.hours)} hours ${words.label}. ${allowance.carryOver === 'none' ? '' : `${ALLOWANCE_WORDS.carryLine[allowance.carryOver]} `}They appear in this report only when they go above that. ${cipAbove ? `They went above it by ${hours(f.cipOverAllowance)}, shown in full after the activities.` : 'So far they have not.'}`,
        },
    { strong: W.billing, text: 'is work the contract counts by volume, such as managed servers. It is billed separately.' },
    {
      strong: 'Contract versions used:',
      text: versions.length === 0 ? 'none was approved for this period.' : `${listWords(versions.map((v) => `version ${v.version} from ${dayWords(v.effectiveFrom)}${v.version > 1 ? ` (${ctx.text(v.source)})` : ''}`))}.`,
    },
  ];

  const value = referenceValueOf(ctx, f.absorbed, showReferenceValue);
  const title = ctx.customer ? REPORT_TITLES.customerContractSummary : REPORT_TITLES.contractSummary;
  return done(ctx, 'contractSummary', {
    title,
    subtitle: `Whole contract, ${dayWords(term.start)} to ${dayWords(term.end)}${p.toDate ? ', to date' : ''}`,
    period: p,
    headline: { absorbed: f.absorbed, outOfContract: f.outOfContract, cipOverAllowance: f.cipOverAllowance, passedToBilling: f.passedToBilling },
    noApprovedWork: f.absorbed === 0,
    lead,
    sections: [
      split,
      yearsSection,
      section('largest', W.largest, 'list', largest, { columns: fullColumns(ctx), ranked: true, compact: true, note: largestNote }),
      section('every-activity', W.inFull, 'full', full, { columns: fullColumns(ctx) }),
      ...proofs,
      section('counted', W.counted, 'paragraphs', counted),
      referenceSection(value),
    ],
    activityList: 'every-activity',
    referenceValue: value,
    footer: footer(workspace, p),
    printTitle: `${clientName}, whole contract, ${p.toDate ? `to ${dayWords(asOf)}` : `${dayWords(term.start)} to ${dayWords(term.end)}`}`,
  });
}

/** One activity in full, for the final report: only its extra hours. */
function fullRow(ctx, activity, filter) {
  const only = { ...filter, activityIds: [activity.id] };
  const f = ctx.snap.figuresWhere(only);
  const cipAbove = activity.decision?.tag === 'CIP';
  const teams = ctx.snap
    .breakdownWhere(only, 'team')
    .filter(({ figures }) => figures.absorbed > 0)
    .map(({ key, figures }) => ({ team: key, hours: figures.absorbed }))
    .sort((x, y) => y.hours - x.hours || (x.team < y.team ? -1 : 1));
  const asked = activity.trigger?.requester;
  const date = isDateNotGiven(activity.trigger?.date) ? null : activity.trigger.date;
  const contract = contractWords(ctx.workspace, activity, { cipAbove });
  return {
    ...(ctx.customer ? {} : { activityId: activity.id }),
    number: displayNumber(activity.number),
    title: ctx.text(activity.title),
    hours: f.absorbed,
    tag: activity.decision?.tag ?? null,
    contract,
    whatWasDone: ctx.text(activity.description),
    askedBy: ctx.customer ? ctx.text(requesterRole(asked)) : (String(asked ?? '').trim() || W.theClient),
    askedOn: date,
    teams,
    teamsText: teams.map((t) => `${t.team} ${h(t.hours)}`).join(', '),
    evidenceText: evidenceWords(activity),
    // The sentence under the description, as on paper.
    details: [
      { strong: W.askedFor, text: `by ${ctx.customer ? ctx.text(requesterRole(asked)) : String(asked ?? '').trim() || W.theClient}${date ? ` on ${dayWords(date)}` : ''}.` },
      { strong: W.contract, text: `${lowerFirst(contract)}.` },
      { strong: W.teams, text: `${teams.map((t) => `${t.team} ${h(t.hours)}`).join(', ')}.` },
      ...(activity.evidence.length > 0 ? [{ strong: W.evidence, text: `${evidenceWords(activity)}.` }] : []),
    ],
  };
}

function fullColumns(ctx) {
  return [
    { key: 'number', heading: W.activity, kind: 'text' },
    { key: 'title', heading: 'Title', kind: 'text' },
    { key: 'hours', heading: ctx.customer ? CUSTOMER_ABSORBED_HEADING : ABSORBED_HEADING, kind: 'number' },
    { key: 'contract', heading: 'What the contract says', kind: 'text' },
    { key: 'whatWasDone', heading: W.whatWasDone, kind: 'text' },
    { key: 'askedBy', heading: 'Asked for by', kind: 'text' },
    { key: 'askedOn', heading: 'Asked on', kind: 'date' },
    { key: 'teamsText', heading: 'Hours by team', kind: 'text' },
    { key: 'evidenceText', heading: 'Evidence', kind: 'text' },
  ];
}

// ---------------------------------------------------------------------------
// Continual Improvement Register

/**
 * The approved CIP activities, with what was done, hours, clause and dates.
 * @param {{ asOf: string, audience?: 'internal'|'customer', year?: number }} options year: one contract year, or the whole term
 */
export function continualImprovementRegister(workspace, { asOf, audience = 'internal', year } = {}) {
  const problem = optionsProblem(workspace, { audience, asOf });
  if (problem) return { ok: false, problem };
  const { contractStart, termYears, clientName } = workspace.settings;
  const term = termRange(contractStart, termYears);
  const range = year === undefined ? { start: term.start, end: term.end } : yearRanges(contractStart, termYears)[year - 1];
  if (!range) return { ok: false, problem: `Choose a contract year from 1 to ${termYears}, or the whole term.` };
  if (range.start > asOf) return { ok: false, problem: `Contract year ${year} has not started yet (as of ${dayWords(asOf)}).` };
  // The register lists work inside the allowance, so it keeps its CIP hours for both audiences.
  const ctx = { ...context(workspace, audience), shown: (f) => f.cipUsed + f.cipOverAllowance };
  const p = period(range.start, range.end, asOf, year === undefined ? 'Whole contract' : `Contract year ${year}`);
  const filter = { from: p.from, to: p.to };
  const raw = activityRows(ctx, filter, { keep: (x, a) => a.status === 'approved' && a.decision?.tag === 'CIP' && x.cipUsed + x.cipOverAllowance > 0, order: 'number' });
  const sameYear = new Set(raw.flatMap((r) => [r.firstDate, r.lastDate]).filter(Boolean).map((d) => d.slice(0, 4))).size <= 1;
  const rows = raw
    .sort((x, y) => (x.firstDate < y.firstDate ? -1 : x.firstDate > y.firstDate ? 1 : x.number < y.number ? -1 : 1))
    .map((r) => {
      const a = byNumber(workspace, r.number);
      const f = ctx.snap.figuresWhere({ ...filter, activityIds: [a.id] });
      return { ...r, tagLabel: 'CIP', line: clauseLine(workspace, a), when: whenWords(r.firstDate, r.lastDate, !sameYear), cipUsed: f.cipUsed, cipOverAllowance: f.cipOverAllowance };
    });
  const ids = rows.map((r) => byNumber(workspace, r.number).id);
  const cip = ctx.snap.figuresWhere({ ...filter, activityIds: ids });
  const words = periodWords(workspace);
  const where = year === undefined ? 'the contract' : `contract year ${year}`;
  const lead =
    rows.length === 0
      ? { strong: `No approved CIP activity is recorded for ${where}${p.toDate ? ' to date' : ''}.` }
      : {
          strong: `${plural(rows.length, 'improvement')} used ${formatNumber(cip.cipUsed + cip.cipOverAllowance)} CIP ${cip.cipUsed + cip.cipOverAllowance === 1 ? 'hour' : 'hours'}.`,
          text:
            cip.cipOverAllowance > 0
              ? `${formatNumber(cip.cipOverAllowance)} of them went above the ${words.adjective} allowance and count as ${ctx.absorbedWords}.`
              : `All within the ${words.adjective} allowance.`,
        };
  const columns = [
    { key: 'number', heading: W.number, kind: 'text' },
    { key: 'title', heading: W.improvement, kind: 'text' },
    { key: 'clause', heading: 'Clause', kind: 'text' },
    { key: 'clauseText', heading: 'Clause text', kind: 'text' },
    { key: 'when', heading: W.when, kind: 'text' },
    { key: 'hours', heading: W.hours, kind: 'number' },
    { key: 'cipUsed', heading: 'CIP hours within the allowance', kind: 'number' },
    { key: 'cipOverAllowance', heading: 'CIP hours over the allowance', kind: 'number' },
    { key: 'firstDate', heading: 'First date', kind: 'date' },
    { key: 'lastDate', heading: 'Last date', kind: 'date' },
    { key: 'decidedOn', heading: 'Decided on', kind: 'date' },
    { key: 'whatWasDone', heading: W.whatWasDone, kind: 'text' },
    ...(ctx.customer
      ? []
      : [
          { key: 'decidedBy', heading: 'Decided by', kind: 'text' },
          { key: 'reviewerNote', heading: 'Reviewer note', kind: 'text' },
        ]),
  ];
  return done(ctx, 'continualImprovementRegister', {
    title: REPORT_TITLES.continualImprovementRegister,
    subtitle: year === undefined ? `Whole contract, ${dayWords(term.start)} to ${dayWords(term.end)}${p.toDate ? ', to date' : ''}` : `Contract year ${year}, ${rangeWords(p.from, p.to)}${p.toDate ? ', to date' : ''}`,
    period: p,
    noApprovedWork: rows.length === 0,
    lead,
    sections: [section('register', REPORT_TITLES.continualImprovementRegister, 'register', rows, { columns, more: W.showWhatWasDone })],
    activityList: 'register',
    referenceValue: null,
    footer: footer(workspace, p),
    printTitle: `${clientName}, improvement register, ${p.toDate ? `to ${dayWords(asOf)}` : rangeWords(p.from, p.to)}`,
  });
}

// ---------------------------------------------------------------------------
// Billing flags

/** The true-up period of a date for a resource unit: { label, from, to }. */
function trueUpPeriod(workspace, date, trueUp) {
  const { contractStart, termYears } = workspace.settings;
  if (trueUp === 'month') {
    const m = monthOfDate(date);
    return { label: monthLabel(m), from: `${m}-01`, to: monthEnd(m) };
  }
  if (trueUp === 'year') {
    const y = yearOf(date, contractStart, termYears);
    const r = yearRanges(contractStart, termYears)[y - 1];
    return { label: `Year ${y}`, from: r.start, to: r.end };
  }
  const q = quarterOf(date, contractStart, termYears);
  return { label: q.label, from: q.start, to: q.end };
}

/**
 * Approved Resource unit activities grouped by resource unit and true-up
 * period, with the volume as recorded. Never calculates ARC or RRC, and
 * never adds up volumes with different units.
 * @param {{ asOf: string, audience?: 'internal'|'customer' }} options
 */
export function billingFlags(workspace, { asOf, audience = 'internal' } = {}) {
  const problem = optionsProblem(workspace, { audience, asOf });
  if (problem) return { ok: false, problem };
  const { contractStart, termYears, clientName } = workspace.settings;
  const term = termRange(contractStart, termYears);
  const ctx = context(workspace, audience);
  const p = period(term.start, term.end, asOf, 'Whole contract');
  const groups = new Map();
  const units = new Map();
  for (const a of workspace.activities) {
    if (a.status !== 'approved' || a.decision?.tag !== 'Resource unit') continue;
    const date = activityCheckDate(a, workspace.effortLines);
    if (!date || date > p.to) continue;
    const baseline = baselineFor(workspace.baselines, date);
    const ru = baseline?.resourceUnits.find((r) => r.id === a.decision.clause);
    if (ru) units.set(ru.id, ru);
    const when = trueUpPeriod(workspace, date, ru?.trueUp ?? 'quarter');
    const key = `${a.decision.clause}\u0000${when.from}`;
    if (!groups.has(key)) {
      groups.set(key, { resourceUnit: a.decision.clause, name: ru?.name ?? a.decision.clause, unit: ru?.unit ?? null, trueUp: ru?.trueUp ?? 'quarter', period: when.label, from: when.from, to: when.to, activities: [] });
    }
    groups.get(key).activities.push(a);
  }

  const rows = [...groups.values()]
    .sort((x, y) => (x.resourceUnit === y.resourceUnit ? (x.from < y.from ? -1 : 1) : x.resourceUnit < y.resourceUnit ? -1 : 1))
    .map((g) => {
      const list = g.activities.sort((x, y) => x.number - y.number);
      const v = addVolumes(list.map((a) => a.volume).filter(Boolean));
      const missing = list.filter((a) => !a.volume).length;
      return {
        resourceUnit: g.resourceUnit,
        name: g.name,
        heading: `${g.resourceUnit} ${g.name}`,
        trueUp: g.trueUp,
        period: g.period,
        periodWords: rangeWords(g.from, g.to),
        from: g.from,
        to: g.to,
        list: list.map((a) => ({ number: displayNumber(a.number), title: ctx.text(a.title) })),
        activities: list.map((a) => `${displayNumber(a.number)} ${ctx.text(a.title)}${a.volume ? ` (${formatNumber(a.volume.count)} ${a.volume.unit})` : ' (no volume recorded)'}`).join('; '),
        volumes: v,
        volumeText: `${v.map((x) => `${formatNumber(x.count)} ${x.unit}`).join('; ') || 'none recorded'}${missing > 0 ? `; ${activities(missing)} without a volume` : ''}`,
        hours: ctx.snap.figuresWhere({ to: p.to, activityIds: list.map((a) => a.id) }).passedToBilling,
      };
    });
  const count = rows.reduce((t, r) => t + r.list.length, 0);
  const allIds = [...groups.values()].flatMap((g) => g.activities.map((a) => a.id));
  const total = ctx.snap.figuresWhere({ to: p.to, activityIds: allIds }).passedToBilling;
  const lead =
    rows.length === 0
      ? { strong: `No approved resource-unit work is recorded for the contract${p.toDate ? ' to date' : ''}.`, text: BILLING_FLAGS_LINE }
      : { strong: `${activities(count)} to check for billing, ${hours(total)}.`, text: BILLING_FLAGS_LINE };
  const bands = [...new Set([...units.values()].map((u) => u.varianceBandPct))];
  const pers = [...new Set([...units.values()].map((u) => u.per))];
  const counts = pers.length === 1 ? `the ${{ month: 'monthly', quarter: 'quarterly', year: 'yearly' }[pers[0]]} counts` : 'the counts';
  const band = bands.length === 1 ? `the ${bands[0]}% band` : 'the band for each resource unit';
  return done(ctx, 'billingFlags', {
    title: REPORT_TITLES.billingFlags,
    subtitle: `Whole contract, ${dayWords(term.start)} to ${dayWords(term.end)}${p.toDate ? ', to date' : ''}`,
    period: p,
    noApprovedWork: rows.length === 0,
    lead,
    sections: [
      section('flags', REPORT_TITLES.billingFlags, 'flags', rows, {
        columns: [
          { key: 'resourceUnit', heading: 'Resource unit', kind: 'text' },
          { key: 'name', heading: 'Name', kind: 'text' },
          { key: 'period', heading: 'True-up period', kind: 'text' },
          { key: 'from', heading: 'From', kind: 'date' },
          { key: 'to', heading: 'To', kind: 'date' },
          { key: 'volumeText', heading: 'Volume as recorded', kind: 'text' },
          { key: 'activities', heading: 'Activities', kind: 'text' },
          { key: 'hours', heading: 'Hours passed to billing', kind: 'number' },
        ],
        note: units.size > 0 ? `${W.neverCharge} The contract decides it, from ${counts} and ${band}.` : null,
      }),
    ],
    activityList: 'flags',
    referenceValue: null,
    footer: footer(workspace, p),
    printTitle: `${clientName}, billing flags, ${p.toDate ? `to ${dayWords(asOf)}` : `${dayWords(term.start)} to ${dayWords(term.end)}`}`,
  });
}

// ---------------------------------------------------------------------------
// Plain text

/** How a cell reads in plain text. */
export function cellText(value, kind) {
  if (value === null || value === undefined || value === '') return '-';
  switch (kind) {
    case 'number':
      return formatNumber(value);
    case 'date':
      return isIsoDate(value) ? dayWords(value) : String(value);
    case 'yesno':
      return value ? 'Yes' : 'No';
    case 'evidence':
      return value.items
        ? `${plural(value.count, 'item')}: ${value.items.map((e) => `${e.type} (${e.reference})`).join('; ')}`
        : `${plural(value.count, 'item')}${value.types.length > 0 ? `: ${value.types.join(', ')}` : ''}`;
    case 'suggestion':
      return `${value.tag}, ${value.clause}. ${value.reason}`;
    default:
      return String(value);
  }
}

function tableText(columns, rows, total) {
  const cellOf = (row, c) => {
    if (row.notStarted && c.key !== 'label') return c === columns[1] ? W.notStarted : '';
    if (c.blankZero && row[c.key] === 0) return '';
    return cellText(row[c.key], c.kind) + (c.unit && typeof row[c.key] === 'number' ? ` ${c.unit}` : '');
  };
  const all = total ? [...rows, total] : rows;
  const cells = all.map((row) => columns.map((c) => (total && row === total && row[c.key] === undefined ? '' : cellOf(row, c))));
  const widths = columns.map((c, i) => Math.max(c.heading.length, ...cells.map((r) => r[i].length)));
  const line = (values) =>
    values
      .map((v, i) => (columns[i].kind === 'number' ? v.padStart(widths[i]) : v.padEnd(widths[i])))
      .join('  ')
      .trimEnd();
  return [line(columns.map((c) => c.heading)), line(widths.map((w) => '-'.repeat(w))), ...cells.map(line)];
}

/** A paragraph: { strong?, text?, end? }, where `end` is a strong ending ("so 200 hours are extra."). */
const paragraphText = (x) => [x.strong, x.text, x.end].filter(Boolean).join(' ');

/** A report as plain text, for copying. It says what the screen says, in the same order. */
export function reportText(report) {
  const lines = [
    report.title,
    `${report.clientName} and ${report.providerName}`,
    report.audienceLine,
    ...(report.subtitle ? [report.subtitle] : []),
    '',
    paragraphText(report.lead),
  ];
  for (const s of report.sections) {
    lines.push('', s.choice ? `${s.title}: ${s.choice.label}` : s.title);
    if (s.layout === 'proof') lines.push(s.bandText);
    if (s.intro) (Array.isArray(s.intro) ? s.intro : [s.intro]).forEach((x) => lines.push(typeof x === 'string' ? x : paragraphText(x)));
    switch (s.layout) {
      case 'sides':
        for (const r of s.rows) lines.push(`${r.label}: ${h(r.hours)} (${r.side === 'inside' ? W.inContract.toLowerCase() : W.beyond.toLowerCase()})`);
        break;
      case 'allowance':
        for (const r of s.rows) lines.push(`${r.text}. ${r.markLabel}.`);
        break;
      case 'bars':
        for (const r of s.rows) lines.push(`${r.label}: ${formatNumber(r.hours)}`);
        break;
      case 'table':
      case 'periods':
        lines.push(...tableText(s.columns, s.rows, s.total));
        break;
      case 'items':
        for (const r of s.rows) lines.push(itemText(r));
        break;
      case 'paragraphs':
        for (const r of s.rows) lines.push(paragraphText(r));
        break;
      case 'list':
        for (const r of s.rows) {
          // As the screen shows it; every column is in the Excel file.
          lines.push(`${s.ranked ? `${r.rank}. ` : `${r.number} `}${r.title}: ${h(r.hours)}${r.tagLabel && !s.compact ? `, ${r.tagLabel}` : ''}`);
          if (r.line) lines.push(`  ${r.line}`);
        }
        break;
      case 'full':
        for (const r of s.rows) {
          lines.push(`${r.number} ${r.title}: ${h(r.hours)}`, r.whatWasDone, r.details.map(paragraphText).join(' '), '');
        }
        if (lines.at(-1) === '') lines.pop();
        break;
      case 'register':
        for (const r of s.rows) lines.push(`${r.number} ${r.title}: ${h(r.hours)}, ${r.when}`, `  ${r.line}`, `  ${W.whatWasDone}: ${r.whatWasDone || '-'}`);
        break;
      case 'flags':
        for (const r of s.rows) {
          lines.push(`${r.heading}, ${r.periodWords}: ${r.volumeText}, ${h(r.hours)}`);
          for (const a of r.list) lines.push(`  ${a.number} ${a.title}`);
        }
        break;
      case 'proof': {
        if (s.carryRows.length > 0) lines.push(...tableText(s.carryColumns, s.carryRows));
        const table = tableText(s.columns, s.rows, { title: s.total.label, hours: s.total.hours, above: s.total.above });
        const at = s.rows.findIndex((r) => r.crossesHere);
        // The point where the allowance ran out, on its own line before the activity that crossed it.
        if (at >= 0 && s.crossing) table.splice(2 + at, 0, s.crossing.text);
        lines.push(...table);
        break;
      }
      default:
        break;
    }
    if (s.note) (Array.isArray(s.note) ? s.note : [s.note]).forEach((n) => lines.push(n));
  }
  lines.push('', ...report.footer.lines);
  return lines.join('\n');
}
