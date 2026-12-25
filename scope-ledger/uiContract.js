// The Contract screens (5e): what the contract covers, its versions, drafting
// the contract list with AI, checking a draft, and the settings.
//
// On screen a baseline is "the contract list" or "version 2", and the admin is
// "the contract owner". Only the contract owner (whoever carries that name,
// in any role) sees the buttons that change something.
//
// The contract text and the AI's answer live only in this module's memory:
// never in the ledger, never beside it, never in an export. The working copy
// of a list being checked is kept beside the ledger (through the host, which
// uses session.js), so nothing typed is lost after closing the browser. An
// approved version is never edited: no screen offers it.
//
// The demo has a made-up example ("See how the first list was drafted"):
// it works in this page's memory and changes nothing.

import { SCREEN, PERIODS, CURRENCIES, ALLOWANCE_PERIODS, ALLOWANCE_WORDS } from './content.js';
import { byId, el, show, setText, announce, fromTemplate, part, fillSelect, fieldProblem } from './uiDom.js';
import {
  contractView,
  ownerActor,
  isOwner,
  ownerOnlyText,
  newVersionProblem,
  teamRows,
  cipEffect,
  ownerQuestion,
  roleShown,
  newlyReviewable,
} from './contractView.js';
import * as D from './contractDraft.js';
import { createBaselineVersion, editBaselineDraft, approveBaseline, discardBaselineDraft, updateSettings } from './setup.js';
import { buildBaselinePrompt } from './promptBuilder.js';
import { parseBaselineReply, readJsonBlock } from './replyParser.js';
import { numberFromText, joinWords, actorOf, carryOverChoices } from './forms.js';
import { allowanceOf } from './model.js';
import { canReview } from './review.js';
import { longDate, contractHash, contractCheckHash, contractVersionHash, reviewHash } from './view.js';
import { formatNumber } from './reports.js';
import { DEMO_CONTRACT_TEXT, DEMO_CONTRACT_ANSWER } from './demoContract.js';

const C = SCREEN.contract;
const K = C.check;
const DR = C.draft;
const ST = C.settingsPage;

let host = null;

// Only in this page's memory: never stored, never exported.
const mem = {
  text: '', // the contract text pasted on the draft page
  mode: 'text', // 'text' or 'attached'
  answer: '', // the AI's answer, as pasted
  example: null, // the demo's example working copy
  exampleText: false, // the demo's draft page was filled with the made-up contract
  changedQuotes: new Set(), // quotes changed on this page, for "Changed. Compare it with the contract."
  shownRestored: false, // "Your changes from before … are back." is said once
  madeHere: false, // the working copy was made on this page, not brought back from before
  viewExample: false, // the check page shows the demo's example, not a version made in the demo
  showWords: false,
  showSearchWords: false,
  editingSource: new Set(), // rows whose place and quote are open for editing
};

const ws = () => host.workspace();
const person = () => host.person();
const owner = () => isOwner(ws(), person());

// ---------------------------------------------------------------------------
// The working copy

/** The working copy to check: the demo's example, the one kept beside the ledger, or one made from the draft in the ledger. */
function currentCopy() {
  if (host.demo() && mem.viewExample && mem.example) return mem.example;
  const kept = D.cleanCopy(host.draftCopy());
  if (kept && D.copyFits(ws(), kept)) return D.withContractStart(kept, ws().settings);
  if (host.demo() && mem.example) return mem.example;
  const draft = ws().baselines.find((b) => b.status === 'draft');
  return draft ? D.copyFromBaseline(draft) : null;
}

/** Keep a changed working copy: the example in memory, anything else beside the ledger. */
function keepCopy(copy) {
  if (copy?.example) {
    mem.example = copy;
    mem.viewExample = true;
    return null;
  }
  mem.viewExample = false;
  const problem = host.keepDraftCopy(copy);
  if (problem) announce(problem);
  return problem;
}

/** The context for quote checks: the contract text, while this page still has it. */
const quoteContext = (copy) => ({ mode: copy.mode ?? 'attached', text: copy.mode === 'text' ? (copy.example ? DEMO_CONTRACT_TEXT : mem.text) : '' });

// ---------------------------------------------------------------------------
// Set up

export function setUpContract(h) {
  host = h;
  setUpContractPage();
  setUpDraftPage();
  setUpCheckPage();
  setUpSettingsPage();
  // Leaving the page while the contract text or an answer is typed: ask first, because neither is saved.
  window.addEventListener('beforeunload', (event) => {
    if (!byId('screen-contract-draft').hidden && !mem.exampleText && (mem.text.trim() !== '' || mem.answer.trim() !== '')) {
      event.preventDefault();
      event.returnValue = DR.unsaved;
    }
  });
  // Closing the tab or switching away also keeps the field still being typed in.
  const flush = () => {
    const active = document.activeElement;
    if (active && byId('cd-groups').contains(active)) active.dispatchEvent(new Event('change', { bubbles: true }));
  };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

/** Forget what was typed for another ledger (the demo left, a ledger opened). */
export function resetContract() {
  mem.text = '';
  mem.answer = '';
  mem.mode = 'text';
  mem.example = null;
  mem.exampleText = false;
  mem.changedQuotes.clear();
  mem.shownRestored = false;
  mem.madeHere = false;
  mem.viewExample = false;
  mem.editingSource.clear();
}

/** Whether the person may open the draft, check and settings screens. The demo's example is open to anyone. */
export function contractAccess(route) {
  if (owner()) return true;
  if (host.demo() && route === 'contractDraft') return true;
  if (host.demo() && route === 'contractCheck') return Boolean(mem.viewExample && mem.example);
  return false;
}

/** "Only the contract owner (Ravi) can change this. You are viewing as Kai." */
export function renderContractDenied() {
  setText(byId('contract-denied-heading'), C.tab);
  setText(byId('contract-denied-text'), ownerOnlyText(ws(), person()));
  setText(byId('contract-denied-switch'), C.switchPerson);
  setText(byId('contract-denied-back'), C.contractLink);
  return C.tab;
}

// ---------------------------------------------------------------------------
// Contract (#/contract and #/contract/version/N)

function setUpContractPage() {
  byId('contract-denied-switch').addEventListener('click', (event) => host.openPerson(event.currentTarget));
  byId('contract-words').addEventListener('change', (event) => {
    mem.showWords = event.currentTarget.checked;
    byId('cover').classList.toggle('show-words', mem.showWords);
  });

  // New version for a change, in place.
  const box = byId('contract-new-box');
  byId('contract-new').addEventListener('click', (event) => {
    const open = box.hidden;
    show(box, open);
    event.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) byId('contract-new-source').focus();
  });
  byId('contract-new-cancel').addEventListener('click', () => {
    show(box, false);
    byId('contract-new').setAttribute('aria-expanded', 'false');
    fieldProblem(byId('contract-new-problem'), null, '');
    byId('contract-new').focus();
  });
  byId('contract-new-make').addEventListener('click', makeVersion);

  byId('contract-type-it').addEventListener('click', () => {
    const { copy } = D.addEntry(ws(), D.blankCopy(ws()), 'inScope');
    mem.madeHere = true;
    keepCopy(copy);
    host.go(contractCheckHash());
  });

  // A draft waits: continue it, or discard it after asking.
  const ask = byId('contract-discard-box');
  byId('contract-discard').addEventListener('click', (event) => {
    show(ask, true);
    event.currentTarget.setAttribute('aria-expanded', 'true');
    byId('contract-discard-yes').focus();
  });
  byId('contract-discard-no').addEventListener('click', () => {
    show(ask, false);
    byId('contract-discard').setAttribute('aria-expanded', 'false');
    byId('contract-discard').focus();
  });
  byId('contract-discard-yes').addEventListener('click', discardDraft);
  byId('contract-continue').addEventListener('click', () => {
    mem.viewExample = false;
  });
}

function makeVersion() {
  const source = byId('contract-new-source').value.trim();
  const effectiveFrom = byId('contract-new-date').value;
  const check = newVersionProblem(ws(), { source, effectiveFrom });
  const problem = byId('contract-new-problem');
  if (!check.ok) {
    const field = check.field === 'source' ? byId('contract-new-source') : byId('contract-new-date');
    fieldProblem(problem, field, check.problem);
    field.focus();
    return;
  }
  const r = createBaselineVersion(ws(), { source, effectiveFrom }, ownerActor(ws()), host.now());
  if (!r.ok) {
    fieldProblem(problem, null, r.reason);
    return;
  }
  const draft = r.workspace.baselines.find((b) => b.status === 'draft');
  mem.madeHere = true;
  const saveProblem = host.keep(r.workspace, { draftCopy: D.copyFromBaseline(draft) });
  if (saveProblem) {
    fieldProblem(problem, null, saveProblem);
    return;
  }
  byId('contract-new-source').value = '';
  byId('contract-new-date').value = '';
  fieldProblem(problem, null, '');
  show(byId('contract-new-box'), false);
  host.go(contractCheckHash());
}

function discardDraft() {
  const draft = ws().baselines.find((b) => b.status === 'draft');
  show(byId('contract-discard-box'), false);
  if (!draft) {
    // Only a working copy in this browser: forget it.
    keepCopy(null);
    host.go(contractHash(), C.discarded);
    return;
  }
  const r = discardBaselineDraft(ws(), { baselineId: draft.id }, ownerActor(ws()), host.now());
  if (!r.ok) {
    flash(r.reason);
    return;
  }
  const problem = host.keep(r.workspace, { draftCopy: null });
  host.go(contractHash(), problem ?? C.discarded);
}

function flash(text, { review = false } = {}) {
  setText(byId('contract-flash-text'), text ?? '');
  show(byId('contract-flash'), Boolean(text));
  setText(byId('contract-flash-link'), K.goReview);
  show(byId('contract-flash-link'), Boolean(text) && review);
}

/** Draw the Contract page. Returns the heading, for the page title. */
export function renderContract({ version = null, flash: message = null } = {}) {
  const workspace = ws();
  const v = contractView(workspace, host.today(), { version, person: person() });
  if (v.missing) return null;
  const isOwnerNow = v.owner;

  setText(byId('contract-heading'), C.heading);
  show(byId('contract-back-wrap'), v.looking);
  setText(byId('contract-back'), C.backToCurrent);
  show(byId('contract-in-force'), !v.looking && Boolean(v.inForce));
  setText(byId('contract-in-force-lead'), v.inForce?.lead ?? '');
  setText(byId('contract-in-force-rest'), v.inForce?.rest ?? '');
  setText(byId('contract-older'), v.olderText ?? '');
  show(byId('contract-older'), Boolean(v.olderText));

  // Buttons that change something: only for the contract owner.
  show(byId('contract-buttons'), isOwnerNow && !v.looking);
  setText(byId('contract-settings'), C.settings);
  setText(byId('contract-new'), C.newVersion);
  show(byId('contract-new'), v.canNewVersion);
  if (!v.canNewVersion) show(byId('contract-new-box'), false);
  if (v.latest) {
    setText(byId('contract-new-intro'), `${C.version} ${v.nextVersion} ${C.newForm.introStart} ${v.latest.version}. ${C.newForm.introMiddle} ${v.latest.version}.`);
    setText(byId('contract-new-make'), `${C.newForm.make} ${v.nextVersion}`);
  }

  // Nothing yet, or a draft waiting.
  const kept = D.cleanCopy(host.draftCopy());
  const inBrowser = isOwnerNow && !v.draft && kept && D.copyFits(workspace, kept) && !kept.example;
  show(byId('contract-empty'), v.empty && !v.looking);
  setText(byId('contract-empty-text'), C.noneYet);
  show(byId('contract-empty-buttons'), isOwnerNow && !v.draft && !inBrowser);
  setText(byId('contract-draft-ai'), C.draftWithAi);
  setText(byId('contract-type-it'), C.typeIt);
  const waiting = !v.looking && (v.draft || inBrowser);
  show(byId('contract-draft-note'), Boolean(waiting));
  if (waiting) {
    setText(byId('contract-draft-text'), v.draft ? v.draft.text : C.inBrowser);
    show(byId('contract-draft-buttons'), isOwnerNow);
    setText(byId('contract-continue'), C.continueDraft);
    setText(byId('contract-discard'), C.discard);
    setText(byId('contract-discard-ask'), C.discardAsk);
    setText(byId('contract-discard-yes'), C.discardYes);
    setText(byId('contract-discard-no'), C.keep);
  }
  show(byId('contract-discard-box'), false);
  byId('contract-upcoming').replaceChildren(...(v.looking ? [] : v.upcoming.map((t) => el('p', { className: 'review-headline', text: t }))));
  show(byId('contract-upcoming'), !v.looking && v.upcoming.length > 0);

  renderBar(v.bar);
  show(byId('contract-tools'), Boolean(v.cover));
  byId('contract-words').checked = mem.showWords;
  const look = byId('contract-look');
  show(look, Boolean(v.lookAt));
  if (v.lookAt) {
    look.setAttribute('href', contractVersionHash(v.lookAt));
    setText(look, `${C.lookAt} ${v.lookAt}`);
  }
  renderCover(v.cover);

  show(byId('contract-example-wrap'), host.demo() && !v.looking);
  setText(byId('contract-example'), C.example);
  flash(message?.text ?? message ?? null, { review: Boolean(message?.review) });
  return v.looking ? `${C.version} ${version}` : C.heading;
}

function renderBar(bar) {
  show(byId('version-bar-wrap'), Boolean(bar));
  if (!bar) return;
  setText(byId('version-bar-words'), bar.sentence);
  const track = byId('version-bar');
  track.replaceChildren(
    ...bar.parts.map((p) => {
      const part = el('div', { className: `version-part${p.inForce ? ' is-in-force' : ''}` }, [el('span', { text: p.label })]);
      part.style.left = `${p.leftPct}%`;
      part.style.width = `${p.widthPct}%`;
      return part;
    }),
  );
  if (bar.todayPct !== null) {
    const line = el('div', { className: 'version-today-line' });
    line.style.left = `${bar.todayPct}%`;
    track.prepend(line); // first, so the last version keeps its own right edge
  }
  const today = byId('version-bar-today');
  show(today.parentElement, bar.todayPct !== null);
  setText(today, C.today);
  if (bar.todayPct !== null) today.style.left = `${bar.todayPct}%`;
  const dates = [
    { text: bar.startText, at: 0 },
    ...bar.parts.slice(1).map((p) => ({ text: p.fromText, at: p.leftPct })),
  ];
  const dateRow = byId('version-bar-dates');
  dateRow.replaceChildren(
    ...dates.map((d) => {
      const node = el('span', { className: 'version-date', text: d.text });
      node.style.left = `${d.at}%`;
      return node;
    }),
    el('span', { className: 'version-date version-date-end', text: bar.endText }),
  );
  byId('version-list').replaceChildren(
    ...bar.parts.map((p) =>
      el('li', { className: p.inForce ? 'is-in-force' : '' }, [
        el('strong', { text: `${C.version} ${p.version}` }),
        document.createTextNode(` ${p.fromText} ${C.olderTo} ${p.toText}`),
        p.inForce ? el('span', { className: 'version-list-now', text: ` ${C.today}` }) : null,
      ]),
    ),
  );
}

function coverItem(item) {
  return el('li', { className: 'cover-item' }, [
    el('strong', { className: 'cover-id', text: item.id }),
    el('span', { className: 'cover-text' }, [
      document.createTextNode(item.text),
      item.isNew ? el('span', { className: 'new-mark', text: C.newMark }) : null,
      item.source ? el('span', { className: 'cover-source', text: `${item.source.ref}: “${item.source.quote}”` }) : null,
    ]),
  ]);
}

function coverGroup(heading, items, extra = [], lead = null) {
  return el('div', { className: 'cover-group' }, [
    el('h4', { text: heading }),
    lead ? el('p', { className: 'cover-carry', text: lead }) : null,
    items.length > 0 ? el('ul', { className: 'cover-list' }, items.map(coverItem)) : el('p', { className: 'quiet', text: C.noneListed }),
    ...extra,
  ]);
}

function renderCover(cover) {
  show(byId('cover'), Boolean(cover));
  byId('cover').classList.toggle('show-words', mem.showWords);
  if (!cover) return;
  setText(byId('cover-in-heading'), C.inContract);
  setText(byId('cover-out-heading'), C.beyond);
  const inside = [coverGroup(C.included, cover.included)];
  if (cover.allowance) inside.push(coverGroup(cover.allowance.heading, cover.allowance.items, cover.allowance.note ? [el('p', { className: 'cover-band', text: cover.allowance.note })] : [], cover.allowance.carry ?? null));
  if (cover.volume) {
    const units = cover.volume.units.map((u) => ({ ...u, text: u.band ? `${u.text}. ${u.band}` : u.text }));
    inside.push(coverGroup(C.byVolume, units, cover.volume.band ? [el('p', { className: 'cover-band', text: cover.volume.band })] : []));
  }
  byId('cover-in').replaceChildren(...inside);
  byId('cover-out').replaceChildren(
    coverGroup(C.excluded, cover.excluded),
    el('div', { className: 'cover-group' }, [el('h4', { text: C.notMentioned }), el('p', { text: C.notMentionedText })]),
  );
}

// ---------------------------------------------------------------------------
// Draft with AI (#/contract/draft), version 1 only

/** Whether the draft page is for this ledger now: version 1 has not been approved, and no other kind of list is waiting. */
export function draftPageOpen() {
  if (host.demo()) return true;
  const workspace = ws();
  if (workspace.baselines.some((b) => b.status === 'approved')) return false;
  const draft = workspace.baselines.find((b) => b.status === 'draft');
  if (!draft) return true;
  const kept = D.cleanCopy(host.draftCopy());
  return Boolean(kept && D.copyFits(workspace, kept) && kept.origin === 'ai');
}

const isExamplePage = () => host.demo();

function setUpDraftPage() {
  for (const id of ['draft-mode-text', 'draft-mode-attached']) {
    byId(id).addEventListener('change', (event) => {
      mem.mode = event.currentTarget.value;
      renderDraftParts();
    });
  }
  byId('draft-text').addEventListener('input', (event) => {
    mem.text = event.currentTarget.value;
    mem.exampleText = false;
    renderDraftParts();
  });
  byId('draft-answer').addEventListener('input', (event) => {
    mem.answer = event.currentTarget.value;
  });
  byId('draft-copy').addEventListener('click', () => {
    const built = buildBaselinePrompt({ mode: mem.mode, text: mem.text });
    if (built.ok === false) return;
    copyText(built.prompt, byId('draft-prompt'), byId('draft-copied'));
  });
  byId('draft-type').addEventListener('click', () => {
    const { copy } = D.addEntry(ws(), D.blankCopy(ws(), { example: isExamplePage() }), 'inScope');
    mem.madeHere = true;
    keepCopy(copy);
    host.go(contractCheckHash());
  });
  byId('draft-made-up').addEventListener('click', () => {
    mem.answer = DEMO_CONTRACT_ANSWER;
    byId('draft-answer').value = mem.answer;
    byId('draft-answer').focus();
  });
  byId('draft-check').addEventListener('click', checkAnswer);
  byId('draft-repair-copy').addEventListener('click', () => {
    copyText(byId('draft-repair-prompt').textContent, byId('draft-repair-prompt'), byId('draft-repair-copied'));
  });
}

/** Draw the draft page. Returns the heading. */
export function renderDraft() {
  if (isExamplePage() && !mem.exampleText && mem.text === '') {
    // The demo: the made-up contract is filled in.
    mem.text = DEMO_CONTRACT_TEXT;
    mem.mode = 'text';
    mem.exampleText = true;
  }
  setText(byId('draft-heading'), DR.heading);
  setText(byId('draft-back'), C.contractLink);
  setText(byId('draft-intro'), DR.intro);
  setText(byId('draft-type'), DR.typeInstead);
  show(byId('draft-example'), isExamplePage());
  setText(byId('draft-example'), DR.exampleNote);
  byId('draft-mode-text').checked = mem.mode === 'text';
  byId('draft-mode-attached').checked = mem.mode === 'attached';
  byId('draft-text').value = mem.text;
  byId('draft-answer').value = mem.answer;
  show(byId('draft-made-up'), isExamplePage());
  show(byId('draft-made-up-note'), isExamplePage());
  setText(byId('draft-made-up'), DR.madeUp);
  setText(byId('draft-made-up-note'), DR.madeUpNote);
  show(byId('draft-copied'), false);
  show(byId('draft-answer-problem'), false);
  show(byId('draft-fixed'), false);
  renderDraftParts();
  return DR.heading;
}

function renderDraftParts() {
  const textMode = mem.mode === 'text';
  show(byId('draft-text-field'), textMode);
  byId('draft-choice-text').classList.toggle('is-chosen', textMode);
  byId('draft-choice-attached').classList.toggle('is-chosen', !textMode);
  const built = buildBaselinePrompt({ mode: mem.mode, text: mem.text });
  const tooLong = textMode && built.ok === false && mem.text.trim() !== '';
  fieldProblem(byId('draft-text-problem'), byId('draft-text'), tooLong ? built.problem : '');
  setText(byId('draft-prompt'), built.ok === false ? (tooLong ? built.problem : DR.promptWaits) : built.prompt);
  byId('draft-copy').disabled = false;
  show(byId('draft-copy'), built.ok !== false);
  setText(byId('draft-prompt-note'), textMode ? DR.textNote : DR.attachNote);
  show(byId('draft-prompt-note'), built.ok !== false);
  renderRepair();
}

/** "Let the AI fix what is left": only while there is an AI draft with something to fix. */
function renderRepair() {
  const copy = currentCopy();
  const open = Boolean(copy && copy.origin === 'ai' && copy.version === 1 && D.needsRepair(copy));
  show(byId('draft-repair'), open);
  show(byId('draft-to-check-wrap'), Boolean(copy && copy.version === 1 && (copy.origin === 'ai' || copy.origin === 'typed')));
  setText(byId('draft-to-check'), DR.toCheck);
  if (!open) return;
  setText(byId('draft-repair-heading'), DR.fixHeading);
  setText(byId('draft-repair-text'), DR.fixText);
  setText(byId('draft-repair-copy'), DR.repair);
  setText(byId('draft-repair-prompt'), D.repairPromptFor(copy, quoteContext(copy)));
}

function checkAnswer() {
  const problem = byId('draft-answer-problem');
  const box = byId('draft-answer');
  mem.answer = box.value;
  if (mem.answer.trim() === '') {
    fieldProblem(problem, box, DR.needAnswer);
    box.focus();
    return;
  }
  const existing = currentCopy();
  const read = readJsonBlock(mem.answer);
  const context = { mode: mem.mode, text: mem.mode === 'text' ? mem.text : '', settings: ws().settings };

  // A repair answer: only what failed changes; the owner's own changes and checks stay.
  if (!read.problem && read.value && Array.isArray(read.value.fixes)) {
    if (!existing || existing.origin !== 'ai') {
      fieldProblem(problem, box, `${DR.unreadable} ${C.problems.notRepair}`);
      return;
    }
    const r = D.applyRepair(ws(), existing, mem.answer, context);
    if (!r.ok) {
      fieldProblem(problem, box, `${DR.unreadable} ${r.problem}`);
      return;
    }
    keepCopy(r.copy);
    fieldProblem(problem, box, r.problems.length > 0 ? r.problems.join(' ') : '');
    setText(byId('draft-fixed'), DR.fixed);
    show(byId('draft-fixed'), true);
    announce(DR.fixed);
    renderRepair();
    return;
  }

  const proposal = parseBaselineReply(mem.answer, context);
  if (!proposal.ok) {
    // The answer stays in the box, with the reason and a repair prompt for everything.
    fieldProblem(problem, box, `${DR.unreadable} ${proposal.problems.join(' ')}`);
    show(byId('draft-repair'), Boolean(proposal.repair?.prompt));
    setText(byId('draft-repair-heading'), DR.fixHeading);
    setText(byId('draft-repair-text'), DR.unreadable);
    setText(byId('draft-repair-copy'), DR.repair);
    setText(byId('draft-repair-prompt'), proposal.repair?.prompt ?? '');
    box.focus();
    return;
  }
  // A new full answer replaces the list being checked: ask first in a person's own ledger.
  if (!isExamplePage() && existing && existing.origin === 'ai' && !window.confirm(DR.replaceAsk)) return;
  const copy = D.copyFromProposal(ws(), proposal, { mode: mem.mode, example: isExamplePage() });
  if (existing?.baselineId) copy.baselineId = existing.baselineId;
  mem.madeHere = true;
  mem.changedQuotes.clear();
  keepCopy(copy);
  fieldProblem(problem, box, '');
  host.go(contractCheckHash());
}

async function copyText(text, box, status) {
  try {
    await navigator.clipboard.writeText(text);
    setText(status, SCREEN.review.check.copied);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(box);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    box.focus();
    setText(status, SCREEN.review.check.copyBlocked);
  }
  show(status, true);
  announce(status.textContent);
}

// ---------------------------------------------------------------------------
// Check the draft (#/contract/check)

let checking = null; // the working copy on screen

function setUpCheckPage() {
  byId('cd-words').addEventListener('change', (event) => {
    mem.showSearchWords = event.currentTarget.checked;
    byId('cd-groups').classList.toggle('show-search-words', mem.showSearchWords);
  });
  byId('cd-save').addEventListener('click', () => finishCopy({ approve: false }));
  byId('cd-approve').addEventListener('click', () => finishCopy({ approve: true }));
  byId('cd-goto').addEventListener('click', onRowClick); // "Go to A1", above the list
  byId('cd-unplaced-list').addEventListener('click', onPlace);
  for (const id of ['cd-version-source', 'cd-version-date']) byId(id).addEventListener('change', onVersionChange);
  const groups = byId('cd-groups');
  groups.addEventListener('change', onFieldChange);
  groups.addEventListener('click', onRowClick);
}

/** Draw the check page. Returns the heading, or null when there is nothing to check. */
export function renderCheckDraft() {
  const copy = currentCopy();
  if (!copy) return null;
  checking = copy;
  const restored = !mem.madeHere && !mem.shownRestored && !copy.example && D.cleanCopy(host.draftCopy()) !== null;
  mem.shownRestored = true;
  show(byId('cd-restored'), restored);
  setText(byId('cd-restored'), K.restored);
  const heading = `${K.heading} ${copy.version}`;
  setText(byId('cd-heading'), heading);
  const back = byId('cd-back');
  const fromAi = copy.version === 1 && copy.origin !== 'copy';
  back.setAttribute('href', fromAi ? '#/contract/draft' : contractHash());
  setText(back, fromAi ? K.backAi : C.contractLink);
  setText(byId('cd-intro'), copy.origin === 'typed' ? K.introTyped : K.intro);
  show(byId('cd-example'), Boolean(copy.example));
  setText(byId('cd-example'), DR.exampleNote);
  byId('cd-words').checked = mem.showSearchWords;
  byId('cd-groups').classList.toggle('show-search-words', mem.showSearchWords);
  renderVersion(copy);
  renderUnplaced(copy);
  renderNotes(copy);
  renderGroups(copy);
  renderSummary();
  setText(byId('cd-approve-heading'), `${K.approveHeading} ${copy.version}`);
  renderApproveText(copy);
  setText(byId('cd-save'), K.save);
  setText(byId('cd-approve'), `${K.approve} ${copy.version}`);
  show(byId('cd-problem'), false);
  show(byId('cd-done'), false);
  return heading;
}

function renderApproveText(copy) {
  const admin = ws().settings.admin;
  setText(byId('cd-approve-text'), `${K.approvedBy} ${admin.name}, ${roleShown(admin.role)}, ${K.from} ${longDate(copy.effectiveFrom)}. ${K.approveText}`);
}

/** What made a later version and when it starts: a wrong date can be put right before the approval makes it final. */
function renderVersion(copy) {
  show(byId('cd-version'), copy.version > 1);
  byId('cd-version-source').value = copy.source;
  byId('cd-version-date').value = copy.effectiveFrom;
  fieldProblem(byId('cd-version-problem'), null, '');
}

function versionProblem() {
  if (checking.version === 1) return null;
  const check = newVersionProblem(ws(), { source: byId('cd-version-source').value, effectiveFrom: byId('cd-version-date').value });
  const field = byId(check.field === 'source' ? 'cd-version-source' : 'cd-version-date');
  for (const id of ['cd-version-source', 'cd-version-date']) byId(id).removeAttribute('aria-invalid');
  fieldProblem(byId('cd-version-problem'), check.ok ? null : field, check.ok ? '' : check.problem);
  return check.ok ? null : { field, text: check.problem };
}

function onVersionChange() {
  if (versionProblem()) return;
  keepChecking(D.editVersion(checking, { source: byId('cd-version-source').value.trim(), effectiveFrom: byId('cd-version-date').value }));
  renderApproveText(checking);
}

/** What the AI gave without a usable kind. Nothing is dropped quietly: the owner chooses for each one. */
function renderUnplaced(copy) {
  const list = copy.unplaced ?? [];
  show(byId('cd-unplaced'), list.length > 0);
  setText(byId('cd-unplaced-heading'), K.unplaced);
  setText(byId('cd-unplaced-intro'), K.unplacedIntro);
  const button = (index, kind, text) => el('button', { className: 'button button-outline button-small', text, attrs: { type: 'button', 'data-place': kind, 'data-index': String(index) } });
  byId('cd-unplaced-list').replaceChildren(
    ...list.map((item, i) =>
      el('li', {}, [
        el('p', {}, [el('strong', { text: item.text })]),
        item.source ? el('p', { className: 'quiet', text: `${item.source.ref}: “${item.source.quote}”` }) : null,
        el('p', { className: 'cd-place-buttons' }, [
          ...D.PLACE_KINDS.map((kind) => button(i, kind, K.place[kind])),
          el('button', { className: 'link-button', text: K.leaveOut, attrs: { type: 'button', 'data-place': '', 'data-index': String(i) } }),
        ]),
      ]),
    ),
  );
}

function onPlace(event) {
  const button = event.target.closest('button[data-place]');
  if (!button) return;
  const kind = button.dataset.place || null;
  const { copy, id } = D.placeEntry(ws(), checking, Number(button.dataset.index), kind);
  if (copy === checking) return;
  keepChecking(copy);
  renderUnplaced(copy);
  if (kind) renderGroups(copy);
  announce(kind ? `${id} ${K.placed} ${K.groups[kind]}` : K.leftOut);
  if (copy.unplaced.length > 0) byId('cd-unplaced-list').querySelector('button').focus();
  else byId('cd-heading').focus();
}

function renderNotes(copy) {
  const differences = D.currentDifferences(copy, ws().settings);
  const wrong = copy.answerProblems ?? [];
  show(byId('cd-answer-problems'), wrong.length > 0);
  byId('cd-answer-problems-body').replaceChildren(...wrong.map((w) => el('li', { text: w })));
  const skipped = (copy.sections ?? []).filter((s) => !s.used).map((s) => s.heading);
  const questions = [...(copy.questions ?? [])];
  show(byId('cd-differences'), differences.length > 0);
  byId('cd-differences-body').replaceChildren(
    ...differences.map((d) =>
      el('p', {}, [
        document.createTextNode(`${d.label}: ${K.contractSays} `),
        el('strong', { text: D.differenceText(d.field, d.contract) }),
        document.createTextNode(`, ${K.settingsSay} `),
        el('strong', { text: D.differenceText(d.field, d.settings) }),
        document.createTextNode('. '),
        owner() ? el('a', { text: K.openSettings, attrs: { href: '#/contract/settings' } }) : null,
      ]),
    ),
  );
  // The contract says nothing on carrying over: ask, then choose it in the settings. Nothing is applied.
  const silent = copy.carryOverSilent === true;
  show(byId('cd-carry'), silent);
  byId('cd-carry-body').replaceChildren(
    document.createTextNode(`${ALLOWANCE_WORDS.aiSilent} `),
    ...(silent && owner() ? [el('a', { text: K.openSettings, attrs: { href: '#/contract/settings' } })] : []),
  );
  show(byId('cd-skipped'), skipped.length > 0);
  setText(byId('cd-skipped-body'), `${skipped.join(', ')}. ${K.skippedEnd}`);
  const notFound = copy.notFound ?? [];
  show(byId('cd-questions'), questions.length > 0 || notFound.length > 0);
  byId('cd-questions-body').replaceChildren(
    ...questions.map((q) => el('li', { text: q })),
    ...(notFound.length > 0 ? [el('li', { text: `${K.notFound} ${notFound.join('; ')}` })] : []),
  );
  show(byId('cd-notes'), wrong.length > 0 || differences.length > 0 || silent || skipped.length > 0 || questions.length > 0 || notFound.length > 0);
}

function renderGroups(copy) {
  const allowance = allowanceOf(ws().settings).hours;
  const sections = D.GROUPS.filter((kind) => kind !== 'allowanceUse' || allowance > 0 || copy.entries.some((e) => e.kind === kind)).map((kind) => {
    const rows = copy.entries.filter((e) => e.kind === kind).map((e) => rowFor(copy, e));
    return el('section', { className: 'cd-group', attrs: { 'aria-label': K.groups[kind] } }, [
      el('div', { className: 'cd-group-head' }, [
        el('h3', { text: K.groups[kind] }),
        el('button', { className: 'link-button', text: K.add, attrs: { type: 'button', 'data-add': kind } }),
      ]),
      ...rows,
    ]);
  });
  byId('cd-groups').replaceChildren(...sections);
}

function rowFor(copy, entry) {
  if (entry.removed) {
    const row = fromTemplate('cd-removed-template');
    row.dataset.id = entry.id;
    setText(part(row, 'id'), entry.id);
    setText(part(row, 'text'), `${entry.id} ${K.removedNote}`);
    setText(part(row, 'undo'), K.undo);
    return row;
  }
  const row = fromTemplate('cd-item-template');
  row.dataset.id = entry.id;
  row.id = `cd-row-${entry.id}`;
  setText(part(row, 'id'), entry.id);
  const isUnit = entry.kind === 'resourceUnit';
  const text = part(row, 'text');
  text.value = entry.text;
  // Enough rows for the text where the browser cannot size the box to its content.
  text.rows = isUnit ? 1 : Math.min(6, Math.max(2, Math.ceil(entry.text.length / 60)));
  text.setAttribute('aria-label', `${entry.id}: ${isUnit ? K.unitName : K.itemText}`);
  show(part(row, 'unit-fields'), isUnit);
  if (isUnit) {
    part(row, 'unit').value = entry.unit ?? '';
    part(row, 'volume').value = entry.volume === null || entry.volume === undefined ? '' : formatNumber(entry.volume);
    part(row, 'band').value = entry.band === null || entry.band === undefined ? '' : formatNumber(entry.band);
    fillSelect(part(row, 'per'), [{ value: '', label: K.choose }, ...PERIODS.map((p) => ({ value: p, label: K.perChoices[p] }))], entry.per ?? '');
    fillSelect(part(row, 'trueUp'), [{ value: '', label: K.choose }, ...PERIODS.map((p) => ({ value: p, label: K.everyChoices[p] }))], entry.trueUp ?? '');
    for (const [field, label] of [['unit', K.unit], ['volume', K.volume], ['per', K.per], ['band', K.band], ['trueUp', K.trueUp]]) {
      part(row, field).setAttribute('aria-label', `${entry.id}: ${label}`);
    }
  }
  const words = part(row, 'keywords');
  words.value = entry.keywords.join(', ');
  words.setAttribute('aria-label', `${entry.id}: ${K.searchWords}`);
  part(row, 'ref').setAttribute('aria-label', `${entry.id}: ${K.place}`);
  part(row, 'quote').setAttribute('aria-label', `${entry.id}: ${K.quote}`);
  setText(part(row, 'change-quote'), K.changeQuote);
  setText(part(row, 'done-quote'), K.doneQuote);
  setText(part(row, 'add-quote'), K.addQuote);
  setText(part(row, 'compared'), K.compared);
  setText(part(row, 'remove'), K.remove);
  part(row, 'remove').setAttribute('aria-label', `${K.remove} ${entry.id}`);
  fillRowState(copy, row, entry);
  return row;
}

/** The parts of a row that follow from the copy: the source, the quote check and the problems. */
function fillRowState(copy, row, entry) {
  const editing = mem.editingSource.has(entry.id);
  const source = entry.source;
  show(part(row, 'source-show'), Boolean(source) && !editing);
  show(part(row, 'source-edit'), editing);
  show(part(row, 'no-quote'), !source && !editing);
  if (source) {
    setText(part(row, 'ref-text'), source.ref);
    setText(part(row, 'quote-text'), source.quote ? `“${source.quote}”` : '');
  }
  if (!editing) {
    part(row, 'ref').value = source?.ref ?? '';
    part(row, 'quote').value = source?.quote ?? '';
  }
  const state = part(row, 'check-state');
  const check = source?.check ?? null;
  state.className = `cd-check-state${check === 'found' || check === 'byHand' ? ' is-done' : ''}`;
  let words = '';
  if (check === 'found') words = K.found;
  else if (check === 'byHand') words = K.byHand;
  else if (check === 'notChecked') {
    if (mem.changedQuotes.has(entry.id)) words = K.changedCompare;
    else words = copy.mode === 'text' && copy.origin === 'ai' ? K.notFoundCheck : K.compare;
  }
  setText(state, words);
  show(part(row, 'compared'), check === 'notChecked');
  part(row, 'compared').setAttribute('aria-label', `${K.compared}: ${entry.id}`);

  const problems = D.entryState(copy, entry.id)?.problems ?? [];
  part(row, 'problems').replaceChildren(...problems.map((p) => el('li', { text: p.words })));
  const ids = new Set(problems.map((p) => p.field));
  for (const field of ['text', 'unit', 'volume', 'per', 'band', 'trueUp', 'keywords', 'ref', 'quote']) {
    const input = part(row, field);
    if (!input) continue;
    if (ids.has(field)) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
  // A problem with the search words shows them, so it can be fixed.
  row.classList.toggle('has-word-problem', ids.has('keywords'));
}

function renderSummary() {
  const s = D.summaryLine(checking);
  setText(byId('cd-summary-lead'), s.lead);
  setText(byId('cd-summary-rest'), s.rest);
  byId('cd-goto').replaceChildren(
    ...(s.unplaced > 0 ? [el('button', { className: 'link-button link-inline', text: K.goToUnplaced, attrs: { type: 'button', 'data-goto': 'unplaced' } })] : []),
    ...s.need.map((id) => el('button', { className: 'link-button link-inline', text: `${K.goTo} ${id}`, attrs: { type: 'button', 'data-goto': id } })),
  );
}

function rowOf(node) {
  return node.closest('[data-id]');
}

function keepChecking(copy) {
  checking = copy;
  const problem = keepCopy(copy);
  renderSummary();
  // Not kept (another tab changed the list, or the browser is full): say so where it cannot be missed.
  if (problem) stop(problem);
}

function onFieldChange(event) {
  const field = event.target.dataset?.field;
  const row = rowOf(event.target);
  if (!field || !row) return;
  const id = row.dataset.id;
  let value = event.target.value;
  if (field === 'volume' || field === 'band') {
    const n = numberFromText(value);
    value = n === null ? null : Number.isNaN(n) ? -1 : n;
  }
  if (field === 'per' || field === 'trueUp') value = value === '' ? null : value;
  if (field === 'keywords') value = value.split(',').map((k) => k.trim()).filter(Boolean);
  const before = checking.entries.find((e) => e.id === id);
  const next = D.editEntry(checking, id, field, value, quoteContext(checking));
  if (next === checking) return;
  const after = next.entries.find((e) => e.id === id);
  if ((field === 'ref' || field === 'quote') && after.source?.check === 'notChecked' && before.source) mem.changedQuotes.add(id);
  if ((field === 'ref' || field === 'quote') && after.source?.check === 'found') mem.changedQuotes.delete(id);
  keepChecking(next);
  fillRowState(next, row, after);
  // Another row may have a repeated text that is now fixed.
  if (field === 'text') refreshRows();
}

function refreshRows() {
  for (const row of byId('cd-groups').querySelectorAll('.cd-row[data-id]')) {
    const entry = checking.entries.find((e) => e.id === row.dataset.id);
    if (entry && !entry.removed) fillRowState(checking, row, entry);
  }
}

function onRowClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.add) {
    const { copy, id } = D.addEntry(ws(), checking, button.dataset.add);
    keepChecking(copy);
    renderGroups(copy);
    byId(`cd-row-${id}`)?.querySelector('[data-field="text"]').focus();
    return;
  }
  if (button.dataset.goto) {
    const id = button.dataset.goto;
    if (id === 'unplaced') {
      focusGap({ unplaced: true });
      return;
    }
    const state = D.entryState(checking, id);
    focusGap({ id, field: state?.problems[0]?.field ?? (state?.check === 'notChecked' ? 'check' : null) });
    return;
  }
  const row = rowOf(button);
  if (!row) return;
  const id = row.dataset.id;
  const field = button.dataset.field;
  if (field === 'remove' || field === 'undo') {
    const next = D.setRemoved(checking, id, field === 'remove');
    keepChecking(next);
    const entry = next.entries.find((e) => e.id === id);
    const fresh = rowFor(next, entry);
    row.replaceWith(fresh);
    refreshRows();
    part(fresh, field === 'remove' ? 'undo' : 'remove').focus();
    announce(field === 'remove' ? `${id} ${K.removedNote}` : id);
    return;
  }
  if (field === 'compared') {
    const next = D.markCompared(checking, id);
    mem.changedQuotes.delete(id);
    keepChecking(next);
    fillRowState(next, row, next.entries.find((e) => e.id === id));
    announce(`${id}: ${K.byHand}`);
    part(row, 'remove').focus();
    return;
  }
  if (field === 'change-quote' || field === 'add-quote') {
    mem.editingSource.add(id);
    fillRowState(checking, row, checking.entries.find((e) => e.id === id));
    part(row, field === 'add-quote' ? 'ref' : 'quote').focus();
    return;
  }
  if (field === 'done-quote') {
    mem.editingSource.delete(id);
    fillRowState(checking, row, checking.entries.find((e) => e.id === id));
    const next = part(row, checking.entries.find((e) => e.id === id).source ? 'change-quote' : 'add-quote');
    next.focus();
  }
}

function focusGap(gap) {
  if (!gap) return;
  if (gap.unplaced) {
    byId('cd-unplaced-heading').focus();
    return;
  }
  if (gap.general) {
    byId('cd-groups').querySelector('[data-add="inScope"]')?.focus();
    return;
  }
  const row = byId(`cd-row-${gap.id}`);
  if (!row) return;
  if (gap.field === 'ref' || gap.field === 'quote') {
    mem.editingSource.add(gap.id);
    fillRowState(checking, row, checking.entries.find((e) => e.id === gap.id));
  }
  const target = (gap.field === 'check' ? part(row, 'compared') : gap.field ? part(row, gap.field) : null) ?? part(row, 'text');
  if (target.hidden || target.closest('[hidden]')) part(row, 'text').focus();
  else target.focus();
}

/** Put the working copy into the ledger as a draft: a new version, or the draft it came from. */
function intoLedger(workspace, copy) {
  const actor = ownerActor(workspace);
  const { items, resourceUnits } = D.toBaseline(copy);
  const draft = copy.baselineId ? workspace.baselines.find((b) => b.id === copy.baselineId && b.status === 'draft') : null;
  if (draft) {
    const r = editBaselineDraft(workspace, { baselineId: draft.id, changes: { items, resourceUnits, source: copy.source, effectiveFrom: copy.effectiveFrom } }, actor, host.now());
    return r.ok ? { ok: true, workspace: r.workspace, baselineId: draft.id } : r;
  }
  const r = createBaselineVersion(workspace, { effectiveFrom: copy.effectiveFrom, source: copy.source, items, resourceUnits }, actor, host.now());
  if (!r.ok) return r;
  return { ok: true, workspace: r.workspace, baselineId: r.workspace.baselines.find((b) => b.status === 'draft').id };
}

function stop(text) {
  const box = byId('cd-problem');
  setText(box, text);
  show(box, true);
  show(byId('cd-done'), false);
  announce(text);
}

function finishCopy({ approve }) {
  const wrongVersion = versionProblem();
  if (wrongVersion) {
    stop(`${approve ? K.refused : K.notSaved} ${wrongVersion.text}`);
    wrongVersion.field.focus();
    return;
  }
  const copy = checking;
  const state = D.listState(copy);
  const ready = approve ? state.approvable : state.complete;
  if (!ready) {
    const lead = approve ? K.notApproved : K.keptOnly;
    stop(`${lead} ${joinWords(D.stillNeeded(copy, { forApproval: approve }))}.`);
    focusGap(D.firstGap(copy, { forApproval: approve }));
    return;
  }
  if (copy.example) {
    // The demo's example: nothing changes.
    const done = byId('cd-done');
    setText(byId('cd-done-text'), approve ? K.exampleApprove : K.exampleSave);
    show(byId('cd-done-link'), false);
    show(done, true);
    show(byId('cd-problem'), false);
    announce(byId('cd-done-text').textContent);
    return;
  }
  // Another tab saved the ledger meanwhile: nothing is saved over it.
  if (host.changedElsewhere()) {
    stop(K.changedElsewhere);
    return;
  }
  const workspace = ws();
  const put = intoLedger(workspace, copy);
  if (!put.ok) {
    stop(`${approve ? K.refused : K.notSaved} ${put.reason}`);
    return;
  }
  if (!approve) {
    const problem = host.keep(put.workspace, { draftCopy: { ...copy, baselineId: put.baselineId } });
    checking = { ...copy, baselineId: put.baselineId };
    if (problem) {
      stop(problem);
      return;
    }
    setText(byId('cd-done-text'), K.savedDraft);
    show(byId('cd-done-link'), false);
    show(byId('cd-done'), true);
    show(byId('cd-problem'), false);
    announce(K.savedDraft);
    return;
  }
  // Save and approve in one step, or neither.
  const r = approveBaseline(put.workspace, { baselineId: put.baselineId, today: host.today() }, ownerActor(workspace), host.now());
  if (!r.ok) {
    stop(`${K.refused} ${r.reason}`);
    return;
  }
  const problem = host.keep(r.workspace, { draftCopy: null });
  if (problem) {
    stop(problem);
    return;
  }
  const count = newlyReviewable(workspace, r.workspace, put.baselineId);
  const words = count === 0 ? K.noneWaiting : `${count} ${count === 1 ? K.activityCan : K.activitiesCan}`;
  mem.text = '';
  mem.answer = '';
  mem.changedQuotes.clear();
  mem.editingSource.clear();
  host.go(contractHash(), { text: `${C.version} ${copy.version} ${K.isApproved} ${words}`, review: canReview(r.workspace, actorOf(person())) });
}

// ---------------------------------------------------------------------------
// Settings (#/contract/settings)

const TEXT_FIELDS = Object.freeze([
  ['set-client', 'clientName'],
  ['set-provider', 'providerName'],
  ['set-project', 'projectName'],
  ['set-start', 'contractStart'],
]);

function setUpSettingsPage() {
  for (const [id, key] of TEXT_FIELDS) {
    byId(id).addEventListener('change', (event) => {
      let value = event.currentTarget.value.trim();
      if (key === 'projectName' && value === '') value = ws().settings.clientName; // empty means the customer's name
      saveSettings({ [key]: value }, byId(id), byId(`${id}-problem`));
    });
  }
  byId('set-term').addEventListener('change', (event) => {
    saveSettings({ termYears: Number(event.currentTarget.value) }, event.currentTarget, byId('set-term-problem'));
  });
  // CIP hours: the number, how often they come round, and whether unused hours carry over.
  // The sentence on the absorbed hours is worked out before saving, on a copy of the ledger.
  const allowance = byId('set-allowance');
  allowance.addEventListener('input', () => renderCipEffect());
  allowance.addEventListener('change', () => {
    const n = numberFromText(allowance.value);
    const hours = n === null ? 0 : n;
    if (Number.isNaN(hours)) {
      fieldProblem(byId('set-allowance-problem'), allowance, ST.allowanceBad);
      return;
    }
    saveAllowance({ hours }, allowance, byId('set-allowance-problem'));
  });
  byId('set-allowance-per').addEventListener('change', (event) => {
    const per = event.currentTarget.value;
    const was = allowanceOf(ws().settings);
    const change = { per };
    // "Until the contract year ends" is not offered for a year: it becomes No, and the page says so.
    const becameNo = per === 'year' && was.carryOver === 'contractYear';
    if (becameNo) change.carryOver = 'none';
    saveAllowance(change, event.currentTarget, byId('set-allowance-problem'), becameNo ? ALLOWANCE_WORDS.becameNo : null);
  });
  byId('set-carry').addEventListener('change', (event) => {
    saveAllowance({ carryOver: event.currentTarget.value }, event.currentTarget, byId('set-carry-problem'));
  });
  const rateChange = () => {
    const n = numberFromText(byId('set-rate').value);
    const rate = n === null ? null : { amount: Number.isNaN(n) ? -1 : n, currency: byId('set-currency').value };
    saveSettings({ rate }, byId('set-rate'), byId('set-rate-problem'));
  };
  byId('set-rate').addEventListener('change', rateChange);
  byId('set-currency').addEventListener('change', rateChange);

  // Reviewers
  const list = byId('set-reviewers');
  list.addEventListener('change', (event) => {
    const row = event.target.closest('.set-reviewer');
    if (!row) return;
    const reviewers = readReviewers();
    // One person with two roles: a corrected name must not quietly take away the contract owner's role.
    const before = ws().settings.reviewers[Number(row.dataset.index)];
    const newName = part(row, 'name').value.trim();
    if (event.target === part(row, 'name') && newName !== '' && before && sameName(before.name, ws().settings.admin.name) && !sameName(before.name, newName)) {
      setText(part(row, 'same-text'), `${before.name} ${ST.samePersonStart} ${newName} ${ST.samePersonEnd}`);
      setText(part(row, 'same-yes'), ST.sameYes);
      setText(part(row, 'same-no'), ST.sameNo);
      show(part(row, 'same-ask'), true);
      part(row, 'same-yes').focus();
      return;
    }
    saveSettings({ reviewers }, event.target, part(row, 'problem'));
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-field="same-yes"], [data-field="same-no"]');
    if (!button) return;
    const row = button.closest('.set-reviewer');
    show(part(row, 'same-ask'), false);
    const changes = { reviewers: readReviewers() };
    if (button.dataset.field === 'same-yes') changes.admin = { ...ws().settings.admin, name: part(row, 'name').value.trim() };
    const problem = saveSettings(changes, part(row, 'name'), part(row, 'problem'));
    if (problem) return;
    if (owner()) renderSettings();
    else host.go(contractHash(), ST.saved);
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-field="remove"]');
    if (!button) return;
    const index = Number(button.closest('.set-reviewer').dataset.index);
    const reviewers = ws().settings.reviewers.filter((_, i) => i !== index);
    const problem = saveSettings({ reviewers }, null, part(button.closest('.set-reviewer'), 'problem'));
    if (!problem) {
      renderSettings();
      byId('set-add-reviewer').focus();
    }
  });
  byId('set-add-reviewer').addEventListener('click', (event) => {
    const row = byId('set-new-reviewer-row');
    show(row, row.hidden);
    event.currentTarget.setAttribute('aria-expanded', String(!row.hidden));
    if (!row.hidden) byId('set-new-reviewer').focus();
  });
  byId('set-new-reviewer-add').addEventListener('click', () => {
    const name = byId('set-new-reviewer').value.trim();
    const reviewers = [...ws().settings.reviewers, { name, role: SCREEN.forms.start.reviewerRole ?? 'Reviewer' }];
    const problem = saveSettings({ reviewers }, byId('set-new-reviewer'), byId('set-new-reviewer-problem'));
    if (!problem) {
      byId('set-new-reviewer').value = '';
      show(byId('set-new-reviewer-row'), false);
      renderSettings();
      byId('set-add-reviewer').focus();
    }
  });

  // The contract owner: a new name asks first.
  byId('set-owner-name').addEventListener('change', (event) => askOwner(event.currentTarget.value.trim()));
  byId('set-owner-role').addEventListener('change', (event) => {
    const role = event.currentTarget.value.trim() || ST.owner;
    saveSettings({ admin: { ...ws().settings.admin, role } }, event.currentTarget, byId('set-owner-problem'));
  });
  byId('set-owner-yes').addEventListener('click', () => {
    const name = byId('set-owner-name').value.trim();
    show(byId('set-owner-ask'), false);
    const problem = saveSettings({ admin: { ...ws().settings.admin, name } }, byId('set-owner-name'), byId('set-owner-problem'));
    if (!problem) host.go(contractHash(), ST.saved);
  });
  byId('set-owner-no').addEventListener('click', () => {
    show(byId('set-owner-ask'), false);
    byId('set-owner-name').value = ws().settings.admin.name;
    byId('set-owner-name').focus();
  });

  // Teams
  byId('set-teams').addEventListener('click', (event) => {
    const button = event.target.closest('[data-team]');
    if (!button) return;
    const teams = ws().settings.teams.filter((t) => t !== button.dataset.team);
    const problem = saveSettings({ teams }, null, byId('set-team-problem'));
    if (!problem) {
      renderSettings();
      byId('set-new-team').focus();
    }
  });
  // Enter in a one-line box does what its button does.
  for (const [box, button] of [['set-new-team', 'set-add-team'], ['set-new-reviewer', 'set-new-reviewer-add']]) {
    byId(box).addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      byId(button).click();
    });
  }
  byId('set-add-team').addEventListener('click', () => {
    const team = byId('set-new-team').value.trim();
    const problem = saveSettings({ teams: [...ws().settings.teams, team] }, byId('set-new-team'), byId('set-team-problem'));
    if (!problem) {
      byId('set-new-team').value = '';
      renderSettings();
      byId('set-new-team').focus();
    }
  });
}

/**
 * Save one settings change through updateSettings. A refused value stays in
 * its field with the reason beside it, and is never saved.
 * @returns {string|null} the problem, or null when saved
 */
function saveSettings(changes, field, problemNode) {
  const before = ws();
  const r = updateSettings(before, { changes }, ownerActor(before), host.now());
  if (!r.ok) {
    fieldProblem(problemNode, field, r.reason);
    return r.reason;
  }
  fieldProblem(problemNode, field, '');
  const problem = host.keep(r.workspace);
  host.afterSettings(before, r.workspace);
  if (problem) {
    fieldProblem(problemNode, field, problem);
    return problem;
  }
  announce(ST.saved);
  return null;
}

const sameName = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

function readReviewers() {
  return [...byId('set-reviewers').querySelectorAll('.set-reviewer')].map((row) => {
    const reviewer = { name: part(row, 'name').value.trim(), role: part(row, 'role').value.trim() || SCREEN.forms.start.reviewerRole || 'Reviewer' };
    const team = part(row, 'team').value;
    if (team) reviewer.team = team;
    return reviewer;
  });
}

function askOwner(name) {
  const before = ws();
  const after = structuredClone(before);
  after.settings.admin = { ...after.settings.admin, name };
  if (name === '') {
    // Refused by the settings check, with its reason beside the field.
    saveSettings({ admin: after.settings.admin }, byId('set-owner-name'), byId('set-owner-problem'));
    return;
  }
  const question = ownerQuestion(before, after, host.viewer());
  if (!question) {
    saveSettings({ admin: after.settings.admin }, byId('set-owner-name'), byId('set-owner-problem'));
    return;
  }
  setText(byId('set-owner-ask-text'), question.text);
  setText(byId('set-owner-yes'), ST.ownerYes);
  setText(byId('set-owner-no'), ST.ownerNo);
  show(byId('set-owner-ask'), true);
  byId('set-owner-yes').focus();
}

/** While the hours are typed: what the new number would do to the absorbed hours. */
function renderCipEffect() {
  const box = byId('set-allowance-effect');
  const n = numberFromText(byId('set-allowance').value);
  const hours = n === null ? 0 : n;
  const current = allowanceOf(ws().settings).hours;
  const lines = Number.isNaN(hours) || hours === current ? [] : cipEffect(ws(), { hours });
  setText(box, lines.join(' '));
  show(box, lines.length > 0);
}

/**
 * Save a change to the CIP hours (any of hours, per, carryOver). The sentence
 * on the absorbed hours is worked out first, from the ledger before the change,
 * and stays on screen after saving. A refused change keeps its reason beside the field.
 */
function saveAllowance(change, field, problemNode, note = null) {
  const before = ws();
  const was = allowanceOf(before.settings);
  const next = { ...was, label: before.settings.allowance?.label ?? 'CIP hours', ...change };
  if (next.hours === 0) next.carryOver = 'none';
  if (next.hours === was.hours && next.per === was.per && next.carryOver === was.carryOver) return;
  const lines = cipEffect(before, { hours: next.hours, per: next.per, carryOver: next.carryOver });
  const problem = saveSettings({ allowance: next }, field, problemNode);
  if (problem) {
    renderAllowanceFields();
    return;
  }
  renderAllowanceFields();
  const box = byId('set-allowance-effect');
  setText(box, [note, ...lines].filter(Boolean).join(' '));
  show(box, true);
}

/** The period select, the carry-over choices for that period, and the note on carrying over. Hidden at 0 hours. */
function renderAllowanceFields() {
  const a = allowanceOf(ws().settings);
  fillSelect(byId('set-allowance-per'), ALLOWANCE_PERIODS.map((p) => ({ value: p.value, label: p.label })), a.per);
  fillSelect(byId('set-carry'), carryOverChoices(a.per).map((c) => ({ value: c.value, label: c.label })), a.carryOver);
  show(byId('set-carry-field'), a.hours > 0);
  setText(byId('set-carry-note'), ALLOWANCE_WORDS.noLimit);
  show(byId('set-carry-note'), a.hours > 0 && a.carryOver !== 'none');
}

/** Draw the settings. Returns the heading. */
export function renderSettings() {
  const s = ws().settings;
  setText(byId('settings-heading'), ST.heading);
  setText(byId('settings-back'), C.contractLink);
  byId('set-client').value = s.clientName;
  byId('set-provider').value = s.providerName;
  byId('set-start').value = s.contractStart;
  byId('set-project').value = s.projectName;
  fillSelect(
    byId('set-term'),
    [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? ST.year : ST.years}` })),
    String(s.termYears),
  );
  byId('set-allowance').value = formatNumber(allowanceOf(s).hours);
  renderAllowanceFields();
  byId('set-rate').value = s.rate ? formatNumber(s.rate.amount) : '';
  fillSelect(byId('set-currency'), CURRENCIES.map((c) => ({ value: c, label: c })), s.rate?.currency ?? 'USD');
  for (const id of ['set-client', 'set-provider', 'set-start', 'set-term', 'set-allowance', 'set-carry', 'set-rate', 'set-project', 'set-owner', 'set-team', 'set-new-reviewer']) {
    const problem = byId(`${id}-problem`);
    if (problem) show(problem, false);
  }
  show(byId('set-allowance-effect'), false);

  const teams = [{ value: '', label: ST.noTeam }, ...s.teams.map((t) => ({ value: t, label: t }))];
  byId('set-reviewers').replaceChildren(
    ...s.reviewers.map((r, i) => {
      const row = fromTemplate('set-reviewer-template');
      row.dataset.index = String(i);
      const name = part(row, 'name');
      name.value = r.name;
      name.setAttribute('aria-label', `${ST.reviewer} ${s.reviewers.length > 1 ? i + 1 : ''}`.trim());
      part(row, 'role').value = roleShown(r.role);
      fillSelect(part(row, 'team'), teams, r.team ?? '');
      setText(part(row, 'remove'), ST.removeReviewer);
      part(row, 'remove').setAttribute('aria-label', `${ST.removeReviewer} ${r.name}`);
      // The last reviewer can't be removed.
      show(part(row, 'remove').parentElement, s.reviewers.length > 1);
      return row;
    }),
  );
  byId('set-owner-name').value = s.admin.name;
  byId('set-owner-role').value = roleShown(s.admin.role);
  show(byId('set-owner-ask'), false);
  show(byId('set-add-reviewer'), s.reviewers.length < 5);
  byId('set-add-reviewer').setAttribute('aria-expanded', 'false');
  show(byId('set-new-reviewer-row'), false);

  byId('set-teams').replaceChildren(
    ...teamRows(ws()).map((t) =>
      el('li', {}, [
        el('span', { className: 'settings-team-name', text: t.team }),
        t.hasHours
          ? el('span', { className: 'quiet', text: ST.hasHours })
          : el('button', { className: 'link-button', text: ST.removeTeam, attrs: { type: 'button', 'data-team': t.team, 'aria-label': `${ST.removeTeam} ${t.team}` } }),
      ]),
    ),
  );
  return ST.heading;
}
