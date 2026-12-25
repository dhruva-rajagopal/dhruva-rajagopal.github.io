// The Data page and "Check before you add" (design/data-page-reference.html
// and design/check-files-reference.html).
//
// Data: back up this ledger ("Export my work" for a lead), bring the teams'
// files together, download for Excel, "Working as a team", and replace or
// erase this ledger. Check before you add: its own screen, in place of the
// Data page, that shows what the chosen files would change.
//
// Nothing is saved here. Every change goes back to ui.js (host.add,
// host.replace, host.erase), which keeps it through session.js: in memory
// for the demo, saved in this browser otherwise. Checking files changes
// nothing until the person presses "Add this work to my ledger"; Cancel, the
// "Data" link and leaving the page all leave the ledger exactly as it was.

import { SCREEN } from './content.js';
import {
  MAX_FILE_BYTES,
  backupParts,
  exportedText,
  csvDownload,
  checkFiles,
  checkView,
  barLengths,
  replaceCheck,
  eraseNameMatches,
  holdsText,
} from './files.js';
import { demoExampleFiles } from './demoFiles.js';
import { dataHash, checkHash } from './view.js';
import { byId, el, arrowHead, show, setText, download, announce } from './uiDom.js';

const D = SCREEN.data;
const C = D.check;

let host = null;
const state = { files: null, check: null, replace: null };

/** The chosen files as the checks read them: { name, size, text }. Large files are not read. */
export async function readChosenFiles(fileList) {
  return Promise.all(
    [...fileList].map(async (file) => {
      if (file.size > MAX_FILE_BYTES) return { name: file.name, size: file.size, text: null };
      try {
        return { name: file.name, size: file.size, text: await file.text() };
      } catch {
        return { name: file.name, size: file.size, text: null };
      }
    }),
  );
}

/**
 * Wire both screens once.
 * @param {object} options workspace(), person(), demo(), now(), today(), timeZone(),
 *   backup(), exportBackup() → { fileName, problem? }, go(hash),
 *   add(workspace, { backupFirst, added }) → problem|null (on success ui.js opens the list),
 *   replace(workspace) → problem|null, erase() → problem|null
 */
export function setUpData(options) {
  host = options;
  setText(byId('data-heading'), D.heading);
  setText(byId('data-add-text'), D.add.text);
  setText(byId('data-add-note'), D.add.note);
  setText(byId('data-examples-text'), D.add.examplesText);
  setText(byId('data-backup-demo'), D.backup.demo);
  setText(byId('data-team-storage'), D.team.storage);
  byId('data-team-steps').replaceChildren(
    ...D.team.steps.map(([title, text], i) =>
      el('li', {}, [el('span', { className: 'team-step-number', text: String(i + 1), attrs: { 'aria-hidden': 'true' } }), el('span', {}, [el('strong', { text: title }), el('span', { text })])]),
    ),
  );

  byId('data-export').addEventListener('click', onExport);

  // Choose files, or drop them on the page.
  byId('data-choose-files').addEventListener('click', () => byId('data-files').click());
  byId('data-files').addEventListener('change', async (event) => {
    const input = event.currentTarget;
    if (input.files.length === 0) return;
    const files = await readChosenFiles(input.files);
    input.value = ''; // the same files can be chosen again
    startCheck(files);
  });
  setUpDrop();
  byId('data-try-examples').addEventListener('click', () => startCheck(demoExampleFiles()));

  byId('csv-download').addEventListener('click', () => {
    const file = csvDownload(host.workspace(), byId('csv-what').value, byId('csv-format').value, {
      date: host.today(),
      demo: host.demo(),
      audience: byId('csv-audience').value,
    });
    download(file);
    setText(byId('csv-done'), `${D.csv.downloaded} ${file.fileName}.`);
    show(byId('csv-done'), true);
  });

  byId('data-choose-replace').addEventListener('click', () => byId('data-replace-file').click());
  byId('data-replace-file').addEventListener('change', async (event) => {
    const input = event.currentTarget;
    if (input.files.length === 0) return;
    const [file] = await readChosenFiles(input.files);
    input.value = '';
    showReplace(file);
  });
  byId('data-replace-export').addEventListener('click', onExport);
  byId('data-replace-go').addEventListener('click', onReplace);
  byId('data-replace-cancel').addEventListener('click', () => {
    clearReplace();
    byId('data-choose-replace').focus();
  });

  byId('data-erase-open').addEventListener('click', () => {
    const open = byId('data-erase-box').hidden;
    clearReplace();
    showErase(open);
    if (open) byId('data-erase-name').focus();
  });
  byId('data-erase-export').addEventListener('click', onExport);
  byId('data-erase').addEventListener('click', onErase);

  byId('check-add').addEventListener('click', onAdd);
  byId('check-cancel').addEventListener('click', () => {
    clearCheck();
    host.go(dataHash(), D.add.cancelled);
  });
}

// ---------------------------------------------------------------------------
// Data

/**
 * Draw the Data page.
 * @param {{ fresh?: boolean, flash?: string|null }} options fresh: arriving from
 *   another screen, so earlier messages and open confirmations are cleared
 */
export function renderData({ fresh = false, flash: message = null } = {}) {
  clearCheck(); // a check is open only on its own screen
  if (fresh) {
    clearReplace();
    showErase(false);
    show(byId('data-export-done'), false);
    show(byId('csv-done'), false);
  }
  const demo = host.demo();
  const lead = host.person()?.kind === 'lead';
  renderBackupLine();
  setText(byId('data-export'), lead ? D.backup.leadButton : D.backup.button);
  setText(byId('data-lead-text'), D.backup.leadText);
  show(byId('data-lead-text'), lead);
  show(byId('data-backup-demo'), demo);
  show(byId('data-examples'), demo);
  // Replace and erase are for a ledger saved in this browser: the demo has neither.
  show(byId('data-replace-section'), !demo);
  setText(byId('data-flash'), message ?? '');
  show(byId('data-flash'), Boolean(message));
}

function renderBackupLine() {
  const { lead, rest } = backupParts(host.backup(), { now: host.now(), timeZone: host.timeZone() });
  setText(byId('data-backup-lead'), lead);
  setText(byId('data-backup-rest'), rest);
}

function onExport() {
  const r = host.exportBackup();
  const done = byId('data-export-done');
  setText(done, r.problem ? `${exportedText(r.fileName)} ${r.problem}` : exportedText(r.fileName));
  show(done, true);
  renderBackupLine();
}

/** Dropping files anywhere on the Data page checks them, as "Choose files" does. */
function setUpDrop() {
  const onData = () => !byId('screen-data').hidden;
  const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
  const zone = byId('data-drop');
  let depth = 0;
  const done = () => {
    depth = 0;
    zone.classList.remove('is-dropping');
    setText(byId('data-drop-text'), D.add.drop);
  };
  document.addEventListener('dragenter', (event) => {
    if (!onData() || !hasFiles(event)) return;
    event.preventDefault();
    depth += 1;
    zone.classList.add('is-dropping');
    setText(byId('data-drop-text'), D.add.dropping);
  });
  document.addEventListener('dragover', (event) => {
    if (!onData() || !hasFiles(event)) return;
    event.preventDefault(); // without this the browser opens the file instead
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', (event) => {
    if (!onData() || !hasFiles(event)) return;
    depth -= 1;
    if (depth <= 0) done();
  });
  document.addEventListener('drop', async (event) => {
    if (!onData() || !hasFiles(event)) return;
    event.preventDefault();
    done();
    const files = await readChosenFiles(event.dataTransfer.files);
    if (files.length > 0) startCheck(files);
  });
}

// ---------------------------------------------------------------------------
// Replace this ledger with a file

function clearReplace() {
  state.replace = null;
  show(byId('data-replace'), false);
  show(byId('data-replace-problem'), false);
  byId('data-replace-yes').checked = false;
}

function showReplace(file) {
  clearReplace();
  showErase(false);
  const r = replaceCheck(host.workspace(), file);
  if (!r.ok) {
    setText(byId('data-replace-problem'), `${file.name}: ${r.problem}`);
    show(byId('data-replace-problem'), true);
    byId('data-choose-replace').focus();
    return;
  }
  state.replace = r;
  setText(byId('data-replace-name'), file.name);
  setText(byId('data-replace-lose'), r.lose);
  setText(byId('data-replace-gets'), r.gets);
  setText(byId('data-replace-other'), D.replace.otherContract);
  show(byId('data-replace-other'), r.otherContract);
  setText(byId('data-replace-export'), D.replace.exportFirst);
  show(byId('data-replace'), true);
  byId('data-replace-lose').focus();
}

function onReplace() {
  if (!state.replace) return;
  if (!byId('data-replace-yes').checked) {
    setText(byId('data-replace-problem'), D.replace.needsYes);
    show(byId('data-replace-problem'), true);
    byId('data-replace-yes').focus();
    return;
  }
  const problem = host.replace(state.replace.workspace);
  clearReplace();
  renderData({ fresh: true, flash: problem ?? (host.demo() ? D.replace.demoDone : D.replace.done) });
  byId('data-heading').focus();
}

// ---------------------------------------------------------------------------
// Erase

function showErase(open) {
  const box = byId('data-erase-box');
  show(box, open);
  byId('data-erase-open').setAttribute('aria-expanded', String(open));
  show(byId('data-erase-problem'), false);
  if (!open) {
    byId('data-erase-name').value = '';
    return;
  }
  const ws = host.workspace();
  setText(byId('data-erase-count'), `${D.erase.erases} ${holdsText(ws)} ${D.erase.fromBrowser}`);
  setText(byId('data-erase-export-text'), D.erase.exportFirst);
  setText(byId('data-erase-label'), `${D.erase.label} ${ws.settings.projectName}`);
}

function onErase() {
  const problemNode = byId('data-erase-problem');
  if (!eraseNameMatches(byId('data-erase-name').value, host.workspace().settings.projectName)) {
    setText(problemNode, D.erase.wrongName);
    show(problemNode, true);
    byId('data-erase-name').focus();
    return;
  }
  const problem = host.erase();
  if (problem) {
    setText(problemNode, problem);
    show(problemNode, true);
  }
}

// ---------------------------------------------------------------------------
// Check before you add

function clearCheck() {
  state.files = null;
  state.check = null;
}

/** Check the files against the ledger on screen. Nothing is saved. */
export function prepareCheck(files) {
  const person = host.person();
  state.files = files;
  state.check = checkFiles(host.workspace(), files, {
    now: host.now(),
    by: { name: person.name, role: 'File merge' },
    newId: () => globalThis.crypto.randomUUID(),
  });
}

/** Check the files, then show "Check before you add" in place of the Data page. */
function startCheck(files) {
  prepareCheck(files);
  host.go(checkHash());
}

/**
 * Draw "Check before you add". Returns false when no files are open (after a
 * reload, or Forward after leaving it): the caller then shows the Data page.
 */
export function renderCheck() {
  if (!state.check) return false;
  const v = checkView(state.check, { today: host.today() });
  setText(byId('check-back'), C.back);
  setText(byId('check-overview-lead'), v.overview.lead);
  setText(byId('check-overview-rest'), v.overview.rest);
  byId('check-file-rows').replaceChildren(...v.files.map(fileRow));

  renderList('check-attention', v.attention);
  renderList('check-new', v.newWork);
  setText(byId('check-drafts'), v.draftsNote ?? '');
  show(byId('check-drafts'), Boolean(v.draftsNote));
  if (v.draftsNote) show(byId('check-new'), true);
  renderList('check-decisions', v.decisions);

  show(byId('check-totals'), v.canAdd);
  show(byId('check-problem'), false);
  show(byId('check-keep-field'), v.canAdd);
  show(byId('check-add'), v.canAdd);
  byId('check-keep-backup').checked = true;
  if (v.canAdd) renderTotals(v.totals);
  announce(`${v.overview.lead} ${v.overview.rest}`);
  return true;
}

const cell = (label, text, className) => el('td', { className, text, attrs: { 'data-label': label } });

function fileRow(f) {
  const result = el('td', { className: `check-result result-${f.result.kind}`, attrs: { 'data-label': C.result } }, [
    ...(f.result.lead ? [el('strong', { text: f.result.lead })] : []),
    ...(f.result.lead && f.result.text ? [document.createTextNode(' ')] : []),
    ...(f.result.text ? [document.createTextNode(f.result.text)] : []),
  ]);
  return el('tr', {}, [
    el('th', { className: 'check-file', text: f.label, attrs: { scope: 'row', title: f.name } }),
    cell(C.newActivities, f.newActivities === null ? '' : String(f.newActivities), 'num'),
    cell(C.hours, f.hoursText, 'num check-hours'),
    cell(C.drafts, f.drafts === null ? '' : String(f.drafts), 'num'),
    result,
  ]);
}

/** One section's rows: number, title with what happened, where it came from, and hours. */
function renderList(sectionId, rows) {
  show(byId(sectionId), rows.length > 0);
  byId(`${sectionId}-list`).replaceChildren(
    ...rows.map((r) =>
      el('li', {}, [
        el('span', { className: 'check-number', text: r.display }),
        el('span', { className: 'check-what' }, [
          ...(r.title ? [el('strong', { className: 'check-title', text: r.title })] : []),
          ...(r.text || r.note ? [el('span', { className: 'check-note', text: r.text ?? r.note })] : []),
        ]),
        el('span', { className: 'check-from', text: r.from }),
        el('strong', { className: 'check-row-hours', text: r.hours }),
      ]),
    ),
  );
}

/** Waiting for review and absorbed, now and after adding, against the contract line, on one scale. */
function renderTotals(totals) {
  const box = byId('check-totals-rows');
  box.replaceChildren();
  const groups = [totals.rows.slice(0, 2), totals.rows.slice(2, 4)];
  for (const group of groups) {
    box.append(
      el(
        'div',
        { className: 'check-total-group' },
        group.map((r) =>
          el('div', { className: 'check-total' }, [
            el('span', { className: 'check-total-label', text: r.label }),
            el('span', { className: 'check-total-contract', attrs: { 'aria-hidden': 'true' } }),
            el('span', { className: 'check-total-bar' }, [el('span', { className: 'bar', attrs: { 'aria-hidden': 'true' } }), el('strong', { className: 'hours', text: r.text })]),
          ]),
        ),
      ),
    );
  }
  setText(byId('check-totals-note'), totals.note ?? '');
  show(byId('check-totals-note'), Boolean(totals.note));
  sizeTotals(totals);
}

/** Bar lengths share one scale, set by the longest bar, and each number fits beside its bar. */
export function sizeTotals(totals = null) {
  const box = byId('check-totals-rows');
  const space = box.querySelector('.check-total-bar');
  if (!space || !state.check) return;
  const rows = totals ?? checkView(state.check, { today: host.today() }).totals;
  const maxPx = Math.max(40, space.clientWidth - 110);
  const lengths = barLengths(
    rows.rows.map((r) => r.hours),
    maxPx,
  );
  box.querySelectorAll('.check-total').forEach((node, i) => {
    const r = rows.rows[i];
    const bar = node.querySelector('.bar');
    bar.replaceChildren();
    show(bar, lengths[i] > 0);
    if (lengths[i] === 0) return;
    bar.style.width = `${lengths[i]}px`;
    const body = el('span', { className: `bar-segment bar-${r.kind}` });
    bar.append(body, arrowHead(r.kind));
  });
}

function onAdd() {
  const c = state.check;
  if (!c?.changed) return;
  const problemNode = byId('check-problem');
  // The ledger on this page changed after the check: never add a stale result.
  if (host.workspace() !== c.base) {
    setText(problemNode, C.otherTab);
    show(problemNode, true);
    return;
  }
  const v = checkView(c, { today: host.today() });
  const problem = host.add(c.workspace, { backupFirst: byId('check-keep-backup').checked, added: v.added });
  if (problem) {
    // Nothing more can be added from this check: the reason stays on screen.
    setText(problemNode, problem);
    show(problemNode, true);
    show(byId('check-add'), false);
    show(byId('check-keep-field'), false);
  }
  clearCheck();
}

/** Whether "Check before you add" has files open (for the window resizing). */
export const checkOpen = () => state.check !== null;
