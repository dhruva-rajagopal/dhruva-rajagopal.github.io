// What the Contract screens show (5e): the version in force, the bar of
// versions, what the contract covers, the settings. Pure functions that turn
// a workspace into plain data, tested without a browser.
//
// On screen a baseline is "the contract list" or "version 2", and the admin
// is "the contract owner". The stored names stay as they were, so older
// files still open.

import { SCREEN, ALLOWANCE_PERIODS, ALLOWANCE_WORDS } from './content.js';
import { allowanceOf } from './model.js';
import { isIsoDate, addDays, termRange, yearRanges, daysInclusive } from './contractYears.js';
import { figuresWhere } from './totals.js';
import { formatNumber } from './reports.js';
import { longDate } from './view.js';
import { baselineOf } from './review.js';

const C = SCREEN.contract;
const S = C.settingsPage;

const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

// ---------------------------------------------------------------------------
// The contract owner

/** Whether this person may do the contract owner's work: whoever carries the owner's name, in any role. */
export function isOwner(workspace, person) {
  return Boolean(person?.name) && same(person.name, workspace.settings.admin?.name);
}

/** The person as the setup functions want them: the contract owner, by name. */
export function ownerActor(workspace) {
  const admin = workspace.settings.admin;
  return { name: admin.name, role: admin.role };
}

/** A role as shown: an older file's "Admin" reads "Contract owner". */
export function roleShown(role) {
  return typeof role === 'string' && /^\s*admin\s*$/i.test(role) ? S.owner : role;
}

/** "Only the contract owner (Ravi) can change this. You are viewing as Kai." */
export function ownerOnlyText(workspace, person) {
  return `${C.ownerOnly} (${workspace.settings.admin.name}) ${C.canChange} ${C.viewingAs} ${person?.name ?? ''}.`.replace(/ \.$/, '.');
}

// ---------------------------------------------------------------------------
// Versions

const approvedOf = (workspace) => workspace.baselines.filter((b) => b.status === 'approved').sort((a, b) => a.version - b.version);

/** The last day of the contract. */
export function contractEnd(settings) {
  return termRange(settings.contractStart, settings.termYears).end;
}

/** The dates each approved version is in force: [{ baseline, from, to }]. */
export function versionRanges(workspace) {
  const approved = approvedOf(workspace);
  const end = contractEnd(workspace.settings);
  return approved.map((b, i) => ({ baseline: b, from: b.effectiveFrom, to: approved[i + 1] ? addDays(approved[i + 1].effectiveFrom, -1) : end }));
}

/**
 * The version in force: on today's date, or on the last day of the contract
 * when it has ended, or the first version when it has not started yet.
 * @returns {{ baseline, when: 'today'|'ended'|'notStarted' } | null}
 */
export function inForce(workspace, today) {
  const ranges = versionRanges(workspace);
  if (ranges.length === 0) return null;
  const { start, end } = termRange(workspace.settings.contractStart, workspace.settings.termYears);
  if (today < start) return { baseline: ranges[0].baseline, when: 'notStarted' };
  const date = today > end ? end : today;
  const found = [...ranges].reverse().find((r) => r.from <= date);
  if (!found) return { baseline: ranges[0].baseline, when: 'notStarted' };
  return { baseline: found.baseline, when: today > end ? 'ended' : 'today' };
}

/** "Version 2 is in force." and the rest of the sentence. */
export function inForceSentence(workspace, today) {
  const found = inForce(workspace, today);
  if (!found) return null;
  const b = found.baseline;
  const lead =
    found.when === 'ended'
      ? `${C.version} ${b.version} ${C.wasInForce}`
      : found.when === 'notStarted'
        ? `${C.version} ${b.version} ${C.firstVersion} ${longDate(workspace.settings.contractStart)}.`
        : `${C.version} ${b.version} ${C.isInForce}`;
  const approved = b.approvedBy ? ` ${C.approvedBy} ${b.approvedBy.name} ${C.on} ${longDate(b.approvedOn)}.` : '';
  return { lead, rest: `${sentence(b.source)}${approved}`.trim(), baseline: b };
}

const sentence = (text) => {
  const t = String(text ?? '').trim();
  return t === '' ? '' : /[.!?]$/.test(t) ? t : `${t}.`;
};

/**
 * The bar: the whole contract, one part for each approved version, and "Today".
 * Widths are percentages of the contract's days; a part narrower than
 * `narrowPct` shows only its number.
 */
export function versionBar(workspace, today, { narrowPct = 9 } = {}) {
  const { start, end } = termRange(workspace.settings.contractStart, workspace.settings.termYears);
  const total = daysInclusive(start, end);
  const found = inForce(workspace, today);
  const parts = versionRanges(workspace).map((r) => {
    const left = ((daysInclusive(start, r.from) - 1) / total) * 100;
    const width = (daysInclusive(r.from, r.to) / total) * 100;
    return {
      version: r.baseline.version,
      from: r.from,
      to: r.to,
      leftPct: left,
      widthPct: width,
      inForce: found?.baseline.id === r.baseline.id,
      label: width < narrowPct ? String(r.baseline.version) : `${C.version} ${r.baseline.version}`,
      fromText: longDate(r.from),
      toText: longDate(r.to),
    };
  });
  const todayPct = today >= start && today <= end ? ((daysInclusive(start, today) - 0.5) / total) * 100 : null;
  const words = parts.map((p) => `${C.version} ${p.version} ${C.barFrom} ${p.fromText} ${C.barTo} ${p.toText}.`);
  if (today < start) words.push(C.todayBefore);
  else if (today > end) words.push(C.todayAfter);
  else if (found) words.push(`${C.todayIn} ${found.baseline.version}.`);
  return { parts, todayPct, startText: longDate(start), endText: longDate(end), sentence: words.join(' ') };
}

/** "Version 1 was in force from 1 January 2026 to 30 June 2026." */
export function olderVersionText(workspace, version) {
  const r = versionRanges(workspace).find((x) => x.baseline.version === version);
  if (!r) return null;
  return `${C.version} ${version} ${C.olderFrom} ${longDate(r.from)} ${C.olderTo} ${longDate(r.to)}.`;
}

// ---------------------------------------------------------------------------
// What the contract covers

const sourceText = (source) => (source?.ref || source?.quote ? { ref: source.ref ?? '', quote: source.quote ?? '' } : null);

/**
 * The groups on each side of the contract line, for one version.
 * "New" marks the items the previous approved version did not have.
 */
export function coverView(workspace, baseline) {
  const approved = approvedOf(workspace);
  const previous = approved.filter((b) => b.version < baseline.version).pop() ?? null;
  const before = new Set(previous ? [...previous.items, ...previous.resourceUnits].map((e) => e.id) : []);
  const isNew = (id) => previous !== null && !before.has(id);
  const items = (kind) =>
    baseline.items.filter((i) => i.kind === kind).map((i) => ({ id: i.id, text: i.text, source: sourceText(i.source), isNew: isNew(i.id) }));
  const allowance = allowanceOf(workspace.settings);
  const per = ALLOWANCE_PERIODS.find((p) => p.value === allowance.per) ?? ALLOWANCE_PERIODS[3];
  const units = baseline.resourceUnits.map((r) => ({
    id: r.id,
    text: `${r.name}: ${formatNumber(r.baselineVolume)} ${C.perWords[r.per] ?? r.per}`,
    band: `${formatNumber(r.varianceBandPct)}% ${C.bandLead} ${C.checked} ${C.everyWords[r.trueUp] ?? r.trueUp}.`,
    source: sourceText(r.source),
    isNew: isNew(r.id),
  }));
  const oneBand = units.length > 0 && units.every((u) => u.band === units[0].band);
  return {
    included: items('inScope'),
    allowance:
      allowance.hours > 0
        ? {
            heading: `${C.includedUpTo} ${formatNumber(allowance.hours)} ${C.cipHours} ${per.label}`,
            carry: allowance.carryOver === 'none' ? ALLOWANCE_WORDS.carryLine.none(per.noun) : ALLOWANCE_WORDS.carryLine[allowance.carryOver],
            items: items('allowanceUse'),
          }
        : items('allowanceUse').length > 0
          ? { heading: C.includedNoCip, items: items('allowanceUse'), note: `${C.noCipStart} ${per.label}${C.noCipEnd}` }
          : null,
    volume: units.length > 0 ? { units: units.map((u) => ({ ...u, band: oneBand ? null : u.band })), band: oneBand ? units[0].band : null } : null,
    excluded: items('exclusion'),
  };
}

/**
 * Everything the Contract page shows.
 * @param {{ version?: number, person?: object }} options version: an older version to look at
 */
export function contractView(workspace, today, { version = null, person = null } = {}) {
  const owner = isOwner(workspace, person);
  const draft = workspace.baselines.find((b) => b.status === 'draft') ?? null;
  const approved = approvedOf(workspace);
  const latest = approved.at(-1) ?? null;
  const found = inForce(workspace, today);
  const shown = version ? approved.find((b) => b.version === version) ?? null : found?.baseline ?? null;
  const upcoming = approved.filter((b) => b.effectiveFrom > today && found?.baseline.id !== b.id);
  const older = approved.filter((b) => shown && b.version < shown.version).pop() ?? null;
  return {
    owner,
    empty: approved.length === 0,
    looking: version !== null,
    missing: version !== null && !shown,
    shown,
    inForce: inForceSentence(workspace, today),
    olderText: version !== null && shown ? olderVersionText(workspace, shown.version) : null,
    bar: approved.length > 0 ? versionBar(workspace, today) : null,
    cover: shown ? coverView(workspace, shown) : null,
    lookAt: older ? older.version : null,
    draft: draft ? { id: draft.id, version: draft.version, text: `${C.version} ${draft.version} ${C.isDraft} ${longDate(draft.effectiveFrom)}.` } : null,
    upcoming: upcoming.map((b) => `${C.version} ${b.version} ${C.startsOn} ${longDate(b.effectiveFrom)}.`),
    canNewVersion: owner && !draft && latest !== null,
    nextVersion: (workspace.baselines.reduce((m, b) => Math.max(m, b.version), 0) || 0) + 1,
    latest,
  };
}

/**
 * The new-version form: what changed and the start date, checked before the
 * draft is made. Returns { ok: true } or { ok: false, field, problem }.
 */
export function newVersionProblem(workspace, { source, effectiveFrom }) {
  const latest = approvedOf(workspace).at(-1);
  if (String(source ?? '').trim() === '') return { ok: false, field: 'source', problem: C.newForm.needWhat };
  if (!isIsoDate(effectiveFrom)) return { ok: false, field: 'date', problem: C.newForm.needDate };
  if (latest && !(effectiveFrom > latest.effectiveFrom)) {
    return { ok: false, field: 'date', problem: `${C.newForm.tooEarly} ${latest.version} ${C.newForm.tooEarlyEnd} (${longDate(latest.effectiveFrom)}).` };
  }
  const { start, end } = termRange(workspace.settings.contractStart, workspace.settings.termYears);
  if (effectiveFrom < start || effectiveFrom > end) return { ok: false, field: 'date', problem: `${C.newForm.outside} ${longDate(start)} ${C.olderTo} ${longDate(end)}.` };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Settings

/** The teams, each with whether it has hours in the ledger (removed lines too: they stay on record). */
export function teamRows(workspace) {
  const withHours = new Set(workspace.effortLines.map((l) => l.team));
  return workspace.settings.teams.map((team) => ({ team, hasHours: withHours.has(team) }));
}

/**
 * What a new CIP allowance does to the absorbed hours, year by year:
 * "Absorbed in Year 1 goes from 427 h to 627 h." Worked out by the totals
 * code on a copy of the ledger; nothing is changed. `change` holds the parts
 * that change: hours, per and carryOver. A number alone is the hours.
 */
export function cipEffect(workspace, change) {
  const parts = typeof change === 'number' ? { hours: change } : (change ?? {});
  if ('hours' in parts && (typeof parts.hours !== 'number' || !Number.isFinite(parts.hours) || parts.hours < 0)) return [];
  const after = structuredClone(workspace);
  after.settings.allowance = { ...allowanceOf(workspace.settings), label: workspace.settings.allowance?.label ?? 'CIP hours', ...parts };
  if (after.settings.allowance.per === 'year' && after.settings.allowance.carryOver === 'contractYear') after.settings.allowance.carryOver = 'none';
  const years = yearRanges(workspace.settings.contractStart, workspace.settings.termYears);
  const out = [];
  years.forEach((y, i) => {
    const from = figuresWhere(workspace, { from: y.start, to: y.end }).absorbed;
    const to = figuresWhere(after, { from: y.start, to: y.end }).absorbed;
    if (from !== to) out.push(`${S.absorbedIn} Year ${i + 1} ${S.goesFrom} ${formatNumber(from)} h ${S.to} ${formatNumber(to)} h.`);
  });
  return out.length > 0 ? out : [S.noChange];
}

/**
 * Who is viewing after the settings changed. The person follows a changed
 * name: the contract owner who is renamed or handed to someone else, or a
 * reviewer whose name changed. A reviewer who was removed becomes the first
 * reviewer. Never nobody.
 * @returns the viewer as remembered beside the ledger ({ kind, name, team? })
 */
export function viewerAfterSettings(before, after, viewer) {
  if (!viewer) return viewer;
  if (viewer.kind === 'admin') return same(viewer.name, before.settings.admin.name) ? { kind: 'admin', name: after.settings.admin.name } : viewer;
  if (viewer.kind === 'reviewer') {
    if (after.settings.reviewers.some((r) => same(r.name, viewer.name))) return viewer;
    const i = before.settings.reviewers.findIndex((r) => same(r.name, viewer.name));
    const next = after.settings.reviewers[i] ?? after.settings.reviewers[0];
    return { kind: 'reviewer', name: next.name };
  }
  return viewer;
}

/**
 * The question before the contract owner's name changes, by a new spelling or
 * by handing the role to someone else: who can change the settings afterwards,
 * and who the person viewing will be. Null when the owner stays.
 */
export function ownerQuestion(before, after, viewer) {
  const was = before.settings.admin;
  const now = after.settings.admin;
  if (same(was.name, now.name)) return null;
  const lead = `${S.ownerAfter} ${now.name} ${S.ownerAskEnd}`;
  const next = viewerAfterSettings(before, after, viewer);
  const changes = viewer && next && (next.kind !== viewer.kind || next.name !== viewer.name);
  return { text: changes ? `${lead} ${S.ownerViewing} ${next.name}, ${SCREEN.person.admin}.` : lead };
}

/**
 * The submitted activities that could not be decided before a version was
 * approved and can be now: their date had no approved version in force, and
 * the new one is. "Version 1 is approved. 3 activities can now be reviewed."
 */
export function newlyReviewable(before, after, baselineId) {
  return after.activities.filter((a) => {
    if (a.status !== 'submitted') return false;
    const was = before.activities.find((b) => b.id === a.id);
    return was && baselineOf(before, was).baseline === null && baselineOf(after, a).baseline?.id === baselineId;
  }).length;
}
