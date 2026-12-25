// The working copy of a contract list while the contract owner checks it
// (5e, "Check the draft"). Pure functions, no DOM access.
//
// The working copy is kept beside the saved ledger, as the person viewing
// is: it is in no export, no merge and no total. It holds the items, their
// places and quotes, and how each quote was checked. It never holds the
// contract text or the AI's answer as written.
//
// Ids never change their meaning: an item keeps the id it came with (from
// the AI, from the copied version or from "Add an item"), and a new item
// gets the next number never used in any version of the ledger or in this
// working copy, removed items included.

import { ITEM_KINDS, PERIODS, SCREEN, ALLOWANCE_PERIODS, CARRY_OVERS } from './content.js';
import { LIMITS, countWords, validateBaseline, allowanceOf } from './model.js';
import { quoteFound, readJsonBlock, findCitationMarks, applyBaselineRepair, buildBaselineRepairPrompt, normaliseForQuote } from './replyParser.js';

const C = SCREEN.contract;
const P = C.problems;

export const WORKING_COPY_SHAPE = 1;
export const VERSION_1_SOURCE = C.version1Source;

/** The four groups, in the order of the screens. */
export const GROUPS = Object.freeze(['inScope', 'allowanceUse', 'exclusion', 'resourceUnit']);
const PREFIX = Object.freeze({ ...Object.fromEntries(ITEM_KINDS.map((k) => [k.kind, k.prefix])), resourceUnit: 'RU' });
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const trim = (v) => (typeof v === 'string' ? v.trim() : '');
const numberOf = (id) => Number(/(\d+)$/.exec(id ?? '')?.[1] ?? 0);

/**
 * A placeholder left from the prompt, such as "<section or page>" or "<...>".
 * The prompt's placeholders all have a space in them, or are "<...>", so text
 * the owner types with a tag in it, such as "<b>v2</b>", is kept as typed.
 */
const findPlaceholder = (text) => String(text ?? '').match(/<(?:\.\.\.|[^<>\n]*\s[^<>\n]*)>/)?.[0] ?? null;

// ---------------------------------------------------------------------------
// Making a working copy

function entryFromItem(item, extra = {}) {
  return {
    id: item.id,
    kind: item.kind,
    text: typeof item.text === 'string' ? item.text : '',
    keywords: Array.isArray(item.keywords) ? item.keywords.filter((k) => typeof k === 'string') : [],
    source: sourceOf(item.source),
    removed: false,
    ...extra,
  };
}

function entryFromUnit(ru, extra = {}) {
  return {
    id: ru.id,
    kind: 'resourceUnit',
    text: typeof ru.name === 'string' ? ru.name : '',
    unit: typeof ru.unit === 'string' ? ru.unit : '',
    volume: typeof ru.baselineVolume === 'number' ? ru.baselineVolume : null,
    per: PERIODS.includes(ru.per) ? ru.per : null,
    band: typeof ru.varianceBandPct === 'number' ? ru.varianceBandPct : null,
    trueUp: PERIODS.includes(ru.trueUp) ? ru.trueUp : null,
    keywords: Array.isArray(ru.keywords) ? ru.keywords.filter((k) => typeof k === 'string') : [],
    source: sourceOf(ru.source),
    removed: false,
    ...extra,
  };
}

function sourceOf(source) {
  if (!isObject(source)) return null;
  const ref = typeof source.ref === 'string' ? source.ref : '';
  const quote = typeof source.quote === 'string' ? source.quote : '';
  if (ref.trim() === '' && quote.trim() === '') return null;
  return { ref, quote, check: ['found', 'byHand', 'notChecked'].includes(source.check) ? source.check : 'notChecked' };
}

function base({ version, effectiveFrom, source, baselineId = null, origin, mode = null, example = false }) {
  return {
    shape: WORKING_COPY_SHAPE,
    version,
    effectiveFrom,
    source,
    baselineId,
    origin,
    mode,
    example: Boolean(example),
    entries: [],
    sections: [],
    questions: [],
    notFound: [],
    differences: [],
    unplaced: [],
    answerProblems: [],
    carryOverSilent: false,
  };
}

/** An empty list for version 1, to type by hand. */
export function blankCopy(workspace, { example = false } = {}) {
  return base({ version: 1, effectiveFrom: workspace.settings.contractStart, source: VERSION_1_SOURCE, origin: 'typed', example });
}

/**
 * The working copy of the AI's draft, from the checked answer (parseBaselineReply).
 * Values the AI left null stay empty and are marked, so the screen can say
 * "The AI did not find it."
 */
export function copyFromProposal(workspace, proposal, { mode, example = false } = {}) {
  const copy = base({ version: 1, effectiveFrom: workspace.settings.contractStart, source: VERSION_1_SOURCE, origin: 'ai', mode, example });
  const fieldOf = { volume: 'volume', '"per" period': 'per', 'variance band': 'band', 'true-up period': 'trueUp' };
  for (const item of proposal.items ?? []) {
    // No usable kind: the page cannot say whether it is included or excluded.
    // It is never dropped: the owner places it, or leaves it out.
    if (!item.kind || !item.id) copy.unplaced.push(unplacedFrom(item));
    else copy.entries.push(entryFromItem(item, { fromAi: true }));
  }
  copy.answerProblems = [...(proposal.problems ?? [])];
  for (const ru of proposal.resourceUnits ?? []) {
    const missing = (ru.missing ?? []).map((m) => fieldOf[m.slice(ru.ref.length + 1)]).filter(Boolean);
    copy.entries.push(entryFromUnit(ru, { fromAi: true, aiMissing: missing }));
  }
  copy.sections = (proposal.sections ?? []).map((s) => ({ heading: s.heading, used: s.used }));
  copy.questions = [...(proposal.questions ?? [])];
  copy.notFound = [...(proposal.notFound ?? [])];
  copy.differences = (proposal.differences ?? proposal.contractDifferences ?? []).map((d) => ({ ...d }));
  // The contract says nothing on carrying over: the screen says to ask. The setting is never changed.
  const c = proposal.contract ?? {};
  const hasCip = (typeof c.cipHours === 'number' && c.cipHours > 0) || (c.cipHours == null && copy.entries.some((e) => e.kind === 'allowanceUse'));
  copy.carryOverSilent = c.cipCarryOver == null && hasCip;
  return copy;
}

/** A value in "Different from your settings", in words: "a month", "Yes, until the contract ends", "2,400". */
export function differenceText(field, value) {
  if (value === null || value === undefined) return '';
  if (field === 'cipPer') return ALLOWANCE_PERIODS.find((p) => p.value === value)?.label ?? String(value);
  if (field === 'cipCarryOver') return CARRY_OVERS.find((c) => c.value === value)?.label ?? String(value);
  return typeof value === 'number' ? value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(value);
}

/** An entry of the AI's answer that fits no group, with the words it gave. */
function unplacedFrom(item) {
  const raw = item.raw;
  const text = typeof item.text === 'string' && item.text.trim() !== '' ? item.text.trim() : typeof raw === 'string' ? raw.trim() : '';
  return {
    text: text || JSON.stringify(raw ?? null).slice(0, LIMITS.itemText.max),
    keywords: Array.isArray(item.keywords) ? item.keywords.filter((k) => typeof k === 'string') : [],
    source: sourceOf(item.source),
  };
}

/** The kinds an unplaced entry can be given. */
export const PLACE_KINDS = Object.freeze(['inScope', 'allowanceUse', 'exclusion']);

/**
 * Place an entry the page could not place: in a group, with a new id, or
 * left out (kind null).
 * @returns {{ copy, id: string|null }}
 */
export function placeEntry(workspace, copy, index, kind) {
  const item = copy.unplaced?.[index];
  if (!item || (kind !== null && !PLACE_KINDS.includes(kind))) return { copy, id: null };
  const next = structuredClone(copy);
  next.unplaced.splice(index, 1);
  if (kind === null) return { copy: next, id: null };
  const id = nextId(workspace, next, kind);
  next.entries.push(entryFromItem({ ...item, id, kind }, { fromAi: true }));
  return { copy: next, id };
}

/**
 * Where the contract and the settings differ now. The working copy keeps what
 * the contract says; the settings are read each time, so a setting that was
 * corrected leaves the list.
 */
export function currentDifferences(copy, settings) {
  const ours = {
    clientName: settings.clientName,
    providerName: settings.providerName,
    contractStart: settings.contractStart,
    termYears: settings.termYears,
    cipHours: allowanceOf(settings).hours,
    cipPer: allowanceOf(settings).per,
    cipCarryOver: allowanceOf(settings).carryOver,
  };
  const plain = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v);
  return (copy.differences ?? [])
    .map((d) => (Object.hasOwn(ours, d.field) ? { ...d, settings: ours[d.field] ?? null } : d))
    .filter((d) => plain(d.contract) !== plain(d.settings));
}

/** The working copy with version 1 starting where the contract starts now, also after the settings changed. */
export function withContractStart(copy, settings) {
  return copy && copy.version === 1 && copy.effectiveFrom !== settings.contractStart ? { ...copy, effectiveFrom: settings.contractStart } : copy;
}

/** Change what made a later version, or when it starts. Version 1 always starts with the contract. */
export function editVersion(copy, { source = copy.source, effectiveFrom = copy.effectiveFrom }) {
  return { ...structuredClone(copy), source, effectiveFrom: copy.version === 1 ? copy.effectiveFrom : effectiveFrom };
}

/** The working copy of a version that is already in the ledger as a draft. */
export function copyFromBaseline(baseline) {
  const copy = base({
    version: baseline.version,
    effectiveFrom: baseline.effectiveFrom,
    source: baseline.source,
    baselineId: baseline.id,
    origin: 'copy',
  });
  copy.entries = [...baseline.items.map((i) => entryFromItem(i)), ...baseline.resourceUnits.map((r) => entryFromUnit(r))];
  return copy;
}

// ---------------------------------------------------------------------------
// Problems, gaps and the quote checks

const tooLong = (text, max) => text.length > max;

/** The problems of one entry, each { field, words, empty }. */
function problemsOfEntry(entry, copy) {
  const out = [];
  const add = (field, words, empty = false) => out.push({ field, words, empty });
  const text = trim(entry.text);
  const isUnit = entry.kind === 'resourceUnit';
  const limits = isUnit ? LIMITS.name : LIMITS.itemText;
  if (text === '') add('text', isUnit ? P.nameEmpty : P.textEmpty, true);
  else if (text.length < limits.min) add('text', P.textShort);
  else if (tooLong(text, limits.max)) add('text', `${P.textLongStart} ${limits.max} ${P.characters}`);
  if (text !== '') {
    const twin = copy.entries.find((e) => e !== entry && !e.removed && e.kind === entry.kind && trim(e.text).toLowerCase() === text.toLowerCase());
    if (twin && copy.entries.indexOf(twin) < copy.entries.indexOf(entry)) add('text', `${P.duplicate} ${twin.id}.`);
  }
  for (const [field, value] of [['text', entry.text], ...(entry.source ? [['ref', entry.source.ref], ['quote', entry.source.quote]] : [])]) {
    const placeholder = findPlaceholder(value);
    if (placeholder) add(field, `${P.placeholder} ${placeholder}`);
    for (const mark of findCitationMarks(value)) add(field, `${P.citation} ${mark}`);
  }
  const keywords = entry.keywords.map(trim).filter(Boolean);
  if (keywords.length > LIMITS.keywordsPerItem) add('keywords', `${P.keywordsMany} ${LIMITS.keywordsPerItem}.`);
  if (keywords.some((k) => k.length > LIMITS.keyword.max)) add('keywords', `${P.keywordLong} ${LIMITS.keyword.max} ${P.characters}`);
  if (isUnit) {
    const didNot = (field) => (entry.aiMissing ?? []).includes(field);
    const unit = trim(entry.unit);
    if (unit === '') add('unit', P.unitEmpty, true);
    else if (tooLong(unit, LIMITS.shortText.max)) add('unit', `${P.unitLong} ${LIMITS.shortText.max} ${P.characters}`);
    if (typeof entry.volume !== 'number' || !Number.isFinite(entry.volume) || entry.volume < 0) {
      add('volume', entry.volume === null ? `${P.volumeEmpty}${didNot('volume') ? ` ${P.aiDidNot}` : ''}` : P.volumeBad, entry.volume === null);
    }
    if (!PERIODS.includes(entry.per)) add('per', `${P.perEmpty}${didNot('per') ? ` ${P.aiDidNot}` : ''}`, true);
    const band = entry.band;
    if (typeof band !== 'number' || !Number.isFinite(band) || band < LIMITS.varianceBandPct.min || band > LIMITS.varianceBandPct.max) {
      add('band', band === null ? `${P.bandEmpty}${didNot('band') ? ` ${P.aiDidNot}` : ''}` : P.bandBad, band === null);
    }
    if (!PERIODS.includes(entry.trueUp)) add('trueUp', `${P.trueUpEmpty}${didNot('trueUp') ? ` ${P.aiDidNot}` : ''}`, true);
  }
  if (entry.source) {
    const ref = trim(entry.source.ref);
    const quote = trim(entry.source.quote);
    if (ref === '') add('ref', P.refEmpty, true);
    else if (tooLong(ref, LIMITS.sourceRef.max)) add('ref', `${P.refLong} ${LIMITS.sourceRef.max} ${P.characters}`);
    if (quote === '') add('quote', P.quoteEmpty, true);
    else if (countWords(quote) > LIMITS.sourceQuoteWords) add('quote', `${P.quoteLongStart} ${countWords(quote)} ${P.quoteLongEnd} ${LIMITS.sourceQuoteWords}.`);
  }
  return out;
}

/** What one entry of the list needs: { problems, check } where check is the quote check, or null without a quote. */
export function entryState(copy, id) {
  const entry = copy.entries.find((e) => e.id === id);
  if (!entry) return null;
  return { problems: entry.removed ? [] : problemsOfEntry(entry, copy), check: entry.source?.check ?? null };
}

const live = (copy) => copy.entries.filter((e) => !e.removed);

/**
 * Everything the list still needs, in screen order.
 * @returns {{ entries: { id, problems }[], general: string[], unchecked: string[], unplaced: number, complete: boolean, approvable: boolean }}
 *   complete: it can go into the ledger as a draft; approvable: it can also be approved.
 */
export function listState(copy) {
  const entries = ordered(copy)
    .filter((e) => !e.removed)
    .map((e) => ({ id: e.id, problems: problemsOfEntry(e, copy) }))
    .filter((e) => e.problems.length > 0);
  const general = [];
  if (!live(copy).some((e) => e.kind === 'inScope')) general.push(P.noIncluded);
  // Anything the model still refuses (a safety net: the checks above should find it first).
  if (entries.length === 0) {
    for (const error of validateBaseline(asDraft(copy), 'draft')) {
      if (!/\.(items|resourceUnits)\b/.test(error.field) || /^draft\.(items|resourceUnits)$/.test(error.field)) {
        if (!/in-scope item|included item/.test(error.message)) general.push(error.message);
      }
    }
  }
  const unchecked = ordered(copy)
    .filter((e) => !e.removed && e.source?.check === 'notChecked')
    .map((e) => e.id);
  const unplaced = copy.unplaced?.length ?? 0;
  const complete = entries.length === 0 && unplaced === 0 && general.filter((g) => g !== P.noIncluded).length === 0;
  return { entries, general, unchecked, unplaced, complete, approvable: complete && general.length === 0 && unchecked.length === 0 };
}

/** The entries in screen order: by group, then as they were added. */
export function ordered(copy) {
  return GROUPS.flatMap((kind) => copy.entries.filter((e) => e.kind === kind));
}

/** "Still needed: one empty field in RU1, the quote check for A1." */
export function stillNeeded(copy, { forApproval = false } = {}) {
  const state = listState(copy);
  const parts = [];
  if (state.unplaced > 0) parts.push(`${state.unplaced} ${state.unplaced === 1 ? P.onePlace : P.manyPlaces}`);
  parts.push(...state.entries.map(({ id, problems }) => {
    if (problems.every((p) => p.empty)) return `${problems.length === 1 ? P.oneEmpty : `${problems.length} ${P.manyEmpty}`} ${id}`;
    return `${P.correctionIn} ${id}`;
  }));
  if (state.general.includes(P.noIncluded)) parts.push(P.noIncluded);
  for (const g of state.general) if (g !== P.noIncluded) parts.push(g.replace(/\.$/, ''));
  if (forApproval) for (const id of state.unchecked) parts.push(`${P.quoteCheckFor} ${id}`);
  return parts;
}

/** The first thing to fix, for moving focus there: { id, field } or { general } or null. */
export function firstGap(copy, { forApproval = false } = {}) {
  const state = listState(copy);
  if (state.unplaced > 0) return { unplaced: true };
  if (state.entries.length > 0) return { id: state.entries[0].id, field: state.entries[0].problems[0].field };
  if (state.general.length > 0) return { general: state.general[0] };
  if (forApproval && state.unchecked.length > 0) return { id: state.unchecked[0], field: 'check' };
  return null;
}

/** "12 items from the AI. 2 need you." */
export function summaryLine(copy) {
  const items = live(copy);
  const state = listState(copy);
  const need = new Set([...state.entries.map((e) => e.id), ...state.unchecked]).size + state.unplaced;
  const total = items.length + state.unplaced;
  const count = `${total} ${total === 1 ? C.check.item : C.check.items}`;
  const lead = copy.origin === 'ai' ? `${count} ${C.check.fromAi}` : `${count}.`;
  const rest = need === 0 ? C.check.noneNeed : `${need} ${need === 1 ? C.check.needsOne : C.check.need}`;
  const order = ordered(copy).map((e) => e.id);
  const needIds = [...new Set([...state.entries.map((e) => e.id), ...state.unchecked])].sort((x, y) => order.indexOf(x) - order.indexOf(y));
  return { lead, rest, need: needIds, unplaced: state.unplaced };
}

// ---------------------------------------------------------------------------
// Into the ledger

const keywordsOf = (entry) => entry.keywords.map(trim).filter(Boolean);
const cleanSource = (source) => (source ? { ref: trim(source.ref), quote: trim(source.quote), check: source.check } : undefined);

/** The items and resource units of the working copy, as a baseline version holds them. */
export function toBaseline(copy) {
  const items = [];
  const resourceUnits = [];
  for (const e of ordered(copy)) {
    if (e.removed) continue;
    const source = cleanSource(e.source);
    if (e.kind === 'resourceUnit') {
      resourceUnits.push({
        id: e.id,
        name: trim(e.text),
        unit: trim(e.unit),
        baselineVolume: e.volume,
        per: e.per,
        varianceBandPct: e.band,
        trueUp: e.trueUp,
        keywords: keywordsOf(e),
        ...(source ? { source } : {}),
      });
    } else {
      items.push({ id: e.id, kind: e.kind, text: trim(e.text), keywords: keywordsOf(e), ...(source ? { source } : {}) });
    }
  }
  return { items, resourceUnits };
}

function asDraft(copy) {
  return {
    id: '00000000-0000-4000-8000-000000000000',
    version: copy.version,
    status: 'draft',
    effectiveFrom: copy.effectiveFrom,
    source: copy.source,
    approvedBy: null,
    approvedOn: null,
    ...toBaseline(copy),
  };
}

// ---------------------------------------------------------------------------
// Changes the contract owner makes

/**
 * How a quote is checked after it changed: against the contract text when
 * the page still has it, otherwise by hand.
 */
function checkFor(source, context) {
  if (!source || trim(source.quote) === '') return 'notChecked';
  if (context?.mode === 'text' && typeof context.text === 'string' && context.text !== '' && quoteFound(source.quote, context.text)) return 'found';
  return 'notChecked';
}

const FIELDS = Object.freeze(['text', 'keywords', 'unit', 'volume', 'per', 'band', 'trueUp', 'ref', 'quote']);

/**
 * Change one field of one entry. Changing a quote or its place asks for a new
 * check; changing only the item's own text keeps the check.
 * @param {{ mode?: string, text?: string }} [context] the contract text, while the page still has it
 */
export function editEntry(copy, id, field, value, context = null) {
  if (!FIELDS.includes(field)) return copy;
  const next = structuredClone(copy);
  const entry = next.entries.find((e) => e.id === id);
  if (!entry) return copy;
  if (field === 'ref' || field === 'quote') {
    const before = entry.source ?? { ref: '', quote: '', check: 'notChecked' };
    if (before[field] === value) return copy;
    const source = { ...before, [field]: value };
    entry.source = trim(source.ref) === '' && trim(source.quote) === '' ? null : { ...source, check: checkFor(source, context) };
  } else if (field === 'keywords') {
    entry.keywords = Array.isArray(value) ? value : String(value ?? '').split(',').map((k) => k.trim()).filter(Boolean);
  } else {
    entry[field] = value;
    if (entry.aiMissing) entry.aiMissing = entry.aiMissing.filter((f) => f !== field);
  }
  return next;
}

/** The owner compared a quote with the contract: "Checked by hand". */
export function markCompared(copy, id) {
  const next = structuredClone(copy);
  const entry = next.entries.find((e) => e.id === id);
  if (!entry?.source || entry.source.check === 'found') return copy;
  entry.source.check = 'byHand';
  return next;
}

/** Remove an entry, or bring it back ("Undo"). Its id is never given to another item. */
export function setRemoved(copy, id, removed) {
  const next = structuredClone(copy);
  const entry = next.entries.find((e) => e.id === id);
  if (!entry) return copy;
  entry.removed = Boolean(removed);
  return next;
}

/** The next number for a prefix that no version of the ledger and no entry of the copy has used. */
export function nextId(workspace, copy, kind) {
  const prefix = PREFIX[kind];
  const used = [
    ...workspace.baselines.flatMap((b) => [...(b.items ?? []), ...(b.resourceUnits ?? [])]),
    ...copy.entries,
  ]
    .map((e) => e.id)
    .filter((id) => typeof id === 'string' && new RegExp(`^${prefix}\\d+$`).test(id))
    .map(numberOf);
  return `${prefix}${Math.max(0, ...used) + 1}`;
}

/** "Add an item": an empty entry in a group, with a new id. Returns { copy, id }. */
export function addEntry(workspace, copy, kind) {
  if (!GROUPS.includes(kind)) return { copy, id: null };
  const id = nextId(workspace, copy, kind);
  const next = structuredClone(copy);
  const entry =
    kind === 'resourceUnit'
      ? { id, kind, text: '', unit: '', volume: null, per: 'month', band: null, trueUp: 'quarter', keywords: [], source: null, removed: false, added: true }
      : { id, kind, text: '', keywords: [], source: null, removed: false, added: true };
  next.entries.push(entry);
  return { copy: next, id };
}

// ---------------------------------------------------------------------------
// The AI's repair

function rawOf(entry) {
  const source = entry.source ? { ref: entry.source.ref, quote: entry.source.quote } : null;
  if (entry.kind === 'resourceUnit') {
    return {
      name: entry.text,
      unit: entry.unit,
      baselineVolume: entry.volume,
      per: entry.per,
      varianceBandPct: entry.band,
      trueUp: entry.trueUp,
      keywords: entry.keywords,
      source,
    };
  }
  return { kind: entry.kind, text: entry.text, keywords: entry.keywords, source };
}

/** The working copy in the shape the repair functions read, with the owner's ids as refs. */
function pseudoProposal(copy) {
  const state = listState(copy);
  const problemsOf = new Map(state.entries.map((e) => [e.id, e.problems.map((p) => p.words)]));
  const items = [];
  const resourceUnits = [];
  for (const e of copy.entries) {
    if (e.removed) continue;
    const quoteProblem = e.source?.check === 'notChecked' && copy.mode === 'text' ? [`${P.quoteNotFound} "${trim(e.source.quote)}"`] : [];
    const entry = { ref: e.id, raw: rawOf(e), problems: [...(problemsOf.get(e.id) ?? []), ...quoteProblem] };
    (e.kind === 'resourceUnit' ? resourceUnits : items).push(entry);
  }
  const byHand = copy.entries.filter((e) => e.source?.check === 'byHand').map((e) => normaliseForQuote(e.source.quote));
  return {
    items,
    resourceUnits,
    problems: state.general.filter((g) => g === P.noIncluded).map(() => P.noIncludedLong),
    checkedByHand: byHand,
    answer: {
      sections: copy.sections,
      items: items.map((e) => e.raw),
      resourceUnits: resourceUnits.map((e) => e.raw),
      contract: { clientName: null, providerName: null, contractStart: null, termYears: null, cipHours: null, cipPer: null, cipCarryOver: null },
      notFound: copy.notFound,
      questions: copy.questions,
    },
    readWarnings: [],
  };
}

/** Whether there is anything for the AI to fix: entries with problems, or quotes the page could not find. */
export function needsRepair(copy) {
  const p = pseudoProposal(copy);
  return [...p.items, ...p.resourceUnits].some((e) => e.problems.length > 0) || p.problems.length > 0;
}

/** The repair prompt for what still needs fixing, with the owner's ids. */
export function repairPromptFor(copy, context) {
  return buildBaselineRepairPrompt(pseudoProposal(copy), { mode: copy.mode ?? context?.mode, text: context?.text ?? '' }).prompt;
}

/**
 * Apply the AI's answer to the repair prompt. It goes through
 * applyBaselineRepair; every entry the answer does not mention stays exactly
 * as the owner left it, with its check, and fixed entries keep their ids.
 * @returns {{ ok: true, copy, changed: string[], added: string[], removed: string[], problems: string[] } | { ok: false, problem: string }}
 */
export function applyRepair(workspace, copy, reply, context) {
  const read = readJsonBlock(reply);
  if (read.problem) return { ok: false, problem: read.problem };
  if (!isObject(read.value) || !Array.isArray(read.value.fixes)) return { ok: false, problem: P.notRepair };
  const pseudo = pseudoProposal(copy);
  const ctx = { mode: copy.mode ?? context?.mode, text: context?.text ?? '', settings: workspace.settings };
  const result = applyBaselineRepair(pseudo, reply, ctx);

  // Which entries the answer removed or replaced, by the owner's ids.
  const removedIds = new Set();
  const replacedIds = new Set();
  for (const fix of read.value.fixes) {
    if (!isObject(fix) || typeof fix.id !== 'string') continue;
    const id = fix.id.trim();
    if (fix.remove === true) removedIds.add(id);
    else if (id !== 'new' && (isObject(fix.item) || isObject(fix.resourceUnit))) replacedIds.add(id);
  }
  const fixProblems = result.problems.filter((p) => /^Fix \d+/.test(p) || /"fixes"/.test(p));

  let next = structuredClone(copy);
  const changed = [];
  const added = [];
  const removed = [];
  for (const [list, resultList] of [
    [pseudo.items, result.items],
    [pseudo.resourceUnits, result.resourceUnits],
  ]) {
    let at = 0;
    for (const old of list) {
      const entry = next.entries.find((e) => e.id === old.ref);
      if (removedIds.has(old.ref)) {
        entry.removed = true;
        removed.push(old.ref);
        continue;
      }
      const fresh = resultList[at];
      at += 1;
      if (!replacedIds.has(old.ref) || !fresh) continue;
      const replacement = list === pseudo.items ? entryFromItem({ ...fresh, id: old.ref, kind: fresh.kind ?? entry.kind }) : entryFromUnit({ ...fresh, id: old.ref });
      if (replacement.kind !== entry.kind) {
        fixProblems.push(`${old.ref}: ${P.kindChanged}`);
        continue;
      }
      if (list === pseudo.resourceUnits) {
        const fieldOf = { volume: 'volume', '"per" period': 'per', 'variance band': 'band', 'true-up period': 'trueUp' };
        replacement.aiMissing = (fresh.missing ?? []).map((m) => fieldOf[m.slice(fresh.ref.length + 1)]).filter(Boolean);
      }
      replacement.fromAi = true;
      next.entries[next.entries.indexOf(entry)] = replacement;
      changed.push(old.ref);
    }
    for (const fresh of resultList.slice(at)) {
      const kind = list === pseudo.items ? fresh.kind : 'resourceUnit';
      if (!kind) continue;
      const id = nextId(workspace, next, kind);
      const entry = kind === 'resourceUnit' ? entryFromUnit({ ...fresh, id }) : entryFromItem({ ...fresh, id, kind });
      entry.fromAi = true;
      next.entries.push(entry);
      added.push(id);
    }
  }
  const questions = Array.isArray(read.value.questions) ? read.value.questions.filter((q) => typeof q === 'string' && q.trim() !== '').map((q) => q.trim()) : [];
  next.questions = [...new Set([...next.questions, ...questions])];
  next = structuredClone(next);
  return { ok: true, copy: next, changed, added, removed, problems: fixProblems };
}

// ---------------------------------------------------------------------------
// Reading a stored working copy

const MAX_ENTRIES = 400;

/**
 * A working copy read back from the stored value, checked field by field.
 * Anything not in the shape this page writes gives null, so a broken one
 * never stops the ledger from opening.
 */
export function cleanCopy(value) {
  if (!isObject(value) || value.shape !== WORKING_COPY_SHAPE) return null;
  const { version, effectiveFrom, source, baselineId, origin, mode, example, entries, sections, questions, notFound, differences, unplaced, answerProblems } = value;
  if (!Number.isInteger(version) || version < 1) return null;
  if (typeof effectiveFrom !== 'string' || typeof source !== 'string') return null;
  if (baselineId !== null && typeof baselineId !== 'string') return null;
  if (!['ai', 'typed', 'copy'].includes(origin)) return null;
  if (mode !== null && mode !== 'text' && mode !== 'attached') return null;
  if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) return null;
  const ids = new Set();
  const clean = [];
  for (const e of entries) {
    if (!isObject(e) || !GROUPS.includes(e.kind) || typeof e.id !== 'string' || !new RegExp(`^${PREFIX[e.kind]}\\d+$`).test(e.id) || ids.has(e.id)) return null;
    ids.add(e.id);
    if (typeof e.text !== 'string' || !Array.isArray(e.keywords) || e.keywords.some((k) => typeof k !== 'string')) return null;
    if (e.source !== null && !(isObject(e.source) && typeof e.source.ref === 'string' && typeof e.source.quote === 'string' && ['found', 'byHand', 'notChecked'].includes(e.source.check))) return null;
    const entry = { id: e.id, kind: e.kind, text: e.text, keywords: [...e.keywords], source: e.source ? { ref: e.source.ref, quote: e.source.quote, check: e.source.check } : null, removed: e.removed === true };
    if (e.fromAi === true) entry.fromAi = true;
    if (e.added === true) entry.added = true;
    if (e.kind === 'resourceUnit') {
      const num = (v) => (v === null || (typeof v === 'number' && Number.isFinite(v)) ? v : undefined);
      if (typeof e.unit !== 'string' || num(e.volume) === undefined || num(e.band) === undefined) return null;
      if (e.per !== null && !PERIODS.includes(e.per)) return null;
      if (e.trueUp !== null && !PERIODS.includes(e.trueUp)) return null;
      Object.assign(entry, { unit: e.unit, volume: e.volume, per: e.per, band: e.band, trueUp: e.trueUp });
      entry.aiMissing = Array.isArray(e.aiMissing) ? e.aiMissing.filter((f) => ['volume', 'per', 'band', 'trueUp'].includes(f)) : [];
    }
    clean.push(entry);
  }
  // Entries still to be placed: the whole copy is refused rather than losing one quietly.
  const places = unplaced === undefined ? [] : unplaced;
  if (!Array.isArray(places) || places.length > MAX_ENTRIES || places.some((u) => !isObject(u) || typeof u.text !== 'string' || !Array.isArray(u.keywords))) return null;
  const strings = (list) => (Array.isArray(list) ? list.filter((s) => typeof s === 'string').slice(0, 100) : []);
  return {
    shape: WORKING_COPY_SHAPE,
    version,
    effectiveFrom,
    source,
    baselineId,
    origin,
    mode,
    example: example === true,
    entries: clean,
    sections: Array.isArray(sections) ? sections.filter((s) => isObject(s) && typeof s.heading === 'string' && typeof s.used === 'boolean').map((s) => ({ heading: s.heading, used: s.used })) : [],
    questions: strings(questions),
    notFound: strings(notFound),
    differences: Array.isArray(differences)
      ? differences.filter((d) => isObject(d) && typeof d.field === 'string' && typeof d.label === 'string').map((d) => ({ field: d.field, label: d.label, contract: d.contract ?? null, settings: d.settings ?? null }))
      : [],
    unplaced: places.map((u) => ({ text: u.text, keywords: u.keywords.filter((k) => typeof k === 'string'), source: sourceOf(u.source) })),
    answerProblems: strings(answerProblems),
    carryOverSilent: value.carryOverSilent === true,
  };
}

/** Whether the working copy still fits the ledger: the draft it belongs to is still there, or there is no version yet for version 1. */
export function copyFits(workspace, copy) {
  if (!copy) return false;
  if (copy.baselineId) return workspace.baselines.some((b) => b.id === copy.baselineId && b.status === 'draft');
  return copy.version === 1 && workspace.baselines.length === 0;
}
