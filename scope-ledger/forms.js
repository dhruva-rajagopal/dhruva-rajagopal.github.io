// The logic behind the forms: "Start my own ledger", the New activity form
// (also used to edit drafts and sent-back activities), effort lines, "This may
// already be logged" and "Add my team's hours". Pure functions, no DOM: the
// ui*.js files read the fields and show what these return.
//
// The model decides what is valid. These functions only turn what the person
// typed into the values the model expects, and the model's answers into
// words beside the right field.

import { SCREEN, PHASES, CURRENCIES, REQUEST_EVIDENCE, ALLOWANCE_PERIODS, CARRY_OVERS } from './content.js';
import { validateSettings, validateEffortLine, submissionErrors, displayNumber, isLive, lineHours } from './model.js';
import { isIsoDate } from './contractYears.js';
import { findSimilarActivities, findDuplicateLines } from './similarity.js';
import { activityTotals } from './totals.js';
import { formatNumber, plural } from './reports.js';
import { permissionProblem, identify } from './history.js';

const F = SCREEN.forms;
const trim = (v) => (typeof v === 'string' ? v.trim() : '');
const hoursText = (n) => `${formatNumber(n)} h`;

// ---------------------------------------------------------------------------
// Start my own ledger

/**
 * The fields of "Start my own ledger", by the key this module uses, with the
 * id of the field on the page. `needed` marks the six with a star.
 */
export const START_FIELDS = Object.freeze({
  clientName: { id: 'start-client', label: 'Customer', needed: true },
  providerName: { id: 'start-provider', label: 'Your company', needed: true },
  contractStart: { id: 'start-contract-start', label: 'Contract start date', needed: true },
  termYears: { id: 'start-term', label: 'Contract length', needed: true },
  teams: { id: 'start-teams', label: 'Teams that log hours', needed: true },
  reviewer: { id: 'start-reviewer', label: 'Who reviews and approves?', needed: true },
  allowance: { id: 'start-cip', label: 'CIP hours', needed: false },
  allowancePer: { id: 'start-cip-per', label: 'Per', needed: false },
  carryOver: { id: 'start-carry', label: 'Do unused CIP hours carry over?', needed: false },
  rate: { id: 'start-rate', label: 'Reference rate for one hour', needed: false },
  currency: { id: 'start-currency', label: 'Currency', needed: false },
  admin: { id: 'start-admin', label: 'Contract owner', needed: false },
  reviewerTeam: { id: 'start-reviewer-team', label: 'Team the reviewer also logs hours for', needed: false },
  projectName: { id: 'start-project', label: 'Name for this ledger', needed: false },
});

/** "Ana" or "Ana, Delivery manager" → { name, role }. A role nobody typed is `fallbackRole`. */
export function personFromText(text, fallbackRole) {
  const t = trim(text);
  const comma = t.indexOf(',');
  if (comma < 0) return { name: t, role: fallbackRole };
  const name = t.slice(0, comma).trim();
  const role = t.slice(comma + 1).trim();
  return { name, role: role || fallbackRole };
}

/** One team on each line: trimmed, empty lines left out. */
export const teamsFromText = (text) =>
  String(text ?? '')
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter((t) => t !== '');

/**
 * A number typed in a text box: the number, null when empty, or NaN when it is
 * not a number. Point and comma both work, as people write them in different
 * countries: "2.400", "2,400" and "2 400" are all 2400, "85,5" and "85.5" are
 * both 85.5, and "2.400,50" is 2400.5. Three digits after a point or a comma
 * are thousands, unless the number starts with 0 ("0.125").
 */
export function numberFromText(text) {
  const t = trim(String(text ?? '')).replace(/\s/g, '');
  if (t === '') return null;
  if (/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  if (!/^\d+(?:[.,]\d+)?$/.test(t)) return Number.NaN;
  return Number(t.replace(',', '.'));
}

/** The value of a number field (type="number"), which the browser always writes with a point: "1.125" is 1.125. */
export function numberFromField(value) {
  const t = trim(String(value ?? ''));
  if (t === '') return null;
  return /^\d+(?:[.,]\d+)?$/.test(t) ? Number(t.replace(',', '.')) : Number.NaN;
}

/** Where a settings problem belongs on the form. */
const SETTINGS_FIELD_TO_KEY = [
  [/^settings\.clientName/, 'clientName'],
  [/^settings\.providerName/, 'providerName'],
  [/^settings\.projectName/, 'projectName'],
  [/^settings\.contractStart/, 'contractStart'],
  [/^settings\.termYears/, 'termYears'],
  [/^settings\.teams/, 'teams'],
  [/^settings\.reviewers\[0\]\.team/, 'reviewerTeam'],
  [/^settings\.reviewers/, 'reviewer'],
  [/^settings\.admin/, 'admin'],
  [/^settings\.rate\.currency/, 'currency'],
  [/^settings\.rate/, 'rate'],
  [/^settings\.allowance\.per/, 'allowancePer'],
  [/^settings\.allowance\.carryOver/, 'carryOver'],
  [/^settings\.allowance/, 'allowance'],
];

/**
 * Settings from what was typed in "Start my own ledger".
 * values: { clientName, providerName, contractStart, termYears ('' or '1'..'5'),
 *   teams (one per line), reviewer ("Ana" or "Ana, Delivery manager"),
 *   allowance, rate, currency, admin, reviewerTeam, projectName }
 * Empty optional fields: CIP hours 0, no rate, the setup looked after by the
 * reviewer, the ledger named after the customer.
 * @returns {{ settings: object, problems: { key: string, message: string }[] }}
 */
export function settingsFromStartForm(values = {}) {
  const v = values;
  const problems = [];
  const need = (key, message) => problems.push({ key, message });

  const clientName = trim(v.clientName);
  const providerName = trim(v.providerName);
  if (clientName === '') need('clientName', F.start.needClient);
  if (providerName === '') need('providerName', F.start.needProvider);
  const contractStart = trim(v.contractStart);
  if (contractStart === '') need('contractStart', F.start.needStart);
  const termYears = trim(String(v.termYears ?? '')) === '' ? null : Number(v.termYears);
  if (termYears === null) need('termYears', F.start.needTerm);
  const teams = teamsFromText(v.teams);
  if (teams.length === 0) need('teams', F.start.needTeams);
  const reviewerPerson = personFromText(v.reviewer, F.start.reviewerRole);
  if (reviewerPerson.name === '') need('reviewer', F.start.needReviewer);

  const reviewer = { ...reviewerPerson };
  const teamText = trim(v.reviewerTeam);
  if (teamText !== '') reviewer.team = teams.find((t) => t.toLowerCase() === teamText.toLowerCase()) ?? teamText;

  const adminText = trim(v.admin);
  const admin = adminText === '' ? { name: reviewerPerson.name, role: trim(v.reviewer).includes(',') ? reviewerPerson.role : F.start.adminRole } : personFromText(adminText, F.start.adminRole);

  const allowanceHours = numberFromText(v.allowance);
  if (Number.isNaN(allowanceHours)) need('allowance', F.start.badAllowance);

  const settings = {
    projectName: trim(v.projectName) || clientName,
    clientName,
    providerName,
    contractStart,
    termYears,
    teams,
    reviewers: [reviewer],
    admin,
    logos: { client: null, provider: null },
    allowance: allowanceFromForm(Number.isNaN(allowanceHours) ? 0 : (allowanceHours ?? 0), v.allowancePer, v.carryOver),
  };
  const rate = numberFromText(v.rate);
  if (Number.isNaN(rate)) need('rate', F.start.badRate);
  else if (rate !== null) settings.rate = { amount: rate, currency: CURRENCIES.includes(v.currency) ? v.currency : CURRENCIES[0] };

  // The model's own checks, for anything filled in but not valid. One problem per field.
  // A field left empty that copies another (the ledger's name, who looks after
  // the setup) is not named: the problem is in the field it copies.
  const seen = new Set(problems.map((p) => p.key));
  if (trim(v.projectName) === '') seen.add('projectName');
  if (adminText === '') seen.add('admin');
  for (const e of validateSettings(settings)) {
    const key = SETTINGS_FIELD_TO_KEY.find(([re]) => re.test(e.field))?.[1];
    if (!key || seen.has(key)) continue;
    seen.add(key);
    problems.push({ key, message: e.message });
  }
  return { settings, problems };
}

/**
 * The CIP allowance from its three fields. "a year" is chosen at the start and
 * No for carrying over. Carrying over until the contract year ends is not
 * offered for a year (it would mean the same as No), and with 0 hours the
 * question is hidden, so both are stored as none.
 */
export function allowanceFromForm(hours, per, carryOver) {
  const p = ALLOWANCE_PERIODS.some((x) => x.value === per) ? per : 'year';
  let c = CARRY_OVERS.some((x) => x.value === carryOver) ? carryOver : 'none';
  if (hours === 0 || (p === 'year' && c === 'contractYear')) c = 'none';
  return { label: 'CIP hours', hours, per: p, carryOver: c };
}

/** The carry-over choices offered for a period: "until the contract year ends" only when the period is shorter than a year. */
export function carryOverChoices(per) {
  return CARRY_OVERS.filter((c) => c.value !== 'contractYear' || per !== 'year');
}

// ---------------------------------------------------------------------------
// The activity form: which fields, and what is needed to submit

/**
 * The page fields for the six things needed to submit (SUBMIT_NEEDS in
 * model.js). The stars on the form are exactly these, and the effort-line
 * fields (a line needs all four).
 */
export const ACTIVITY_NEEDED_FIELDS = Object.freeze({
  title: ['af-title'],
  type: ['af-type'],
  description: ['af-description'],
  'trigger.requester': ['af-requester'],
  evidence: ['af-proof'],
  effortLines: ['line-date', 'line-phase', 'line-people', 'line-hours-each'],
});

/** The rows of "Before you submit", in order, with the field each "Needed" links to. */
const CHECKLIST = Object.freeze([
  { key: 'title', label: 'Title', field: 'af-title' },
  { key: 'description', label: 'What was done', field: 'af-description' },
  { key: 'trigger.requester', label: 'Who asked', field: 'af-requester' },
  { key: 'evidence', label: 'Proof of the request', field: 'af-proof' },
  { key: 'effortLines', label: 'Hours', field: 'af-lines' },
]);

/** The empty form for a new activity: type Run. */
export function blankActivityValues() {
  return {
    title: '',
    type: 'Run',
    description: '',
    reasonCode: '',
    requester: '',
    requestDate: '',
    proof: '',
    proofNote: '',
    evidence: [],
    serviceCategory: '',
    channel: '',
    inCatalogue: '',
    changeType: '',
    rfcs: '',
    windowStart: '',
    windowEnd: '',
    tickets: '',
    volumeCount: '',
    volumeUnit: '',
    sprint: '',
    sprintImpact: [],
  };
}

const listText = (list) => (Array.isArray(list) ? list.join(', ') : '');
const listFromText = (text) =>
  String(text ?? '')
    .split(/[,;\n]/)
    .map((t) => t.trim())
    .filter((t) => t !== '');

/** The form's values for an activity that exists. The first Request item is the proof of the request. */
export function valuesFromActivity(activity) {
  const a = activity;
  const evidence = a.evidence ?? [];
  const proofIndex = evidence.findIndex((e) => e.type === REQUEST_EVIDENCE);
  const refs = a.references ?? {};
  return {
    title: a.title ?? '',
    type: a.type ?? 'Run',
    description: a.description ?? '',
    reasonCode: a.reasonCode ?? '',
    requester: a.trigger?.requester ?? '',
    requestDate: isIsoDate(a.trigger?.date) ? a.trigger.date : '',
    proof: proofIndex >= 0 ? evidence[proofIndex].reference : '',
    proofNote: proofIndex >= 0 ? (evidence[proofIndex].note ?? '') : '',
    evidence: evidence.filter((_, i) => i !== proofIndex).map((e) => ({ type: e.type, reference: e.reference ?? '', note: e.note ?? '' })),
    serviceCategory: a.serviceCategory ?? '',
    channel: a.trigger?.channel ?? '',
    inCatalogue: a.inCatalogue ?? '',
    changeType: refs.changeType ?? '',
    rfcs: listText(refs.rfcs),
    windowStart: refs.window?.start ?? '',
    windowEnd: refs.window?.end ?? '',
    tickets: listText(refs.tickets),
    volumeCount: a.volume ? String(a.volume.count) : '',
    volumeUnit: a.volume?.unit ?? '',
    sprint: refs.sprint ?? '',
    sprintImpact: (a.sprintImpact ?? []).map((s) => ({ story: s.story, points: String(s.points) })),
  };
}

/** Whether "Add more details (optional)" starts open: any of its fields has a value. */
export function moreDetailsHaveValues(values) {
  const v = values;
  return (
    [v.serviceCategory, v.channel, v.inCatalogue, v.changeType, v.rfcs, v.windowStart, v.windowEnd, v.tickets, v.volumeCount, v.volumeUnit, v.sprint].some(
      (x) => trim(x) !== '',
    ) || (v.sprintImpact ?? []).length > 0
  );
}

/** A new extra evidence item. The type starts empty, so nobody records an approval that never happened. */
export const newEvidence = () => ({ type: '', reference: '', note: '' });

/** What an extra evidence item still needs: "type", "reference", or null when it is complete or untouched. */
export function evidenceGap(item) {
  const type = trim(item?.type);
  const reference = trim(item?.reference);
  if (type === '' && reference === '' && trim(item?.note) === '') return null;
  if (type === '') return 'type';
  return reference === '' ? 'reference' : null;
}

/**
 * The evidence list from the proof of the request and the other items. An
 * extra item counts only when it has both a type and a reference, so one that
 * is half filled in never stops the proof of the request from being saved.
 */
export function evidenceFromValues(values) {
  const out = [];
  if (trim(values.proof) !== '') out.push({ type: REQUEST_EVIDENCE, reference: trim(values.proof), note: trim(values.proofNote) });
  for (const e of values.evidence ?? []) {
    if (trim(e.type) === '' || trim(e.reference) === '') continue;
    out.push({ type: e.type, reference: trim(e.reference), note: trim(e.note) });
  }
  return out;
}

/**
 * The activity field and value a form field saves to. Each form field saves
 * on its own when the person leaves it. Returns { field, value }.
 * @param {string} name a form field: title, description, reasonCode, requester,
 *   requestDate, evidence, serviceCategory, channel, inCatalogue, changeType,
 *   rfcs, window, tickets, volume, sprint, sprintImpact
 */
export function fieldChange(name, values) {
  const v = values;
  switch (name) {
    case 'title':
      return { field: 'title', value: trim(v.title) };
    case 'description':
      return { field: 'description', value: trim(v.description) };
    case 'reasonCode':
      return { field: 'reasonCode', value: v.reasonCode ?? '' };
    case 'requester':
      return { field: 'trigger.requester', value: trim(v.requester) };
    case 'requestDate':
      return { field: 'trigger.date', value: trim(v.requestDate) };
    case 'evidence':
      return { field: 'evidence', value: evidenceFromValues(v) };
    case 'serviceCategory':
      return { field: 'serviceCategory', value: v.serviceCategory ?? '' };
    case 'channel':
      return { field: 'trigger.channel', value: v.channel ?? '' };
    case 'inCatalogue':
      return { field: 'inCatalogue', value: v.inCatalogue ?? '' };
    case 'changeType':
      return { field: 'references.changeType', value: v.changeType ? v.changeType : null };
    case 'rfcs':
      return { field: 'references.rfcs', value: listFromText(v.rfcs) };
    case 'tickets':
      return { field: 'references.tickets', value: listFromText(v.tickets) };
    case 'window': {
      const start = trim(v.windowStart);
      const end = trim(v.windowEnd);
      return { field: 'references.window', value: start === '' && end === '' ? null : { start, end } };
    }
    case 'volume': {
      const count = numberFromText(v.volumeCount);
      const unit = trim(v.volumeUnit);
      return { field: 'volume', value: count === null && unit === '' ? null : { count: count ?? Number.NaN, unit } };
    }
    case 'sprint':
      return { field: 'references.sprint', value: trim(v.sprint) };
    case 'sprintImpact':
      return {
        field: 'sprintImpact',
        value: (v.sprintImpact ?? [])
          .filter((s) => trim(s.story) !== '' || trim(String(s.points ?? '')) !== '')
          .map((s) => ({ story: trim(s.story), points: numberFromText(s.points) ?? Number.NaN })),
      };
    default:
      return null;
  }
}

/** The form fields saved one by one after the draft is created (title and type go into the create). */
export const AFTER_CREATE_FIELDS = Object.freeze([
  'description',
  'reasonCode',
  'requester',
  'requestDate',
  'evidence',
  'serviceCategory',
  'channel',
  'inCatalogue',
  'changeType',
  'rfcs',
  'window',
  'tickets',
  'volume',
  'sprint',
  'sprintImpact',
]);

/** Whether a field would change anything on a new draft (empty fields are left alone). */
export function fieldHasValue(name, values) {
  const c = fieldChange(name, values);
  if (!c) return false;
  const v = c.value;
  return !(v === null || v === '' || (Array.isArray(v) && v.length === 0));
}

/**
 * When the draft is created: the title is valid, the person has moved to
 * another field, no "This may already be logged" notice is waiting for an
 * answer, and the person has not chosen "Add my hours to it". Until then
 * nothing is saved.
 */
export function shouldCreateDraft({ created = false, titleValid, leftTitle, noticeOpen, joined }) {
  return !created && titleValid === true && leftTitle === true && noticeOpen !== true && joined !== true;
}

/** A title the model accepts: 5 to 120 characters once trimmed. */
export const titleIsValid = (title) => trim(title).length >= 5 && trim(title).length <= 120;

// ---------------------------------------------------------------------------
// Effort lines on the form

const PLACEHOLDER_ID = '00000000-0000-4000-8000-000000000000';

/**
 * An effort line from one row of inputs. Returns { line, problems } where
 * problems maps date, phase, people, hoursEach and note to the model's words.
 * `complete` is false while any of the four needed values is empty.
 */
export function lineFromRow(row, { type, team, settings }) {
  const people = numberFromField(row.people);
  const hoursEach = numberFromField(row.hoursEach);
  const line = { team, phase: row.phase ?? '', date: trim(row.date), people: people ?? Number.NaN, hoursEach: hoursEach ?? Number.NaN, note: trim(row.note) };
  const complete = line.date !== '' && line.phase !== '' && people !== null && hoursEach !== null;
  const check = {
    ...line,
    id: PLACEHOLDER_ID,
    activityId: PLACEHOLDER_ID,
    enteredBy: { name: 'Check', team },
    updatedAt: '2026-01-01T00:00:00Z',
    removed: false,
  };
  const problems = {};
  for (const e of validateEffortLine(check, { id: PLACEHOLDER_ID, type }, settings)) {
    const key = e.field.split('.').pop();
    if (['date', 'phase', 'people', 'hoursEach', 'note'].includes(key) && !problems[key]) problems[key] = e.message;
  }
  return { line, problems, complete, valid: complete && Object.keys(problems).length === 0 };
}

/** Hours on a row, worked out at once: people × hours each, or 0 while either is missing. */
export function rowHours(row) {
  const p = numberFromField(row.people);
  const h = numberFromField(row.hoursEach);
  return Number.isFinite(p) && Number.isFinite(h) && p !== null && h !== null ? p * h : 0;
}

/** A new row: the date of the last row (or today), the first phase of the type, 1 person. */
export function newRow(type, rows, today) {
  const last = rows[rows.length - 1];
  return { id: null, date: last?.date || today, phase: PHASES[type]?.[0] ?? '', people: '1', hoursEach: '', note: '' };
}

/** The phase each row moves to when the type changes, and the sentence that says so (or null). */
export function typeChangeOutcome(rows, newType) {
  const first = PHASES[newType][0];
  const moving = rows.filter((r) => r.phase && !PHASES[newType].includes(r.phase));
  return {
    rows: rows.map((r) => (r.phase && !PHASES[newType].includes(r.phase) ? { ...r, phase: first } : r)),
    sentence: moving.length === 0 ? null : `${F.activity.typeChangedStart} ${newType}, so ${moving.length === 1 ? 'the effort line now uses' : `the ${moving.length} effort lines now use`} the phase ${first}.`,
  };
}

/** Whether a saved line has a possible duplicate (same team, phase and date on the same activity). */
export const isPossibleDuplicate = (effortLines, line) => findDuplicateLines(effortLines, line).length > 0;

// ---------------------------------------------------------------------------
// Before you submit

/**
 * "Before you submit": Title, What was done, Who asked, Proof of the request
 * and Hours, each "Done" or "Needed", worked out from what is on the form.
 * The check is the model's submissionErrors, so the form and the model agree.
 * @param {object} values the form values
 * @param {number} liveLines live or valid effort lines on the form
 */
export function submitChecklist(values, liveLines) {
  const candidate = {
    id: PLACEHOLDER_ID,
    title: trim(values.title),
    type: values.type,
    description: trim(values.description),
    trigger: { requester: trim(values.requester) },
    evidence: evidenceFromValues(values),
  };
  const lines = Array.from({ length: liveLines }, () => ({ activityId: PLACEHOLDER_ID, removed: false }));
  const missing = new Set(submissionErrors(candidate, lines).map((e) => e.field.replace(/^activity\./, '')));
  const rows = CHECKLIST.map((c) => ({ ...c, done: !missing.has(c.key), state: missing.has(c.key) ? F.activity.needed : F.activity.done }));
  const needed = rows.filter((r) => !r.done);
  return {
    rows,
    needed,
    ready: needed.length === 0 && !missing.has('type'),
    notSubmittedText: needed.length === 0 ? null : `${F.activity.notSubmitted} ${joinWords(needed.map((r) => r.label.toLowerCase()))}.`,
  };
}

/**
 * Typed values that could not be saved, for "Submit for review". Submitting
 * goes to another page, so it waits until each one is corrected or cleared:
 * nothing a person typed is thrown away without a word.
 * @param {string[]} names form fields whose last value was refused (see fieldChange)
 * @param {object} values the form values
 * @returns {{ names: string[], text: string|null }} the fields in page order, and the sentence
 */
export function unsavedValues(names, values) {
  const refused = new Set(names);
  if ((values.evidence ?? []).some((e) => evidenceGap(e) !== null)) refused.add('evidence');
  // Sprint fields are on the page only for Development work.
  if (values.type !== 'Development') for (const name of ['sprint', 'sprintImpact']) refused.delete(name);
  const found = Object.keys(F.activity.unsavedNames).filter((name) => refused.has(name));
  return { names: found, text: found.length === 0 ? null : `${F.activity.unsavedStart} ${joinWords(found.map((n) => F.activity.unsavedNames[n]))}. ${F.activity.unsavedEnd}` };
}

/** "a", "a and b", "a, b and c". */
export function joinWords(words) {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** "Submitted. ACT-0034 is waiting for Ana's review." (or "for review" when there are several reviewers). */
export function submittedText(number, settings) {
  const reviewers = settings.reviewers ?? [];
  const whose = reviewers.length === 1 ? `${reviewers[0].name}'s review` : 'review';
  return `${F.activity.submitted} ${displayNumber(number)} is waiting for ${whose}.`;
}

/** The save line under the buttons. */
export function draftSaveLine({ demo, time, created }) {
  if (!created) return F.activity.notSavedYet;
  if (demo) return `${F.activity.keptInDemo} ${F.activity.draftsNotCounted}`;
  return `${F.activity.savedAt} ${time}. ${F.activity.draftsNotCounted}`;
}

/** The dashed bar beside the form: its width in px for the hours so far (at least 12, at most maxPx). */
export function asideBarPx(hours, maxPx = 110) {
  return Math.max(12, Math.min(maxPx, Math.round(14 + hours * 4)));
}

// ---------------------------------------------------------------------------
// Who may use the form

/**
 * What a person sees for an activity: the form to edit it, or the reading
 * page (with the reason when they might expect to edit). Leads and a
 * reviewer with a team edit drafts and sent-back activities.
 * @returns {{ mode: 'edit'|'read', reason: string|null, canAddHours: boolean, addHoursReason: string|null }}
 */
export function activityMode(workspace, activity, person) {
  const actor = actorOf(person);
  const editable = activity.status === 'draft' || activity.status === 'sentBack';
  const editProblem = editable ? permissionProblem(workspace, 'editField', { activity }, actor) : null;
  const team = identify(workspace, actor)?.team ?? null;
  const addProblem = team ? permissionProblem(workspace, 'addLine', { activity, team }, actor) : F.join.needTeam;
  const canAddHours = addProblem === null && ['draft', 'submitted', 'sentBack'].includes(activity.status);
  if (editable && editProblem === null && identify(workspace, actor)?.isLead) return { mode: 'edit', reason: null, canAddHours, addHoursReason: null };
  return { mode: 'read', reason: editable ? editProblem ?? F.activity.editNeedsTeam : null, canAddHours, addHoursReason: canAddHours ? null : addProblem };
}

/** The actor the history.js actions take, from the person chosen in "Switch person". */
export function actorOf(person) {
  if (!person) return null;
  if (person.kind === 'lead') return { name: person.name, team: person.team };
  return { name: person.name, role: person.role };
}

/** Whether the person may start a new activity: a lead, or a reviewer with a team. */
export function canCreate(workspace, person) {
  return identify(workspace, actorOf(person))?.isLead === true;
}

// ---------------------------------------------------------------------------
// This may already be logged

const STATUS_WORDS = Object.freeze({
  draft: 'in draft',
  submitted: 'waiting for review',
  sentBack: 'sent back with a question',
  approved: 'approved',
  notExtra: 'marked as normal contract work',
});

/**
 * Up to 3 activities that may be the same work, from similarity.js.
 * Each: number, title, href, startedBy ("Started by Sven, Storage."),
 * sofar ("26 hours so far, waiting for review."), locked (approved or normal
 * contract work: a reviewer must reopen it first), and canAdd for this person.
 * Returns [] when the title has been answered with "It is different work".
 */
export function similarNotice(workspace, { title, date, excludeId = null, dismissedTitle = null }, person) {
  if (!titleIsValid(title)) return [];
  if (dismissedTitle !== null && trim(title).toLowerCase() === dismissedTitle) return [];
  const actor = actorOf(person);
  const team = identify(workspace, actor)?.team ?? null;
  return findSimilarActivities(workspace.activities, { title, trigger: { date } }, { excludeId })
    .slice(0, 3)
    .map(({ activity: a }) => {
      const locked = a.status === 'approved' || a.status === 'notExtra';
      const total = activityTotals(workspace, a.id).total;
      return {
        id: a.id,
        number: a.number,
        label: `${displayNumber(a.number)} ${a.title}`,
        startedBy: `${F.notice.startedBy} ${a.createdBy?.name}, ${a.createdBy?.team}.`,
        sofar: `${plural(total, 'hour')} so far, ${STATUS_WORDS[a.status] ?? a.status}.`,
        locked,
        lockedText: locked ? F.notice.locked : null,
        canAdd: !locked && team !== null && permissionProblem(workspace, 'addLine', { activity: a, team }, actor) === null,
      };
    });
}

/** The key "It is different work" remembers, so the notice stays closed for this title. */
export const dismissKey = (title) => trim(title).toLowerCase();

// ---------------------------------------------------------------------------
// Add my team's hours

/**
 * What the "Add my team's hours" pop-up shows: each team's hours so far, the
 * hours from the rows typed, and the sentence "4 h from Windows. The activity
 * goes from 26 h to 30 h." Rows that are not complete and valid add nothing.
 */
export function joinView(workspace, activityId, person, rows) {
  const a = workspace.activities.find((x) => x.id === activityId);
  const team = identify(workspace, actorOf(person))?.team ?? '';
  const totals = activityTotals(workspace, activityId);
  const teams = Object.entries(totals.byTeam)
    .filter(([, h]) => h > 0)
    .sort(([x, hx], [y, hy]) => hy - hx || x.localeCompare(y))
    .map(([name, h]) => ({ name, text: hoursText(h) }));
  const results = rows.map((r) => lineFromRow(r, { type: a.type, team, settings: workspace.settings }));
  const mine = results.filter((r) => r.valid).reduce((t, r) => t + lineHours(r.line), 0);
  return {
    heading: `Add the ${team} team's hours`,
    activity: `${displayNumber(a.number)} ${a.title}`,
    teams,
    noHoursYet: teams.length === 0 ? F.join.noHoursYet : null,
    mineText: `${hoursText(mine)} from ${team}.`,
    goesText: `The activity goes from ${hoursText(totals.total)} to ${hoursText(totals.total + mine)}.`,
    results,
    allValid: results.length > 0 && results.every((r) => r.valid),
  };
}

/** "Added 4 h from Windows to ACT-0033." from the pop-up's "4 h from Windows." */
export const joinAddedText = (mineText, number) => `${F.join.added} ${mineText.replace(/\.$/, '')} to ${displayNumber(number)}.`;

/** Hours so far for the dashed bar: live lines saved, plus valid rows not saved yet. */
export function hoursSoFar(workspace, activityId, pendingRows, ctx) {
  const saved = activityId ? workspace.effortLines.filter((l) => isLive(l) && l.activityId === activityId).reduce((t, l) => t + lineHours(l), 0) : 0;
  const pending = pendingRows.map((r) => lineFromRow(r, ctx)).filter((r) => r.valid).reduce((t, r) => t + lineHours(r.line), 0);
  return saved + pending;
}
