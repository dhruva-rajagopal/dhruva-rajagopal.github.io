// Edits and status changes, with change history. Pure functions, no DOM access.
//
// Every action takes (workspace, change, person, now, options) and returns
//   { ok: true,  workspace: <new workspace>, warnings: [] }
//   { ok: false, workspace: <the same workspace>, reason, problems }
// The workspace passed in is never changed.
//
// Who may do what:
// - The person is a reviewer when their name is one of the reviewers in
//   Settings; otherwise a lead of their team. (Roles are a demo switch, not
//   access control.)
// - A lead creates drafts, edits only draft and sent-back activities, and
//   only their own team's effort lines. A lead may add their own team's line
//   to a submitted activity. Leads submit.
// - Only a reviewer approves, marks not extra, sends back or reopens. A
//   reviewer edits submitted activities: any field, any team's line.
// - A reviewer with a team in Settings can also do everything a lead of that
//   team can (create, edit drafts, log their own team's effort, submit).
// - Approved and not-extra activities are locked until a reviewer reopens them.
// - A decision is dated with the person's local date, passed in as `today`
//   (YYYY-MM-DD), never taken from the UTC time.
// - Only a reviewer saves AI suggestions, and only on submitted activities.
//   Saving one never touches the decision or status. A suggestion is out of
//   date when the work changed after its check time.
//
// History: every change to an activity that is no longer a draft is written
// to the append-only history. Status changes are always written.

import { isReviewer, reviewerTeam, validateWorkspace, displayNumber, isLive } from './model.js';
import { isIsoDate, addDays } from './contractYears.js';
import { findDuplicateLines, findSimilarActivities } from './similarity.js';
import { STATUSES, TYPES, PHASES } from './content.js';

const LOCKED = ['approved', 'notExtra'];
const LEAD_EDITABLE = ['draft', 'sentBack'];
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label.toLowerCase()]));

/** Activity fields an edit may change. Nested fields use a dot: "trigger.date". */
export const EDITABLE_FIELDS = Object.freeze([
  'title',
  'description',
  'type',
  'serviceCategory',
  'trigger.requester',
  'trigger.date',
  'trigger.channel',
  'inCatalogue',
  'reasonCode',
  'volume',
  'references.changeType',
  'references.rfcs',
  'references.window',
  'references.tickets',
  'references.sprint',
  'sprintImpact',
  'evidence',
]);

/** Effort-line fields an edit may change. */
export const EDITABLE_LINE_FIELDS = Object.freeze(['team', 'phase', 'date', 'people', 'hoursEach', 'note']);

// ---------------------------------------------------------------------------
// Helpers

const refuse = (workspace, reason, problems = [reason]) => ({ ok: false, workspace, reason, problems });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const defaultNewId = () => globalThis.crypto.randomUUID();

function toUtc(now) {
  const date = now instanceof Date ? now : new Date(now);
  return typeof now !== 'undefined' && now !== null && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

/**
 * Who is acting: { name, role, team, isReviewer, isLead } or null.
 * A reviewer's team comes from Settings; a lead's from the person chosen.
 */
export function identify(workspace, actor) {
  if (!actor || typeof actor.name !== 'string' || actor.name.trim() === '') return null;
  const settings = workspace.settings;
  const role = typeof actor.role === 'string' ? actor.role.trim() : '';
  if (isReviewer(actor.name, settings)) {
    const reviewer = settings.reviewers.find((r) => r.name.trim().toLowerCase() === actor.name.trim().toLowerCase());
    const team = reviewerTeam(reviewer.name, settings);
    return { name: reviewer.name, role: role || reviewer.role, team, isReviewer: true, isLead: team !== null };
  }
  if (typeof actor.team === 'string' && settings.teams.includes(actor.team)) {
    return { name: actor.name.trim(), role: role || `${actor.team} lead`, team: actor.team, isReviewer: false, isLead: true };
  }
  return null;
}

export const APPROVE_NEEDS_CATEGORY = 'Choose a service category before approving.';

const NOT_IDENTIFIED = 'Choose who you are first: a reviewer named in Settings, or a lead of one of the teams.';

const lockedReason = (a) =>
  `${displayNumber(a.number)} is ${STATUS_LABEL[a.status]} and locked. A reviewer must reopen it before anything on it changes.`;

const isNow = (a) => `${displayNumber(a.number)} is ${a.status === 'draft' ? 'a draft' : STATUS_LABEL[a.status]}.`;

/** Why a lead of `team` may not do this, or null when they may. */
function leadProblem(type, target, team) {
  const a = target.activity;
  switch (type) {
    case 'submit':
      return LEAD_EDITABLE.includes(a.status) ? null : `Only draft and sent-back activities can be submitted. ${isNow(a)}`;
    case 'editField':
      return LEAD_EDITABLE.includes(a.status) ? null : `A lead can edit only draft and sent-back activities. ${isNow(a)}`;
    case 'addLine':
      if (target.team !== team) return `A lead may only add effort lines for their own team (${team}).`;
      return [...LEAD_EDITABLE, 'submitted'].includes(a.status) ? null : isNow(a);
    case 'editLine':
    case 'removeLine':
      if (target.line.team !== team) return `A lead may only change their own team's effort lines (${team}).`;
      if (target.team !== undefined && target.team !== team) return `A lead may only move a line to their own team (${team}).`;
      return LEAD_EDITABLE.includes(a.status) ? null : `A lead can change effort lines only on draft and sent-back activities. ${isNow(a)}`;
    default:
      return `Unknown action "${type}".`;
  }
}

/** Why a reviewer may not do this (outside the review actions), or null when they may. */
function reviewerProblem(type, target) {
  const a = target.activity;
  switch (type) {
    case 'submit':
      return 'Submitting is for leads. A reviewer can submit only when Settings gives them a team.';
    case 'editField':
      return a.status === 'submitted' ? null : `A reviewer edits submitted activities. ${isNow(a)}`;
    case 'addLine':
      return a.status === 'submitted' ? null : `A reviewer adds effort lines to submitted activities. ${isNow(a)}`;
    case 'editLine':
    case 'removeLine':
      return a.status === 'submitted' ? null : `A reviewer changes effort lines on submitted activities. ${isNow(a)}`;
    default:
      return `Unknown action "${type}".`;
  }
}

/**
 * Whether a person may take an action on an activity (and line). Returns a
 * plain-English reason when not, or null when allowed. Useful for the screen
 * to explain a disabled button before anything is tried.
 * @param {string} type editField | addLine | editLine | removeLine | submit | approve | markNotExtra | sendBack | reopen
 * @param {{ activity: object, line?: object, team?: string }} target team = the team of a line being added or moved to
 */
export function permissionProblem(workspace, type, target, actor) {
  const person = identify(workspace, actor);
  if (!person) return NOT_IDENTIFIED;
  const a = target.activity;
  const reviewerOnly = {
    approve: 'approve',
    markNotExtra: 'mark work as not extra',
    sendBack: 'send work back',
    reopen: 'reopen',
    saveSuggestion: 'save an AI suggestion',
  };

  if (reviewerOnly[type]) {
    if (!person.isReviewer) return `Only a reviewer can ${reviewerOnly[type]}.`;
    if (type === 'reopen') return LOCKED.includes(a.status) ? null : `Only approved or not-extra activities can be reopened. ${isNow(a)}`;
    if (type === 'saveSuggestion') return a.status === 'submitted' ? null : `AI suggestions are saved only on submitted activities. ${isNow(a)}`;
    return a.status === 'submitted' ? null : `Only submitted activities can be reviewed. ${isNow(a)}`;
  }

  if (LOCKED.includes(a.status)) return lockedReason(a);
  if ((type === 'editLine' || type === 'removeLine') && !isLive(target.line)) return 'This effort line was removed and cannot be changed.';

  // A reviewer with a team may act as a reviewer or as a lead of that team.
  const asLead = person.isLead ? leadProblem(type, target, person.team) : null;
  const asReviewer = person.isReviewer ? reviewerProblem(type, target) : null;
  if ((person.isLead && asLead === null) || (person.isReviewer && asReviewer === null)) return null;
  if (!person.isReviewer) return asLead;
  if (!person.isLead) return asReviewer;
  return type === 'submit' || LEAD_EDITABLE.includes(a.status) ? asLead : asReviewer;
}

/**
 * Shared start of every action: work out who is acting and when, find the
 * activity, check permission, and copy the workspace so the original is never changed.
 */
function start(workspace, type, activityId, actor, now, target = {}) {
  const at = toUtc(now);
  if (!at) return { error: 'The current time is missing or not a valid date and time.' };
  const person = identify(workspace, actor);
  if (!person) return { error: NOT_IDENTIFIED };
  const activity = workspace.activities.find((a) => a.id === activityId);
  if (!activity) return { error: 'That activity does not exist in this workspace.' };
  const problem = permissionProblem(workspace, type, { activity, ...target }, actor);
  if (problem) return { error: problem };

  const next = structuredClone(workspace);
  return { at, person, next, activity: next.activities.find((a) => a.id === activityId) };
}

function record(ctx, newId, entry) {
  ctx.next.history.push({
    id: newId(),
    at: ctx.at,
    by: { name: ctx.person.name, role: ctx.person.role },
    activityId: ctx.activity.id,
    ...entry,
  });
}

/**
 * Last step of every action: refuse if the change breaks any rule that was
 * not already broken before it. Otherwise return the new workspace.
 */
function finish(before, after, warnings = []) {
  const key = (e) => `${e.field}|${e.message}`;
  const known = new Set(validateWorkspace(before).map(key));
  const added = validateWorkspace(after).filter((e) => !known.has(key(e)));
  if (added.length > 0) return refuse(before, added[0].message, added.map((e) => e.message));
  return { ok: true, workspace: after, warnings };
}

function duplicateWarnings(workspace, line, activity) {
  return findDuplicateLines(workspace.effortLines, line).map(
    () => `Possible duplicate: ${activity ? displayNumber(activity.number) : 'this activity'} already has a ${line.team} line for ${line.phase} on ${line.date}.`,
  );
}

function readPath(object, path) {
  return path.split('.').reduce((value, key) => (value === null || value === undefined ? undefined : value[key]), object);
}

function writePath(object, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((o, k) => o[k], object);
  parent[last] = value;
}

// ---------------------------------------------------------------------------
// Create

/** Fields that may be filled in when an activity is created. */
export const CREATE_FIELDS = Object.freeze([
  'title',
  'description',
  'type',
  'serviceCategory',
  'trigger',
  'inCatalogue',
  'reasonCode',
  'volume',
  'references',
  'sprintImpact',
  'evidence',
]);

/** The next free activity number: one more than the highest in use. */
export function nextActivityNumber(workspace) {
  return Math.max(0, ...workspace.activities.map((a) => a.number)) + 1;
}

/**
 * change: { activity: { title, type, ...any of CREATE_FIELDS } }. A lead, or a
 * reviewer with a team, creates a draft with the next free number. Similar
 * existing activities come back as warnings; they never block.
 */
export function createActivity(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const at = toUtc(now);
  if (!at) return refuse(workspace, 'The current time is missing or not a valid date and time.');
  const person = identify(workspace, actor);
  if (!person) return refuse(workspace, NOT_IDENTIFIED);
  if (!person.isLead) return refuse(workspace, 'A reviewer can create activities only when Settings gives them a team.');

  const input = change?.activity ?? {};
  const unknown = Object.keys(input).filter((k) => !CREATE_FIELDS.includes(k));
  if (unknown.length > 0) return refuse(workspace, `The field "${unknown[0]}" cannot be set when creating an activity.`);

  const activity = {
    id: newId(),
    number: nextActivityNumber(workspace),
    title: input.title ?? '',
    description: input.description ?? '',
    updatedAt: at,
    type: input.type,
    serviceCategory: input.serviceCategory ?? '',
    trigger: { requester: '', date: '', channel: '', ...structuredClone(input.trigger ?? {}) },
    inCatalogue: input.inCatalogue ?? '',
    reasonCode: input.reasonCode ?? '',
    volume: structuredClone(input.volume ?? null),
    references: { changeType: null, rfcs: [], window: null, tickets: [], sprint: '', ...structuredClone(input.references ?? {}) },
    sprintImpact: structuredClone(input.sprintImpact ?? []),
    evidence: structuredClone(input.evidence ?? []),
    createdBy: { name: person.name, team: person.team },
    status: 'draft',
    suggestion: null,
    decision: null,
  };
  const next = structuredClone(workspace);
  next.activities.push(activity);

  const warnings = findSimilarActivities(workspace.activities, activity).map(
    (m) => `${displayNumber(m.activity.number)} "${m.activity.title}" looks similar. Check it is not the same work.`,
  );
  return finish(workspace, next, warnings);
}

/**
 * True when an approved or not-extra activity has live effort entered by the
 * reviewer who made the decision. The screens and reports show
 * "Includes the reviewer's own effort".
 */
export function includesReviewerOwnEffort(workspace, activityId) {
  const activity = workspace.activities.find((a) => a.id === activityId);
  if (!activity || !LOCKED.includes(activity.status) || !activity.decision?.by?.name) return false;
  const decidedBy = activity.decision.by.name.trim().toLowerCase();
  return workspace.effortLines.some(
    (l) => isLive(l) && l.activityId === activityId && l.enteredBy?.name?.trim().toLowerCase() === decidedBy,
  );
}

// ---------------------------------------------------------------------------
// Activity fields

/** change: { activityId, field, value } where field is one of EDITABLE_FIELDS. */
export function editField(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const { activityId, field, value } = change ?? {};
  if (!EDITABLE_FIELDS.includes(field)) return refuse(workspace, `The field "${field}" cannot be edited here.`);
  const ctx = start(workspace, 'editField', activityId, actor, now);
  if (ctx.error) return refuse(workspace, ctx.error);

  const from = readPath(ctx.activity, field);
  if (same(from, value)) return { ok: true, workspace, warnings: [] }; // nothing to change
  writePath(ctx.activity, field, structuredClone(value));
  ctx.activity.updatedAt = ctx.at;
  if (ctx.activity.status !== 'draft') {
    record(ctx, newId, { field, from: structuredClone(from ?? null), to: structuredClone(value ?? null) });
  }
  return finish(workspace, ctx.next);
}

/**
 * change: { activityId, type }. Changing the type moves each live line whose
 * phase does not belong to the new type to the new type's first phase, in the
 * same step, so the type and the phases always agree. Refused when a line the
 * person may not change would have to move, or when the activity has sprint
 * impact and the new type is not Development. The result has `moved`: how many
 * lines moved.
 */
export function changeType(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const { activityId, type } = change ?? {};
  if (!TYPES.includes(type)) return refuse(workspace, `Type of work must be one of: ${TYPES.join(', ')}.`);
  const ctx = start(workspace, 'editField', activityId, actor, now);
  if (ctx.error) return refuse(workspace, ctx.error);
  const from = ctx.activity.type;
  if (from === type) return { ok: true, workspace, warnings: [], moved: 0 };
  if (type !== 'Development' && (ctx.activity.sprintImpact ?? []).length > 0) {
    return refuse(workspace, 'Sprint impact is only for Development activities. Remove the sprint impact first, then change the type.');
  }

  const first = PHASES[type][0];
  const original = workspace.activities.find((a) => a.id === activityId);
  let moved = 0;
  for (const line of ctx.next.effortLines) {
    if (!isLive(line) || line.activityId !== activityId || PHASES[type].includes(line.phase)) continue;
    const before = workspace.effortLines.find((l) => l.id === line.id);
    const problem = permissionProblem(workspace, 'editLine', { activity: original, line: before }, actor);
    if (problem) return refuse(workspace, `${problem} The type cannot change while the ${line.team} line uses a ${from} phase.`);
    if (ctx.activity.status !== 'draft') record(ctx, newId, { effortLineId: line.id, field: 'phase', from: line.phase, to: first });
    line.phase = first;
    line.updatedAt = ctx.at;
    moved += 1;
  }
  if (ctx.activity.status !== 'draft') record(ctx, newId, { field: 'type', from, to: type });
  ctx.activity.type = type;
  ctx.activity.updatedAt = ctx.at;
  const result = finish(workspace, ctx.next);
  return result.ok ? { ...result, moved } : result;
}

// ---------------------------------------------------------------------------
// Effort lines

/** change: { activityId, line: { team, phase, date, people, hoursEach, note } }. A lead's team is used when no team is given. */
export function addEffortLine(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const input = change?.line ?? {};
  const person = identify(workspace, actor);
  const team = input.team ?? person?.team;
  if (person && typeof team !== 'string') return refuse(workspace, 'Choose the team for this effort line.');
  const ctx = start(workspace, 'addLine', change?.activityId, actor, now, { team });
  if (ctx.error) return refuse(workspace, ctx.error);

  const line = {
    id: newId(),
    activityId: ctx.activity.id,
    team,
    phase: input.phase,
    date: input.date,
    people: input.people,
    hoursEach: input.hoursEach,
    note: input.note ?? '',
    enteredBy: { name: ctx.person.name, team: ctx.person.team },
    updatedAt: ctx.at,
    removed: false,
  };
  ctx.next.effortLines.push(line);
  if (ctx.activity.status !== 'draft') {
    const { team: t, phase, date, people, hoursEach, note } = line;
    record(ctx, newId, { effortLineId: line.id, field: 'effortLine', from: null, to: { team: t, phase, date, people, hoursEach, note } });
  }
  return finish(workspace, ctx.next, duplicateWarnings(ctx.next, line, ctx.activity));
}

/** change: { lineId, changes: { people?, hoursEach?, ... } } with keys from EDITABLE_LINE_FIELDS. */
export function editEffortLine(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const { lineId, changes = {} } = change ?? {};
  const original = workspace.effortLines.find((l) => l.id === lineId);
  if (!original) return refuse(workspace, 'That effort line does not exist in this workspace.');
  const unknown = Object.keys(changes).filter((k) => !EDITABLE_LINE_FIELDS.includes(k));
  if (unknown.length > 0) return refuse(workspace, `The effort-line field "${unknown[0]}" cannot be edited here.`);

  const ctx = start(workspace, 'editLine', original.activityId, actor, now, { line: original, team: changes.team });
  if (ctx.error) return refuse(workspace, ctx.error);

  const line = ctx.next.effortLines.find((l) => l.id === lineId);
  const changed = Object.entries(changes).filter(([key, value]) => !same(line[key], value));
  if (changed.length === 0) return { ok: true, workspace, warnings: [] };
  for (const [key, value] of changed) {
    if (ctx.activity.status !== 'draft') record(ctx, newId, { effortLineId: line.id, field: key, from: line[key], to: value });
    line[key] = value;
  }
  line.updatedAt = ctx.at;
  return finish(workspace, ctx.next, duplicateWarnings(ctx.next, line, ctx.activity));
}

/** change: { lineId }. The line is kept with removed: true, so an older file cannot bring it back. */
export function removeEffortLine(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const original = workspace.effortLines.find((l) => l.id === change?.lineId);
  if (!original) return refuse(workspace, 'That effort line does not exist in this workspace.');
  const ctx = start(workspace, 'removeLine', original.activityId, actor, now, { line: original });
  if (ctx.error) return refuse(workspace, ctx.error);

  const others = workspace.effortLines.filter((l) => isLive(l) && l.activityId === original.activityId && l.id !== original.id);
  if (ctx.activity.status !== 'draft' && others.length === 0) {
    return refuse(workspace, `This is the last effort line. A ${STATUS_LABEL[ctx.activity.status]} activity needs at least one.`);
  }
  const line = ctx.next.effortLines.find((l) => l.id === original.id);
  line.removed = true;
  line.updatedAt = ctx.at;
  if (ctx.activity.status !== 'draft') record(ctx, newId, { effortLineId: line.id, field: 'removed', from: false, to: true });
  return finish(workspace, ctx.next);
}

// ---------------------------------------------------------------------------
// Status changes

function setStatus(ctx, newId, status, note) {
  const from = ctx.activity.status;
  ctx.activity.status = status;
  ctx.activity.updatedAt = ctx.at;
  record(ctx, newId, { field: 'status', from, to: status, ...(note ? { note } : {}) });
}

/** change: { activityId }. Submitting again after a send-back clears the decision; the question stays in history. */
export function submit(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const ctx = start(workspace, 'submit', change?.activityId, actor, now);
  if (ctx.error) return refuse(workspace, ctx.error);

  if (ctx.activity.decision) {
    record(ctx, newId, { field: 'decision', from: ctx.activity.decision, to: null, note: 'Cleared when submitted again.' });
    ctx.activity.decision = null;
  }
  setStatus(ctx, newId, 'submitted');
  const result = finish(workspace, ctx.next);
  if (!result.ok) {
    return refuse(workspace, `${displayNumber(ctx.activity.number)} cannot be submitted yet. ${result.reason}`, result.problems);
  }
  return result;
}

/**
 * The decision date: the person's local date, passed in by the screen. It
 * must be within a day of the UTC date (time zones run from UTC−12 to UTC+14).
 */
export function checkToday(today, at) {
  if (!isIsoDate(today)) return 'Today\'s date is missing. The screen must pass the person\'s local date (YYYY-MM-DD).';
  const utcDate = at.slice(0, 10);
  if (![addDays(utcDate, -1), utcDate, addDays(utcDate, 1)].includes(today)) {
    return `Today's date (${today}) does not match the current time (${at}).`;
  }
  return null;
}

function decide(workspace, type, status, decisionInput, actor, now, newId, statusNote) {
  const ctx = start(workspace, type, decisionInput.activityId, actor, now);
  if (ctx.error) return refuse(workspace, ctx.error);
  // The reports group extra work by service category, so approving needs one.
  // Marking as normal contract work and sending back do not.
  if (type === 'approve' && (typeof ctx.activity.serviceCategory !== 'string' || ctx.activity.serviceCategory.trim() === '')) {
    return refuse(workspace, APPROVE_NEEDS_CATEGORY);
  }
  const todayProblem = checkToday(decisionInput.today, ctx.at);
  if (todayProblem) return refuse(workspace, todayProblem);
  ctx.activity.decision = {
    tag: decisionInput.tag,
    clause: decisionInput.clause,
    by: { name: ctx.person.name, role: ctx.person.role },
    on: decisionInput.today,
    note: decisionInput.note ?? '',
  };
  setStatus(ctx, newId, status, statusNote);
  return finish(workspace, ctx.next);
}

/** change: { activityId, tag, clause, note?, today }. For Out of contract, CIP or Resource unit. today = local date. */
export function approve(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  if (change?.tag === 'In scope') return refuse(workspace, 'Work tagged In scope is not extra. Use "Mark not extra" instead.');
  if (change?.tag === 'Unclear') return refuse(workspace, 'An activity cannot be approved as Unclear. Send it back with a question instead.');
  return decide(workspace, 'approve', 'approved', change ?? {}, actor, now, newId, `Decision: ${change?.tag}, ${change?.clause}.`);
}

/** change: { activityId, clause, note?, today }. The reviewer decides the work is normal contract work (In scope). */
export function markNotExtra(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  return decide(workspace, 'markNotExtra', 'notExtra', { ...change, tag: 'In scope' }, actor, now, newId, `Decision: In scope, ${change?.clause}.`);
}

/** change: { activityId, question, tag?, clause?, today }. Tag and clause default to Unclear, NONE. */
export function sendBack(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const question = typeof change?.question === 'string' ? change.question.trim() : '';
  if (question === '') return refuse(workspace, 'Write the question for the lead before sending it back.');
  const input = { activityId: change.activityId, tag: change.tag ?? 'Unclear', clause: change.clause ?? 'NONE', note: question, today: change.today };
  return decide(workspace, 'sendBack', 'sentBack', input, actor, now, newId, question);
}

/** change: { activityId, note? }. Back to submitted; the old decision is kept in history. */
export function reopen(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const ctx = start(workspace, 'reopen', change?.activityId, actor, now);
  if (ctx.error) return refuse(workspace, ctx.error);
  record(ctx, newId, { field: 'decision', from: ctx.activity.decision, to: null, note: change?.note?.trim() || 'Reopened by the reviewer.' });
  ctx.activity.decision = null;
  setStatus(ctx, newId, 'submitted');
  return finish(workspace, ctx.next);
}

// ---------------------------------------------------------------------------
// AI suggestions (section 7.4)

export const SUGGESTION_FIELDS = Object.freeze(['tag', 'clause', 'reason', 'quote', 'missingEvidence', 'summary']);

// Changes that do not alter the work itself: a decision, a status, the
// suggestion, a number given on merge.
const NOT_CONTENT = new Set(['status', 'decision', 'suggestion', 'number']);

/**
 * Whether the activity or any of its effort lines (removed ones too) changed
 * after `since` (a UTC date-time). Status, decision and suggestion changes
 * do not count: approving an activity does not change the work.
 */
export function changedSince(workspace, activityId, since) {
  const activity = workspace.activities.find((a) => a.id === activityId);
  if (!activity) return false;
  const t = Date.parse(since);
  if (workspace.effortLines.some((l) => l.activityId === activityId && Date.parse(l.updatedAt) > t)) return true;
  const later = workspace.history.filter((h) => h.activityId === activityId && Date.parse(h.at) > t);
  if (later.some((h) => !NOT_CONTENT.has(h.field))) return true;
  // A change with no history entry (for example a draft edit) is a change.
  return Date.parse(activity.updatedAt) > t && later.length === 0;
}

/**
 * A suggestion is out of date when the activity or any of its effort lines
 * changed after the AI check (`checkedAt`). The screen then says
 * "Changed since the AI check. Run it again."
 */
export function isSuggestionOutOfDate(workspace, activityId) {
  const activity = workspace.activities.find((a) => a.id === activityId);
  if (!activity?.suggestion?.checkedAt) return false;
  return changedSince(workspace, activityId, activity.suggestion.checkedAt);
}

/**
 * change: { activityId, suggestion: { tag, clause, reason, quote, missingEvidence, summary }, promptBuiltAt? }
 * Only a reviewer saves AI suggestions, and only on submitted activities. It
 * sets `suggestion` with `checkedAt` (now), and never touches the decision or status.
 * promptBuiltAt: when the prompt was built. If the activity changed after
 * that, the AI saw an old copy, so the suggestion is refused.
 */
export function saveSuggestion(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const ctx = start(workspace, 'saveSuggestion', change?.activityId, actor, now);
  if (ctx.error) return refuse(workspace, ctx.error);
  const n = displayNumber(ctx.activity.number);
  const input = change?.suggestion;
  if (!input || typeof input !== 'object') return refuse(workspace, 'The AI suggestion is missing.');
  const unknown = Object.keys(input).filter((k) => !SUGGESTION_FIELDS.includes(k));
  if (unknown.length > 0) return refuse(workspace, `The field "${unknown[0]}" is not part of an AI suggestion.`);
  if (change.promptBuiltAt !== undefined) {
    const built = toUtc(change.promptBuiltAt);
    if (!built) return refuse(workspace, 'The time the prompt was built is not a valid date and time.');
    if (changedSince(workspace, ctx.activity.id, built)) {
      return refuse(workspace, `${n} changed after the prompt was built, so the AI saw an older copy. Run the AI check again.`);
    }
  }

  const suggestion = { ...structuredClone(Object.fromEntries(SUGGESTION_FIELDS.map((k) => [k, input[k]]))), checkedAt: ctx.at };
  record(ctx, newId, { field: 'suggestion', from: ctx.activity.suggestion, to: suggestion, note: 'AI suggestion saved by the reviewer.' });
  ctx.activity.suggestion = suggestion;
  ctx.activity.updatedAt = ctx.at;
  const result = finish(workspace, ctx.next);
  if (!result.ok) return refuse(workspace, `The AI suggestion for ${n} cannot be saved. ${result.reason}`, result.problems);
  return result;
}

// ---------------------------------------------------------------------------

const ACTIONS = Object.freeze({
  changeType,
  create: createActivity,
  editField,
  addLine: addEffortLine,
  editLine: editEffortLine,
  removeLine: removeEffortLine,
  submit,
  approve,
  markNotExtra,
  sendBack,
  reopen,
  saveSuggestion,
});

/** One entry point for the screen: action = { type, ...change }. */
export function applyAction(workspace, action, actor, now, options) {
  const run = ACTIONS[action?.type];
  if (!run) return refuse(workspace, `Unknown action "${action?.type}".`);
  return run(workspace, action, actor, now, options);
}
