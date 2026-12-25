// CSV export (CLAUDE.md section 6, "CSV"). Pure functions, no DOM.
//
// - Activities, effort lines, the Continual Improvement Register, billing
//   flags and each report's activity list, for an internal or customer audience.
// - UTF-8 with a byte-order mark, CRLF line ends, quotes doubled.
// - Two formats: comma with a decimal point, and semicolon with a decimal
//   comma (what Excel in Brazil and most of Europe expects). Dates are always YYYY-MM-DD.
// - A text cell starting with =, +, -, @, a tab or a line break is prefixed
//   with ' so a spreadsheet does not run it as a formula. Number cells are never prefixed.
// - Every column has a plain-English heading. No UUIDs.
// - Customer files say "Extra hours delivered" where internal ones say
//   "Absorbed hours", and leave the clause empty where it is NONE.

import { REPORT_WORDS, AUDIENCES, IN_CATALOGUE, STATUSES, REVIEWER_OWN_EFFORT_LINE, CLAUSE_NONE, ABSORBED_HEADING, CUSTOMER_ABSORBED_HEADING } from './content.js';
import { displayNumber, isLive, lineHours, orNotGiven, requestDateShown } from './model.js';
import { totalsSnapshot, effortPortions, activityTotals, BUCKETS } from './totals.js';
import { includesReviewerOwnEffort } from './history.js';
import { knownNames, hideNames } from './promptBuilder.js';
import { cellText } from './reports.js';

export const CSV_FORMATS = Object.freeze({
  comma: Object.freeze({ delimiter: ',', decimal: '.' }),
  semicolon: Object.freeze({ delimiter: ';', decimal: ',' }),
});

const BOM = '\uFEFF';
const CRLF = '\r\n';
const AUDIENCE_VALUES = AUDIENCES.map((a) => a.value);
const TEAM_MEMBER = REPORT_WORDS.teamMember;

/** Prefix a text cell with ' when a spreadsheet could read it as a formula. */
export function guardText(text) {
  return /^(?:[\t\r\n]|\s*[=+\-@])/.test(text) ? `'${text}` : text;
}

/** One cell as text, before quoting. Numbers use the format's decimal mark and are never prefixed. */
function cell(value, kind, format) {
  if (value === null || value === undefined) return '';
  if (kind === 'number') return typeof value === 'number' && Number.isFinite(value) ? String(value).replace('.', format.decimal) : '';
  if (kind === 'yesno') return value ? 'Yes' : 'No';
  if (kind === 'evidence' || kind === 'suggestion') return guardText(cellText(value, kind));
  return guardText(String(value));
}

/** Quote a cell when it holds the delimiter, a quote mark or a line break; quote marks are doubled. */
function quoted(text, format) {
  return /["\r\n]/.test(text) || text.includes(format.delimiter) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Build a CSV file.
 * @param {{ key: string, heading: string, kind?: 'text'|'number'|'date'|'yesno'|'evidence'|'suggestion' }[]} columns
 * @param {object[]} rows
 * @param {{ format?: 'comma'|'semicolon' }} options
 * @returns {string} the whole file: byte-order mark, heading line, one line per row, CRLF line ends
 */
export function toCsv(columns, rows, { format = 'comma' } = {}) {
  const f = CSV_FORMATS[format];
  if (!f) throw new RangeError('The CSV format must be "comma" or "semicolon".');
  const line = (cells) => cells.map((c) => quoted(c, f)).join(f.delimiter);
  const lines = [line(columns.map((c) => guardText(c.heading))), ...rows.map((row) => line(columns.map((c) => cell(row[c.key], c.kind ?? 'text', f))))];
  return BOM + lines.join(CRLF) + CRLF;
}

function checkOptions(audience, format) {
  if (!AUDIENCE_VALUES.includes(audience)) throw new RangeError(`The audience must be ${AUDIENCE_VALUES.join(' or ')}.`);
  if (!CSV_FORMATS[format]) throw new RangeError('The CSV format must be "comma" or "semicolon".');
}

const statusLabel = (value) => STATUSES.find((s) => s.value === value)?.label ?? value;
const catalogueLabel = (value) => IN_CATALOGUE.find((c) => c.value === value)?.label ?? value;
const joined = (list) => (list && list.length > 0 ? list.join('; ') : null);

// ---------------------------------------------------------------------------
// Activities

/**
 * Every activity (internal), or the approved ones beyond the contract
 * (customer, with names hidden and no notes, suggestions, evidence references,
 * waiting or not-extra hours). As in the customer reports, CIP hours inside the
 * allowance are left out: an activity partly above it has only the hours above.
 */
export function activitiesCsv(workspace, { audience = 'internal', format = 'comma' } = {}) {
  checkOptions(audience, format);
  const customer = audience === 'customer';
  const names = knownNames(workspace);
  const text = (value) => (customer ? hideNames(value ?? '', names, { replacement: TEAM_MEMBER }) : (value ?? ''));
  const list = workspace.activities.filter((a) => !customer || a.status === 'approved').sort((x, y) => x.number - y.number);

  const snap = totalsSnapshot(workspace);
  const beyond = (f) => f.absorbed + f.passedToBilling;
  const listed = customer ? list.filter((a) => beyond(snap.figuresWhere({ activityIds: [a.id] })) > 0) : list;
  const rows = listed.map((a) => {
    const f = snap.figuresWhere({ activityIds: [a.id] });
    const row = {
      number: displayNumber(a.number),
      title: text(a.title),
      description: text(a.description),
      type: a.type,
      category: orNotGiven(a.serviceCategory),
      reason: orNotGiven(a.reasonCode),
      status: statusLabel(a.status),
      date: requestDateShown(a.trigger?.date),
      channel: orNotGiven(a.trigger?.channel),
      inCatalogue: orNotGiven(catalogueLabel(a.inCatalogue)),
      volume: a.volume?.count ?? null,
      volumeUnit: a.volume?.unit ?? null,
      changeType: a.references?.changeType ?? null,
      rfcs: joined(a.references?.rfcs),
      tickets: joined(a.references?.tickets),
      team: a.createdBy?.team ?? null,
      evidenceCount: a.evidence.length,
      evidenceTypes: joined([...new Set(a.evidence.map((e) => e.type))]),
      hours: customer ? beyond(f) : activityTotals(workspace, a.id).total,
      absorbed: f.absorbed,
      cipUsed: f.cipUsed,
      passedToBilling: f.passedToBilling,
      tag: a.decision && a.status !== 'sentBack' ? a.decision.tag : null,
      clause: a.decision && a.status !== 'sentBack' && !(customer && a.decision.clause === CLAUSE_NONE) ? a.decision.clause : null,
      decidedOn: a.decision && a.status !== 'sentBack' ? a.decision.on : null,
      reviewerOwnEffort: includesReviewerOwnEffort(workspace, a.id),
    };
    if (!customer) {
      Object.assign(row, {
        waiting: f.waitingForReview,
        notExtra: f.notExtra,
        evidenceReferences: joined(a.evidence.map((e) => `${e.type}: ${e.reference}`)),
        requester: a.trigger?.requester ?? null,
        createdBy: a.createdBy?.name ?? null,
        decidedBy: a.decision?.by?.name ?? null,
        reviewerNote: a.decision?.note ?? null,
        aiTag: a.suggestion?.tag ?? null,
        aiClause: a.suggestion?.clause ?? null,
        aiCheckedAt: a.suggestion?.checkedAt ?? null,
        updatedAt: a.updatedAt ?? null,
      });
    }
    return row;
  });

  const columns = [
    { key: 'number', heading: 'Activity' },
    { key: 'title', heading: 'Title' },
    { key: 'description', heading: 'What was done' },
    { key: 'type', heading: 'Type' },
    { key: 'category', heading: 'Service category' },
    { key: 'reason', heading: 'Reason code' },
    ...(customer ? [] : [{ key: 'status', heading: 'Status' }]),
    { key: 'date', heading: 'Date of the request', kind: 'date' },
    { key: 'channel', heading: 'Channel' },
    { key: 'inCatalogue', heading: 'In the service catalogue' },
    { key: 'volume', heading: 'Volume', kind: 'number' },
    { key: 'volumeUnit', heading: 'Volume unit' },
    { key: 'changeType', heading: 'Change type' },
    { key: 'rfcs', heading: 'Change records' },
    { key: 'tickets', heading: 'Tickets' },
    { key: 'team', heading: 'Team' },
    { key: 'evidenceCount', heading: 'Evidence items', kind: 'number' },
    { key: 'evidenceTypes', heading: 'Evidence types' },
    { key: 'hours', heading: customer ? 'Hours beyond the contract' : 'Hours (all live effort lines)', kind: 'number' },
    { key: 'absorbed', heading: customer ? CUSTOMER_ABSORBED_HEADING : ABSORBED_HEADING, kind: 'number' },
    ...(customer ? [] : [{ key: 'cipUsed', heading: 'CIP hours within the allowance', kind: 'number' }]),
    { key: 'passedToBilling', heading: 'Hours passed to billing', kind: 'number' },
    ...(customer
      ? []
      : [
          { key: 'waiting', heading: 'Hours waiting for review', kind: 'number' },
          { key: 'notExtra', heading: 'Not extra hours', kind: 'number' },
        ]),
    { key: 'tag', heading: 'Tag' },
    { key: 'clause', heading: 'Clause' },
    { key: 'decidedOn', heading: 'Decided on', kind: 'date' },
    { key: 'reviewerOwnEffort', heading: REVIEWER_OWN_EFFORT_LINE, kind: 'yesno' },
    ...(customer
      ? []
      : [
          { key: 'evidenceReferences', heading: 'Evidence references' },
          { key: 'requester', heading: 'Requester' },
          { key: 'createdBy', heading: 'Created by' },
          { key: 'decidedBy', heading: 'Decided by' },
          { key: 'reviewerNote', heading: 'Reviewer note or question' },
          { key: 'aiTag', heading: 'AI suggestion: tag' },
          { key: 'aiClause', heading: 'AI suggestion: clause' },
          { key: 'aiCheckedAt', heading: 'AI suggestion: checked at (UTC)' },
          { key: 'updatedAt', heading: 'Last changed (UTC)' },
        ]),
  ];
  return toCsv(columns, rows, { format });
}

// ---------------------------------------------------------------------------
// Effort lines

/**
 * Every effort line, removed ones marked (internal), or the live lines of
 * approved activities (customer, with no names). The customer file has no CIP
 * hours inside the allowance. Of a line that crosses it, only the hours above
 * are there, without people and hours each, which would not multiply to them.
 */
export function effortLinesCsv(workspace, { audience = 'internal', format = 'comma' } = {}) {
  checkOptions(audience, format);
  const customer = audience === 'customer';
  const names = knownNames(workspace);
  const byId = new Map(workspace.activities.map((a) => [a.id, a]));
  const lines = workspace.effortLines
    .filter((l) => byId.has(l.activityId) && (!customer || (isLive(l) && byId.get(l.activityId).status === 'approved')))
    .sort((x, y) => byId.get(x.activityId).number - byId.get(y.activityId).number || x.date.localeCompare(y.date) || x.team.localeCompare(y.team));
  const beyondHours = new Map(); // customer only: line id → hours beyond the contract
  if (customer) {
    for (const p of effortPortions(workspace)) {
      if (p.bucket === BUCKETS.absorbed || p.bucket === BUCKETS.billing) beyondHours.set(p.lineId, (beyondHours.get(p.lineId) ?? 0) + p.hours);
    }
  }
  const listed = customer ? lines.filter((l) => beyondHours.has(l.id)) : lines;
  const rows = listed.map((l) => {
    const a = byId.get(l.activityId);
    const hours = customer ? beyondHours.get(l.id) : lineHours(l);
    const whole = hours === lineHours(l);
    return {
      number: displayNumber(a.number),
      title: customer ? hideNames(a.title, names, { replacement: TEAM_MEMBER }) : a.title,
      date: l.date,
      team: l.team,
      phase: l.phase,
      people: whole ? l.people : null,
      hoursEach: whole ? l.hoursEach : null,
      hours,
      note: customer ? hideNames(l.note ?? '', names, { replacement: TEAM_MEMBER }) : l.note,
      enteredBy: l.enteredBy?.name ?? null,
      removed: l.removed === true,
      updatedAt: l.updatedAt ?? null,
    };
  });
  const columns = [
    { key: 'number', heading: 'Activity' },
    { key: 'title', heading: 'Activity title' },
    { key: 'date', heading: 'Date', kind: 'date' },
    { key: 'team', heading: 'Team' },
    { key: 'phase', heading: 'Phase' },
    { key: 'people', heading: 'People', kind: 'number' },
    { key: 'hoursEach', heading: 'Hours each', kind: 'number' },
    { key: 'hours', heading: customer ? 'Hours beyond the contract' : 'Hours (people × hours each)', kind: 'number' },
    { key: 'note', heading: 'Note' },
    ...(customer
      ? []
      : [
          { key: 'enteredBy', heading: 'Entered by' },
          { key: 'removed', heading: 'Removed', kind: 'yesno' },
          { key: 'updatedAt', heading: 'Last changed (UTC)' },
        ]),
  ];
  return toCsv(columns, rows, { format });
}

// ---------------------------------------------------------------------------
// Reports

/**
 * A report's activity list (the service review pack's activities, a
 * summary's largest activities, the register, or the billing flags), with
 * the columns of the report's audience.
 * @param {object} report from reports.js
 */
export function reportCsv(report, { format = 'comma' } = {}) {
  // The report keeps its activity list even when it is empty, so the file always has its headings.
  const list = report?.activityTable ?? report?.sections?.find((s) => s.id === report.activityList);
  if (!list) throw new RangeError('This report has no activity list.');
  return toCsv(list.columns, list.rows, { format });
}
