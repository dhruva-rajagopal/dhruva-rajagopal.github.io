// Files: what the Data page and "Open a file from a colleague" work out.
// Pure functions, no page access: the screens only show the results.
//
// - file names for backups and CSV downloads
// - the "Last backup" line
// - who sent a file, read from its name ("Linux, Kai, 21 December")
// - "Check before you add": several files checked one after another against
//   this ledger, and what the screen shows: the files, what needs attention,
//   the new work, the decisions in the files and the totals before and after.
//   Nothing is saved here: the screen saves the checked result only when the
//   person presses "Add this work to my ledger".
// - what replacing this ledger with a file would remove
// - the check before erasing (the project name typed exactly)
//
// Every merge rule is in storage.js (mergeWorkspaces); this file only runs it
// and puts its summary into words.

import { SCREEN } from './content.js';
import { displayNumber, isLive, lineHours } from './model.js';
import { importWorkspace, canonical } from './storage.js';
import { activitiesCsv, effortLinesCsv } from './csv.js';
import { formatNumber, plural } from './reports.js';
import { computeTotals } from './totals.js';
import { isIsoDate } from './contractYears.js';
import { longDate, localDate, clockTime } from './view.js';

const D = SCREEN.data;
const B = D.backup;
const A = D.add;

/** Larger files are not read: a ledger kept in a browser is far smaller. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

// ---------------------------------------------------------------------------
// File names

/**
 * A name safe in any file system: "São Paulo Ops" → "sao-paulo-ops".
 * Letters without accents, digits and hyphens, at most 40 characters.
 */
export function slug(text, fallback = 'ledger') {
  const plain = String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (plain === '') return fallback;
  if (plain.length <= 40) return plain;
  const cut = plain.slice(0, 41);
  const end = cut.lastIndexOf('-');
  return (end > 10 ? cut.slice(0, end) : plain.slice(0, 40)).replace(/-+$/, '');
}

/** Who exported: "linux-kai" for a lead, "ana" for a reviewer or the admin. */
function whoPart(person) {
  if (!person) return '';
  return person.kind === 'lead' ? `${slug(person.team, 'team')}-${slug(person.name, 'lead')}` : slug(person.name, 'reviewer');
}

/**
 * The backup file's name: the ledger, who exported it, the local date and time.
 * "fabrikam-foods-managed-infrastructure-linux-kai-2026-12-21-1405.json".
 * Leads put their files in one shared folder, so each name says whose it is.
 * @param {{ projectName: string }} settings
 * @param {object|null} person who is viewing
 * @param {{ date: string, time: string, demo?: boolean }} when local date YYYY-MM-DD and time HH:MM
 */
export function backupFileName(settings, person, { date, time, demo = false }) {
  const parts = [demo ? 'demo' : '', slug(settings.projectName), whoPart(person), date, time.replace(':', '')].filter(Boolean);
  return `${parts.join('-')}.json`;
}

/** "fabrikam-foods-managed-infrastructure-activities-customer-2026-12-21-semicolon.csv". */
export function csvFileName(settings, what, format, { date, demo = false, audience = 'internal' }) {
  const parts = [demo ? 'demo' : '', slug(settings.projectName), what === 'effortLines' ? 'effort-lines' : 'activities', audience === 'customer' ? 'customer' : '', date, format];
  return `${parts.filter(Boolean).join('-')}.csv`;
}

const REPORT_FILE_KINDS = {
  serviceReviewPack: 'monthly-review',
  contractYearSummary: 'contract-year',
  contractSummary: 'whole-contract',
  continualImprovementRegister: 'improvement-register',
  billingFlags: 'billing-flags',
};

/**
 * A report's Excel file: the ledger, the report, its period, who it is for and the format.
 * "fabrikam-foods-managed-infrastructure-monthly-review-2026-11-customer-semicolon.csv".
 */
export function reportCsvFileName(settings, report, format, { demo = false, year = null } = {}) {
  const p = report.period ?? {};
  const when = report.kind === 'serviceReviewPack' ? String(p.from ?? '').slice(0, 7) : year ? (report.kind === 'contractYearSummary' ? String(year) : `year-${year}`) : `to-${report.asOf}`;
  const parts = [demo ? 'demo' : '', slug(settings.projectName), REPORT_FILE_KINDS[report.kind] ?? 'report', when, report.audience === 'customer' ? 'customer' : '', format];
  return `${parts.filter(Boolean).join('-')}.csv`;
}

/**
 * A CSV download for the Data page. "internal" is for our own team: names,
 * notes and evidence references included. "customer" leaves out names and
 * internal notes, as csv.js does for every customer file.
 * @param {'activities'|'effortLines'} what
 * @param {'comma'|'semicolon'} format
 * @param {{ date: string, demo?: boolean, audience?: 'internal'|'customer' }} options
 */
export function csvDownload(workspace, what, format, { date, demo = false, audience = 'internal' }) {
  const make = what === 'effortLines' ? effortLinesCsv : activitiesCsv;
  return {
    fileName: csvFileName(workspace.settings, what, format, { date, demo, audience }),
    mimeType: 'text/csv;charset=utf-8',
    text: make(workspace, { audience, format }),
  };
}

// ---------------------------------------------------------------------------
// "Last backup: 3 days ago. 12 changes since then."

const dayNumber = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};
const daysBetween = (from, now, timeZone) => dayNumber(localDate(now, timeZone)) - dayNumber(localDate(from, timeZone));

/**
 * The backup line in two parts, the first in bold on screen:
 * { lead: "Last backup: 3 days ago.", rest: "12 changes since then." }.
 * @param {{ at: string|null, changesSince: number }|null} backup the record
 *   beside the saved ledger; null when an older saved value has none
 * @param {{ now: string|Date, timeZone?: string }} clock
 */
export function backupParts(backup, { now, timeZone }) {
  if (!backup) return { lead: B.unknown, rest: '' };
  const n = backup.changesSince;
  if (backup.at === null) {
    return { lead: B.none, rest: n === 0 ? '' : n === 1 ? B.oneChangeSoFar : `${formatNumber(n)} ${B.changesSoFar}` };
  }
  const days = daysBetween(backup.at, now, timeZone);
  const time = clockTime(backup.at, timeZone);
  const when = days <= 0 ? `${B.today} ${time}.` : days === 1 ? `${B.yesterday} ${time}.` : `${formatNumber(days)} ${B.daysAgo}`;
  return { lead: `${B.lastPrefix} ${when}`, rest: n === 0 ? B.noChanges : n === 1 ? B.oneChange : `${formatNumber(n)} ${B.changesSince}` };
}

/** The backup line as one sentence: "Last backup: 3 days ago. 12 changes since then." */
export function backupLine(backup, clock) {
  const { lead, rest } = backupParts(backup, clock);
  return rest ? `${lead} ${rest}` : lead;
}

/** A week without a backup, in local days. */
export const REMINDER_DAYS = 7;

/**
 * The status bar's reminder when there has been no backup for 7 days and
 * something has changed: "No backup for 9 days." or "No backup yet, after
 * 8 days." Null otherwise, and when the record cannot say how long it has been.
 */
export function backupReminder(backup, { now, timeZone }) {
  if (!backup || backup.changesSince === 0) return null;
  const from = backup.at ?? backup.since ?? null;
  if (!from) return null;
  const days = daysBetween(from, now, timeZone);
  if (days < REMINDER_DAYS) return null;
  return { text: backup.at ? `${B.reminderDays} ${formatNumber(days)} ${B.reminderDaysEnd}` : `${B.reminderNone} ${formatNumber(days)} ${B.reminderDaysEnd}`, link: B.reminderLink };
}

/** "Exported fabrikam-…json. Keep the file in a safe place." */
export const exportedText = (fileName) => `${B.exported} ${fileName}. ${B.keepIt}`;

// ---------------------------------------------------------------------------
// What a ledger holds, in words

const count = (n, one, many) => plural(n, one, many);

/** "33 activities, 120 effort lines and 2 contract baseline versions". */
export function holdsText(workspace) {
  const T = D.about;
  const lines = workspace.effortLines.filter(isLive).length;
  return `${count(workspace.activities.length, T.activity, T.activities)}, ${count(lines, T.line, T.lines)} ${T.and} ${count(
    workspace.baselines.length,
    T.baseline,
    T.baselines,
  )}`;
}

/** "the ledger Fabrikam Foods managed infrastructure for Fabrikam Foods, contract from 1 January 2026 for 3 years: 33 activities, …". */
export function aboutText(workspace) {
  const T = D.about;
  const s = workspace.settings;
  const term = s.termYears === 1 ? `1 ${T.year}` : `${s.termYears} ${T.years}`;
  return `${T.ledger} ${s.projectName} ${T.for} ${s.clientName}, ${T.from} ${longDate(s.contractStart)} ${T.for} ${term}: ${holdsText(workspace)}`;
}

/** Whether two ledgers are for the same contract (the merge rule in storage.js). */
export function sameContract(a, b) {
  return (
    a.settings.clientName.trim().toLowerCase() === b.settings.clientName.trim().toLowerCase() &&
    a.settings.contractStart === b.settings.contractStart &&
    a.settings.termYears === b.settings.termYears
  );
}

// ---------------------------------------------------------------------------
// Reading one file

/**
 * Check one file on its own: is it a Scope Ledger file this page can read?
 * @param {{ name: string, size?: number, text: string|null }} file
 * @returns {{ ok: true, workspace } | { ok: false, problem: string }}
 */
export function readLedgerFile(file) {
  if ((file.size ?? 0) > MAX_FILE_BYTES) return { ok: false, problem: A.tooBig };
  if (typeof file.text !== 'string') return { ok: false, problem: A.unreadable };
  const r = importWorkspace(file.text, 'replace', null);
  if (!r.ok) return { ok: false, problem: r.problem };
  return { ok: true, workspace: r.workspace };
}

// ---------------------------------------------------------------------------
// Whose file is it? "Linux, Kai, 21 December"

const FILE_PATTERN = /^(?:demo-)?(.+)-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})\.json$/i;
const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * Who exported a file and when, read from a name that follows the backup
 * pattern, with the ledger's settings to tell the team from the name.
 * Null when the name does not follow the pattern for this ledger.
 * @returns {{ team: string|null, name: string, date: string } | null}
 */
export function fileWho(fileName, settings) {
  const m = FILE_PATTERN.exec(String(fileName ?? ''));
  if (!m || !settings) return null;
  const project = slug(settings.projectName);
  if (!m[1].startsWith(`${project}-`)) return null;
  const who = m[1].slice(project.length + 1);
  const date = `${m[2]}-${m[3]}-${m[4]}`;
  if (!isIsoDate(date) || who === '') return null;
  for (const team of settings.teams ?? []) {
    const t = slug(team, '');
    if (t !== '' && who.startsWith(`${t}-`) && who.length > t.length + 1) {
      return { team, name: who.slice(t.length + 1).split('-').map(capital).join(' '), date };
    }
  }
  const people = [...(settings.reviewers ?? []), ...(settings.admin ? [settings.admin] : [])];
  const known = people.find((p) => slug(p.name, '') === who);
  return { team: null, name: known ? known.name : who.split('-').map(capital).join(' '), date };
}

/** "21 December", with the year when it is not the year of `today`. */
function dayMonth(iso, today) {
  const long = longDate(iso);
  return today && iso.slice(0, 4) === String(today).slice(0, 4) ? long.replace(/ \d{4}$/, '') : long;
}

/**
 * How a file is named on screen: by who and when when its name follows the
 * pattern ("Linux, Kai, 21 December", "Ana, 21 December"), otherwise by its name.
 */
export function fileLabel(fileName, settings, today) {
  const w = fileWho(fileName, settings);
  if (!w) return fileName;
  return [w.team, w.name, dayMonth(w.date, today)].filter(Boolean).join(', ');
}

// ---------------------------------------------------------------------------
// Check before you add

const liveHours = (ws, activityId = null) =>
  ws.effortLines.filter((l) => isLive(l) && (activityId === null || l.activityId === activityId)).reduce((t, l) => t + lineHours(l), 0);
const decided = (a) => a && (a.status === 'approved' || a.status === 'notExtra');

/**
 * Check several files against this ledger, one after another, in the order
 * given: each file is merged into the result of the ones before it. A file
 * that cannot be read, or is for another contract, is left out with the
 * reason and the others still count. Nothing is saved.
 * @param {object} current the ledger on screen now
 * @param {{ name: string, size?: number, text: string|null }[]} files
 * @param {{ now: string, by: { name, role }, newId?: () => string }} options
 * @returns {{ base: object, workspace: object, steps: object[], changed: boolean }}
 *   base is `current` itself, so the screen can tell if the ledger changed since the check.
 *   Each step: { name, ok, problem?, fileSettings?, otherContract?, fileWorkspace?, nothingNew?, before?, after?, summary? }.
 */
export function checkFiles(current, files, { now, by, newId } = {}) {
  let ws = current;
  const steps = files.map((file) => {
    const read = readLedgerFile(file);
    if (!read.ok) return { name: file.name, ok: false, problem: read.problem };
    const fileSettings = read.workspace.settings;
    if (!sameContract(ws, read.workspace)) return { name: file.name, ok: false, otherContract: true, fileSettings, problem: contractProblem(ws.settings, fileSettings) };
    const r = importWorkspace(read.workspace, 'merge', ws, { now, by, newId });
    if (!r.ok) return { name: file.name, ok: false, fileSettings, problem: r.problem };
    const before = ws;
    const nothingNew = canonical(r.workspace) === canonical(before);
    if (!nothingNew) ws = r.workspace;
    // Even with nothing new, a conflict or a draft left out is something to check: it is still listed.
    return { name: file.name, ok: true, fileSettings, fileWorkspace: read.workspace, nothingNew, before, after: ws, summary: r.summary };
  });
  return { base: current, workspace: ws, steps, changed: ws !== current };
}

/** Why a file for another contract cannot be added, in words. */
function contractProblem(mine, theirs) {
  const C = D.check;
  const parts = [];
  if (mine.clientName.trim().toLowerCase() !== theirs.clientName.trim().toLowerCase()) parts.push(`${C.isFor} ${theirs.clientName}.`);
  if (mine.contractStart !== theirs.contractStart) parts.push(`${C.startsOn} ${longDate(theirs.contractStart)}.`);
  if (mine.termYears !== theirs.termYears) parts.push(`${C.termOf} ${plural(theirs.termYears, D.about.year, D.about.years)}.`);
  return parts.join(' ');
}

const hoursText = (n) => `${formatNumber(n)} h`;
const signedHours = (n) => (n > 0 ? `+${formatNumber(n)} h` : n < 0 ? `\u2212${formatNumber(-n)} h` : '');
const joinWords = (words) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} ${D.about.and} ${words.at(-1)}`);

/** Where a row came from, for its column: the team, the person, or the file's name. */
function fromLabel(step) {
  const w = fileWho(step.name, step.fileSettings);
  return w ? (w.team ?? w.name) : step.name;
}

/** "in the Linux file." / "in Ana's file." / "in the file." */
function inFile(step) {
  const C = D.check;
  const w = fileWho(step.name, step.fileSettings);
  if (!w) return C.inTheFile;
  return w.team ? `${C.inThe} ${w.team} ${C.fileWord}` : `in ${w.name}${C.inFileOf}`;
}

/** The result column of the files table. */
function fileResult(step, settings, listed) {
  const C = D.check;
  if (step.ok && !step.nothingNew) return { kind: 'ready', lead: C.ready, text: '' };
  if (step.ok) return { kind: 'nothing', lead: '', text: listed ? C.nothingNewCheck : C.nothingNew };
  const w = fileWho(step.name, step.fileSettings ?? settings);
  const who = w && !w.team ? w.name : w?.team && w.name ? w.name : C.askSender;
  const ask = step.otherContract ? `${C.ask} ${who} ${C.askFor}` : `${C.ask} ${who} ${C.askAgain}`;
  return { kind: 'cannot', lead: C.cannot, text: `${step.problem} ${ask}` };
}

const row = (activity, extra) => ({ number: activity.number, display: displayNumber(activity.number), title: activity.title, ...extra });

/**
 * What the "Check before you add" screen shows, worked out from a check.
 * Every hour shown in the "Hours" column of the files and of the rows comes
 * from the effort lines of the merged ledger, so they add up: the files'
 * hours, and the rows' hours with the drafts', both equal the change in the
 * ledger's live hours.
 * @param {ReturnType<typeof checkFiles>} check
 * @param {{ today?: string }} [options]
 */
export function checkView(check, { today } = {}) {
  const C = D.check;
  const settings = check.base.settings;
  const attention = [];
  const newWork = [];
  const decisions = [];
  const drafts = new Map(); // from → { count, hours }
  const listedSteps = new Set(); // files with nothing new that still have something listed

  for (const step of check.steps) {
    if (!step.ok) continue;
    const { before, after, summary } = step;
    const from = fromLabel(step);
    const was = new Map(before.activities.map((a) => [a.id, a]));
    const now = new Map(after.activities.map((a) => [a.id, a]));
    const back = new Set(summary.needsReviewAgain.map((x) => x.id));
    const decidedHere = new Set(summary.decisionsFromFile.map((x) => x.id));
    const conflictIds = new Set();
    let listed = 0;

    // Approved work that comes back, with the hours before and after.
    for (const { id } of summary.needsReviewAgain) {
      const a = now.get(id);
      const old = was.get(id);
      if (!a) continue;
      const h0 = liveHours(before, id);
      const h1 = liveHours(after, id);
      const beforeLines = new Map(before.effortLines.map((l) => [l.id, canonical(l)]));
      const teams = [...new Set(after.effortLines.filter((l) => l.activityId === id && isLive(l) && beforeLines.get(l.id) !== canonical(l)).map((l) => l.team))];
      let text;
      const inFileCopy = step.fileWorkspace.activities.find((x) => x.id === id);
      if (decided(old) && old.decision) {
        // Decided here; the file brings hours the decision did not include.
        const said = `${old.decision.by.name} ${old.status === 'approved' ? C.approvedWith : C.markedWith} ${hoursText(h0)}.`;
        text = h1 > h0 && teams.length > 0 ? `${said} ${joinWords(teams)} ${C.added} ${hoursText(h1 - h0)} ${C.addedLater}` : `${said} ${C.changedTo} ${hoursText(h1)} ${C.addedLater}`;
      } else if (decided(inFileCopy) && inFileCopy.decision) {
        // Decided in the file, without hours that are here.
        const fileHours = liveHours(step.fileWorkspace, id);
        text = `${inFileCopy.decision.by.name} ${inFileCopy.status === 'approved' ? C.approvedWith : C.markedWith} ${hoursText(fileHours)} ${C.inFileHas} ${hoursText(h1)}${C.soBack}`;
      } else {
        text = `${C.changedTo} ${hoursText(h1)} ${C.addedLater}`;
      }
      attention.push(row(a, { kind: 'back', text, from, hours: signedHours(h1 - h0), addedHours: h1 - h0, before: h0, after: h1 }));
      listed += 1;
    }

    // Changes made in both places, and two different decisions: which version was kept.
    for (const c of summary.conflicts) {
      const activityId = c.kind === 'effortLine' ? after.effortLines.find((l) => l.id === c.id)?.activityId : c.kind === 'activity' ? c.id : null;
      const a = activityId ? now.get(activityId) : null;
      if (activityId) conflictIds.add(activityId);
      const item = { kind: c.decisions ? 'decisions' : 'conflict', text: c.message, from, hours: '', addedHours: 0 };
      attention.push(a ? row(a, item) : { number: null, display: '', title: '', ...item });
      listed += 1;
    }

    // Drafts of the contract left out or set aside.
    for (const d of [...summary.draftsLeftOut, ...summary.draftsSetAside]) {
      attention.push({ number: null, display: '', title: '', kind: 'draft', text: d.message, from, hours: '', addedHours: 0 });
      listed += 1;
    }

    // New activities.
    const renumbered = new Map(summary.renumbered.map((r) => [r.id, r]));
    for (const a of after.activities.filter((x) => !was.has(x.id))) {
      const h = liveHours(after, a.id);
      if (a.status === 'draft') {
        const d = drafts.get(from) ?? { count: 0, hours: 0 };
        drafts.set(from, { count: d.count + 1, hours: d.hours + h });
        continue;
      }
      if (decidedHere.has(a.id)) continue; // listed under the decisions, with its hours
      const r = renumbered.get(a.id);
      let note = null;
      if (r) {
        const holder = after.activities.find((x) => x.number === r.from && x.id !== a.id);
        const team = holder?.createdBy?.team;
        note = `${C.itWas} ${displayNumber(r.from)} ${inFile(step)} ${team ? `${team} ${C.alreadyUses}` : C.ledgerUses}`;
      }
      newWork.push(row(a, { kind: 'new', note, from, hours: hoursText(h), addedHours: h }));
    }

    // Activities already here: hours added or changed, or other changes.
    for (const a of after.activities.filter((x) => was.has(x.id))) {
      if (back.has(a.id)) continue;
      const old = was.get(a.id);
      const h0 = liveHours(before, a.id);
      const h1 = liveHours(after, a.id);
      if (h1 !== h0) {
        const note = `${h1 > h0 ? C.addedTo : C.changedIn} ${hoursText(h0)} ${C.to} ${hoursText(h1)}.`;
        newWork.push(row(a, { kind: 'hours', note, from, hours: signedHours(h1 - h0), addedHours: h1 - h0 }));
      } else if (canonical(a) !== canonical(old) && !decidedHere.has(a.id) && !conflictIds.has(a.id)) {
        const note = old.status === 'sentBack' && a.status === 'submitted' ? `${C.changed} ${C.resubmitted}` : C.changed;
        newWork.push(row(a, { kind: 'changed', note, from, hours: '', addedHours: 0 }));
      }
    }

    // Decisions that came from the file, with who decided and when.
    for (const x of summary.decisionsFromFile) {
      const a = now.get(x.id);
      if (!a?.decision || !decided(a)) continue;
      const isNew = !was.has(a.id);
      const h = liveHours(after, a.id);
      const d = a.decision;
      const what = a.status === 'approved' ? `${C.approvedBy} ${d.by.name} ${C.on} ${longDate(d.on)}: ${d.tag}, ${d.clause}.` : `${C.markedBy} ${d.by.name} ${C.on} ${longDate(d.on)}.`;
      // A new activity's hours are new hours, so they stand in the Hours column; an existing one's are said in words.
      decisions.push(row(a, { kind: 'decision', text: isNew ? what : `${what.slice(0, -1)}, ${C.withHours} ${hoursText(h)}.`, from, hours: isNew ? hoursText(h) : '', addedHours: isNew ? h : 0 }));
    }
    const baselineIds = new Set(before.baselines.map((b) => b.id));
    for (const b of after.baselines) {
      const old = before.baselines.find((y) => y.id === b.id);
      if (b.status !== 'approved' || (old && canonical(old) === canonical(b))) continue;
      if (!baselineIds.has(b.id) || old.status !== 'approved') {
        const by = b.approvedBy ? ` ${C.by} ${b.approvedBy.name} ${C.on} ${longDate(b.approvedOn)}` : '';
        decisions.push({ number: null, display: '', title: '', kind: 'baseline', text: `${C.baselineFrom} ${b.version}, ${C.baselineApproved}${by}.`, from, hours: '', addedHours: 0 });
      }
    }

    if (listed > 0) listedSteps.add(step);
  }

  // The same conflict can come from several files: say it once.
  const seen = new Set();
  const once = (rows) =>
    rows.filter((r) => {
      const key = `${r.kind}|${r.number}|${r.text}|${r.hours}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  const files = check.steps.map((step) => {
    const fileStep = step.ok && !step.nothingNew;
    const newActivities = fileStep ? step.after.activities.filter((a) => !step.before.activities.some((b) => b.id === a.id)) : [];
    return {
      label: fileLabel(step.name, step.fileSettings ?? settings, today),
      name: step.name,
      newActivities: fileStep ? newActivities.length : null,
      hours: fileStep ? liveHours(step.after) - liveHours(step.before) : null,
      hoursText: fileStep ? hoursText(liveHours(step.after) - liveHours(step.before)) : '',
      drafts: fileStep ? newActivities.filter((a) => a.status === 'draft').length : null,
      result: fileResult(step, settings, listedSteps.has(step)),
    };
  });

  const draftsNote =
    drafts.size === 0
      ? null
      : `${[...drafts].map(([from, d]) => `${d.count === 1 ? C.oneDraft : `${formatNumber(d.count)} ${C.draftsWord}`} ${C.draftFrom} ${from} (${hoursText(d.hours)})`).join(', ')} ${
          [...drafts.values()].reduce((t, d) => t + d.count, 0) === 1 ? C.draftComesIn : C.draftsComeIn
        } ${C.draftsNotCounted}`;
  const draftHours = [...drafts.values()].reduce((t, d) => t + d.hours, 0);

  const usable = check.steps.filter((s) => s.ok && !s.nothingNew).length;
  const n = check.steps.length;
  let lead;
  if (n === 1) lead = usable === 1 ? C.oneCan : check.steps[0].ok ? C.oneNothing : C.oneCannot;
  else lead = usable > 0 ? `${formatNumber(usable)} ${C.of} ${formatNumber(n)} ${C.filesCan}` : C.noneCan;

  return {
    overview: { lead, rest: check.changed ? C.notSaved : C.staysAsItIs },
    files,
    attention: once(attention),
    newWork,
    draftsNote,
    draftHours,
    decisions,
    totals: totalsView(check, attention),
    canAdd: check.changed,
    added: { activities: check.workspace.activities.length - check.base.activities.length, hours: liveHours(check.workspace) - liveHours(check.base), files: usable },
  };
}

/** Waiting for review and absorbed, now and after adding, on one scale; and why absorbed goes down. */
function totalsView(check, attention) {
  const C = D.check;
  const t0 = computeTotals(check.base);
  const t1 = computeTotals(check.workspace);
  const rows = [
    { kind: 'waiting', label: C.waitingNow, hours: t0.waitingForReview },
    { kind: 'waiting', label: C.afterAdding, hours: t1.waitingForReview },
    { kind: 'absorbed', label: C.absorbedNow, hours: t0.absorbed },
    { kind: 'absorbed', label: C.afterAdding, hours: t1.absorbed },
  ].map((r) => ({ ...r, text: hoursText(r.hours) }));
  let note = null;
  const down = t0.absorbed - t1.absorbed;
  if (down > 0) {
    const wasApproved = new Set(check.base.activities.filter((a) => a.status === 'approved').map((a) => a.id));
    const back = attention.filter((r) => r.kind === 'back' && wasApproved.has(check.workspace.activities.find((a) => a.number === r.number)?.id));
    const explained = back.length > 0 && back.reduce((t, r) => t + r.before, 0) === down;
    note = explained ? `${C.goesDown} ${hoursText(down)} ${C.untilApprove} ${joinWords(back.map((r) => r.display))} ${C.again}` : `${C.goesDown} ${hoursText(down)} ${C.because}`;
  }
  return { rows, note };
}

/**
 * The bars' lengths on one scale, set by the longest: never under 12 px, and
 * no bar for 0 hours.
 */
export function barLengths(values, maxPx) {
  const top = Math.max(0, ...values);
  return values.map((h) => (h > 0 && top > 0 ? Math.max(12, Math.round((h / top) * maxPx)) : 0));
}

/** "Added 4 activities and 35 h from 2 files." for the list after adding. */
export function addedText({ activities, hours, files }) {
  const C = D.check;
  const fromFiles = `${C.addedFrom} ${plural(files, 'file')}.`;
  const parts = [];
  if (activities > 0) parts.push(plural(activities, D.about.activity, D.about.activities));
  if (hours > 0) parts.push(hoursText(hours));
  if (parts.length === 0) return `${C.addedChanges} ${plural(files, 'file')}.`;
  return `${C.addedPrefix} ${parts.join(` ${D.about.and} `)} ${fromFiles}`;
}

// ---------------------------------------------------------------------------
// Replace this ledger with a file

/**
 * What replacing this ledger with a file would do. Nothing is changed.
 * @returns {{ ok: true, workspace, lose: string, gets: string, otherContract: boolean }
 *         | { ok: false, problem: string }}
 */
export function replaceCheck(current, file) {
  const read = readLedgerFile(file);
  if (!read.ok) return read;
  const R = D.replace;
  return {
    ok: true,
    workspace: read.workspace,
    lose: `${R.lose} ${holdsText(current)}. ${R.loseEnd}`,
    gets: `${R.gets} ${aboutText(read.workspace)}.`,
    otherContract: !sameContract(current, read.workspace),
  };
}

// ---------------------------------------------------------------------------
// Erase

/** The project name typed exactly as shown; spaces around it and capitals do not matter. */
export function eraseNameMatches(typed, projectName) {
  const clean = (t) => String(t ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  return clean(typed) !== '' && clean(typed) === clean(projectName);
}
