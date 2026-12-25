// Settings and baseline actions: change settings, start a new baseline
// version, edit a draft version, approve it.
//
// Pure functions, like those in history.js: each takes the workspace, the
// change, the person and the current time, and returns
//   { ok: true, workspace, warnings }  or  { ok: false, workspace, reason, problems }
// A refused action returns the same workspace it was given, unchanged. The
// workspace passed in is never changed.
//
// Rules:
// - Start a new ledger: an empty workspace from settings the person fills in
//   (no sample data) and no baseline. The admin then creates version 1, blank
//   or from the AI draft, effective from the contract start. Activities can be
//   drafted before a baseline is approved, but not approved.
// - Only the admin (named in Settings) can change settings, or create, edit,
//   approve or discard a baseline version. (Roles are a demo switch, not access control.)
// - A new version starts as a complete copy of the latest one, in draft, unless
//   items are given (for example from the AI draft). At most one draft at a time.
// - An approved version is never edited or discarded: changes need a new version.
// - A baseline needs at least one in-scope item before it can be approved.
// - A change that would break existing records is refused, naming the
//   activities affected (for example removing a team that has effort lines,
//   or a term that leaves lines outside it).

import { validateWorkspace, validateSettings, displayNumber, uncheckedSources, SCHEMA_VERSION } from './model.js';
import { isInTerm } from './contractYears.js';
import { checkToday } from './history.js';

export const SETTINGS_FIELDS = Object.freeze([
  'projectName',
  'clientName',
  'providerName',
  'contractStart',
  'termYears',
  'teams',
  'reviewers',
  'admin',
  'rate',
  'logos',
  'allowance',
]);

export const BASELINE_DRAFT_FIELDS = Object.freeze(['effectiveFrom', 'source', 'items', 'resourceUnits']);

const refuse = (workspace, reason, problems = [reason]) => ({ ok: false, workspace, reason, problems });
const defaultNewId = () => globalThis.crypto.randomUUID();

function toUtc(now) {
  const date = now instanceof Date ? now : new Date(now);
  return typeof now !== 'undefined' && now !== null && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
}

const sameName = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Shared start: the time is valid and the person is the admin. Returns an error message or null. */
function adminProblem(workspace, actor, now, what) {
  if (!toUtc(now)) return 'The current time is missing or not a valid date and time.';
  const admin = workspace.settings.admin;
  if (!actor || !sameName(actor.name, admin.name)) return `Only the contract owner (${admin.name}) can change this.`;
  return null;
}

/** The activity numbers behind a list of validation problems, as "ACT-0001, ACT-0004". */
function affectedActivities(workspace, problems) {
  const numbers = new Set();
  const byId = new Map(workspace.activities.map((a) => [a.id, a]));
  for (const { field } of problems) {
    const match = /^(activities|effortLines|history)\[(\d+)\]/.exec(field ?? '');
    if (!match) continue;
    const record = workspace[match[1]][Number(match[2])];
    const activity = match[1] === 'activities' ? record : byId.get(record?.activityId);
    if (activity) numbers.add(activity.number);
  }
  return [...numbers].sort((x, y) => x - y).map(displayNumber);
}

const affectedText = (numbers) => (numbers.length > 0 ? ` Affected: ${numbers.join(', ')}.` : '');

/**
 * Validate the result. Refuse only for problems the change added; problems
 * that were already there are not this change's fault.
 */
function finish(before, after, intro) {
  const known = new Set(validateWorkspace(before).map((e) => `${e.field}\u0000${e.message}`));
  const added = validateWorkspace(after).filter((e) => !known.has(`${e.field}\u0000${e.message}`));
  if (added.length === 0) return { ok: true, workspace: after, warnings: [] };
  const reason = `${intro} ${added[0].message}${affectedText(affectedActivities(after, added))}`;
  return refuse(before, reason, added.map((e) => e.message));
}

/** The activities that have effort lines matching a test, as display numbers. */
function activitiesWithLines(workspace, test) {
  const ids = new Set(workspace.effortLines.filter(test).map((l) => l.activityId));
  return workspace.activities
    .filter((a) => ids.has(a.id))
    .map((a) => a.number)
    .sort((x, y) => x - y)
    .map(displayNumber);
}

// ---------------------------------------------------------------------------
// New ledger

/** Settings with every field empty, for the "start a new ledger" form to fill in. */
export function blankSettings() {
  return {
    projectName: '',
    clientName: '',
    providerName: '',
    contractStart: '',
    termYears: null,
    teams: [],
    reviewers: [],
    admin: { name: '', role: '' },
    allowance: { label: 'CIP hours', hours: 0, per: 'year', carryOver: 'none' },
  };
}

const trimmed = (value) => (typeof value === 'string' ? value.trim() : value);
const trimPerson = (person) => (person && typeof person === 'object' ? Object.fromEntries(Object.entries(person).map(([k, v]) => [k, trimmed(v)])) : person);

/**
 * Start a new ledger: an empty workspace (no sample data, no baseline) from
 * the settings the person filled in. Returns { ok: true, workspace } or
 * { ok: false, workspace: null, reason, problems }.
 */
export function startNewLedger(settingsInput) {
  const s = structuredClone(settingsInput ?? {});
  for (const key of ['projectName', 'clientName', 'providerName', 'contractStart']) s[key] = trimmed(s[key]);
  if (Array.isArray(s.teams)) s.teams = s.teams.map(trimmed);
  if (Array.isArray(s.reviewers)) s.reviewers = s.reviewers.map(trimPerson);
  s.admin = trimPerson(s.admin);
  if (s.rate === null) delete s.rate; // the rate is optional

  const errors = validateSettings(s);
  if (errors.length > 0) return { ok: false, workspace: null, reason: errors[0].message, problems: errors.map((e) => e.message) };
  const workspace = { schemaVersion: SCHEMA_VERSION, settings: s, baselines: [], activities: [], effortLines: [], history: [] };
  const all = validateWorkspace(workspace);
  if (all.length > 0) return { ok: false, workspace: null, reason: all[0].message, problems: all.map((e) => e.message) };
  return { ok: true, workspace, warnings: [] };
}

// ---------------------------------------------------------------------------
// Settings

/**
 * change: { changes: { projectName?, teams?, reviewers?, rate?, ... } }.
 * Settings changes are not written to the history, which records activity changes.
 */
export function updateSettings(workspace, change, actor, now) {
  const notAdmin = adminProblem(workspace, actor, now, 'change the settings');
  if (notAdmin) return refuse(workspace, notAdmin);

  const changes = change?.changes ?? {};
  const unknown = Object.keys(changes).filter((k) => !SETTINGS_FIELDS.includes(k));
  if (unknown.length > 0) return refuse(workspace, `The setting "${unknown[0]}" cannot be changed here.`);

  const before = workspace.settings;
  const settings = { ...structuredClone(before), ...structuredClone(changes) };
  if (changes.rate === null) delete settings.rate; // the rate is optional

  const settingsErrors = validateSettings(settings);
  if (settingsErrors.length > 0) return refuse(workspace, settingsErrors[0].message, settingsErrors.map((e) => e.message));

  // Removing a team that has effort lines (removed lines too: they stay on record).
  if (Array.isArray(changes.teams)) {
    for (const team of before.teams.filter((t) => !settings.teams.includes(t))) {
      const affected = activitiesWithLines(workspace, (l) => l.team === team);
      if (affected.length > 0) {
        return refuse(workspace, `Team "${team}" cannot be removed: it has effort lines on ${affected.join(', ')}. Move or remove those lines first.`);
      }
    }
  }

  // New contract dates that leave effort lines outside the term.
  if ('contractStart' in changes || 'termYears' in changes) {
    const affected = activitiesWithLines(workspace, (l) => !isInTerm(l.date, settings.contractStart, settings.termYears));
    if (affected.length > 0) {
      return refuse(workspace, `The new contract dates would leave effort lines outside the term on ${affected.join(', ')}. Change those dates first.`);
    }
  }

  const next = structuredClone(workspace);
  next.settings = settings;
  // Version 1 starts with the contract: while it is a draft, it follows a new start date.
  const first = next.baselines.find((b) => b.version === 1 && b.status === 'draft');
  if (first && 'contractStart' in changes) first.effectiveFrom = settings.contractStart;
  return finish(workspace, next, 'This settings change would break existing records:');
}

// ---------------------------------------------------------------------------
// Baseline versions

const latestBaseline = (workspace) => workspace.baselines.reduce((a, b) => (b.version > a.version ? b : a));

/**
 * change: { effectiveFrom, source, items?, resourceUnits? }. Starts a new draft version.
 * - Version 1 (no baseline yet) is effective from the contract start unless
 *   another date is given, and starts blank unless items are given.
 * - A later version is a complete copy of the latest version, unless items or
 *   resource units are given (for example from the AI draft of a change request).
 */
export function createBaselineVersion(workspace, change, actor, now, { newId = defaultNewId } = {}) {
  const notAdmin = adminProblem(workspace, actor, now, 'create a version of the contract list');
  if (notAdmin) return refuse(workspace, notAdmin);
  const draft = workspace.baselines.find((b) => b.status === 'draft');
  if (draft) {
    return refuse(workspace, `Version ${draft.version} is still a draft. Approve it, discard it, or keep editing it, before starting another version.`);
  }

  const latest = workspace.baselines.length > 0 ? latestBaseline(workspace) : null;
  const next = structuredClone(workspace);
  next.baselines.push({
    id: newId(),
    version: latest ? latest.version + 1 : 1,
    status: 'draft',
    effectiveFrom: change?.effectiveFrom ?? (latest ? undefined : workspace.settings.contractStart),
    source: change?.source,
    approvedBy: null,
    approvedOn: null,
    items: structuredClone(change?.items ?? latest?.items ?? []),
    resourceUnits: structuredClone(change?.resourceUnits ?? latest?.resourceUnits ?? []),
  });
  return finish(workspace, next, 'The new version cannot be created:');
}

/** change: { baselineId }. A draft version can be discarded; an approved one cannot. */
export function discardBaselineDraft(workspace, change, actor, now) {
  const notAdmin = adminProblem(workspace, actor, now, 'discard a version of the contract list');
  if (notAdmin) return refuse(workspace, notAdmin);
  const found = findDraft(workspace, change?.baselineId, (v) => `Version ${v} is approved and cannot be discarded. Create a new version for changes.`);
  if (found.error) return refuse(workspace, found.error);
  const next = structuredClone(workspace);
  next.baselines.splice(found.index, 1);
  return finish(workspace, next, `Version ${found.baseline.version} cannot be discarded:`);
}

/** Find a baseline the admin may change. Returns { baseline, index } or { error }. */
function findDraft(workspace, baselineId, approvedMessage) {
  const index = workspace.baselines.findIndex((b) => b.id === baselineId);
  if (index === -1) return { error: 'That version of the contract list was not found.' };
  const baseline = workspace.baselines[index];
  if (baseline.status !== 'draft') return { error: approvedMessage(baseline.version) };
  return { baseline, index };
}

/** change: { baselineId, changes: { effectiveFrom?, source?, items?, resourceUnits? } }. Drafts only. */
export function editBaselineDraft(workspace, change, actor, now) {
  const notAdmin = adminProblem(workspace, actor, now, 'edit a version of the contract list');
  if (notAdmin) return refuse(workspace, notAdmin);
  const found = findDraft(workspace, change?.baselineId, (v) => `Version ${v} is approved and cannot be edited. Create a new version for changes.`);
  if (found.error) return refuse(workspace, found.error);

  const changes = change?.changes ?? {};
  const unknown = Object.keys(changes).filter((k) => !BASELINE_DRAFT_FIELDS.includes(k));
  if (unknown.length > 0) return refuse(workspace, `The field "${unknown[0]}" cannot be edited here.`);

  const next = structuredClone(workspace);
  next.baselines[found.index] = { ...next.baselines[found.index], ...structuredClone(changes) };
  return finish(workspace, next, `Version ${found.baseline.version} cannot be changed this way:`);
}

/**
 * change: { baselineId, today }. today = the admin's local date (YYYY-MM-DD),
 * recorded as approvedOn. Refused if the approved version would break
 * existing decisions or suggestions.
 */
export function approveBaseline(workspace, change, actor, now) {
  const notAdmin = adminProblem(workspace, actor, now, 'approve a version of the contract list');
  if (notAdmin) return refuse(workspace, notAdmin);
  const found = findDraft(workspace, change?.baselineId, (v) => `Version ${v} is already approved.`);
  if (found.error) return refuse(workspace, found.error);
  const todayProblem = checkToday(change?.today, toUtc(now));
  if (todayProblem) return refuse(workspace, todayProblem);
  const unchecked = uncheckedSources(found.baseline);
  if (unchecked.length > 0) {
    const list = unchecked.length === 1 ? `the quote for ${unchecked[0]} has` : `the quotes for ${unchecked.join(', ')} have`;
    return refuse(
      workspace,
      `Version ${found.baseline.version} cannot be approved yet: ${list} not been checked. Compare each with the contract and mark it "Checked by hand".`,
    );
  }

  const admin = workspace.settings.admin;
  const next = structuredClone(workspace);
  next.baselines[found.index] = {
    ...next.baselines[found.index],
    status: 'approved',
    approvedBy: { name: admin.name, role: admin.role },
    approvedOn: change.today,
  };
  return finish(workspace, next, `Version ${found.baseline.version} cannot be approved: it would break existing records.`);
}

/**
 * change: { baselineId, entryId }. The admin compared the source quote of an
 * item or resource unit with the contract: its check becomes "byHand".
 * Drafts only. A quote the page already found in the contract stays "found".
 */
export function markSourceCheckedByHand(workspace, change, actor, now) {
  const notAdmin = adminProblem(workspace, actor, now, 'mark a source as checked');
  if (notAdmin) return refuse(workspace, notAdmin);
  const found = findDraft(workspace, change?.baselineId, (v) => `Version ${v} is approved and cannot be changed. Create a new version for changes.`);
  if (found.error) return refuse(workspace, found.error);
  const next = structuredClone(workspace);
  const baseline = next.baselines[found.index];
  const entry = [...baseline.items, ...baseline.resourceUnits].find((e) => e.id === change?.entryId);
  if (!entry) return refuse(workspace, `Version ${baseline.version} has no item or resource unit ${change?.entryId}.`);
  if (!entry.source) return refuse(workspace, `${entry.id} has no source quote to check.`);
  if (entry.source.check === 'found') return { ok: true, workspace, warnings: [`The page already found the quote for ${entry.id} in the contract.`] };
  entry.source.check = 'byHand';
  return finish(workspace, next, `The source of ${entry.id} cannot be marked:`);
}

const ACTIONS = Object.freeze({
  updateSettings,
  markSourceCheckedByHand,
  createBaselineVersion,
  editBaselineDraft,
  approveBaseline,
  discardBaselineDraft,
});

/** Run a setup action by name, e.g. for the screens. */
export function applySetupAction(workspace, type, change, actor, now, options) {
  const action = ACTIONS[type];
  if (!action) return refuse(workspace, `Unknown action "${type}".`);
  return action(workspace, change, actor, now, options);
}
