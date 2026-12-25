// The ledger that is open on the page: the demo (kept only in this page's
// memory) or the ledger saved in this browser. Pure functions: the store is
// passed in, so tests run without a browser.
//
// The demo is never saved. A demo session never touches the store: commit()
// does not even look at the store it is given when the session is the demo.
//
// Every change to a saved ledger is saved straight away through storage.js.
// If saving fails, the change stays on screen (in the session) with the
// reason. If another tab saved first, nothing is overwritten: the person can
// reload the latest. Who is viewing is saved beside the workspace, never in it.

import { load, save, clearSaved, markBackup, eraseSaved, saveDraftCopy, NO_BACKUP, MESSAGES } from './storage.js';

/**
 * The demo: a copy in memory only. Its backup record (when the demo data was
 * last downloaded, and the changes since) is kept in memory too.
 */
export function demoSession(workspace, viewer = null, backup = NO_BACKUP, draftCopy = null) {
  return Object.freeze({ mode: 'demo', workspace, viewer, revision: null, backup, unsaved: false, problem: null, draftCopy });
}

/**
 * A saved ledger as loaded: workspace, revision, who was viewing, and the
 * last backup (null when the saved value has no record of one).
 */
export function savedSession(workspace, revision, viewer = null, backup = null, draftCopy = null) {
  return Object.freeze({ mode: 'saved', workspace, viewer, revision, backup, unsaved: false, problem: null, draftCopy });
}

/**
 * What is saved in this browser, for the start page.
 * @returns {{ kind: 'none' }
 *   | { kind: 'saved', session, name: string }
 *   | { kind: 'unreadable', problem: string, problems: string[], raw: string }
 *   | { kind: 'blocked', problem: string }}
 */
export function savedLedger(store) {
  const r = load(store);
  if (r.ok && r.workspace === null) return { kind: 'none' };
  if (r.ok) return { kind: 'saved', session: savedSession(r.workspace, r.revision, r.viewer, r.backup, r.draftCopy), name: r.workspace.settings.projectName, warnings: r.warnings };
  if (r.raw !== null && r.raw !== undefined) return { kind: 'unreadable', problem: r.problem, problems: r.problems ?? [], raw: r.raw };
  return { kind: 'blocked', problem: r.problem };
}

/**
 * Keep a change: in memory for the demo, saved in this browser otherwise.
 * @param {object} session
 * @param {object} workspace the workspace after the change
 * @param {object|null} store the browser's store (never used for the demo)
 * @param {{ viewer?: object|null, newLedger?: boolean, at?: string|null, draftCopy?: object|null }} [options] who is
 *   viewing (saved beside the workspace); newLedger when a file replaces the whole
 *   ledger, so the record of the last backup starts again, counted from `at`
 * @returns {{ session, saveState }} saveState is { kind: 'demo' } | { kind: 'saved' } |
 *   { kind: 'problem', message, conflict?: true, unreadable?: true }
 */
export function commit(session, workspace, store, { viewer = session.viewer, newLedger = false, at = null, draftCopy = undefined } = {}) {
  // The working copy of a contract list: kept, unless a new one (or null) is given with the change.
  const copy = draftCopy !== undefined ? draftCopy : newLedger ? null : (session.draftCopy ?? null);
  if (session.mode === 'demo') {
    const before = newLedger ? { ...NO_BACKUP, ...(at ? { since: new Date(at).toISOString() } : {}) } : (session.backup ?? NO_BACKUP);
    const changed = workspace !== session.workspace && !newLedger;
    const backup = changed ? { ...before, changesSince: before.changesSince + 1 } : before;
    return { session: demoSession(workspace, viewer, backup, copy), saveState: { kind: 'demo' } };
  }
  const r = save(store, workspace, session.revision, { viewer, newLedger, at, draftCopy });
  if (r.ok) {
    return {
      session: Object.freeze({ mode: 'saved', workspace, viewer, revision: r.revision, backup: r.backup, unsaved: false, problem: null, draftCopy: copy }),
      saveState: { kind: 'saved', warnings: r.warnings ?? [] },
    };
  }
  // The change stays on screen; the saved data is unchanged.
  const problem = { kind: 'problem', message: r.problem, ...(r.conflict ? { conflict: true } : {}), ...(r.raw ? { unreadable: true } : {}) };
  return { session: Object.freeze({ ...session, workspace, viewer, unsaved: true, problem }), saveState: problem };
}

/**
 * Start a new ledger and save it. If a ledger (or data that cannot be read) is
 * already saved in this browser, nothing is overwritten unless `replace` is
 * true: the person has been offered an export and said a clear yes.
 * @returns {{ ok: true, session } | { ok: false, needsYes?: true, existingName?: string, unreadable?: true, problem: string }}
 */
export function startLedger(store, workspace, { replace = false, viewer = null, at = null } = {}) {
  const current = load(store);
  if (!current.ok && (current.raw === null || current.raw === undefined)) return { ok: false, problem: current.problem };

  const existing = current.ok && current.workspace !== null;
  const unreadable = !current.ok;
  if ((existing || unreadable) && replace !== true) {
    return existing
      ? { ok: false, needsYes: true, existingName: current.workspace.settings.projectName, problem: REPLACE_PROBLEM(current.workspace.settings.projectName) }
      : { ok: false, needsYes: true, unreadable: true, problem: REPLACE_UNREADABLE };
  }

  let revision = existing ? current.revision : 0;
  if (unreadable) {
    const cleared = clearSaved(store);
    if (!cleared.ok) return { ok: false, problem: cleared.problem };
    revision = 0;
  }
  const r = save(store, workspace, revision, { viewer, newLedger: true, at });
  if (!r.ok) return { ok: false, problem: r.problem };
  return { ok: true, session: savedSession(workspace, r.revision, viewer, r.backup) };
}

/**
 * Remember that a backup was exported at `at`. The demo keeps this in memory
 * only. A ledger with unsaved changes has nothing recorded: the file holds
 * changes that are not saved here, and the saved record would be wrong.
 * @returns {{ ok: true, session } | { ok: false, session, problem }}
 */
export function recordBackup(session, store, at) {
  const backup = { at: new Date(at).toISOString(), changesSince: 0 };
  if (session.mode === 'demo') return { ok: true, session: demoSession(session.workspace, session.viewer, backup, session.draftCopy ?? null) };
  if (session.unsaved) return { ok: false, session, problem: BACKUP_UNSAVED };
  const r = markBackup(store, session.revision, at);
  if (!r.ok) return { ok: false, session, problem: r.problem };
  return { ok: true, session: Object.freeze({ ...session, backup: r.backup }) };
}

export const DRAFT_COPY_CHANGED =
  'Not saved: this contract list changed in another tab or window. Nothing was saved over it. Reload the page to see the latest, then make your change again.';

/** Whether another tab changed, approved or discarded the working copy since this page read or wrote it. */
export function draftCopyChangedElsewhere(session, store) {
  if (!session || session.mode === 'demo') return false;
  const r = load(store);
  if (!r.ok) return false;
  return JSON.stringify(r.draftCopy ?? null) !== JSON.stringify(session.draftCopy ?? null);
}

/**
 * Keep the contract owner's working copy of a contract list: in memory for
 * the demo, beside the saved ledger otherwise (never inside it). null removes it.
 * @returns {{ ok: true, session } | { ok: false, session, problem }}
 */
export function keepDraftCopy(session, store, draftCopy) {
  const next = Object.freeze({ ...session, draftCopy: draftCopy ?? null });
  if (session.mode === 'demo') return { ok: true, session: next };
  if (draftCopyChangedElsewhere(session, store)) return { ok: false, session, problem: DRAFT_COPY_CHANGED };
  const r = saveDraftCopy(store, draftCopy ?? null);
  if (!r.ok) return { ok: false, session: next, problem: r.problem };
  return { ok: true, session: next };
}

/**
 * Whether another tab or window saved this ledger after this page loaded it
 * (or the saved data can no longer be read). The demo is never saved, so for
 * it the answer is always no. Reading only: nothing is written.
 */
export function changedElsewhere(session, store) {
  if (session.mode === 'demo') return false;
  const r = load(store);
  return !r.ok || r.workspace === null || r.revision !== session.revision;
}

/**
 * Erase the saved ledger from this browser. The demo is never saved, so there
 * is nothing to erase. If another tab saved after this page loaded the ledger,
 * nothing is erased.
 * @returns {{ ok: true } | { ok: false, problem: string, conflict?: true }}
 */
export function eraseLedger(session, store) {
  if (session.mode === 'demo') return { ok: false, problem: ERASE_DEMO };
  return eraseSaved(store, session.revision);
}

export const BACKUP_UNSAVED =
  'The file was downloaded, but the last change on this screen is not saved in this browser. Keep the file: it holds that change.';
export const ERASE_DEMO = 'The demo is never saved, so there is nothing to erase.';

export const REPLACE_PROBLEM = (name) =>
  `A ledger for ${name} is already saved in this browser. Starting a new one replaces it. Export a backup first if you may need it, then say yes to replace it.`;
export const REPLACE_UNREADABLE =
  'There is saved data in this browser that could not be read. Starting a new ledger removes it. Save a copy of it first, then say yes to remove it.';

export { MESSAGES };
