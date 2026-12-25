// "Add my team's hours": a pop-up on the reading page of a draft, submitted or
// sent-back activity, and from "This may already be logged". It shows each
// team's hours so far, the person's own lines, and how the total changes.
// Nothing is saved until "Add these hours".

import { SCREEN, PHASES } from './content.js';
import { addEffortLine } from './history.js';
import { joinView, newRow, actorOf, joinAddedText } from './forms.js';
import { activityHash } from './view.js';
import { byId, el, show, setText, openDialog, fromTemplate, part, fillSelect } from './uiDom.js';

const J = SCREEN.forms.join;
const A = SCREEN.forms.activity;

let app = null;
let state = null;

/**
 * Wire the pop-up once.
 * @param {object} host workspace(), person(), today(), now(), keep(workspace), go(hash), flash(text), rerender()
 */
export function setUpJoin(host) {
  app = host;
  const dialog = byId('dialog-join');
  setText(byId('join-add-line'), J.addLine);
  setText(byId('join-save'), J.save);
  setText(byId('join-cancel'), J.cancel);
  byId('join-add-line').addEventListener('click', () => {
    const activity = app.workspace().activities.find((a) => a.id === state.activityId);
    const row = newRow(activity.type, state.rows, app.today());
    state.rows.push(row);
    byId('join-rows').append(rowNode(row, activity.type));
    numberRows();
    refresh();
    part(row.node, 'line-date').focus();
  });
  byId('join-cancel').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (state && !state.saved) state.onCancel?.();
  });
  byId('join-save').addEventListener('click', onSave);
}

/**
 * Open the pop-up for an activity.
 * @param {string} activityId
 * @param {HTMLElement} opener focus goes back here when the pop-up closes
 * @param {{ onCancel?: () => void }} [options]
 */
export function openJoin(activityId, opener, { onCancel } = {}) {
  const ws = app.workspace();
  const activity = ws.activities.find((a) => a.id === activityId);
  if (!activity) return;
  state = { activityId, rows: [], saved: false, onCancel };
  state.rows.push(newRow(activity.type, [], app.today()));
  byId('join-rows').replaceChildren(...state.rows.map((r) => rowNode(r, activity.type)));
  numberRows();
  show(byId('join-problem'), false);
  refresh();
  openDialog(byId('dialog-join'), opener);
  part(state.rows[0].node, 'line-hours-each').focus();
}

function rowNode(row, type) {
  const node = fromTemplate('line-template');
  node.classList.add('join-row');
  row.node = node;
  part(node, 'line-date').value = row.date;
  fillSelect(part(node, 'line-phase'), (PHASES[type] ?? []).map((p) => ({ value: p, label: p })), row.phase);
  part(node, 'line-people').value = row.people;
  part(node, 'line-hours-each').value = row.hoursEach;
  // The pop-up keeps to the four needed values; a note can be added on the activity later.
  part(node, 'line-add-note').hidden = true;
  part(node, 'line-hours').hidden = true;
  node.addEventListener('input', () => {
    row.date = part(node, 'line-date').value;
    row.phase = part(node, 'line-phase').value;
    row.people = part(node, 'line-people').value;
    row.hoursEach = part(node, 'line-hours-each').value;
    refresh();
  });
  part(node, 'line-remove').addEventListener('click', () => {
    state.rows.splice(state.rows.indexOf(row), 1);
    node.remove();
    numberRows();
    refresh();
    byId('join-add-line').focus();
  });
  return node;
}

function numberRows() {
  state.rows.forEach((row, i) => {
    const n = state.rows.length > 1 ? `, line ${i + 1}` : '';
    part(row.node, 'line-date').setAttribute('aria-label', `${A.lineDate}${n}`);
    part(row.node, 'line-phase').setAttribute('aria-label', `${A.linePhase}${n}`);
    part(row.node, 'line-people').setAttribute('aria-label', `${A.linePeople}${n}`);
    part(row.node, 'line-hours-each').setAttribute('aria-label', `${A.lineHoursEach}${n}`);
    part(row.node, 'line-remove').setAttribute('aria-label', `${A.lineRemove}${n}`);
    part(row.node, 'line-remove').hidden = state.rows.length === 1;
  });
}

function refresh() {
  const v = joinView(app.workspace(), state.activityId, app.person(), state.rows);
  setText(byId('join-heading'), v.heading);
  setText(byId('join-activity'), v.activity);
  byId('join-teams').replaceChildren(
    ...(v.teams.length
      ? v.teams.map((t) => el('span', { className: 'join-team' }, [document.createTextNode(t.name), el('br'), el('strong', { text: t.text })]))
      : [el('span', { text: v.noHoursYet })]),
  );
  byId('join-sum').replaceChildren(el('strong', { text: v.mineText }), document.createTextNode(` ${v.goesText}`));
  return v;
}

function onSave() {
  const v = refresh();
  let firstBad = null;
  v.results.forEach((r, i) => {
    const row = state.rows[i];
    const text = r.valid ? null : r.complete ? Object.values(r.problems)[0] : J.incomplete;
    const node = part(row.node, 'line-problem');
    setText(node, text ?? '');
    show(node, Boolean(text));
    if (text && !firstBad) firstBad = row;
  });
  if (!v.allValid) {
    setText(byId('join-problem'), J.fixRows);
    show(byId('join-problem'), true);
    (firstBad ? part(firstBad.node, 'line-hours-each') : byId('join-add-line')).focus();
    return;
  }
  // All lines or none: try them on a copy, and keep the result only if every one is accepted.
  let next = app.workspace();
  const actor = actorOf(app.person());
  for (const r of v.results) {
    const result = addEffortLine(next, { activityId: state.activityId, line: r.line }, actor, app.now());
    if (!result.ok) {
      setText(byId('join-problem'), `${J.fixRows} ${result.reason}`);
      show(byId('join-problem'), true);
      return;
    }
    next = result.workspace;
  }
  state.saved = true;
  app.keep(next);
  const activity = next.activities.find((a) => a.id === state.activityId);
  app.flash(joinAddedText(v.mineText, activity.number));
  byId('dialog-join').close();
  app.go(activityHash(activity.number));
}
