// What the Review screens show and do: the queue, one activity with the
// reviewer's decision, what a decision does to the totals, the words the AI
// quoted, and the AI check. Pure functions, no DOM access.
//
// Nothing here decides for the reviewer. A decision is made only by
// runDecision(), with the tag and clause the reviewer chose, through the
// actions in history.js. The AI's answer can only become a suggestion.
// Every hour comes from totals.js; nothing is added up a second way.

import { SCREEN, ALLOWANCE_PERIODS, CLAUSE_NONE, CLAUSE_ALLOWANCE, AI_SUGGESTION_LABEL, REVIEWER_OWN_EFFORT_LINE, SERVICE_CATEGORIES, NOT_GIVEN, REOPENED_ON_MERGE } from './content.js';
import { baselineFor, activityCheckDate, displayNumber, isLive, isDateNotGiven, lineHours, allowanceOf } from './model.js';
import { figuresWhere, activityTotals, cipPeriods } from './totals.js';
import {
  approve,
  markNotExtra,
  sendBack,
  editField,
  reopen,
  saveSuggestion,
  isSuggestionOutOfDate,
  includesReviewerOwnEffort,
  identify,
  SUGGESTION_FIELDS,
} from './history.js';
import { planActivityChecks, buildActivityCheckPrompt } from './promptBuilder.js';
import { parseActivityCheckReply, normaliseForQuote } from './replyParser.js';
import { yearOf, yearRanges, isIsoDate } from './contractYears.js';
import { formatNumber } from './reports.js';
import { windowRange } from './view.js';

const R = SCREEN.review;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => (isIsoDate(iso) ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '');
const dayMonth = (iso) => (isIsoDate(iso) ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}` : '');
const hoursText = (n) => `${formatNumber(n)} h`;
const hoursWords = (n) => `${formatNumber(n)} ${n === 1 ? 'hour' : 'hours'}`;
const activitiesWords = (n) => `${formatNumber(n)} ${n === 1 ? 'activity' : 'activities'}`;

/** The local date of a UTC time in a time zone (YYYY-MM-DD). */
function dateIn(utc, timeZone) {
  const d = new Date(utc);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const liveLinesOf = (ws, activityId) => ws.effortLines.filter((l) => isLive(l) && l.activityId === activityId);

// ---------------------------------------------------------------------------
// The queue (#/review)

/** The submitted activities, oldest request first: by request date, or the first effort date when there is none; the number breaks a tie. */
export function queueOrder(workspace) {
  const keyOf = (a) => {
    if (!isDateNotGiven(a.trigger?.date) && isIsoDate(a.trigger?.date)) return a.trigger.date;
    const dates = liveLinesOf(workspace, a.id).map((l) => l.date).sort();
    return dates[0] ?? '9999-12-31';
  };
  return workspace.activities
    .filter((a) => a.status === 'submitted')
    .map((a) => ({ a, key: keyOf(a) }))
    .sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : x.a.number - y.a.number))
    .map(({ a }) => a.id);
}

/** Hours waiting for the reviewer: the submitted activities only, from figuresWhere. */
export function waitingHours(workspace, ids = queueOrder(workspace)) {
  return ids.length === 0 ? 0 : figuresWhere(workspace, { activityIds: ids }).waitingForReview;
}

/** "Review (5)", or plain "Review" when nothing is submitted. */
export function reviewTabLabel(workspace) {
  const n = workspace.activities.filter((a) => a.status === 'submitted').length;
  return n > 0 ? `${SCREEN.tabs.review} (${n})` : SCREEN.tabs.review;
}

/** Whether this person may use the Review screens (a reviewer). */
export const canReview = (workspace, actor) => identify(workspace, actor)?.isReviewer === true;

/** "Only the reviewer can approve work. You are viewing as Nadia." */
export function notReviewerText(person) {
  return `${R.onlyReviewer} ${R.viewingAs} ${person?.name ?? 'someone else'}.`;
}

/** Teams with live hours on an activity, in the order they started work (first date), then in the order of Settings. */
function teamsOf(workspace, activityId) {
  const order = workspace.settings.teams;
  const first = new Map();
  for (const l of liveLinesOf(workspace, activityId)) if (!first.has(l.team) || l.date < first.get(l.team)) first.set(l.team, l.date);
  return [...first.keys()].sort((x, y) => (first.get(x) < first.get(y) ? -1 : first.get(x) > first.get(y) ? 1 : order.indexOf(x) - order.indexOf(y)));
}

/** "approved it", "marked it as normal contract work" */
const decidedWords = (decision) => (decision?.tag === 'In scope' ? 'marked it as normal contract work' : 'approved it');

/**
 * A quiet second line under the title, from the history, only when there is
 * something to know: "Back for review: Linux added 3 h after you approved it."
 * or "Kai answered your question on 20 December." Null otherwise.
 */
export function queueNote(workspace, activity, { viewer = null, timeZone = 'UTC' } = {}) {
  const entries = workspace.history.filter((h) => h.activityId === activity.id).sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  const back = entries.filter((h) => h.field === 'status' && h.to === 'submitted').pop();
  if (!back) return null;
  const when = dayMonth(dateIn(back.at, timeZone));
  if (back.from === 'sentBack') return `${back.by?.name ?? 'The lead'} ${R.answered} ${when}.`;
  if (back.from !== 'approved' && back.from !== 'notExtra') return null;
  const cleared = entries.filter((h) => h.field === 'decision' && h.to === null && h.at <= back.at).pop();
  const decision = cleared?.from ?? null;
  const decider = decision?.by?.name;
  const who = decider && viewer && decider.toLowerCase() === String(viewer).toLowerCase() ? 'you' : decider ?? 'the reviewer';
  if (typeof cleared?.note === 'string' && cleared.note.startsWith(REOPENED_ON_MERGE)) {
    const detail = cleared.note.slice(REOPENED_ON_MERGE.length).trim().replace(/\.$/, '');
    const what = / (added|took off) /.test(detail) ? detail : 'its effort lines changed';
    return `${R.backForReview} ${what} after ${who} ${decidedWords(decision)}.`;
  }
  return `${R.reopenedBy} ${back.by?.name ?? 'the reviewer'} on ${when}.`;
}

/** The AI check column: "Not checked yet", "Changed since the AI check", or the suggested tag. */
function aiCheckText(workspace, activity) {
  if (!activity.suggestion) return R.notChecked;
  if (isSuggestionOutOfDate(workspace, activity.id)) return R.changedSinceCheck;
  return activity.suggestion.tag;
}

export const QUEUE_MAX_BAR = 88;
export const QUEUE_MIN_BAR = 20;

/** Bar lengths on one scale, set by the longest; never under the minimum. */
export function queueBars(hoursList, maxPx = QUEUE_MAX_BAR, minPx = QUEUE_MIN_BAR) {
  const max = Math.max(0, ...hoursList);
  return hoursList.map((h) => (max > 0 ? Math.max(minPx, Math.round((h / max) * maxPx)) : minPx));
}

/**
 * Everything on the queue screen.
 * @param {{ viewer?: string, timeZone?: string, maxPx?: number }} options
 */
export function queueView(workspace, { viewer = null, timeZone = 'UTC', maxPx = QUEUE_MAX_BAR } = {}) {
  const ids = queueOrder(workspace);
  const total = waitingHours(workspace, ids);
  const hours = ids.map((id) => figuresWhere(workspace, { activityIds: [id] }).waitingForReview);
  const bars = queueBars(hours, maxPx);
  const rows = ids.map((id, i) => {
    const a = workspace.activities.find((x) => x.id === id);
    const requested = isDateNotGiven(a.trigger?.date) ? NOT_GIVEN : dayMonth(a.trigger.date);
    return {
      id,
      number: displayNumber(a.number),
      title: a.title,
      note: queueNote(workspace, a, { viewer, timeZone }),
      teams: teamsOf(workspace, id).join(', '),
      requested,
      hours: hours[i],
      hoursText: hoursText(hours[i]),
      barPx: bars[i],
      aiCheck: aiCheckText(workspace, a),
    };
  });

  const sentBack = workspace.activities
    .filter((a) => a.status === 'sentBack')
    .sort((x, y) => ((x.decision?.on ?? '') < (y.decision?.on ?? '') ? -1 : (x.decision?.on ?? '') > (y.decision?.on ?? '') ? 1 : x.number - y.number));
  const leadHours = sentBack.length ? figuresWhere(workspace, { activityIds: sentBack.map((a) => a.id) }).waitingForReview : 0;

  return {
    count: ids.length,
    hours: total,
    empty: ids.length === 0,
    headline: ids.length
      ? { lead: `${hoursWords(total)} in ${activitiesWords(ids.length)} ${total === 1 ? R.waitingForOne : R.waitingFor}`, rest: R.oldestFirst }
      : { lead: R.nothingWaiting, rest: '' },
    rows,
    lead: {
      items: sentBack.map((a) => ({
        id: a.id,
        number: displayNumber(a.number),
        title: a.title,
        question: a.decision?.note ?? '',
        waitingFor: `${R.leadWaitingFor} ${[a.createdBy?.name, a.createdBy?.team].filter(Boolean).join(', ')} ${R.leadSince} ${longDate(a.decision?.on)}.`,
        hoursText: hoursText(figuresWhere(workspace, { activityIds: [a.id] }).waitingForReview),
      })),
      sentence: leadHours > 0 ? `${hoursWords(leadHours)} ${leadHours === 1 ? R.leadMoreHour : R.leadMoreHours}` : null,
      none: sentBack.length === 0 ? R.leadNone : null,
    },
  };
}

// ---------------------------------------------------------------------------
// The words the AI quoted, highlighted in the record

/**
 * The text in the form normaliseForQuote compares, with the position in the
 * original text of every character, so a match can be marked in the original.
 */
function normalisedWithPositions(text) {
  let out = '';
  const at = [];
  let lastSpace = true; // drop spaces at the start, and collapse runs
  let i = 0;
  for (const ch of text) {
    if (/\s/.test(ch)) {
      if (!lastSpace) {
        out += ' ';
        at.push(i);
        lastSpace = true;
      }
    } else {
      const n = normaliseForQuote(ch);
      out += n;
      // One position for each unit of the string: an emoji counts as two.
      for (let k = 0; k < n.length; k += 1) at.push(i);
      if (n.length > 0) lastSpace = false;
    }
    i += ch.length;
  }
  return { out, at };
}

const isWordChar = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const cleanQuote = (quote) =>
  normaliseForQuote(quote)
    .replace(/^["']+|["']+$/g, '')
    .replace(/[.,;:!?]+$/, '')
    .trim();

/**
 * Where a quote appears in a text as whole words, with the same rules as
 * quoteFound (spacing, letter case, quote marks and dashes do not matter):
 * a list of [start, end) positions in the original text.
 */
export function quoteRanges(quote, text) {
  const q = cleanQuote(quote);
  const original = String(text ?? '');
  if (q === '' || original === '') return [];
  const { out, at } = normalisedWithPositions(original);
  const ranges = [];
  for (let i = out.indexOf(q); i !== -1; i = out.indexOf(q, i + 1)) {
    const cutsStart = isWordChar(out[i - 1]) && isWordChar(q[0]);
    const cutsEnd = isWordChar(out[i + q.length]) && isWordChar(q[q.length - 1]);
    if (cutsStart || cutsEnd) continue;
    const start = at[i];
    const lastIndex = at[i + q.length - 1];
    const lastChar = [...original.slice(lastIndex)][0] ?? '';
    const end = lastIndex + lastChar.length;
    // Two finds may not overlap ("test and test and test"): the text would show twice.
    if (ranges.length > 0 && start < ranges[ranges.length - 1][1]) continue;
    ranges.push([start, end]);
  }
  return ranges;
}

/** A text cut into parts to show, marked where the quote is: [{ text, marked }]. Joined, the parts are the text letter for letter. */
export function markedParts(text, ranges) {
  const original = String(text ?? '');
  const parts = [];
  let from = 0;
  for (const [start, end] of ranges) {
    if (start > from) parts.push({ text: original.slice(from, start), marked: false });
    parts.push({ text: original.slice(start, end), marked: true });
    from = end;
  }
  if (from < original.length || parts.length === 0) parts.push({ text: original.slice(from), marked: false });
  return parts;
}

/** The volume as the prompt shows it: "75 new servers". */
const volumeText = (a) => (a.volume ? `${a.volume.count} ${a.volume.unit}` : '');

/**
 * The record's own words, each cut into parts with the quote marked
 * wherever it was found: title, description, volume and evidence notes.
 * placed is false when the quote cannot be placed exactly (then nothing is
 * marked and the screen shows the quote in the suggestion box instead).
 */
export function quoteMarks(activity, quote) {
  const texts = {
    title: activity.title ?? '',
    description: activity.description ?? '',
    volume: volumeText(activity),
    evidence: (activity.evidence ?? []).map((e) => e.note ?? ''),
  };
  const found = {
    title: quote ? quoteRanges(quote, texts.title) : [],
    description: quote ? quoteRanges(quote, texts.description) : [],
    volume: quote ? quoteRanges(quote, texts.volume) : [],
    evidence: texts.evidence.map((t) => (quote ? quoteRanges(quote, t) : [])),
  };
  const placed = Boolean(quote) && (found.title.length + found.description.length + found.volume.length + found.evidence.flat().length > 0);
  const parts = (text, ranges) => markedParts(text, placed ? ranges : []);
  return {
    placed,
    title: parts(texts.title, found.title),
    description: parts(texts.description, found.description),
    volume: parts(texts.volume, found.volume),
    evidence: texts.evidence.map((t, i) => parts(t, found.evidence[i])),
  };
}

// ---------------------------------------------------------------------------
// The decision: choices, what is still needed, running it

/** The approved baseline in force on the activity's date (the request date, or its first effort date), or null. */
export function baselineOf(workspace, activity) {
  const date = activityCheckDate(activity, workspace.effortLines);
  return { date, baseline: date ? baselineFor(workspace.baselines, date) : null };
}

/** "There is no approved contract list for 7 December 2026, so …" */
export function noBaselineText(date) {
  return `${R.noBaselineStart} ${date ? longDate(date) : R.itsDate}, ${R.noBaselineEnd}`;
}

/**
 * The decisions the reviewer can choose for one activity, each with the
 * contract items that fit it, from the baseline in force on its date. Out of
 * contract starts on "No item covers it"; a tag with one item starts on it;
 * otherwise nothing is chosen. CIP is not offered when the allowance is 0,
 * Resource unit not when the baseline has none.
 * @returns {{ baseline, date, problem: string|null, choices: { tag, hint, action, items: { id, text }[], preset: string }[] }}
 */
export function decisionChoices(workspace, activity) {
  const { date, baseline } = baselineOf(workspace, activity);
  if (!baseline) return { baseline: null, date, problem: noBaselineText(date), choices: [] };
  const items = (kind) => baseline.items.filter((i) => i.kind === kind).map((i) => ({ id: i.id, text: i.text }));
  const choices = [];
  const adjective = allowanceAdjective(workspace);
  const hintOf = (tag) => (typeof R.tagHints[tag] === 'function' ? R.tagHints[tag](adjective) : R.tagHints[tag]);
  const add = (tag, list, preset) => choices.push({ tag, hint: hintOf(tag), action: R.actions[tag], items: list, preset: preset ?? (list.length === 1 ? list[0].id : '') });
  add('Out of contract', [{ id: CLAUSE_NONE, text: R.noItem }, ...items('exclusion')], CLAUSE_NONE);
  if (allowanceOf(workspace.settings).hours > 0) {
    const uses = items('allowanceUse');
    add('CIP', uses.length ? uses : [{ id: CLAUSE_ALLOWANCE, text: R.allowanceItem(adjective) }]);
  }
  if (baseline.resourceUnits.length > 0) add('Resource unit', baseline.resourceUnits.map((r) => ({ id: r.id, text: r.name })));
  if (items('inScope').length > 0) add('In scope', items('inScope'));
  return { baseline, date, problem: null, choices };
}

/** "yearly", "monthly", "quarterly" or "half-yearly": how often the CIP hours come round. */
function allowanceAdjective(workspace) {
  const per = allowanceOf(workspace.settings).per;
  return ALLOWANCE_PERIODS.find((p) => p.value === per)?.adjective ?? 'yearly';
}

/** The service categories for the decision, with an empty choice first when the activity has none. */
export function categoryOptions(current) {
  const list = SERVICE_CATEGORIES.map((c) => ({ value: c, label: c }));
  return current ? list : [{ value: '', label: R.chooseCategory }, ...list];
}

/**
 * What the reviewer still has to give before deciding: [{ name, words }]
 * for the decision, the contract item and (except for normal contract work)
 * the service category.
 */
export function decisionGaps({ tag, clause, serviceCategory }) {
  const gaps = [];
  if (!tag) return [{ name: 'tag', words: R.neededDecision }];
  if (!clause) gaps.push({ name: 'clause', words: R.neededItem });
  if (tag !== 'In scope' && !String(serviceCategory ?? '').trim()) gaps.push({ name: 'category', words: R.neededCategory });
  return gaps;
}

/** "Not decided yet. Still needed: the contract item." or null. */
export function notDecidedText(gaps) {
  if (gaps.length === 0) return null;
  const words = gaps.map((g) => g.words);
  const list = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  return `${R.notDecided} ${list}.`;
}

const refuse = (workspace, reason) => ({ ok: false, workspace, reason });

/**
 * Make the reviewer's decision: a changed service category (a field edit
 * with its history entry) and the decision, in one step. Both are saved, or
 * neither when either is refused.
 * @param {{ activityId, tag, clause, serviceCategory?, note?, today }} input
 */
export function runDecision(workspace, input, actor, now, options = {}) {
  const { activityId, tag, clause, note = '', today } = input ?? {};
  const activity = workspace.activities.find((a) => a.id === activityId);
  if (!activity) return refuse(workspace, 'That activity does not exist in this ledger.');
  const gaps = decisionGaps(input ?? {});
  if (gaps.length > 0) return refuse(workspace, notDecidedText(gaps));
  let next = workspace;
  const category = String(input.serviceCategory ?? '').trim();
  if (input.serviceCategory !== undefined && category !== (activity.serviceCategory ?? '').trim()) {
    const r = editField(next, { activityId, field: 'serviceCategory', value: category }, actor, now, options);
    if (!r.ok) return refuse(workspace, r.reason);
    next = r.workspace;
  }
  const change = { activityId, clause, today, note: String(note ?? '').trim() };
  const r = tag === 'In scope' ? markNotExtra(next, change, actor, now, options) : approve(next, { ...change, tag }, actor, now, options);
  if (!r.ok) return refuse(workspace, r.reason);
  return { ok: true, workspace: r.workspace };
}

/** Send back with a question. The question is needed. */
export function runSendBack(workspace, { activityId, question, today }, actor, now, options = {}) {
  if (!String(question ?? '').trim()) return refuse(workspace, R.questionNeeded);
  return sendBack(workspace, { activityId, question, today }, actor, now, options);
}

/** The contract years an activity's live hours fall in, with their date ranges. */
function yearsOf(workspace, activityId) {
  const { contractStart, termYears } = workspace.settings;
  const ranges = yearRanges(contractStart, termYears);
  const years = [...new Set(liveLinesOf(workspace, activityId).map((l) => yearOf(l.date, contractStart, termYears)).filter((y) => y !== null))].sort((x, y) => x - y);
  return years.map((y) => ranges[y - 1]);
}

const fakeIds = () => {
  let n = 0;
  return () => `00000000-0000-4000-8000-${(n += 1).toString(16).padStart(12, '0')}`;
};

/**
 * What a decision does to the totals, worked out by making the real decision
 * on a copy of the ledger and reading figuresWhere before and after, for each
 * contract year the activity's hours fall in. The ledger passed in is never changed.
 * @returns {{ ok: boolean, sentences: string[], reason?: string }}
 */
export function decisionEffect(workspace, input, actor, now) {
  if (!input?.tag) return { ok: true, sentences: [R.dashedUntil] };
  const activity = workspace.activities.find((a) => a.id === input.activityId);
  if (!activity) return { ok: false, sentences: [], reason: 'That activity does not exist in this ledger.' };
  // Without an item or category yet, work it out as if they were given, so the sentence shows at once.
  const choice = decisionChoices(workspace, activity).choices.find((c) => c.tag === input.tag);
  const clause = input.clause || choice?.items[0]?.id;
  const serviceCategory = String(input.serviceCategory ?? '').trim() || activity.serviceCategory || SERVICE_CATEGORIES[0];
  const r = runDecision(workspace, { ...input, clause, serviceCategory }, actor, now, { newId: fakeIds() });
  if (!r.ok) return { ok: false, sentences: [], reason: r.reason };
  if (input.tag === 'In scope') return { ok: true, sentences: [R.keptOnRecord] };
  // Where this activity's hours stand after the decision: CIP inside the
  // allowance on the contract side, anything above it beyond the line.
  const mine = figuresWhere(r.workspace, { activityIds: [input.activityId] });
  const split = { inside: mine.cipUsed, beyond: mine.absorbed + mine.passedToBilling };

  const { contractStart, termYears } = workspace.settings;
  const current = yearOf(String(input.today ?? ''), contractStart, termYears);
  const yearly = allowanceOf(workspace.settings).per === 'year';
  const periodsAfter = cipPeriods(r.workspace);
  const lineDates = workspace.effortLines.filter((l) => isLive(l) && l.activityId === input.activityId).map((l) => l.date);
  const sentences = [];
  for (const range of yearsOf(workspace, input.activityId)) {
    const before = figuresWhere(workspace, { from: range.start, to: range.end });
    const after = figuresWhere(r.workspace, { from: range.start, to: range.end });
    let sentence;
    if (input.tag === 'Out of contract') {
      sentence = `${R.absorbedGoes} ${hoursText(before.absorbed)} ${R.to} ${hoursText(after.absorbed)}.`;
    } else if (input.tag === 'CIP') {
      // One part for each allowance period the hours fall in: the whole year
      // for a yearly allowance, otherwise each month, quarter or half-year by name.
      const parts = periodsAfter
        .filter((p) => p.year === range.year && lineDates.some((d) => d >= p.start && d <= p.end))
        .map((p) => {
          const b = figuresWhere(workspace, { from: p.start, to: p.end });
          const a = figuresWhere(r.workspace, { from: p.start, to: p.end });
          const words = `${formatNumber(b.cipUsed)} ${R.to} ${formatNumber(a.cipUsed)} ${R.of2} ${formatNumber(p.available)}.`;
          return yearly ? `${R.cipGoes} ${words}` : `${R.inPeriod} ${p.name}, ${R.cipGoes} ${words}`;
        });
      sentence = parts.join(' ');
      // Hours above the allowance, in the year as a whole: with a carry-over a
      // later period can go above too, because less is carried into it.
      const over = after.cipOverAllowance - before.cipOverAllowance;
      if (over > 0) sentence += ` ${hoursText(over)} ${R.overAllowance} ${hoursText(before.absorbed)} ${R.to} ${hoursText(after.absorbed)}.`;
      if (!yearly) {
        sentences.push(sentence);
        continue; // each period already names when it is
      }
    } else {
      const flagged = after.passedToBilling - before.passedToBilling;
      sentence = `${hoursText(flagged)} ${flagged === 1 ? R.flaggedOne : R.flagged}`;
    }
    if (range.year !== current) sentence = `${R.inYear} ${range.year}, ${/^[A-Z][a-z]/.test(sentence) ? sentence[0].toLowerCase() + sentence.slice(1) : sentence}`;
    sentences.push(sentence);
  }
  return { ok: true, sentences, split };
}

/**
 * What the reviewer read: the activity's last change and its effort lines.
 * Before deciding, the page compares this with the ledger as it is now.
 */
export function readMark(workspace, activityId) {
  const a = workspace.activities.find((x) => x.id === activityId);
  if (!a) return null;
  const lines = workspace.effortLines
    .filter((l) => l.activityId === activityId)
    .map((l) => `${l.id}|${l.updatedAt}|${l.removed ? 1 : 0}`)
    .sort();
  return JSON.stringify([a.status, a.updatedAt, lines]);
}

/** Whether the activity is still exactly the one the reviewer read. */
export const sameAsRead = (workspace, activityId, mark) => mark !== null && readMark(workspace, activityId) === mark;

/** What reopening an activity takes out of the totals, from a reopen on a copy: "41 h leave Absorbed." */
export function reopenEffect(workspace, activityId, actor, now) {
  const r = reopen(workspace, { activityId }, actor, now, { newId: fakeIds() });
  if (!r.ok) return { ok: false, text: r.reason };
  const before = figuresWhere(workspace, { activityIds: [activityId] });
  const after = figuresWhere(r.workspace, { activityIds: [activityId] });
  const parts = [
    ['absorbed', R.reopenWords.absorbed],
    ['cipUsed', R.reopenWords.cipUsed],
    ['passedToBilling', R.reopenWords.billing],
    ['notExtra', R.reopenWords.notExtra],
  ]
    .map(([key, words]) => [before[key] - after[key], words])
    .filter(([d]) => d > 0)
    .map(([d, words]) => `${hoursText(d)} ${words}`);
  const leaving = parts.length ? `${R.reopenLeaves} ${parts.join(' and ')}. ${R.reopenWait}` : '';
  return { ok: true, text: [leaving, R.reopenKeeps].filter(Boolean).join(' ') };
}

// ---------------------------------------------------------------------------
// One activity (#/review/ACT-0033)

const IN_CATALOGUE_WORDS = { yes: R.inCatalogue.yes, no: R.inCatalogue.no, notSure: R.inCatalogue.notSure };

/**
 * Everything on the decision screen for one activity, or null when there is
 * no such activity.
 */
export function decideView(workspace, number, { viewer = null } = {}) {
  const a = workspace.activities.find((x) => x.number === number);
  if (!a) return null;
  const order = queueOrder(workspace);
  const index = order.indexOf(a.id);
  const numberOf = (id) => workspace.activities.find((x) => x.id === id)?.number;
  const lines = liveLinesOf(workspace, a.id).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.team.localeCompare(y.team)));
  const total = activityTotals(workspace, a.id).total;
  const s = a.suggestion;
  const marks = quoteMarks(a, s?.quote ?? '');
  const choices = decisionChoices(workspace, a);
  const clauseTextOf = (clause) => {
    if (clause === CLAUSE_NONE) return R.noItem;
    if (clause === CLAUSE_ALLOWANCE) return R.allowanceItem(allowanceAdjective(workspace));
    const item = choices.baseline?.items.find((i) => i.id === clause);
    if (item) return item.text;
    return choices.baseline?.resourceUnits.find((u) => u.id === clause)?.name ?? '';
  };
  const requester = a.trigger?.requester?.trim() || R.notRecorded;
  const how = a.trigger?.channel ? ` ${R.by} ${a.trigger.channel.toLowerCase()}` : '';
  const when = isDateNotGiven(a.trigger?.date) ? '' : ` ${R.on} ${longDate(a.trigger.date)}`;
  const refs = a.references ?? {};
  const details = [
    [SCREEN.activity.type, a.type],
    [SCREEN.activity.category, a.serviceCategory || 'Not given'],
    [SCREEN.activity.volume, volumeText(a), 'volume'],
    [SCREEN.activity.changeType, refs.changeType ?? ''],
    [SCREEN.activity.rfcs, (refs.rfcs ?? []).join(', ')],
    [SCREEN.activity.window, windowRange(refs.window)],
    [SCREEN.activity.tickets, (refs.tickets ?? []).join(', ')],
    [SCREEN.activity.sprint, refs.sprint ?? ''],
  ]
    .filter(([, value]) => value)
    .map(([label, value, key]) => ({ label, value, parts: key === 'volume' ? marks.volume : null }));

  return {
    id: a.id,
    number: displayNumber(a.number),
    title: a.title,
    heading: `${displayNumber(a.number)} ${a.title}`,
    status: a.status,
    waiting: a.status === 'submitted',
    nav:
      index === -1
        ? null
        : {
            position: `${index + 1} ${R.of} ${order.length}`,
            previous: index > 0 ? displayNumber(numberOf(order[index - 1])) : null,
            next: index < order.length - 1 ? displayNumber(numberOf(order[index + 1])) : null,
          },
    logged: [
      a.createdBy?.name ? `${R.loggedBy} ${a.createdBy.name}, ${a.createdBy.team}.` : '',
      isDateNotGiven(a.trigger?.date) ? R.requestDateNotGiven : `${R.requestedOn} ${longDate(a.trigger.date)}.`,
    ]
      .filter(Boolean)
      .join(' '),
    titleParts: marks.title,
    descriptionParts: marks.description,
    quotePlaced: marks.placed,
    whoAsked: `${requester}${how || when ? ',' : ''}${how}${when}`,
    evidence: (a.evidence ?? []).map((e, i) => ({ type: e.type, reference: e.reference ?? '', noteParts: e.note ? marks.evidence[i] : null })),
    effortHeading: `${R.effort}, ${hoursWords(total)}`,
    effort: lines.map((l) => ({ date: dayMonth(l.date), team: l.team, phase: l.phase, hoursText: hoursText(lineHours(l)) })),
    total,
    totalText: hoursText(total),
    leadThinks: [a.reasonCode ? `${a.reasonCode}.` : R.reasonNotGiven, IN_CATALOGUE_WORDS[a.inCatalogue] ?? ''].filter(Boolean).join(' '),
    details,
    ownEffort: includesReviewerOwnEffort(workspace, a.id) ? REVIEWER_OWN_EFFORT_LINE : null,
    suggestion: s
      ? {
          label: AI_SUGGESTION_LABEL,
          heading: `${R.aiSuggests} ${s.tag}`,
          tag: s.tag,
          clause: s.clause,
          clauseLine: s.clause === CLAUSE_NONE ? R.noItem : `${s.clause} ${clauseTextOf(s.clause)}`.trim(),
          reason: s.reason,
          missing: s.missingEvidence ?? [],
          quote: marks.placed ? null : s.quote,
          outOfDate: isSuggestionOutOfDate(workspace, a.id),
        }
      : null,
    choices,
    category: a.serviceCategory ?? '',
    lead: a.createdBy?.name ?? 'the lead',
    viewer,
  };
}

/** "ACT-0033 is approved as Out of contract." and so on, after a decision. */
export function decidedText(workspace, activityId) {
  const a = workspace.activities.find((x) => x.id === activityId);
  if (!a) return '';
  const n = displayNumber(a.number);
  if (a.status === 'approved') return `${n} ${R.decided.approved} ${a.decision.tag}.`;
  if (a.status === 'notExtra') return `${n} ${R.decided.notExtra}`;
  if (a.status === 'sentBack') return `${n} ${R.decided.sentBack}`;
  return '';
}

// ---------------------------------------------------------------------------
// The AI check (#/review/check)

/**
 * The prompts for the activities chosen: one per batch from
 * planActivityChecks, headed "Prompt 1 of 2: ACT-0007 to ACT-0016, contract
 * version 1" when there is more than one, and the activities left out with why.
 */
export function checkPrompts(workspace, activityIds) {
  if (activityIds.length === 0) return { prompts: [], leftOut: [] };
  const plan = planActivityChecks(workspace, activityIds);
  const numberOf = (id) => displayNumber(workspace.activities.find((a) => a.id === id).number);
  const prompts = plan.batches.map((batch, i) => {
    const built = buildActivityCheckPrompt(workspace, batch);
    const first = numberOf(batch.activityIds[0]);
    const last = numberOf(batch.activityIds[batch.activityIds.length - 1]);
    const range = first === last ? first : `${first} ${R.to} ${last}`;
    return {
      batch,
      prompt: built.prompt,
      warnings: built.warnings ?? [],
      heading: plan.batches.length > 1 ? `${R.check.prompt} ${i + 1} ${R.of} ${plan.batches.length}: ${range}, ${R.check.contractVersion} ${batch.version}` : null,
    };
  });
  return { prompts, leftOut: plan.warnings };
}

const sameSuggestion = (x, y) => Boolean(x && y) && SUGGESTION_FIELDS.every((k) => JSON.stringify(x[k] ?? null) === JSON.stringify(y[k] ?? null));

/**
 * Check a pasted answer for one prompt and save every good suggestion at once
 * with saveSuggestion, passing the time the prompt was built. A refused
 * result is never saved. No answer can change a status or a decision.
 * @param {{ batch, builtAt: string, actor, now: string, newId?: Function }} context
 * @returns {{ workspace, ready, refused, unchanged, general, questions, warnings, heading, repair }}
 */
export function checkAnswer(workspace, reply, { batch, builtAt, actor, now, newId }) {
  const parsed = parseActivityCheckReply(workspace, batch, reply);
  let next = workspace;
  const ready = [];
  const unchanged = [];
  const refusedReasons = new Map();
  const refuseFor = (id, message) => {
    if (!refusedReasons.has(id)) refusedReasons.set(id, []);
    refusedReasons.get(id).push(message);
  };
  const activityOf = (id) => workspace.activities.find((a) => a.id === id);
  const { baseline } = batch?.baselineId ? { baseline: workspace.baselines.find((b) => b.id === batch.baselineId) } : { baseline: null };
  const clauseLine = (clause) => {
    if (clause === CLAUSE_NONE) return R.noItem;
    if (clause === CLAUSE_ALLOWANCE) return R.allowanceItem(allowanceAdjective(workspace));
    const text = baseline?.items.find((i) => i.id === clause)?.text ?? baseline?.resourceUnits.find((u) => u.id === clause)?.name ?? '';
    return `${clause} ${text}`.trim();
  };

  for (const { activityId, suggestion } of parsed.accepted) {
    const a = activityOf(activityId);
    if (sameSuggestion(a.suggestion, suggestion) && a.suggestion.checkedAt >= builtAt) {
      unchanged.push({ number: displayNumber(a.number), title: a.title });
      continue;
    }
    const r = saveSuggestion(next, { activityId, suggestion, promptBuiltAt: builtAt }, actor, now, newId ? { newId } : {});
    if (r.ok) {
      next = r.workspace;
      ready.push({ id: activityId, number: displayNumber(a.number), title: a.title, tag: suggestion.tag, clauseLine: clauseLine(suggestion.clause) });
    } else refuseFor(activityId, r.reason);
  }
  const general = [];
  for (const p of parsed.problems) {
    if (p.activityId) refuseFor(p.activityId, p.message);
    else general.push(p.message);
  }
  const refusedIds = (batch?.activityIds ?? []).filter((id) => refusedReasons.has(id));
  const refused = refusedIds.map((id) => {
    const a = activityOf(id);
    return { id, number: displayNumber(a.number), title: a.title, reasons: refusedReasons.get(id) };
  });
  // Broken or cut-off JSON: every activity failed with no reason of its own.
  const unreadable = parsed.accepted.length === 0 && general.length > 0 && refused.every((r) => r.reasons.every((m) => m.startsWith('The answer has no result')));

  const repairIds = unreadable ? batch.activityIds : refusedIds;
  let repair = null;
  if (repairIds.length > 0 && batch?.baselineId) {
    const problems = [
      ...general.map((message) => ({ number: null, message })),
      ...refused.flatMap((r) => r.reasons.map((message) => ({ number: r.number, message }))),
    ];
    const built = buildActivityCheckPrompt(next, { ...batch, activityIds: repairIds }, { repair: problems });
    if (built.prompt) repair = { batch: { ...batch, activityIds: repairIds }, prompt: built.prompt, builtAt: now };
  }

  const C = R.check;
  let heading;
  if (unreadable) heading = C.unreadable;
  else if (ready.length === 0 && refused.length === 0 && unchanged.length > 0) heading = C.sameAgain;
  else {
    heading = `${formatNumber(ready.length)} ${ready.length === 1 ? C.suggestion : C.suggestions} ${C.ready}`;
    if (refused.length > 0) heading += `, ${formatNumber(refused.length)} ${C.refused}`;
  }
  const unchangedText =
    unchanged.length > 0 && !(ready.length === 0 && refused.length === 0)
      ? `${unchanged.map((u) => u.number).join(', ')} ${C.alreadySaved}`
      : null;
  return {
    workspace: next,
    ready,
    refused: unreadable ? [] : refused,
    unchanged,
    unchangedText,
    general,
    questions: parsed.questions,
    warnings: parsed.warnings,
    heading,
    unreadable,
    repair,
  };
}
