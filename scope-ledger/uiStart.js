// The start page and "Start my own ledger".
//
// The start page says what Scope Ledger does, shows the storage line, and
// offers the demo and "Start my own ledger". If a ledger is already saved in
// this browser it offers "Open my ledger" first. If the saved data cannot be
// read it offers "Save a copy" before anything else.
//
// Starting a new ledger never overwrites a saved one without an export
// offered and a clear yes (session.js refuses otherwise).
//
// "Open a file from a colleague" (5c) checks the file first and says what it
// holds. With no ledger in this browser it opens it. With one, it offers
// "Check before you add it to my ledger" (same contract) or replacing the
// ledger, which needs an export offered and a clear yes.

import { SCREEN, STORAGE_LINE, CURRENCIES, ALLOWANCE_PERIODS, ALLOWANCE_WORDS } from './content.js';
import { START_FIELDS, settingsFromStartForm, carryOverChoices, numberFromText } from './forms.js';
import { startNewLedger } from './setup.js';
import { readLedgerFile, aboutText, sameContract } from './files.js';
import { readChosenFiles } from './uiData.js';
import { startExampleView } from './view.js';
import { DEMO_WORKSPACE } from './demo.js';
import { byId, el, show, setText, fillSelect, fieldProblem } from './uiDom.js';

/** The demo activities on the example page: some inside the contract, some beyond it. */
const EXAMPLE_ACTIVITIES = [22, 28, 29, 30, 31];
const EXAMPLE_BLANK_ROWS = 1;

const S = SCREEN.start;
const L = SCREEN.forms.start;
const F = S.file;

let host = null;
let saved = { kind: 'none' }; // what is saved in this browser, as last drawn
let chosen = null; // { file, workspace } from "Open a file from a colleague"

/**
 * Wire the start page and the start form once.
 * @param {object} options onDemo(), onOpen(), onNew(), onSaveCopy(), onExportExisting(),
 *   onStart(workspace, { replace }) → { ok } | { ok: false, needsYes, problem },
 *   onOpenFile(workspace, { replace }) → { ok } | { ok: false, problem },
 *   onCheckFile(file) (opens the saved ledger's Data page with the file checked)
 */
export function setUpStart(options) {
  host = options;
  setText(byId('start-sentence'), S.sentence);
  setText(byId('start-storage-line'), STORAGE_LINE);
  drawExample();
  setText(byId('start-demo'), S.demoButton);
  setText(byId('start-new'), S.newButton);
  setText(byId('start-open-button'), S.openButton);
  setText(byId('start-save-copy'), S.saveCopy);
  byId('start-demo').addEventListener('click', () => host.onDemo());
  byId('start-new').addEventListener('click', () => host.onNew());
  byId('start-open-button').addEventListener('click', () => host.onOpen());
  byId('start-save-copy').addEventListener('click', () => {
    host.onSaveCopy();
    setText(byId('start-copy-saved'), S.copySaved);
    show(byId('start-copy-saved'), true);
    show(byId('start-new'), true);
    show(byId('start-open-file'), true);
  });

  // The start form
  setText(byId('start-ledger-storage'), STORAGE_LINE);
  fillSelect(byId('start-currency'), CURRENCIES.map((c) => ({ value: c, label: c })), CURRENCIES[0]);
  // CIP hours: "a year" is chosen at the start, and No for carrying over.
  fillSelect(byId('start-cip-per'), ALLOWANCE_PERIODS.map((p) => ({ value: p.value, label: p.label })), 'year');
  renderStartCarry('none');
  byId('start-cip-per').addEventListener('change', () => renderStartCarry(byId('start-carry').value));
  byId('start-carry').addEventListener('change', () => renderStartCarry(byId('start-carry').value));
  byId('start-cip').addEventListener('input', () => renderStartCarry(byId('start-carry').value));
  byId('start-more-toggle').addEventListener('click', () => setMore(byId('start-more').hidden));
  byId('start-replace-export').addEventListener('click', () => host.onExportExisting());
  byId('start-submit').addEventListener('click', onSubmit);

  // Open a file from a colleague
  setText(byId('start-open-file'), S.openFile);
  setText(byId('start-file-heading'), F.heading);
  byId('start-open-file').addEventListener('click', () => byId('start-file-input').click());
  byId('start-file-input').addEventListener('change', async (event) => {
    const input = event.currentTarget;
    if (input.files.length === 0) return;
    const [file] = await readChosenFiles(input.files);
    input.value = '';
    showFile(file);
  });
  byId('start-file-open').addEventListener('click', () => openFile(false));
  byId('start-file-check').addEventListener('click', () => host.onCheckFile(chosen.file));
  byId('start-file-export').addEventListener('click', () => host.onExportExisting());
  byId('start-file-replace').addEventListener('click', () => {
    if (!byId('start-file-yes').checked) {
      fileProblem(F.replaceNeedsYes);
      byId('start-file-yes').focus();
      return;
    }
    openFile(true);
  });
  byId('start-file-cancel').addEventListener('click', () => {
    hideFile();
    byId('start-open-file').focus();
  });
}

/** The ledger page beside the text: a few lines of the demo, an empty line and the total. */
function drawExample() {
  const E = S.example;
  const view = startExampleView(DEMO_WORKSPACE, EXAMPLE_ACTIVITIES);
  setText(byId('start-example-caption'), E.caption);
  setText(byId('start-example-date'), E.date);
  setText(byId('start-example-work'), E.work);
  setText(byId('start-example-in'), E.inContract);
  setText(byId('start-example-out'), E.beyond);
  setText(byId('start-example-total-label'), view.totalLabel);
  setText(byId('start-example-total'), view.total);
  setText(byId('start-example-note'), E.note);
  const cells = (r) => [
    el('td', { className: 'lp-date', text: r.date }),
    el('td', { text: r.title }),
    el('td', { className: 'lp-in', text: r.inside }),
    el('td', { className: 'lp-out', text: r.beyond }),
  ];
  const blank = { date: '', title: '', inside: '', beyond: '' };
  byId('start-example-rows').replaceChildren(
    ...view.rows.map((r) => el('tr', {}, cells(r))),
    ...Array.from({ length: EXAMPLE_BLANK_ROWS }, () => el('tr', { className: 'lp-blank', attrs: { 'aria-hidden': 'true' } }, cells(blank))),
  );
}

function hideFile() {
  chosen = null;
  show(byId('start-file'), false);
}

function fileProblem(text) {
  setText(byId('start-file-problem'), text ?? '');
  show(byId('start-file-problem'), Boolean(text));
}

/** Say what the chosen file holds, and what can be done with it here. */
function showFile(file) {
  const r = readLedgerFile(file);
  chosen = r.ok ? { file, workspace: r.workspace } : null;
  setText(byId('start-file-name'), `${F.chosen} ${file.name}`);
  setText(byId('start-file-about'), r.ok ? `${capital(aboutText(r.workspace))}.` : '');
  show(byId('start-file-about'), r.ok);
  fileProblem(r.ok ? null : r.problem);
  const hasLedger = saved.kind === 'saved';
  show(byId('start-file-new'), r.ok && !hasLedger);
  show(byId('start-file-saved'), r.ok && hasLedger);
  if (r.ok && hasLedger) {
    const same = sameContract(saved.session.workspace, r.workspace);
    setText(byId('start-file-saved-text'), `${F.saved} ${saved.name}.`);
    setText(byId('start-file-check-text'), F.checkText);
    show(byId('start-file-same'), same);
    setText(byId('start-file-other'), F.otherContract);
    show(byId('start-file-other'), !same);
    setText(byId('start-file-replace-text'), F.replaceText);
    byId('start-file-yes').checked = false;
  }
  show(byId('start-file'), true);
  byId('start-file-heading').focus();
}

const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function openFile(replace) {
  if (!chosen) return;
  const r = host.onOpenFile(chosen.workspace, { replace });
  if (!r.ok) fileProblem(r.problem);
}

/**
 * Draw the start page for what is saved in this browser (see savedLedger in session.js).
 * @param {{ kind: string, name?: string, problem?: string }} saved
 * @param {{ copySaved?: boolean }} [options]
 */
export function renderStart(current, { copySaved = false, flash = null } = {}) {
  saved = current;
  const unreadable = saved.kind === 'unreadable';
  setText(byId('start-flash'), flash ?? '');
  show(byId('start-flash'), Boolean(flash));
  hideFile();
  show(byId('start-unreadable'), unreadable);
  if (unreadable) setText(byId('start-unreadable-text'), saved.problem);
  show(byId('start-copy-saved'), unreadable && copySaved);
  show(byId('start-blocked'), saved.kind === 'blocked');
  setText(byId('start-blocked'), S.blocked);
  show(byId('start-open'), saved.kind === 'saved');
  if (saved.kind === 'saved') setText(byId('start-open-name'), `${S.openName} ${saved.name}`);
  // "Open my ledger" comes first when there is one; the demo button is then not the main one.
  byId('start-demo').classList.toggle('button-primary', saved.kind !== 'saved');
  byId('start-demo').classList.toggle('button-outline', saved.kind === 'saved');
  // Unreadable data: "Save a copy" before anything else. A blocked store cannot keep a ledger.
  show(byId('start-new'), saved.kind === 'none' || saved.kind === 'saved' || (unreadable && copySaved));
  show(byId('start-open-file'), saved.kind === 'none' || saved.kind === 'saved' || (unreadable && copySaved));
}

// ---------------------------------------------------------------------------
// Start my own ledger

/**
 * The carry-over question: its choices follow the period ("until the contract
 * year ends" is not offered for a year: it becomes No, and the page says so),
 * hidden while there are no CIP hours, with the note on limits when a carry-over is chosen.
 */
function renderStartCarry(wanted) {
  const per = byId('start-cip-per').value || 'year';
  const choices = carryOverChoices(per);
  const becameNo = wanted === 'contractYear' && !choices.some((c) => c.value === wanted);
  const value = choices.some((c) => c.value === wanted) ? wanted : 'none';
  fillSelect(byId('start-carry'), choices.map((c) => ({ value: c.value, label: c.label })), value);
  const hours = numberFromText(byId('start-cip').value);
  show(byId('start-carry-field'), typeof hours === 'number' && hours > 0);
  const note = becameNo ? ALLOWANCE_WORDS.becameNo : value !== 'none' ? ALLOWANCE_WORDS.noLimit : '';
  setText(byId('start-carry-note'), note);
  show(byId('start-carry-note'), note !== '');
}

function setMore(open) {
  const toggle = byId('start-more-toggle');
  toggle.setAttribute('aria-expanded', String(open));
  setText(toggle, open ? L.moreHide : L.moreShow);
  show(byId('start-more'), open);
}

/**
 * Draw the start form. If a ledger (or unreadable data) is saved here, say so
 * at the top, with an export and the box to say yes.
 * @param {{ kind: string, name?: string }} saved
 */
export function renderStartLedger(saved) {
  setText(byId('start-ledger-back'), L.back);
  setText(byId('start-ledger-heading'), L.heading);
  for (const f of Object.values(START_FIELDS)) fieldProblem(byId(`${f.id}-problem`), byId(f.id), null);
  show(byId('start-problem'), false);
  const replacing = saved.kind === 'saved' || saved.kind === 'unreadable';
  show(byId('start-replace'), replacing);
  byId('start-replace-yes').checked = false;
  if (replacing) {
    setText(byId('start-replace-text'), host.replaceText(saved));
    setText(byId('start-replace-export'), saved.kind === 'unreadable' ? S.saveCopy : SCREEN.saving.exportBackup);
  }
  setMore(!byId('start-more').hidden);
}

function readValues() {
  const value = (key) => byId(START_FIELDS[key].id).value;
  return Object.fromEntries(Object.keys(START_FIELDS).map((key) => [key, value(key)]));
}

function onSubmit() {
  for (const f of Object.values(START_FIELDS)) fieldProblem(byId(`${f.id}-problem`), byId(f.id), null);
  show(byId('start-problem'), false);

  const { settings, problems } = settingsFromStartForm(readValues());
  if (problems.length > 0) {
    for (const p of problems) {
      const f = START_FIELDS[p.key];
      fieldProblem(byId(`${f.id}-problem`), byId(f.id), p.message);
      if (!f.needed) setMore(true);
    }
    setText(byId('start-problem'), L.notStarted);
    show(byId('start-problem'), true);
    byId(START_FIELDS[problems[0].key].id).focus();
    return;
  }
  const started = startNewLedger(settings);
  if (!started.ok) {
    setText(byId('start-problem'), `${L.notStarted} ${started.reason}`);
    show(byId('start-problem'), true);
    return;
  }
  const replace = byId('start-replace-yes').checked;
  const r = host.onStart(started.workspace, { replace });
  if (!r.ok) {
    if (r.needsYes) {
      show(byId('start-replace'), true);
      setText(byId('start-replace-text'), r.problem);
      setText(byId('start-problem'), L.replaceNeedsYes);
      show(byId('start-problem'), true);
      byId('start-replace-yes').focus();
      return;
    }
    setText(byId('start-problem'), `${L.notStarted} ${r.problem}`);
    show(byId('start-problem'), true);
  }
}
