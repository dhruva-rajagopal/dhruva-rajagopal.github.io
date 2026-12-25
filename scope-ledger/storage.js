// Saving in this browser, export and import, and merging files from other people.
// This is the only file allowed to use localStorage, and only under one key.
// Every function takes the store as a parameter (anything with getItem,
// setItem and removeItem), so tests run without a browser.
//
// Problems are returned as plain English, never thrown.

import { validateWorkspace, validateBaselineVersions, SCHEMA_VERSION, displayNumber, isLive, isDateNotGiven, upgradeWorkspace } from './model.js';
import { REOPENED_ON_MERGE } from './content.js';

export const STORAGE_KEY = 'scopeLedger.v1';
/** Warn above this many characters (about 4 MB). Browsers allow roughly 5 MB per site. */
export const SIZE_WARNING_CHARS = 4 * 1024 * 1024;

export const MESSAGES = Object.freeze({
  blocked:
    'This browser is not letting the page save data (for example in a private window or because of a browser setting). Export a backup to keep your work.',
  full: 'The storage this browser gives the page is full, so nothing was saved. Export a backup, then remove data you no longer need.',
  unreadable:
    'The data saved in this browser could not be read. It has not been changed or overwritten. Save a copy of it before doing anything else.',
  otherTab:
    'Another tab or window saved changes after this page loaded them. Nothing was saved here, so those changes are safe. Reload the page to see them, then make your change again.',
  backupOtherTab:
    'Another tab or window saved changes after this page loaded them, so this backup does not include them. Reload the page, then export again.',
  eraseOtherTab:
    'Another tab or window saved changes after this page loaded them. Nothing was erased. Reload the page and look at those changes first.',
  sizeWarning:
    'The saved data is over 4 MB, close to what this browser allows. Export a backup, and consider starting a new workspace for a new contract year.',
});

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The browser's localStorage, or null when the browser blocks it. */
export function browserStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const sizeWarnings = (text) => (text.length > SIZE_WARNING_CHARS ? [MESSAGES.sizeWarning] : []);

function isQuotaError(error) {
  return (
    error?.name === 'QuotaExceededError' ||
    error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error?.code === 22 ||
    error?.code === 1014
  );
}

/**
 * Who is viewing, as remembered beside the workspace (never inside it, so it
 * is never part of an exported file). Anything else is ignored: null.
 */
export function cleanViewer(viewer) {
  if (!isObject(viewer)) return null;
  const { kind, name, team } = viewer;
  if (!['reviewer', 'admin', 'lead'].includes(kind)) return null;
  if (typeof name !== 'string' || name.trim() === '' || name.length > 80) return null;
  if (kind === 'lead' && (typeof team !== 'string' || team.trim() === '')) return null;
  return kind === 'lead' ? { kind, name, team } : { kind, name };
}

/**
 * When the last backup was exported, and how many changes were saved since,
 * as remembered beside the workspace (never inside it, so never exported).
 * { at: UTC date-time or null when there has been no backup, changesSince,
 *   revision?: the saved revision the last backup covered,
 *   since?: UTC date-time the count started, when there has been no backup }.
 * Anything else is null: an older saved value has no backup record.
 */
export function cleanBackup(backup) {
  if (!isObject(backup)) return null;
  const { at, changesSince, revision, since } = backup;
  const isTime = (t) => typeof t === 'string' && !Number.isNaN(new Date(t).getTime());
  if (!Number.isInteger(changesSince) || changesSince < 0) return null;
  if (at !== null && !isTime(at)) return null;
  return {
    at,
    changesSince,
    ...(Number.isInteger(revision) && revision >= 0 ? { revision } : {}),
    ...(isTime(since) ? { since } : {}),
  };
}

export const NO_BACKUP = Object.freeze({ at: null, changesSince: 0 });

/** Reads the stored text: { workspace, revision, viewer, backup } or { problem, problems }. */
function parseStored(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { problem: MESSAGES.unreadable, problems: ['The saved text is not valid JSON.'] };
  }
  if (!isObject(value) || !Number.isInteger(value.revision) || value.revision < 1 || !isObject(value.workspace)) {
    return { problem: MESSAGES.unreadable, problems: ['The saved text is not in the shape this page writes.'] };
  }
  if (value.workspace.schemaVersion !== SCHEMA_VERSION) {
    return {
      problem: MESSAGES.unreadable,
      problems: [`The saved data uses schema version "${value.workspace.schemaVersion}". This page reads version ${SCHEMA_VERSION}.`],
    };
  }
  // Older saved data is brought up to date before anything is checked.
  const workspace = upgradeWorkspace(value.workspace);
  const errors = validateWorkspace(workspace);
  if (errors.length > 0) return { problem: MESSAGES.unreadable, problems: errors.map((e) => e.message) };
  return {
    workspace,
    revision: value.revision,
    viewer: cleanViewer(value.viewer),
    backup: cleanBackup(value.backup),
    // The contract owner's working copy of a contract list (contractDraft.js
    // checks it before use). Anything that is not an object is left out, so
    // a broken one never stops the ledger from opening.
    draftCopy: isObject(value.draftCopy) ? value.draftCopy : null,
  };
}

/**
 * Load the saved workspace, who was viewing it last (or null), and the last
 * backup (or null when the saved value has no record of one).
 * @returns {{ ok: true, workspace: object|null, revision: number, viewer: object|null, backup: object|null, warnings: string[] }
 *         | { ok: false, problem: string, problems?: string[], raw: string|null }}
 * workspace is null and revision 0 when nothing has been saved yet. When the
 * data cannot be read, `raw` holds the stored text so it can be saved as a copy.
 */
export function load(store) {
  let raw;
  try {
    if (!store) throw new Error('no store');
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { ok: false, problem: MESSAGES.blocked, raw: null };
  }
  if (raw === null || raw === undefined) return { ok: true, workspace: null, revision: 0, viewer: null, backup: null, draftCopy: null, warnings: [] };
  const parsed = parseStored(raw);
  if (parsed.problem) return { ok: false, problem: parsed.problem, problems: parsed.problems, raw };
  return {
    ok: true,
    workspace: parsed.workspace,
    revision: parsed.revision,
    viewer: parsed.viewer,
    backup: parsed.backup,
    draftCopy: parsed.draftCopy,
    warnings: sizeWarnings(raw),
  };
}

/**
 * Save the workspace. `expectedRevision` is the revision this page loaded (or
 * last saved). If the store holds a different revision, another tab saved in
 * between: nothing is written. `viewer` (who is viewing) is stored beside the
 * workspace, never inside it, and so is the record of the last backup: a save
 * that changes the workspace counts as one change since the last backup.
 * `newLedger` starts the record again, for a ledger that replaces the saved one.
 * `at`, the caller's time, says when that count started, so the page can say
 * when a ledger has gone a week without a backup.
 * @param {{ viewer?: object|null, newLedger?: boolean, at?: string|Date|null }} [options]
 * @returns {{ ok: true, revision: number, backup: object, warnings: string[] }
 *         | { ok: false, problem: string, problems?: string[], conflict?: true, raw?: string }}
 */
export function save(store, workspace, expectedRevision, { viewer = null, newLedger = false, at = null, draftCopy = undefined } = {}) {
  const errors = validateWorkspace(workspace);
  if (errors.length > 0) {
    return { ok: false, problem: `Nothing was saved because the workspace does not pass the checks: ${errors[0].message}`, problems: errors.map((e) => e.message) };
  }

  let raw;
  try {
    if (!store) throw new Error('no store');
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { ok: false, problem: MESSAGES.blocked };
  }

  let storedRevision = 0;
  let stored = null;
  if (raw !== null && raw !== undefined) {
    const parsed = parseStored(raw);
    if (parsed.problem) return { ok: false, problem: parsed.problem, problems: parsed.problems, raw };
    storedRevision = parsed.revision;
    stored = parsed;
  }
  if (storedRevision !== expectedRevision) {
    return { ok: false, conflict: true, problem: MESSAGES.otherTab, storedRevision };
  }

  const revision = storedRevision + 1;
  const kept = cleanViewer(viewer);
  const workspaceText = JSON.stringify(workspace);
  const when = at ? new Date(at) : null;
  const since = when && !Number.isNaN(when.getTime()) ? { since: when.toISOString() } : {};
  let backup;
  if (newLedger || !stored) backup = { ...NO_BACKUP, ...since };
  else {
    // An older saved value has no record: the count starts now.
    const before = stored.backup ?? { ...NO_BACKUP, ...since };
    const changed = JSON.stringify(stored.workspace) !== workspaceText;
    backup = { ...before, changesSince: before.changesSince + (changed ? 1 : 0) };
  }
  // The working copy stays as it was, unless the caller gives a new one (null clears it).
  // A new ledger starts without one.
  const copy = draftCopy !== undefined ? draftCopy : newLedger ? null : (stored?.draftCopy ?? null);
  const text = storedText({ revision, workspaceText, viewer: kept, backup, draftCopy: copy });
  try {
    store.setItem(STORAGE_KEY, text);
  } catch (error) {
    return { ok: false, problem: isQuotaError(error) ? MESSAGES.full : MESSAGES.blocked };
  }
  return { ok: true, revision, backup, warnings: sizeWarnings(text) };
}

/** The stored value, with the workspace text written once. */
function storedText({ revision, workspaceText, viewer, backup, draftCopy = null }) {
  const beside = [`"revision":${revision}`, `"workspace":${workspaceText}`];
  if (viewer) beside.push(`"viewer":${JSON.stringify(viewer)}`);
  if (backup) beside.push(`"backup":${JSON.stringify(backup)}`);
  if (draftCopy) beside.push(`"draftCopy":${JSON.stringify(draftCopy)}`);
  return `{${beside.join(',')}}`;
}

/**
 * Remember that a backup was exported now: the record beside the workspace
 * says when and which saved revision the file holds, and the count of
 * changes since starts again. The workspace and its revision are not changed. If another tab saved after this page loaded
 * the ledger, the backup does not hold those changes: nothing is recorded.
 * @returns {{ ok: true, backup } | { ok: false, problem: string, conflict?: true }}
 */
export function markBackup(store, expectedRevision, at) {
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return { ok: false, problem: 'The time of the backup is missing.' };
  let raw;
  try {
    if (!store) throw new Error('no store');
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { ok: false, problem: MESSAGES.blocked };
  }
  if (raw === null || raw === undefined) return { ok: false, problem: 'There is no ledger saved in this browser.' };
  const parsed = parseStored(raw);
  if (parsed.problem) return { ok: false, problem: parsed.problem };
  if (parsed.revision !== expectedRevision) return { ok: false, conflict: true, problem: MESSAGES.backupOtherTab };
  const backup = { at: when.toISOString(), changesSince: 0, revision: parsed.revision };
  const text = storedText({ revision: parsed.revision, workspaceText: JSON.stringify(parsed.workspace), viewer: parsed.viewer, backup, draftCopy: parsed.draftCopy });
  try {
    store.setItem(STORAGE_KEY, text);
  } catch (error) {
    return { ok: false, problem: isQuotaError(error) ? MESSAGES.full : MESSAGES.blocked };
  }
  return { ok: true, backup };
}

/**
 * Keep the contract owner's working copy of a contract list beside the saved
 * ledger (never inside it, so it is in no export, no merge and no total).
 * The ledger and its revision are not changed: the copy is this browser's
 * own, so it is kept even when another tab saved the ledger meanwhile.
 * null removes it.
 * @returns {{ ok: true } | { ok: false, problem: string }}
 */
export function saveDraftCopy(store, draftCopy) {
  let raw;
  try {
    if (!store) throw new Error('no store');
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { ok: false, problem: MESSAGES.blocked };
  }
  if (raw === null || raw === undefined) return { ok: false, problem: 'There is no ledger saved in this browser.' };
  const parsed = parseStored(raw);
  if (parsed.problem) return { ok: false, problem: parsed.problem };
  const text = storedText({
    revision: parsed.revision,
    workspaceText: JSON.stringify(parsed.workspace),
    viewer: parsed.viewer,
    backup: parsed.backup,
    draftCopy: isObject(draftCopy) ? draftCopy : null,
  });
  try {
    store.setItem(STORAGE_KEY, text);
  } catch (error) {
    return { ok: false, problem: isQuotaError(error) ? MESSAGES.full : MESSAGES.blocked };
  }
  return { ok: true };
}

/**
 * Erase the saved ledger from this browser, after the person typed its
 * project name. If another tab saved after this page loaded the ledger,
 * nothing is erased: the person should see those changes first.
 * @returns {{ ok: true } | { ok: false, problem: string, conflict?: true }}
 */
export function eraseSaved(store, expectedRevision) {
  let raw;
  try {
    if (!store) throw new Error('no store');
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { ok: false, problem: MESSAGES.blocked };
  }
  if (raw !== null && raw !== undefined) {
    const parsed = parseStored(raw);
    if (!parsed.problem && parsed.revision !== expectedRevision) return { ok: false, conflict: true, problem: MESSAGES.eraseOtherTab };
  }
  return clearSaved(store);
}

/**
 * Remove the saved data. Only for when the person has saved a copy of data
 * that could not be read and chooses to start again.
 */
export function clearSaved(store) {
  try {
    store.removeItem(STORAGE_KEY);
    return { ok: true };
  } catch {
    return { ok: false, problem: MESSAGES.blocked };
  }
}

/**
 * The workspace as a JSON file to download. Only the workspace: who is
 * viewing and the record of the last backup are never part of the file.
 * @param {string|Date} [now] used for the file name
 * @param {{ fileName?: string }} [options] a file name worked out by the screen (files.js)
 */
export function exportWorkspace(workspace, now, { fileName } = {}) {
  const date = now ? new Date(now) : null;
  const stamp = date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : 'export';
  return {
    fileName: fileName ?? `scope-ledger-${stamp}.json`,
    mimeType: 'application/json',
    text: `${JSON.stringify(workspace, null, 2)}\n`,
  };
}

// ---------------------------------------------------------------------------
// Import

function parseFile(json) {
  let value = json;
  if (typeof json === 'string') {
    try {
      value = JSON.parse(json.replace(/^\uFEFF/, ''));
    } catch {
      return { problem: 'This file is not a Scope Ledger export: it is not valid JSON. Nothing was imported.' };
    }
  }
  // Also accept a copy of the browser's saved data ({ revision, workspace }).
  if (isObject(value) && isObject(value.workspace) && Number.isInteger(value.revision)) value = value.workspace;
  if (!isObject(value)) return { problem: 'This file is not a Scope Ledger export. Nothing was imported.' };
  if (value.schemaVersion !== SCHEMA_VERSION) {
    return { problem: `This file uses schema version "${value.schemaVersion}", which this page cannot read. Nothing was imported.` };
  }
  // An older file is brought up to date before anything is checked or compared.
  const upgraded = upgradeWorkspace(value);
  const errors = validateWorkspace(upgraded);
  if (errors.length > 0) {
    return {
      problem: `This file does not pass the checks, so nothing was imported. First problem: ${errors[0].message}`,
      problems: errors.map((e) => e.message),
    };
  }
  return { workspace: structuredClone(upgraded) };
}

/**
 * Import a file. The file is checked first and, for a merge, the result is
 * checked again. If anything fails, `workspace` is the current workspace, unchanged.
 * @param {string|object} json the file's text (or parsed content)
 * @param {'replace'|'merge'} mode
 * @param {object|null} current the workspace on screen now
 * @param {{ now: string|Date, by?: {name, role}, newId?: () => string }} options
 * @returns {{ ok: true, workspace, summary } | { ok: false, workspace, problem, problems? }}
 */
export function importWorkspace(json, mode, current, options = {}) {
  const refuse = (problem, problems) => ({ ok: false, workspace: current, problem, ...(problems ? { problems } : {}) });
  if (mode !== 'replace' && mode !== 'merge') return refuse(`Unknown import mode "${mode}". Use replace or merge.`);

  const file = parseFile(json);
  if (file.problem) return refuse(file.problem, file.problems);

  if (mode === 'replace' || !current) {
    return { ok: true, workspace: file.workspace, summary: { mode: 'replace' } };
  }

  const merged = mergeWorkspaces(current, file.workspace, options);
  if (!merged.ok) return refuse(merged.problem);
  const errors = validateWorkspace(merged.workspace);
  if (errors.length > 0) {
    return refuse(`After merging, the workspace would not pass the checks, so nothing was merged. First problem: ${errors[0].message}`, errors.map((e) => e.message));
  }
  return { ok: true, workspace: merged.workspace, summary: merged.summary };
}

// ---------------------------------------------------------------------------
// Merge

/** JSON with object keys sorted, so two records compare equal whatever their key order. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

const sameContent = (a, b) => canonical(a) === canonical(b);
// For comparing two copies of an activity: an empty request date and "unknown" mean the same.
const sameDate = (activity) =>
  isDateNotGiven(activity.trigger?.date) ? { ...activity, trigger: { ...activity.trigger, date: '' } } : activity;
const withoutNumber = (activity) => {
  const { number, ...rest } = sameDate(activity);
  return rest;
};
const withoutEvidence = (activity) => {
  const { number, evidence, ...rest } = sameDate(activity);
  return rest;
};
const time = (iso) => Date.parse(iso);
const DECIDED = ['approved', 'notExtra'];
const isDecided = (activity) => DECIDED.includes(activity.status);
const describeDecision = (d) => `${d.tag}, ${d.clause} (${d.by?.name ?? 'unknown'}, ${d.on})`;
const evidenceKey = (item) => `${String(item.type).trim().toLowerCase()}\u0000${String(item.reference).trim().toLowerCase()}`;

/** Top-level fields that differ between two copies of an activity (not number or updatedAt). */
function differingFields(x, y) {
  const keys = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => k !== 'number' && k !== 'updatedAt');
  return keys.filter((k) => canonical(x[k]) !== canonical(y[k])).sort();
}

/** The live effort lines of one activity, compared without updatedAt. */
function liveLineSet(workspace, activityId) {
  return workspace.effortLines
    .filter((l) => l.activityId === activityId && isLive(l))
    .map(({ updatedAt, ...rest }) => canonical(rest))
    .sort()
    .join('\n');
}

/**
 * The note for an activity a merge sends back for review, with what changed
 * team by team since the decision: "… Linux added 3 h." The hours are
 * compared with the copy the decision came from.
 */
function reopenNote(decidedSide, merged, activityId) {
  const hoursByTeam = (workspace) => {
    const map = new Map();
    for (const l of workspace.effortLines) {
      if (l.activityId === activityId && isLive(l)) map.set(l.team, (map.get(l.team) ?? 0) + l.people * l.hoursEach);
    }
    return map;
  };
  const before = hoursByTeam(decidedSide);
  const after = hoursByTeam(merged);
  const number = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const changes = [...new Set([...before.keys(), ...after.keys()])]
    .sort()
    .map((team) => [team, (after.get(team) ?? 0) - (before.get(team) ?? 0)])
    .filter(([, d]) => d !== 0)
    .map(([team, d]) => (d > 0 ? `${team} added ${number(d)} h` : `${team} took off ${number(-d)} h`));
  const detail = changes.length === 0 ? 'The lines changed, but not the hours.' : `${changes.join(', ')}.`;
  const note = `${REOPENED_ON_MERGE} ${detail}`;
  return note.length <= 300 ? note : REOPENED_ON_MERGE;
}

/**
 * A real reopening: `history` has an entry that cleared this very decision
 * (decision → null) after the decided copy was last changed. Clearing a
 * send-back question on resubmission does not count.
 */
function reopenedSince(history, decided) {
  return history.some(
    (h) =>
      h.activityId === decided.id &&
      h.field === 'decision' &&
      h.to === null &&
      sameContent(h.from, decided.decision) &&
      time(h.at) > time(decided.updatedAt),
  );
}

/** Why a draft from a file does not fit after the versions here, or null when it fits. */
function versionProblem(ws, draft) {
  const problems = validateBaselineVersions([...ws.baselines, draft], ws.settings);
  return problems.length > 0 ? `it does not fit after the versions here. ${problems[0].message.replace(/\.$/, '')}` : null;
}

/**
 * Merge an imported workspace into the current one. Neither is changed.
 *
 * - A different contract (client name, contract start or term) is refused. The current settings are kept.
 * - Activities and effort lines join by id; the later updatedAt wins. Equal
 *   times with different content keep the current record and list a conflict.
 * - A decision is never lost: when one copy is approved or not extra and the
 *   other is not, the decided copy is used even if the other was changed
 *   later, unless the other side's history shows a real reopening of that
 *   decision after it was made. A later change set aside is listed as a conflict.
 * - A decision is never bypassed: if the decided activity's live effort lines
 *   now differ from the lines on the side the decision came from, it goes
 *   back to submitted, with the old decision kept in history.
 * - Two different decisions: the later one is used and the other is listed as
 *   a conflict naming both.
 * - Evidence is never lost: when the merged activity ends up undecided
 *   (including when this merge sends it back for review), evidence items from
 *   both copies are kept (same type and reference = same item).
 * - An imported activity whose number is already used gets the next free
 *   number, with a history note. An activity already here keeps its number.
 * - Baselines join by id. The same approved baseline with different content,
 *   or two different approved baselines with the same version number, stops
 *   the merge. A draft baseline never stops a merge: a draft in the file is
 *   left out when its number is taken, there is already a draft here, or it
 *   does not fit after the versions here. An approved version in the file
 *   sets aside a different draft here with the same number. Both are named
 *   in the summary (draftsLeftOut, draftsSetAside).
 * - History joins by id and is never dropped.
 *
 * @returns {{ ok: true, workspace, summary } | { ok: false, problem }}
 */
export function mergeWorkspaces(currentIn, incomingIn, { now, by = { name: 'Scope Ledger', role: 'File merge' }, newId = () => globalThis.crypto.randomUUID() } = {}) {
  // Both sides in the current shape, so an old and a new file never look different.
  const current = upgradeWorkspace(currentIn);
  const incoming = upgradeWorkspace(incomingIn);
  const at = now ? new Date(now) : null;
  if (!at || Number.isNaN(at.getTime())) return { ok: false, problem: 'The current time is missing, so nothing was merged.' };
  const stamp = at.toISOString();

  // Same contract?
  const a = current.settings;
  const b = incoming.settings;
  const differences = [];
  if (a.clientName.trim().toLowerCase() !== b.clientName.trim().toLowerCase()) differences.push('client name');
  if (a.contractStart !== b.contractStart) differences.push('contract start');
  if (a.termYears !== b.termYears) differences.push('contract term');
  if (differences.length > 0) {
    return { ok: false, problem: `This file is for a different contract (the ${differences.join(' and ')} ${differences.length === 1 ? 'differs' : 'differ'}). Nothing was merged.` };
  }

  const decisionBefore = new Map(current.activities.map((x) => [x.id, x.decision]));
  const ws = structuredClone(current);
  const summary = {
    mode: 'merge',
    added: { baselines: 0, activities: 0, effortLines: 0, history: 0 },
    updated: { baselines: 0, activities: 0, effortLines: 0 },
    kept: { baselines: 0, activities: 0, effortLines: 0, history: 0 },
    conflicts: [],
    renumbered: [],
    needsReviewAgain: [],
    decisionsFromFile: [],
    evidenceCombined: [],
    draftsLeftOut: [],
    draftsSetAside: [],
  };
  const notes = []; // history entries written by the merge itself
  const note = (activityId, entry) => notes.push({ id: newId(), at: stamp, by: { ...by }, activityId, ...entry });

  // Baselines
  for (const incomingBaseline of incoming.baselines) {
    const index = ws.baselines.findIndex((x) => x.id === incomingBaseline.id);
    const mine = ws.baselines[index];
    if (mine) {
      if (sameContent(mine, incomingBaseline)) summary.kept.baselines += 1;
      else if (mine.status === 'approved' && incomingBaseline.status === 'approved') {
        return {
          ok: false,
          problem: `Version ${mine.version} of the contract list is approved in both, but its content is different in the file. Nothing was merged. Check which copy is right with the person who approved it.`,
        };
      } else if (incomingBaseline.status === 'approved') {
        ws.baselines[index] = structuredClone(incomingBaseline); // the draft here was approved in the file
        summary.updated.baselines += 1;
      } else if (mine.status === 'approved') {
        summary.kept.baselines += 1; // the file still has the draft of a baseline approved here
      } else {
        summary.conflicts.push({ kind: 'baseline', id: mine.id, message: `The draft of version ${mine.version} of the contract list differs in the file. The copy here was kept.` });
      }
    } else {
      const sameVersion = ws.baselines.find((x) => x.version === incomingBaseline.version);
      const draftHere = ws.baselines.find((x) => x.status === 'draft');
      if (incomingBaseline.status === 'draft') {
        // A draft baseline never stops a merge: a draft in the file is left
        // out when its version number is taken or there is already a draft here.
        const why = sameVersion
          ? `version ${incomingBaseline.version} is already ${sameVersion.status === 'approved' ? 'approved' : 'a different draft'} here`
          : draftHere
            ? `there is already a draft here (version ${draftHere.version})`
            : versionProblem(ws, incomingBaseline);
        if (why) {
          summary.draftsLeftOut.push({
            id: incomingBaseline.id,
            version: incomingBaseline.version,
            message: `The draft of version ${incomingBaseline.version} of the contract list in the file was left out: ${why}.`,
          });
          continue;
        }
      } else if (sameVersion?.status === 'approved') {
        return {
          ok: false,
          problem: `Both have an approved version ${incomingBaseline.version} of the contract list, but they are different lists. Nothing was merged. Agree on one list before merging.`,
        };
      } else if (sameVersion) {
        // The file has an approved version where this workspace has a different draft with the same number.
        ws.baselines.splice(ws.baselines.indexOf(sameVersion), 1);
        summary.draftsSetAside.push({
          id: sameVersion.id,
          version: sameVersion.version,
          message: `The draft of version ${sameVersion.version} of the contract list here was set aside: the file has an approved version ${sameVersion.version}.`,
        });
      }
      ws.baselines.push(structuredClone(incomingBaseline));
      summary.added.baselines += 1;
    }
  }

  // Activities
  const decisionSource = new Map(); // activity id → the workspaces its decision came from
  const joined = new Map(); // activity id → both copies, for activities on both sides
  const numbersInUse = new Set(ws.activities.map((x) => x.number));
  let highest = Math.max(0, ...ws.activities.map((x) => x.number), ...incoming.activities.map((x) => x.number));

  for (const incomingActivity of incoming.activities) {
    const index = ws.activities.findIndex((x) => x.id === incomingActivity.id);
    const mine = ws.activities[index];
    if (!mine) {
      const added = structuredClone(incomingActivity);
      if (numbersInUse.has(added.number)) {
        highest += 1;
        note(added.id, {
          field: 'number',
          from: added.number,
          to: highest,
          note: `Renumbered on merge: ${displayNumber(added.number)} was already used in this workspace.`,
        });
        summary.renumbered.push({ id: added.id, from: added.number, to: highest });
        added.number = highest;
      }
      numbersInUse.add(added.number);
      ws.activities.push(added);
      decisionSource.set(added.id, [incoming]);
      summary.added.activities += 1;
      continue;
    }

    const label = displayNumber(mine.number);
    joined.set(mine.id, { mine, incoming: incomingActivity });
    const use = (activity) => {
      ws.activities[index] = { ...structuredClone(activity), number: mine.number }; // a number here never changes
    };

    if (sameContent(withoutNumber(mine), withoutNumber(incomingActivity))) {
      decisionSource.set(mine.id, [current, incoming]);
      continue;
    }

    // One copy decided, the other not: the decision is never lost.
    if (isDecided(mine) !== isDecided(incomingActivity)) {
      const mineDecided = isDecided(mine);
      const decided = mineDecided ? mine : incomingActivity;
      const other = mineDecided ? incomingActivity : mine;
      const otherHistory = mineDecided ? incoming.history : current.history;
      if (reopenedSince(otherHistory, decided)) {
        use(other); // a real reopening after the decision
        continue;
      }
      use(decided);
      decisionSource.set(mine.id, [mineDecided ? current : incoming]);
      if (time(other.updatedAt) > time(decided.updatedAt)) {
        const fields = differingFields(decided, other);
        summary.conflicts.push({
          kind: 'activity',
          id: mine.id,
          fields,
          message: mineDecided
            ? `${label} is ${decided.status === 'approved' ? 'approved' : 'marked not extra'} here. The file has a later change (${fields.join(', ')}) made on a copy that was not decided. The decided copy here was kept; check whether the change is still needed.`
            : `${label} is ${decided.status === 'approved' ? 'approved' : 'marked not extra'} in the file. A later change here (${fields.join(', ')}) was made on a copy that was not decided. The decided copy from the file was used; check whether the change is still needed.`,
        });
      }
      continue;
    }

    // Both decided or both not: the later change wins.
    const mineTime = time(mine.updatedAt);
    const fileTime = time(incomingActivity.updatedAt);
    const bothDecided = isDecided(mine);
    const sameTime = fileTime === mineTime;
    const winner = fileTime > mineTime ? incomingActivity : mine;
    const decisionsDiffer = bothDecided && !sameContent(mine.decision, incomingActivity.decision);

    if (decisionsDiffer) {
      summary.conflicts.push({
        kind: 'activity',
        id: mine.id,
        fields: differingFields(mine, incomingActivity),
        decisions: { here: structuredClone(mine.decision), file: structuredClone(incomingActivity.decision) },
        message: `${label} was decided differently: here ${describeDecision(mine.decision)}; in the file ${describeDecision(incomingActivity.decision)}. ${
          sameTime ? 'Both were decided at the same time, so the decision here was kept.' : `The later decision (${winner === mine ? 'here' : 'in the file'}) was used.`
        } Check which one is right.`,
      });
    } else if (sameTime) {
      const differs = bothDecided
        ? !sameContent(withoutNumber(mine), withoutNumber(incomingActivity))
        : !sameContent(withoutEvidence(mine), withoutEvidence(incomingActivity)); // evidence is combined below
      if (differs) {
        summary.conflicts.push({
          kind: 'activity',
          id: mine.id,
          fields: differingFields(mine, incomingActivity),
          message: `${label} was changed in both at the same time. The copy here was kept.`,
        });
      }
    }

    use(winner);
    if (bothDecided) decisionSource.set(mine.id, decisionsDiffer ? [winner === mine ? current : incoming] : [current, incoming]);
  }
  for (const activity of ws.activities) if (!decisionSource.has(activity.id)) decisionSource.set(activity.id, [current]);

  // Effort lines
  for (const incomingLine of incoming.effortLines) {
    const index = ws.effortLines.findIndex((x) => x.id === incomingLine.id);
    const mine = ws.effortLines[index];
    if (!mine) {
      ws.effortLines.push(structuredClone(incomingLine));
      summary.added.effortLines += 1;
    } else if (sameContent(mine, incomingLine)) {
      summary.kept.effortLines += 1;
    } else if (time(incomingLine.updatedAt) > time(mine.updatedAt)) {
      ws.effortLines[index] = structuredClone(incomingLine);
      summary.updated.effortLines += 1;
    } else if (time(incomingLine.updatedAt) < time(mine.updatedAt)) {
      summary.kept.effortLines += 1; // e.g. a line removed here stays removed
    } else {
      const activity = ws.activities.find((x) => x.id === mine.activityId);
      summary.conflicts.push({
        kind: 'effortLine',
        id: mine.id,
        message: `An effort line on ${activity ? displayNumber(activity.number) : 'an activity'} (${mine.team}, ${mine.date}) was changed in both at the same time. The copy here was kept.`,
      });
    }
  }

  // A decision is never bypassed: the decided activity's live lines must be
  // exactly the lines on every side its decision came from.
  for (const activity of ws.activities) {
    if (!isDecided(activity)) continue;
    const merged = liveLineSet(ws, activity.id);
    const unchanged = decisionSource.get(activity.id).every((side) => liveLineSet(side, activity.id) === merged);
    if (unchanged) continue;
    note(activity.id, {
      field: 'decision',
      from: activity.decision,
      to: null,
      note: reopenNote(decisionSource.get(activity.id)[0], ws, activity.id),
    });
    note(activity.id, { field: 'status', from: activity.status, to: 'submitted' });
    activity.decision = null;
    activity.status = 'submitted';
    activity.updatedAt = stamp;
    summary.needsReviewAgain.push({ id: activity.id, number: activity.number });
  }

  // Evidence is never lost: an activity that ends up undecided, including one
  // this merge sent back for review, keeps the evidence items of both copies.
  for (const [id, copies] of joined) {
    const activity = ws.activities.find((x) => x.id === id);
    if (!isDecided(activity)) {
      const have = new Set(activity.evidence.map(evidenceKey));
      const extra = [...copies.mine.evidence, ...copies.incoming.evidence].filter(
        (item) => !have.has(evidenceKey(item)) && have.add(evidenceKey(item)),
      );
      if (extra.length > 0) {
        activity.evidence.push(...structuredClone(extra));
        summary.evidenceCombined.push({ id, number: activity.number, added: extra.length });
      }
    }
    if (sameContent(activity, copies.mine)) summary.kept.activities += 1;
    else summary.updated.activities += 1;
  }

  // History: joined by id, never dropped.
  for (const entry of incoming.history) {
    const mine = ws.history.find((x) => x.id === entry.id);
    if (!mine) {
      ws.history.push(structuredClone(entry));
      summary.added.history += 1;
    } else if (sameContent(mine, entry)) {
      summary.kept.history += 1;
    } else {
      summary.conflicts.push({ kind: 'history', id: mine.id, message: 'A history entry has the same id but different content in the file. The copy here was kept.' });
    }
  }
  ws.history.push(...notes);

  // Decisions that now come from the file
  for (const activity of ws.activities) {
    if (!activity.decision) continue;
    if (sameContent(activity.decision, decisionBefore.get(activity.id) ?? null)) continue;
    const { tag, clause } = activity.decision;
    summary.decisionsFromFile.push({ id: activity.id, number: activity.number, status: activity.status, tag, clause });
  }

  return { ok: true, workspace: ws, summary };
}
