// The Review screens (5d): the queue, one activity with the reviewer's
// decision, the AI check, and the review buttons on an activity's reading page.
//
// Nothing is chosen for the reviewer. "Use this suggestion" fills in the
// choice and never decides. A decision is saved only by the main button,
// through runDecision() in review.js. What the reviewer typed but did not
// save is kept in this page's memory while it is open, also when moving to
// another activity and back; leaving the ledger or closing the tab warns first.

import { SCREEN, AI_SUGGESTION_LABEL } from './content.js';
import { byId, el, show, setText, announce, fromTemplate, part, fillSelect } from './uiDom.js';
import {
  queueView,
  queueOrder,
  decideView,
  decisionEffect,
  decisionGaps,
  notDecidedText,
  runDecision,
  runSendBack,
  readMark,
  sameAsRead,
  decidedText,
  checkPrompts,
  checkAnswer,
  categoryOptions,
  reopenEffect,
  notReviewerText,
} from './review.js';
import { reopen, permissionProblem } from './history.js';
import { madeUpAnswer } from './demoAnswer.js';
import { actorOf } from './forms.js';
import { displayNumber } from './model.js';
import { activityHash } from './view.js';
import { formatNumber } from './reports.js';

const R = SCREEN.review;
const C = R.check;
const SVG = 'http://www.w3.org/2000/svg';
const TAG_KEYS = { 'Out of contract': 'out', CIP: 'cip', 'Resource unit': 'ru', 'In scope': 'in' };
const TAG_KIND = { 'Out of contract': 'absorbed', CIP: 'cip', 'Resource unit': 'billing', 'In scope': 'normal' };

let host = null;
/** What the reviewer typed for each activity and has not saved: activityId → { tag, clause, category, note, question, sendOpen }. */
const drafts = new Map();
/** The activity on the decision screen, and what the reviewer read. */
let current = null;
/** A message for the next Review screen: { text, number }. */
let pendingFlash = null;
/** Open the AI check with only this activity ticked. */
let checkFor = null;
/** The AI check while its page is open. */
let check = null;

const ws = () => host.workspace();
const actor = () => actorOf(host.person());
const hashOf = (number) => `#/review/${number}`;
const draftOf = (id) => {
  if (!drafts.has(id)) drafts.set(id, { tag: '', clause: '', category: undefined, note: '', question: '', sendOpen: false });
  return drafts.get(id);
};

/** Whether something typed on a Review screen is not saved. */
export function hasUnsaved() {
  return [...drafts.values()].some((d) => d.tag || d.category !== undefined || d.note.trim() || d.question.trim());
}

/** Forget everything typed: a different ledger or the demo was left. */
export function resetReview() {
  drafts.clear();
  current = null;
  pendingFlash = null;
  checkFor = null;
  check = null;
}

/** A dashed bar with an arrow end (waiting), or a filled one in the tag's colour. */
function arrowBar(width, height, kind) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `arrow-bar arrow-${kind}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG, 'path');
  const mid = height / 2;
  path.setAttribute('d', `M0 1 H${width - 12} L${width - 1} ${mid} L${width - 12} ${height - 1} H0 Z`);
  svg.append(path);
  return svg;
}

function showFlash(boxId, textId, linkId) {
  const flash = pendingFlash;
  pendingFlash = null;
  show(byId(boxId), Boolean(flash));
  if (!flash) return;
  setText(byId(textId), flash.text);
  setText(byId(linkId), R.openIt);
  byId(linkId).setAttribute('href', activityHash(Number(flash.number.slice(4))));
  show(byId(linkId), Boolean(flash.number));
}

// ---------------------------------------------------------------------------
// Set up once

/**
 * @param {object} h what the page shell provides: workspace(), person(), demo(),
 *   now(), today(), timeZone(), keep(workspace) → saveState, latest() → the
 *   ledger as saved now (another tab may have changed it), go(hash, flash),
 *   openPerson(opener)
 */
export function setUpReview(h) {
  host = h;

  byId('denied-switch').addEventListener('click', (event) => host.openPerson(event.currentTarget));

  // The decision
  for (const [tag, tagKey] of Object.entries(TAG_KEYS)) {
    byId(`decide-tag-${tagKey}`).addEventListener('change', (event) => {
      if (!current || !event.target.checked) return;
      const d = draftOf(current.activityId);
      d.tag = tag;
      const choice = current.view.choices.choices.find((c) => c.tag === tag);
      d.clause = choice?.preset ?? '';
      refreshDecision();
    });
  }
  byId('decide-item').addEventListener('change', (event) => {
    if (!current) return;
    draftOf(current.activityId).clause = event.target.value;
    refreshDecision();
  });
  byId('decide-category').addEventListener('change', (event) => {
    if (!current) return;
    const d = draftOf(current.activityId);
    d.category = event.target.value === (current.view.category ?? '') ? undefined : event.target.value;
    refreshDecision();
  });
  byId('decide-note').addEventListener('input', (event) => {
    if (current) draftOf(current.activityId).note = event.target.value;
  });
  byId('decide-question').addEventListener('input', (event) => {
    if (current) draftOf(current.activityId).question = event.target.value;
  });
  byId('decide-use').addEventListener('click', useSuggestion);
  byId('decide-main').addEventListener('click', decideNow);
  byId('decide-send-toggle').addEventListener('click', () => {
    if (!current) return;
    const d = draftOf(current.activityId);
    d.sendOpen = !d.sendOpen;
    refreshSendBack();
    if (d.sendOpen) byId('decide-question').focus();
  });
  byId('decide-send-it').addEventListener('click', sendBackNow);

  // The AI check
  byId('ai-clear-all').addEventListener('click', () => {
    check.chosen = new Set();
    afterChoosing();
  });
  byId('ai-choose-all').addEventListener('click', () => {
    check.chosen = new Set(submittedIds());
    afterChoosing();
  });

  // The reading page
  byId('activity-reopen').addEventListener('click', toggleReopen);
  byId('activity-reopen-cancel').addEventListener('click', () => {
    show(byId('activity-reopen-box'), false);
    byId('activity-reopen').setAttribute('aria-expanded', 'false');
    byId('activity-reopen').focus();
  });
  byId('activity-reopen-confirm').addEventListener('click', reopenNow);

  // Closing the tab or reloading with a decision or question not saved: warn first.
  window.addEventListener('beforeunload', (event) => {
    if (!hasUnsaved()) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

// ---------------------------------------------------------------------------
// Only the reviewer

/** "Only the reviewer can approve work. You are viewing as Nadia." with Switch person and All activities. */
export function renderDenied() {
  setText(byId('denied-text'), notReviewerText(host.person()));
  setText(byId('denied-switch'), R.switchPerson);
  setText(byId('denied-all'), R.allActivities);
  return R.heading;
}

// ---------------------------------------------------------------------------
// The queue

export function renderQueue() {
  const v = queueView(ws(), { viewer: host.person()?.name, timeZone: host.timeZone() ?? 'UTC' });
  setText(byId('review-headline-lead'), v.headline.lead);
  setText(byId('review-headline-rest'), v.headline.rest);
  show(byId('review-buttons'), !v.empty);
  show(byId('review-table-wrap'), !v.empty);
  show(byId('review-empty'), v.empty);
  setText(byId('review-to-activities'), R.toActivities);
  showFlash('review-flash', 'review-flash-text', 'review-flash-open');
  if (!v.empty) byId('review-start').setAttribute('href', hashOf(v.rows[0].number));

  const L = R.columns;
  byId('review-rows').replaceChildren(
    ...v.rows.map((r) =>
      el('tr', {}, [
        el('td', { className: 'cell-number', text: r.number, attrs: { 'data-label': L.number } }),
        el('th', { className: 'cell-title', attrs: { scope: 'row' } }, [
          el('a', { text: r.title, attrs: { href: hashOf(r.number) } }),
          r.note ? el('span', { className: 'review-note', text: r.note }) : null,
        ]),
        el('td', { className: 'cell-teams', text: r.teams, attrs: { 'data-label': L.teams } }),
        el('td', { className: 'cell-requested', text: r.requested, attrs: { 'data-label': L.requested } }),
        el('td', { className: 'cell-line', attrs: { 'aria-hidden': 'true' } }),
        el('td', { className: 'cell-hours', attrs: { 'data-label': L.hours } }, [
          el('span', { className: 'review-bar' }, [arrowBar(r.barPx, 28, 'waiting'), el('strong', { text: r.hoursText })]),
        ]),
        el('td', { className: 'cell-ai', text: r.aiCheck, attrs: { 'data-label': L.aiCheck } }),
      ]),
    ),
  );

  setText(byId('review-lead-heading'), R.leadHeading);
  setText(byId('review-lead-sentence'), v.lead.sentence ?? '');
  show(byId('review-lead-sentence'), Boolean(v.lead.sentence));
  setText(byId('review-lead-none'), v.lead.none ?? '');
  show(byId('review-lead-none'), Boolean(v.lead.none));
  byId('review-lead-list').replaceChildren(
    ...v.lead.items.map((item) =>
      el('li', {}, [
        el('p', {}, [el('a', { text: `${item.number} ${item.title}`, attrs: { href: activityHash(Number(item.number.slice(4))) } }), el('strong', { className: 'lead-hours', text: item.hoursText })]),
        el('p', { className: 'lead-question', text: item.question }),
        el('p', { className: 'quiet', text: item.waitingFor }),
      ]),
    ),
  );
  return R.heading;
}

// ---------------------------------------------------------------------------
// One activity

/** Text with the quoted words marked: built from text nodes and <mark>, so the record reads letter for letter as stored. */
function withMarks(parts) {
  return parts.map((p) => (p.marked ? el('mark', { text: p.text }) : document.createTextNode(p.text)));
}

const anyMarked = (parts) => (parts ?? []).some((p) => p.marked);

function recordSection(heading, children) {
  return el('section', { className: 'decide-section' }, [el('h3', { text: heading }), ...children]);
}

/**
 * Draw the decision screen for one activity. Returns the heading text.
 * @param {number} number
 */
export function renderDecide(number) {
  const workspace = ws();
  const v = decideView(workspace, number, { viewer: host.person()?.name });
  showFlash('decide-flash', 'decide-flash-text', 'decide-flash-open');
  show(byId('decide-problem'), false);
  if (!v) {
    current = null;
    const label = displayNumber(number);
    setText(byId('decide-heading'), label);
    setText(byId('decide-logged'), SCREEN.activity.notFound);
    byId('decide-record').replaceChildren();
    for (const id of ['decide-nav', 'decide-aside', 'decide-edit', 'decide-not-waiting']) show(byId(id), false);
    return label;
  }
  current = { activityId: v.id, mark: readMark(workspace, v.id), view: v, number };

  // Top: Review, Previous, 3 of 5, Next
  show(byId('decide-nav'), Boolean(v.nav));
  if (v.nav) {
    setText(byId('decide-position'), v.nav.position);
    show(byId('decide-previous'), Boolean(v.nav.previous));
    show(byId('decide-next'), Boolean(v.nav.next));
    if (v.nav.previous) byId('decide-previous').setAttribute('href', hashOf(v.nav.previous));
    if (v.nav.next) byId('decide-next').setAttribute('href', hashOf(v.nav.next));
  }
  byId('decide-heading').replaceChildren(document.createTextNode(`${v.number} `), ...withMarks(v.titleParts));
  setText(byId('decide-logged'), v.logged);
  setText(byId('decide-not-waiting'), v.waiting ? '' : `${v.number} ${R.notWaiting}`);
  show(byId('decide-not-waiting'), !v.waiting);
  show(byId('decide-aside'), v.waiting);
  show(byId('decide-edit'), v.waiting);
  byId('decide-edit').setAttribute('href', `${hashOf(v.number)}/edit`);
  setText(byId('decide-edit'), R.editActivity);

  // Left: the record
  const highlightNote = () => el('p', { className: 'decide-quiet', text: R.highlighted });
  let noted = anyMarked(v.titleParts);
  const noteOnce = (marked) => {
    if (!marked || noted) return null;
    noted = true;
    return highlightNote();
  };
  const evidenceMarked = v.evidence.some((e) => anyMarked(e.noteParts));
  const sections = [
    recordSection(R.whatWasDone, [el('p', { className: 'decide-text' }, withMarks(v.descriptionParts)), noteOnce(anyMarked(v.descriptionParts))]),
    recordSection(R.whoAsked, [el('p', { text: v.whoAsked })]),
    recordSection(R.evidence, [
      v.evidence.length
        ? el(
            'ul',
            { className: 'plain-list' },
            v.evidence.map((e) =>
              el('li', {}, [
                el('strong', { text: `${e.type}:` }),
                document.createTextNode(` ${e.reference}`),
                e.noteParts ? el('span', { className: 'decide-evidence-note' }, [document.createTextNode(' ('), ...withMarks(e.noteParts), document.createTextNode(')')]) : null,
              ]),
            ),
          )
        : el('p', { text: R.noEvidence }),
      noteOnce(evidenceMarked),
    ]),
    recordSection(v.effortHeading, [
      el(
        'div',
        { className: 'decide-effort' },
        v.effort.map((l) =>
          el('div', { className: 'decide-effort-row' }, [
            el('span', { text: l.date }),
            el('span', { text: l.team }),
            el('span', { text: l.phase }),
            el('strong', { text: l.hoursText }),
          ]),
        ),
      ),
      v.ownEffort ? el('p', { className: 'decide-quiet', text: v.ownEffort }) : null,
    ]),
    recordSection(R.leadThinks, [el('p', { text: v.leadThinks })]),
    recordSection(R.otherDetails, [
      el(
        'dl',
        { className: 'facts' },
        v.details.flatMap((d) => [el('dt', { text: d.label }), el('dd', {}, d.parts ? withMarks(d.parts) : [document.createTextNode(d.value)])]),
      ),
      noteOnce(v.details.some((d) => anyMarked(d.parts))),
    ]),
  ];
  byId('decide-record').replaceChildren(...sections);

  if (v.waiting) renderAside(v);
  return v.heading;
}

function runCheckLink(activityId) {
  const link = el('a', { text: R.runCheckForThis, attrs: { href: '#/review/check' } });
  link.addEventListener('click', () => {
    checkFor = activityId;
  });
  return link;
}

function renderAside(v) {
  const s = v.suggestion;
  const noBaseline = Boolean(v.choices.problem);
  setText(byId('decide-suggestion-label'), AI_SUGGESTION_LABEL);
  const body = [];
  if (!s) {
    body.push(el('p', {}, [document.createTextNode(`${R.noSuggestion} `), noBaseline ? null : runCheckLink(v.id)]));
  } else {
    body.push(el('h3', { text: s.heading }));
    body.push(el('p', { text: s.clauseLine }));
    if (s.reason) body.push(el('p', { text: s.reason }));
    if (s.missing.length) body.push(el('p', {}, [el('strong', { text: R.missing }), document.createTextNode(` ${s.missing.join('; ')}`)]));
    if (s.quote) body.push(el('p', {}, [el('strong', { text: R.quoted }), document.createTextNode(` “${s.quote}”`)]));
    if (s.outOfDate) body.push(el('p', { className: 'suggestion-old' }, [document.createTextNode(`${SCREEN.activity.outOfDate} `), noBaseline ? null : runCheckLink(v.id)]));
  }
  byId('decide-suggestion-body').replaceChildren(...body);
  setText(byId('decide-use'), R.useSuggestion);
  show(byId('decide-use'), Boolean(s && !s.outOfDate && !noBaseline));

  setText(byId('decide-no-baseline-text'), v.choices.problem ?? '');
  setText(byId('decide-no-baseline-link'), SCREEN.contract.seeList);
  show(byId('decide-no-baseline'), noBaseline);
  show(byId('decide-form'), !noBaseline);
  show(byId('decide-main'), !noBaseline);

  const d = draftOf(v.id);
  for (const [tag, tagKey] of Object.entries(TAG_KEYS)) {
    const choice = v.choices.choices.find((c) => c.tag === tag);
    const offered = Boolean(choice);
    show(byId(`decide-choice-${tagKey}`), offered);
    // The hint follows the contract: "Uses the yearly allowance", "Uses the monthly allowance" …
    const hint = byId(`decide-choice-${tagKey}`).querySelector('.choice-hint');
    if (choice && hint) setText(hint, choice.hint);
    byId(`decide-tag-${tagKey}`).checked = offered && d.tag === tag;
  }
  fillSelect(byId('decide-category'), categoryOptions(v.category), d.category ?? v.category);
  byId('decide-note').value = d.note;
  byId('decide-question').value = d.question;
  setText(byId('decide-question-label'), `${R.questionFor} ${v.lead}`);
  setText(byId('decide-who-sees'), `${v.lead} ${R.whoSees}`);
  show(byId('decide-question-problem'), false);
  refreshDecision();
  refreshSendBack();
}

function refreshSendBack() {
  const d = draftOf(current.activityId);
  show(byId('decide-send'), d.sendOpen);
  byId('decide-send-toggle').setAttribute('aria-expanded', String(d.sendOpen));
}

/** The parts that follow the choice: the item, the star on the category, the totals and the main button. */
function refreshDecision() {
  if (!current) return;
  const v = current.view;
  const d = draftOf(v.id);
  const choice = v.choices.choices.find((c) => c.tag === d.tag);
  byId('decide-choices').querySelectorAll('.choice').forEach((label) => label.classList.toggle('is-chosen', label.querySelector('input').checked));
  show(byId('decide-nothing-chosen'), !d.tag);
  show(byId('decide-item-field'), Boolean(choice));
  if (choice) {
    const words = (item) => (/^[A-Z]+\d+$/.test(item.id) ? `${item.id} ${item.text}` : item.text);
    const options = [...(choice.preset || choice.items.length === 1 ? [] : [{ value: '', label: R.chooseItem }]), ...choice.items.map((i) => ({ value: i.id, label: words(i) }))];
    if (!choice.items.some((i) => i.id === d.clause)) d.clause = choice.preset;
    fillSelect(byId('decide-item'), options, d.clause);
  }
  byId('decide-category-field').querySelector('.star').hidden = d.tag === 'In scope';

  // What this does to your totals: from the real decision on a copy of the ledger.
  const contractCell = byId('decide-effect-contract');
  const beyondCell = byId('decide-effect-beyond');
  const hoursNode = (text = v.totalText) => el('strong', { className: 'effect-hours', text });
  const effect = decisionEffect(ws(), { activityId: v.id, tag: d.tag, clause: d.clause, serviceCategory: d.category ?? v.category, today: host.today() }, actor(), host.now());
  if (d.tag === 'In scope') {
    const bar = el('span', { className: 'effect-normal' });
    contractCell.replaceChildren(hoursNode(), bar);
    beyondCell.replaceChildren();
  } else if (d.tag === 'CIP' && effect.ok && effect.split) {
    // CIP inside the allowance stands on the contract side; a part above it goes beyond the line.
    const { inside, beyond } = effect.split;
    contractCell.replaceChildren(...(inside > 0 ? [hoursNode(`${formatNumber(inside)} h`), el('span', { className: 'effect-cip' })] : []));
    beyondCell.replaceChildren(...(beyond > 0 ? [arrowBar(112, 30, 'absorbed'), hoursNode(`${formatNumber(beyond)} h`)] : []));
  } else {
    contractCell.replaceChildren();
    beyondCell.replaceChildren(arrowBar(112, 30, d.tag ? TAG_KIND[d.tag] : 'waiting'), hoursNode());
  }
  setText(byId('decide-effect'), effect.ok ? effect.sentences.join(' ') : '');
  setText(byId('decide-main'), d.tag ? R.actions[d.tag] : R.actions['Out of contract']);
}

function problem(text) {
  setText(byId('decide-problem'), text ?? '');
  show(byId('decide-problem'), Boolean(text));
}

function useSuggestion() {
  if (!current) return;
  const v = current.view;
  const s = v.suggestion;
  if (!s || s.outOfDate) return;
  const d = draftOf(v.id);
  if (s.tag === 'Unclear') {
    // Unclear is never a decision: open "Send back with a question" with what is missing.
    d.sendOpen = true;
    if (!d.question.trim()) d.question = s.missing.join('\n');
    byId('decide-question').value = d.question;
    refreshSendBack();
    byId('decide-question').focus();
    return;
  }
  const choice = v.choices.choices.find((c) => c.tag === s.tag);
  if (!choice) {
    problem(`${R.aiSuggests} ${s.tag}. ${R.notDecided} ${R.neededDecision}.`);
    return;
  }
  d.tag = s.tag;
  d.clause = choice.items.some((i) => i.id === s.clause) ? s.clause : choice.preset;
  byId(`decide-tag-${TAG_KEYS[s.tag]}`).checked = true;
  refreshDecision();
  byId(`decide-tag-${TAG_KEYS[s.tag]}`).focus();
}

/** The ledger as it is now, and whether the activity is still the one the reviewer read. */
function stillAsRead() {
  const latest = host.latest();
  if (sameAsRead(latest, current.activityId, current.mark)) return latest;
  // Another tab changed it: nothing is decided. Show the new version; what was typed stays.
  const number = current.number;
  renderDecide(number);
  problem(R.changedUnderneath);
  byId('decide-problem').focus();
  return null;
}

function afterDecision(before, next, activityId) {
  drafts.delete(activityId);
  const text = decidedText(next, activityId);
  const number = displayNumber(next.activities.find((a) => a.id === activityId).number);
  // The next waiting activity in the order the reviewer was working through.
  const order = queueOrder(before);
  const stillWaiting = new Set(queueOrder(next));
  const after = order.slice(order.indexOf(activityId) + 1).find((id) => stillWaiting.has(id)) ?? queueOrder(next)[0];
  pendingFlash = { text, number };
  current = null;
  const target = after ? hashOf(displayNumber(next.activities.find((a) => a.id === after).number)) : '#/review';
  host.go(target);
}

/**
 * The second click of a double-click never decides: by then the next activity
 * is on the screen, and a choice made there earlier would be approved unread.
 */
const secondClick = (event) => event?.detail > 1;

function decideNow(event) {
  if (!current || secondClick(event)) return;
  const v = current.view;
  const d = draftOf(v.id);
  const input = { tag: d.tag, clause: d.clause, serviceCategory: d.category ?? v.category };
  const gaps = decisionGaps(input);
  if (gaps.length > 0) {
    problem(notDecidedText(gaps));
    const first = gaps[0].name;
    if (first === 'tag') byId('decide-choices').querySelector('.choice:not([hidden]) input')?.focus();
    else byId(first === 'clause' ? 'decide-item' : 'decide-category').focus();
    return;
  }
  const latest = stillAsRead();
  if (!latest) return;
  const r = runDecision(latest, { activityId: v.id, ...input, note: d.note, today: host.today() }, actor(), host.now());
  if (!r.ok) {
    problem(r.reason);
    return;
  }
  host.keep(r.workspace);
  afterDecision(latest, r.workspace, v.id);
}

function sendBackNow(event) {
  if (!current || secondClick(event)) return;
  const v = current.view;
  const d = draftOf(v.id);
  if (!d.question.trim()) {
    setText(byId('decide-question-problem'), R.questionNeeded);
    show(byId('decide-question-problem'), true);
    byId('decide-question').focus();
    return;
  }
  const latest = stillAsRead();
  if (!latest) return;
  const r = runSendBack(latest, { activityId: v.id, question: d.question, today: host.today() }, actor(), host.now());
  if (!r.ok) {
    setText(byId('decide-question-problem'), r.reason);
    show(byId('decide-question-problem'), true);
    return;
  }
  host.keep(r.workspace);
  afterDecision(latest, r.workspace, v.id);
}

// ---------------------------------------------------------------------------
// The AI check

const submittedIds = () => ws().activities.filter((a) => a.status === 'submitted').sort((x, y) => x.number - y.number).map((a) => a.id);

/** Build the prompts for the activities ticked, and remember when. */
function buildPrompts() {
  const ids = submittedIds().filter((id) => check.chosen.has(id));
  const plan = checkPrompts(ws(), ids);
  const builtAt = host.now();
  check.leftOut = plan.leftOut;
  check.prompts = plan.prompts.map((p) => ({ ...p, builtAt, active: { batch: p.batch, builtAt }, answer: '', lastChecked: null, result: null, copied: false }));
}

function afterChoosing() {
  const copied = check.prompts.some((p) => p.copied);
  buildPrompts();
  renderChoices();
  renderPrompts();
  show(byId('ai-new-prompt'), copied && check.prompts.length > 0);
  setText(byId('ai-new-prompt'), C.newPrompt);
}

/**
 * Draw the AI check. fresh: the page was just opened, so start again (with
 * only one activity ticked when it was opened from that activity).
 */
export function renderCheck({ fresh }) {
  if (fresh || !check) {
    const all = submittedIds();
    check = { chosen: new Set(checkFor && all.includes(checkFor) ? [checkFor] : all), prompts: [], leftOut: [] };
    checkFor = null;
    buildPrompts();
    show(byId('ai-new-prompt'), false);
  }
  const none = submittedIds().length === 0;
  setText(byId('ai-none'), none ? C.noneToCheck : '');
  show(byId('ai-none'), none);
  show(byId('ai-step-choose'), !none);
  setText(byId('ai-clear-all'), C.clearAll);
  setText(byId('ai-step-choose').querySelector('.step-number'), C.stepNumbers[0]);
  setText(byId('ai-choose-all'), C.chooseAll);
  renderChoices();
  renderPrompts();
  return C.heading;
}

function renderChoices() {
  const activities = submittedIds().map((id) => ws().activities.find((a) => a.id === id));
  byId('ai-choices').replaceChildren(
    ...activities.map((a) => {
      const row = fromTemplate('ai-choice-template');
      const box = part(row, 'ai-choice');
      const words = `${displayNumber(a.number)} ${a.title}`;
      box.checked = check.chosen.has(a.id);
      box.setAttribute('aria-label', words);
      setText(part(row, 'ai-choice-text'), words);
      box.addEventListener('change', () => {
        if (box.checked) check.chosen.add(a.id);
        else check.chosen.delete(a.id);
        afterChoosing();
        byId('ai-choices').querySelectorAll('input')[activities.indexOf(a)]?.focus();
      });
      part(row, 'ai-choice-text').addEventListener('click', () => box.click());
      return row;
    }),
  );
  const left = byId('ai-left-out');
  show(left, check.leftOut.length > 0);
  left.replaceChildren(...(check.leftOut.length ? [el('p', { className: 'quiet', text: C.leftOut }), el('ul', { className: 'plain-list quiet' }, check.leftOut.map((w) => el('li', { text: w })))] : []));
  const first = queueOrder(ws())[0];
  byId('ai-start-reviewing').setAttribute('href', first ? hashOf(displayNumber(ws().activities.find((a) => a.id === first).number)) : '#/review');
  setText(byId('ai-start-reviewing'), C.finished);
}

async function copyText(text, box, status) {
  try {
    await navigator.clipboard.writeText(text);
    setText(status, C.copied);
  } catch {
    // Copying is blocked: select the text so the person can copy it themselves.
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    box.focus();
    setText(status, C.copyBlocked);
  }
  show(status, true);
  announce(status.textContent);
}

function renderPrompts() {
  if (check.chosen.size === 0 && submittedIds().length > 0) {
    byId('ai-prompts').replaceChildren(el('p', { className: 'decide-problem-box', text: C.noneChosen }));
    return;
  }
  byId('ai-prompts').replaceChildren(...check.prompts.map(promptNode));
}

function promptNode(p) {
  const node = fromTemplate('ai-prompt-template');
  node.querySelectorAll('.step-number').forEach((n, i) => setText(n, C.stepNumbers[i + 1]));
  const heading = part(node, 'prompt-heading');
  setText(heading, p.heading ?? '');
  show(heading, Boolean(p.heading));
  const box = part(node, 'prompt-text');
  setText(box, p.prompt);
  const copied = part(node, 'prompt-copied');
  part(node, 'prompt-copy').addEventListener('click', () => {
    p.copied = true;
    copyText(p.prompt, box, copied);
  });
  const answer = part(node, 'answer');
  answer.value = p.answer;
  answer.addEventListener('input', () => {
    p.answer = answer.value;
  });
  const madeUp = part(node, 'answer-made-up');
  show(madeUp, host.demo());
  show(part(node, 'answer-made-up-note'), host.demo());
  madeUp.addEventListener('click', () => {
    p.answer = madeUpAnswer(ws(), p.active.batch);
    answer.value = p.answer;
    answer.focus();
  });
  part(node, 'answer-check').addEventListener('click', () => checkNow(p, node));
  if (p.result) renderResult(p, node, false);
  return node;
}

function checkNow(p, node) {
  const problemNode = part(node, 'answer-problem');
  show(problemNode, false);
  const text = p.answer.trim();
  if (!text) {
    setText(problemNode, C.emptyAnswer);
    show(problemNode, true);
    part(node, 'answer').focus();
    return;
  }
  if (text === p.lastChecked) {
    // The same answer again: nothing changes, and the page says so.
    p.result = { ...p.result, again: true };
    renderResult(p, node, true);
    return;
  }
  const result = checkAnswer(ws(), text, { batch: p.active.batch, builtAt: p.active.builtAt, actor: actor(), now: host.now() });
  if (result.workspace !== ws()) host.keep(result.workspace);
  p.lastChecked = text;
  p.result = result;
  if (result.repair) p.active = { batch: result.repair.batch, builtAt: result.repair.builtAt };
  renderResult(p, node, true);
}

function renderResult(p, node, focus) {
  const res = p.result;
  const box = part(node, 'results');
  show(box, true);
  setText(part(node, 'results-heading'), res.again ? C.sameAgain : res.heading);
  const parts = [];
  if (res.ready.length) {
    parts.push(
      el(
        'div',
        { className: 'ai-ready' },
        res.ready.map((r) => el('div', { className: 'ai-ready-row' }, [el('a', { text: r.number, attrs: { href: hashOf(r.number) } }), el('strong', { text: r.tag }), el('span', { text: r.clauseLine })])),
      ),
    );
  }
  if (res.unchangedText) parts.push(el('p', { className: 'quiet', text: res.unchangedText }));
  for (const message of res.general) parts.push(el('p', { className: 'ai-general', text: message }));
  for (const r of res.refused) {
    parts.push(
      el(
        'div',
        { className: 'ai-refused' },
        // One reason reads as one sentence, as in the drawing; several are listed.
        r.reasons.length === 1
          ? [el('p', {}, [el('strong', { className: 'ai-refused-lead', text: `${C.refusedLead} ${r.number} ${r.title}.` }), ` ${r.reasons[0]} ${C.notShown}`])]
          : [
              el('p', { className: 'ai-refused-lead', text: `${C.refusedLead} ${r.number} ${r.title}.` }),
              el('ul', { className: 'plain-list' }, r.reasons.map((m) => el('li', { text: m }))),
              el('p', { text: C.notShown }),
            ],
      ),
    );
  }
  if (res.repair) {
    const repairBox = el('pre', { className: 'prompt-box', text: res.repair.prompt, attrs: { tabindex: '0', role: 'region', 'aria-label': C.repair } });
    const status = el('p', { className: 'small-text', attrs: { role: 'status' } });
    status.hidden = true;
    const button = el('button', { className: 'button button-outline', text: C.repair, attrs: { type: 'button' } });
    button.addEventListener('click', () => copyText(res.repair.prompt, repairBox, status));
    parts.push(el('div', { className: 'ai-repair' }, [el('p', {}, [button]), status, el('p', { className: 'quiet', text: C.repairNext }), repairBox]));
  }
  if (res.questions.length) parts.push(el('h4', { text: C.questions }), el('ul', { className: 'plain-list' }, res.questions.map((q) => el('li', { text: q }))));
  if (res.warnings.length) parts.push(el('h4', { text: C.warnings }), el('ul', { className: 'plain-list quiet' }, res.warnings.map((w) => el('li', { text: w }))));
  part(node, 'results-body').replaceChildren(...parts);
  if (focus) {
    part(node, 'results-heading').focus();
    announce(part(node, 'results-heading').textContent);
  }
}

// ---------------------------------------------------------------------------
// The reading page: "Review this activity" and "Reopen for review"

let reading = null;

/** Show the review buttons on an activity's reading page, for a reviewer. */
export function renderReadingActions(activity) {
  reading = activity ? { id: activity.id, number: activity.number } : null;
  const a = actor();
  const box = byId('activity-review-actions');
  show(byId('activity-reopen-box'), false);
  byId('activity-reopen').setAttribute('aria-expanded', 'false');
  if (!activity) {
    show(box, false);
    return;
  }
  const canDecide = activity.status === 'submitted' && permissionProblem(ws(), 'approve', { activity }, a) === null;
  const canReopen = permissionProblem(ws(), 'reopen', { activity }, a) === null;
  show(box, canDecide || canReopen);
  show(byId('activity-review'), canDecide);
  show(byId('activity-reopen'), canReopen);
  setText(byId('activity-review'), R.reviewThis);
  byId('activity-review').setAttribute('href', hashOf(displayNumber(activity.number)));
  setText(byId('activity-reopen'), R.reopen);
}

function toggleReopen() {
  if (!reading) return;
  const open = byId('activity-reopen-box').hidden;
  show(byId('activity-reopen-box'), open);
  byId('activity-reopen').setAttribute('aria-expanded', String(open));
  if (!open) return;
  const effect = reopenEffect(ws(), reading.id, actor(), host.now());
  setText(byId('activity-reopen-effect'), effect.text);
  byId('activity-reopen-note').value = '';
  show(byId('activity-reopen-problem'), false);
  setText(byId('activity-reopen-confirm'), R.reopenConfirm);
  setText(byId('activity-reopen-cancel'), R.reopenCancel);
  byId('activity-reopen-note').focus();
}

function reopenNow() {
  if (!reading) return;
  const r = reopen(ws(), { activityId: reading.id, note: byId('activity-reopen-note').value }, actor(), host.now());
  if (!r.ok) {
    setText(byId('activity-reopen-problem'), r.reason);
    show(byId('activity-reopen-problem'), true);
    return;
  }
  host.keep(r.workspace);
  host.go(activityHash(reading.number), `${displayNumber(reading.number)} ${R.reopenDone}`);
}
