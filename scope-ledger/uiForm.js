// The New activity form, also used to edit a draft or a sent-back activity.
// What is valid, what is needed and what each field saves to all come from
// forms.js, history.js and model.js. This file only reads the fields and shows
// the answers. Text goes in only through textContent.
//
// Nothing is saved until the draft is created: when the title is valid, the
// person has moved to another field, and no "This may already be logged"
// notice is waiting for an answer. After that every field saves when the
// person leaves it. An invalid value is never saved and never thrown away.

import { SCREEN, TYPES, PHASES, REASON_CODES, SERVICE_CATEGORIES, CHANNELS, IN_CATALOGUE, CHANGE_TYPES, EVIDENCE_TYPES } from './content.js';
import { isLive, lineHours, displayNumber } from './model.js';
import { createActivity, editField, changeType, addEffortLine, editEffortLine, removeEffortLine, submit, identify } from './history.js';
import { instantCheck } from './instantCheck.js';
import { formatNumber } from './reports.js';
import {
  blankActivityValues,
  valuesFromActivity,
  moreDetailsHaveValues,
  fieldChange,
  fieldHasValue,
  AFTER_CREATE_FIELDS,
  shouldCreateDraft,
  titleIsValid,
  lineFromRow,
  rowHours,
  newRow,
  typeChangeOutcome,
  isPossibleDuplicate,
  submitChecklist,
  unsavedValues,
  newEvidence,
  evidenceGap,
  submittedText,
  draftSaveLine,
  asideBarPx,
  similarNotice,
  dismissKey,
  actorOf,
  hoursSoFar,
} from './forms.js';
import { activityHash, activitiesHash, longDate, clockTime } from './view.js';
import { byId, el, show, setText, announce, fromTemplate, part, fillSelect, fieldProblem, arrowHead } from './uiDom.js';

const A = SCREEN.forms.activity;
const N = SCREEN.forms.notice;

/** Form fields: the value's name in forms.js → the field on the page. */
const FIELDS = Object.freeze({
  title: 'af-title',
  description: 'af-description',
  reasonCode: 'af-reason',
  requester: 'af-requester',
  requestDate: 'af-request-date',
  proof: 'af-proof',
  serviceCategory: 'af-category',
  channel: 'af-channel',
  inCatalogue: 'af-catalogue',
  changeType: 'af-change-type',
  rfcs: 'af-rfcs',
  tickets: 'af-tickets',
  windowStart: 'af-window-start',
  windowEnd: 'af-window-end',
  volumeCount: 'af-volume-count',
  volumeUnit: 'af-volume-unit',
  sprint: 'af-sprint',
});

/** What each value saves as (see fieldChange in forms.js). */
const SAVES_AS = Object.freeze({
  title: 'title',
  description: 'description',
  reasonCode: 'reasonCode',
  requester: 'requester',
  requestDate: 'requestDate',
  proof: 'evidence',
  serviceCategory: 'serviceCategory',
  channel: 'channel',
  inCatalogue: 'inCatalogue',
  changeType: 'changeType',
  rfcs: 'rfcs',
  tickets: 'tickets',
  windowStart: 'window',
  windowEnd: 'window',
  volumeCount: 'volume',
  volumeUnit: 'volume',
  sprint: 'sprint',
});

/** Where a saved value's problem is shown, and which field it marks. */
const PROBLEMS = Object.freeze({
  title: ['af-title-problem', 'af-title'],
  type: ['af-type-problem', null],
  description: ['af-description-problem', 'af-description'],
  reasonCode: ['af-reason-problem', 'af-reason'],
  requester: ['af-requester-problem', 'af-requester'],
  requestDate: ['af-request-date-problem', 'af-request-date'],
  evidence: ['af-evidence-problem', null],
  serviceCategory: ['af-category-problem', 'af-category'],
  channel: ['af-channel-problem', 'af-channel'],
  inCatalogue: ['af-catalogue-problem', 'af-catalogue'],
  changeType: ['af-change-type-problem', 'af-change-type'],
  rfcs: ['af-rfcs-problem', 'af-rfcs'],
  tickets: ['af-tickets-problem', 'af-tickets'],
  window: ['af-window-problem', 'af-window-start'],
  volume: ['af-volume-problem', 'af-volume-count'],
  sprint: ['af-sprint-problem', 'af-sprint'],
  sprintImpact: ['af-sprint-impact-problem', null],
});

/** Values saved together when the focus leaves their group, not on each field. */
const GROUPED = new Set(['windowStart', 'windowEnd', 'volumeCount', 'volumeUnit']);

let app = null;
let form = null;
let rowKey = 0;
let noticeTimer = null;
let hintTimer = null;

const ws = () => app.workspace();
/** Whether the form is the open screen. A timer or a late event after leaving it does nothing. */
const isOpen = () => form !== null && !form.closed && Boolean(app.workspace());
const actor = () => actorOf(app.person());
const teamOf = () => identify(ws(), actor())?.team ?? '';

// ---------------------------------------------------------------------------
// Set up once

/**
 * Wire the form once.
 * @param {object} host what the page shell provides: workspace(), person(), demo(),
 *   today(), now(), timeZone(), keep(workspace), setAddress(hash), go(hash),
 *   flash(text), openJoin(activityId, opener, { onCancel })
 */
export function setUpForm(host) {
  app = host;
  for (const [key, id] of Object.entries(FIELDS)) {
    const field = byId(id);
    field.addEventListener('input', () => {
      form.values[key] = field.value;
      if (key === 'title') onTitleInput();
      if (['title', 'description', 'requester', 'proof', 'requestDate'].includes(key)) refreshAside();
    });
    field.addEventListener('change', () => {
      if (!isOpen()) return;
      form.values[key] = field.value;
      if (!GROUPED.has(key)) saveValue(SAVES_AS[key]);
    });
  }
  byId('af-title').addEventListener('blur', () => {
    if (!isOpen()) return;
    form.leftTitle = true;
    updateNotice();
    maybeCreateDraft();
  });
  for (const fieldset of [byId('af-window-start').closest('fieldset'), byId('af-volume-count').closest('fieldset')]) {
    const name = fieldset.contains(byId('af-window-start')) ? 'window' : 'volume';
    fieldset.addEventListener('focusout', (event) => {
      if (!fieldset.contains(event.relatedTarget)) saveValue(name);
    });
  }
  for (const type of TYPES) {
    const radio = byId(`af-type-${type.toLowerCase()}`);
    setText(byId(`af-type-hint-${type.toLowerCase()}`), A.typeHints[type]);
    radio.addEventListener('change', () => {
      if (radio.checked) onTypeChange(type);
    });
  }

  fillSelect(byId('af-reason'), [{ value: '', label: A.reasonNone }, ...REASON_CODES.map((r) => ({ value: r, label: r }))], '');
  fillSelect(byId('af-category'), [{ value: '', label: A.notChosen }, ...SERVICE_CATEGORIES.map((c) => ({ value: c, label: c }))], '');
  fillSelect(byId('af-channel'), [{ value: '', label: A.notChosen }, ...CHANNELS.map((c) => ({ value: c, label: c }))], '');
  fillSelect(byId('af-catalogue'), [{ value: '', label: A.notChosen }, ...IN_CATALOGUE.map((c) => ({ value: c.value, label: c.label }))], '');
  fillSelect(byId('af-change-type'), [{ value: '', label: A.noChange }, ...CHANGE_TYPES.map((c) => ({ value: c, label: c }))], '');

  byId('af-more-toggle').addEventListener('click', () => setMoreOpen(!form.moreOpen));
  byId('af-add-line').addEventListener('click', () => {
    const row = newFormRow(form.rows);
    form.rows.push(row);
    byId('af-line-rows').append(rowNode(row));
    numberRows();
    refreshAside();
    part(row.node, 'line-date').focus();
  });
  byId('af-add-evidence').addEventListener('click', () => {
    form.values.evidence.push(newEvidence());
    renderEvidence();
    byId('af-evidence-list').lastElementChild?.querySelector('select')?.focus();
  });
  byId('af-add-story').addEventListener('click', () => {
    form.values.sprintImpact.push({ story: '', points: '' });
    renderImpact();
    byId('af-impact-rows').lastElementChild?.querySelector('input')?.focus();
  });
  byId('af-submit').addEventListener('click', onSubmit);

  // Closing the tab, reloading, or switching to another app on a phone: the
  // field still being typed in has not been left, so save it now.
  window.addEventListener('pagehide', saveOpenField);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveOpenField();
  });
}

/** Save the field the person is typing in, if the draft exists. */
function saveOpenField() {
  if (!isOpen() || !form.activityId) return;
  const field = document.activeElement;
  if (!byId('screen-form').contains(field)) return;
  const row = form.rows.find((r) => r.node?.contains(field));
  if (row) {
    saveRow(row);
    return;
  }
  if (byId('af-evidence-list').contains(field)) saveValue('evidence');
  else if (byId('af-impact-rows').contains(field)) saveValue('sprintImpact');
  else {
    const key = Object.keys(FIELDS).find((k) => FIELDS[k] === field.id);
    if (key) saveValue(SAVES_AS[key]);
  }
}

/** Leave the form: save the open field, then stop its timers and ignore late events. */
export function closeForm() {
  if (!form || form.closed) return;
  saveOpenField();
  clearTimeout(noticeTimer);
  clearTimeout(hintTimer);
  form.closed = true;
}

// ---------------------------------------------------------------------------
// Draw the form for a new activity or one that exists

/**
 * Show the form. activity is null for a new one.
 * @returns {string} the heading
 */
export function renderForm({ activity, reviewer = false }) {
  clearTimeout(noticeTimer);
  clearTimeout(hintTimer);
  form = {
    activityId: activity?.id ?? null,
    values: activity ? valuesFromActivity(activity) : blankActivityValues(),
    rows: [],
    leftTitle: Boolean(activity),
    joined: false,
    dismissed: null,
    notice: [],
    refused: new Set(), // fields whose last value could not be saved
    closed: false,
    moreOpen: false,
    savedAt: activity ? clockTime(activity.updatedAt, app.timeZone()) : null,
    // The reviewer editing a submitted activity: any field and any team's lines, no submit.
    reviewer: Boolean(reviewer && activity),
  };
  const team = teamOf();

  for (const [key, id] of Object.entries(FIELDS)) {
    const field = byId(id);
    field.value = form.values[key] ?? '';
    if (field.tagName === 'SELECT' && field.value !== (form.values[key] ?? '')) field.value = '';
  }
  for (const type of TYPES) byId(`af-type-${type.toLowerCase()}`).checked = form.values.type === type;
  for (const [problemId, fieldId] of Object.values(PROBLEMS)) fieldProblem(byId(problemId), fieldId ? byId(fieldId) : null, null);
  show(byId('af-type-change'), false);
  show(byId('af-problem'), false);
  show(byId('af-lines-problem'), false);

  // The reviewer's question stands at the top of a sent-back activity.
  const question = activity?.status === 'sentBack' ? activity.decision : null;
  show(byId('form-question'), Boolean(question));
  if (question) {
    setText(byId('form-question-text'), question.note ?? '');
    setText(byId('form-question-by'), `${question.by?.name ?? ''}, ${longDate(question.on)}`);
  }

  const heading = activity ? `${displayNumber(activity.number)} ${activity.title}` : A.newHeading;
  setText(byId('form-heading'), heading);
  setText(byId('af-hours-heading'), form.reviewer ? A.hoursHeadingReviewer : A.hoursHeading);
  setText(byId('af-lines-intro'), form.reviewer ? A.hoursIntroReviewer : `${A.hoursIntroStart} ${team} ${A.hoursIntroEnd}`);
  renderReviewerParts(activity);

  // Effort: this team's live lines to edit, other teams' lines to read. The reviewer edits every line.
  const lines = activity ? ws().effortLines.filter((l) => isLive(l) && l.activityId === activity.id) : [];
  const mine = (l) => form.reviewer || l.team === team;
  form.rows = lines
    .filter(mine)
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.team.localeCompare(y.team)))
    .map((l) => ({ key: (rowKey += 1), id: l.id, team: l.team, date: l.date, phase: l.phase, people: String(l.people), hoursEach: String(l.hoursEach), note: l.note ?? '' }));
  if (form.rows.length === 0) form.rows.push(newFormRow([]));
  byId('af-line-rows').replaceChildren(...form.rows.map(rowNode));
  numberRows();
  renderOtherLines(lines.filter((l) => !mine(l)));

  renderEvidence();
  renderImpact();
  setMoreOpen(moreDetailsHaveValues(form.values));
  showDevelopment();
  renderNotice();
  refreshDuplicates();
  refreshAside();
  refreshHints();
  return heading;
}

// ---------------------------------------------------------------------------
// Saving

function keep(workspace) {
  app.keep(workspace);
  form.savedAt = clockTime(app.now(), app.timeZone());
}

function showProblem(name, text) {
  if (text && name !== 'type') form.refused.add(name);
  else form.refused.delete(name);
  const [problemId, fieldId] = PROBLEMS[name] ?? [];
  if (problemId) fieldProblem(byId(problemId), fieldId ? byId(fieldId) : null, text);
}

/** Save one value when the person leaves its field. Until the draft exists it stays on the form. */
function saveValue(name) {
  if (!isOpen()) return;
  if (name === 'evidence') refreshEvidenceProblems();
  if (!form.activityId) {
    refreshAside();
    return;
  }
  const change = fieldChange(name, form.values);
  const before = ws();
  const r = editField(before, { activityId: form.activityId, field: change.field, value: change.value }, actor(), app.now());
  showProblem(name, r.ok ? null : r.reason);
  if (r.ok && r.workspace !== before) keep(r.workspace);
  refreshAside();
}

/** Create the draft when the rules in forms.js say so, with everything already on the form. */
function maybeCreateDraft() {
  const ok = shouldCreateDraft({
    created: Boolean(form.activityId),
    titleValid: titleIsValid(form.values.title),
    leftTitle: form.leftTitle,
    noticeOpen: form.notice.length > 0,
    joined: form.joined,
  });
  if (!ok) return;
  const start = ws();
  const created = createActivity(start, { activity: { title: form.values.title.trim(), type: form.values.type } }, actor(), app.now());
  if (!created.ok) {
    showProblem('title', created.reason);
    return;
  }
  let next = created.workspace;
  const activity = next.activities[next.activities.length - 1];
  form.activityId = activity.id;
  for (const name of AFTER_CREATE_FIELDS) {
    if (!fieldHasValue(name, form.values)) continue;
    const change = fieldChange(name, form.values);
    const r = editField(next, { activityId: activity.id, field: change.field, value: change.value }, actor(), app.now());
    showProblem(name, r.ok ? null : r.reason);
    if (r.ok) next = r.workspace;
  }
  for (const row of form.rows) next = saveRowInto(next, row) ?? next;
  keep(next);
  app.setAddress(activityHash(activity.number));
  refreshDuplicates();
  refreshAside();
  announce(`${A.savedAt} ${form.savedAt}.`);
}

// ---------------------------------------------------------------------------
// Title and "This may already be logged"

function onTitleInput() {
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(updateNotice, 250);
}

function updateNotice() {
  clearTimeout(noticeTimer);
  if (!isOpen()) return;
  const before = form.notice.map((m) => m.id).join();
  form.notice = form.activityId
    ? []
    : similarNotice(ws(), { title: form.values.title, date: form.values.requestDate, dismissedTitle: form.dismissed }, app.person());
  if (form.notice.map((m) => m.id).join() !== before) renderNotice();
}

function renderNotice() {
  const box = byId('af-notice');
  const matches = form.notice;
  show(box, matches.length > 0);
  if (matches.length === 0) {
    box.replaceChildren();
    return;
  }
  const actionFor = (m) => {
    if (m.canAdd) {
      const button = el('button', { className: 'button button-primary', text: N.join, attrs: { type: 'button' } });
      button.addEventListener('click', () => {
        form.joined = true; // choosing to join never creates a draft
        app.openJoin(m.id, button, {
          onCancel: () => {
            form.joined = false;
          },
        });
      });
      return button;
    }
    return el('a', { className: 'button button-outline button-link', text: N.open, attrs: { href: activityHash(m.number) } });
  };
  const different = el('button', { className: 'button button-outline', text: N.different, attrs: { type: 'button' } });
  different.addEventListener('click', () => {
    form.dismissed = dismissKey(form.values.title);
    updateNotice();
    renderNotice();
    form.leftTitle = true;
    maybeCreateDraft();
    byId('af-description').focus();
  });
  const one = matches.length === 1;
  const items = matches.map((m) =>
    el('div', { className: 'notice-match' }, [
      el('p', {}, [el('a', { className: 'notice-link', text: m.label, attrs: { href: activityHash(m.number) } }), el('br'), document.createTextNode(`${m.startedBy} ${m.sofar}`)]),
      m.locked ? el('p', { text: m.lockedText }) : null,
      one ? null : el('div', { className: 'notice-buttons' }, [actionFor(m)]),
    ]),
  );
  box.replaceChildren(
    el('h3', { text: N.heading }),
    ...items,
    // Only when hours can be added to one of them: a locked activity says what to do itself.
    ...(matches.some((m) => m.canAdd) ? [el('p', { text: N.sameWork })] : []),
    el('div', { className: 'notice-buttons' }, [one ? actionFor(matches[0]) : null, different]),
  );
}

// ---------------------------------------------------------------------------
// Type of work

function onTypeChange(type) {
  const old = form.values.type;
  if (type === old) return;
  if (form.activityId) {
    const r = changeType(ws(), { activityId: form.activityId, type }, actor(), app.now());
    if (!r.ok) {
      byId(`af-type-${old.toLowerCase()}`).checked = true;
      showProblem('type', r.reason);
      return;
    }
    keep(r.workspace);
  }
  showProblem('type', null);
  const outcome = typeChangeOutcome(form.rows, type);
  form.values.type = type;
  outcome.rows.forEach((r, i) => {
    form.rows[i].phase = r.phase;
  });
  for (const row of form.rows) fillSelect(part(row.node, 'line-phase'), phaseOptions(), row.phase);
  setText(byId('af-type-change'), outcome.sentence ?? '');
  show(byId('af-type-change'), Boolean(outcome.sentence));
  showDevelopment();
  refreshAside();
}

function showDevelopment() {
  show(byId('af-dev'), form.values.type === 'Development');
  for (const type of TYPES) byId(`af-type-${type.toLowerCase()}`).closest('.type-card').classList.toggle('is-chosen', form.values.type === type);
}

const phaseOptions = () => (PHASES[form.values.type] ?? []).map((p) => ({ value: p, label: p }));

// ---------------------------------------------------------------------------
// Effort lines

/**
 * What a row is checked against. A lead's rows are their own team's; the
 * reviewer's rows each have a team (without a row, any team: the team does
 * not change whether the other values are valid).
 */
const lineContext = (row) => ({
  type: form.values.type,
  team: form.reviewer ? (row?.team ?? ws().settings.teams[0]) : teamOf(),
  settings: ws().settings,
});

/** A new row: the last row's date, the type's first phase, 1 person; for the reviewer, the last row's team (or their own). */
function newFormRow(rows) {
  const row = { key: (rowKey += 1), ...newRow(form.values.type, rows, app.today()) };
  if (form.reviewer) row.team = rows[rows.length - 1]?.team ?? (teamOf() || ws().settings.teams[0]);
  return row;
}

/** The reviewer editing a submitted activity: "Back to the review", the note at the top, no submit. */
function renderReviewerParts(activity) {
  const back = form.reviewer ? `#/review/${displayNumber(activity.number)}` : activitiesHash();
  for (const id of ['form-back', 'af-later']) byId(id).setAttribute('href', back);
  setText(byId('form-back'), form.reviewer ? SCREEN.review.backToReview : SCREEN.activity.back);
  setText(byId('af-later'), form.reviewer ? SCREEN.review.backToReview : A.later);
  show(byId('form-reviewer-note'), form.reviewer);
  byId('af-lines').classList.toggle('is-reviewer', form.reviewer);
  setText(byId('form-reviewer-note'), SCREEN.review.reviewerEditNote);
  show(byId('af-checklist').parentElement, !form.reviewer);
  show(byId('af-submit'), !form.reviewer);
}

function rowNode(row) {
  const node = fromTemplate('line-template');
  row.node = node;
  const fields = {
    date: part(node, 'line-date'),
    phase: part(node, 'line-phase'),
    people: part(node, 'line-people'),
    hoursEach: part(node, 'line-hours-each'),
    note: part(node, 'line-note'),
  };
  const teamSelect = part(node, 'line-team');
  show(part(node, 'line-team-cell'), form.reviewer);
  if (form.reviewer) {
    fillSelect(teamSelect, ws().settings.teams.map((t) => ({ value: t, label: t })), row.team);
    teamSelect.addEventListener('change', () => {
      row.team = teamSelect.value;
      saveRow(row);
    });
  }
  fields.date.value = row.date;
  fillSelect(fields.phase, phaseOptions(), row.phase);
  fields.people.value = row.people;
  fields.hoursEach.value = row.hoursEach;
  fields.note.value = row.note;
  const addNote = part(node, 'line-add-note');
  setText(addNote, A.addNote);
  if (row.note) {
    fields.note.hidden = false;
    addNote.hidden = true;
  }
  const read = () => {
    for (const [key, field] of Object.entries(fields)) row[key] = field.value;
  };
  node.addEventListener('input', () => {
    read();
    setText(part(node, 'line-hours'), `${formatNumber(rowHours(row))} h`);
    refreshAside();
  });
  node.addEventListener('change', (event) => {
    if (event.target.tagName === 'BUTTON') return;
    read();
    saveRow(row);
  });
  addNote.addEventListener('click', () => {
    fields.note.hidden = false;
    addNote.hidden = true;
    fields.note.focus();
  });
  part(node, 'line-remove').addEventListener('click', () => removeRow(row));
  setText(part(node, 'line-hours'), `${formatNumber(rowHours(row))} h`);
  return node;
}

/** Name each row's fields "Date, line 2" and so on, so they can be told apart. */
function numberRows() {
  form.rows.forEach((row, i) => {
    const n = form.rows.length > 1 ? `, line ${i + 1}` : '';
    for (const [name, label] of [
      ['line-date', A.lineDate],
      ['line-phase', A.linePhase],
      ['line-people', A.linePeople],
      ['line-hours-each', A.lineHoursEach],
      ['line-note', A.lineNote],
      ['line-team', A.lineTeam],
    ]) {
      part(row.node, name).setAttribute('aria-label', `${label}${n}`);
    }
    part(row.node, 'line-remove').setAttribute('aria-label', `${A.lineRemove}${n}`);
  });
}

function rowProblem(row, text) {
  const node = part(row.node, 'line-problem');
  setText(node, text ?? '');
  show(node, Boolean(text));
}

/**
 * Save one row into a workspace: add it, or change the saved line. Returns
 * the new workspace, or null when nothing was saved (incomplete, invalid or refused).
 */
function saveRowInto(workspace, row) {
  const r = lineFromRow(row, lineContext(row));
  if (!r.complete) {
    rowProblem(row, null);
    return null;
  }
  const first = Object.values(r.problems)[0];
  if (!r.valid) {
    rowProblem(row, first);
    return null;
  }
  rowProblem(row, null);
  if (!form.activityId) return null;
  const { date, phase, people, hoursEach, note } = r.line;
  const changes = { date, phase, people, hoursEach, note, ...(form.reviewer ? { team: row.team } : {}) };
  const result = row.id
    ? editEffortLine(workspace, { lineId: row.id, changes }, actor(), app.now())
    : addEffortLine(workspace, { activityId: form.activityId, line: r.line }, actor(), app.now());
  if (!result.ok) {
    rowProblem(row, result.reason);
    return null;
  }
  if (!row.id) row.id = result.workspace.effortLines[result.workspace.effortLines.length - 1].id;
  return result.workspace;
}

function saveRow(row) {
  if (!isOpen()) return;
  const next = saveRowInto(ws(), row);
  if (next && next !== ws()) keep(next);
  refreshDuplicates();
  refreshAside();
}

function removeRow(row) {
  if (row.id) {
    const r = removeEffortLine(ws(), { lineId: row.id }, actor(), app.now());
    if (!r.ok) {
      rowProblem(row, r.reason);
      return;
    }
    keep(r.workspace);
  }
  const index = form.rows.indexOf(row);
  form.rows.splice(index, 1);
  const removed = fromTemplate('line-removed-template');
  setText(part(removed, 'removed-text'), A.lineRemoved);
  const undo = part(removed, 'removed-undo');
  setText(undo, A.undo);
  undo.addEventListener('click', () => {
    // A removed line stays removed; Undo adds the same line again.
    const back = { ...row, key: (rowKey += 1), id: null, node: null };
    form.rows.splice(Math.min(index, form.rows.length), 0, back);
    removed.replaceWith(rowNode(back));
    numberRows();
    saveRow(back);
    part(back.node, 'line-date').focus();
  });
  row.node.replaceWith(removed);
  numberRows();
  undo.focus();
  announce(A.lineRemoved);
  refreshDuplicates();
  refreshAside();
}

function refreshDuplicates() {
  const lines = ws().effortLines;
  for (const row of form.rows) {
    const line = row.id ? lines.find((l) => l.id === row.id) : null;
    show(part(row.node, 'line-duplicate'), Boolean(line && isPossibleDuplicate(lines, line)));
  }
}

function renderOtherLines(lines) {
  const box = byId('af-other-lines');
  show(box, lines.length > 0);
  if (lines.length === 0) {
    box.replaceChildren();
    return;
  }
  box.replaceChildren(
    el('h4', { text: A.otherTeams }),
    el(
      'ul',
      { className: 'plain-list' },
      lines.map((l) =>
        el('li', {
          text: `${l.team}, ${longDate(l.date)}, ${l.phase}: ${formatNumber(l.people)} × ${formatNumber(l.hoursEach)} h = ${formatNumber(lineHours(l))} h`,
        }),
      ),
    ),
    el('p', { className: 'small-text quiet', text: A.otherTeamsNote }),
  );
}

// ---------------------------------------------------------------------------
// Evidence and sprint impact rows

function saveGroupOnLeave(row, name) {
  row.addEventListener('focusout', (event) => {
    if (!row.contains(event.relatedTarget)) saveValue(name);
  });
}

function renderEvidence() {
  const types = [{ value: '', label: A.evidenceTypeNone }, ...EVIDENCE_TYPES.map((t) => ({ value: t.value, label: t.label }))];
  byId('af-evidence-list').replaceChildren(
    ...form.values.evidence.map((item, i) => {
      const row = fromTemplate('evidence-template');
      const n = `, item ${i + 2}`;
      const type = part(row, 'evidence-type');
      const reference = part(row, 'evidence-reference');
      const note = part(row, 'evidence-note');
      fillSelect(type, types, item.type);
      reference.value = item.reference;
      note.value = item.note;
      type.setAttribute('aria-label', `${A.evidenceType}${n}`);
      reference.setAttribute('aria-label', `${A.evidenceReference}${n}`);
      note.setAttribute('aria-label', `${A.evidenceNote}${n}`);
      row.addEventListener('input', () => {
        item.type = type.value;
        item.reference = reference.value;
        item.note = note.value;
      });
      row.addEventListener('change', () => {
        item.type = type.value;
        item.reference = reference.value;
        item.note = note.value;
      });
      saveGroupOnLeave(row, 'evidence');
      const remove = part(row, 'evidence-remove');
      remove.setAttribute('aria-label', `${A.removeEvidence}${n}`);
      remove.addEventListener('click', () => {
        form.values.evidence.splice(form.values.evidence.indexOf(item), 1);
        renderEvidence();
        saveValue('evidence');
        byId('af-add-evidence').focus();
      });
      return row;
    }),
  );
  refreshEvidenceProblems();
}

/** Say beside each extra evidence item what it still needs before it is saved. An untouched one needs nothing. */
function refreshEvidenceProblems() {
  [...byId('af-evidence-list').children].forEach((row, i) => {
    const gap = evidenceGap(form.values.evidence[i]);
    const text = gap === null ? '' : gap === 'type' ? A.evidenceNeedsType : A.evidenceNeedsReference;
    setText(part(row, 'evidence-problem'), text);
    show(part(row, 'evidence-problem'), gap !== null);
  });
}

function renderImpact() {
  byId('af-impact-rows').replaceChildren(
    ...form.values.sprintImpact.map((item, i) => {
      const row = fromTemplate('impact-template');
      const n = `, row ${i + 1}`;
      const story = part(row, 'impact-story');
      const points = part(row, 'impact-points');
      story.value = item.story;
      points.value = item.points;
      story.setAttribute('aria-label', `${A.story}${n}`);
      points.setAttribute('aria-label', `${A.points}${n}`);
      row.addEventListener('input', () => {
        item.story = story.value;
        item.points = points.value;
      });
      saveGroupOnLeave(row, 'sprintImpact');
      const remove = part(row, 'impact-remove');
      remove.setAttribute('aria-label', `${A.lineRemove}${n}`);
      remove.addEventListener('click', () => {
        form.values.sprintImpact.splice(form.values.sprintImpact.indexOf(item), 1);
        renderImpact();
        saveValue('sprintImpact');
        byId('af-add-story').focus();
      });
      return row;
    }),
  );
}

function setMoreOpen(open) {
  form.moreOpen = open;
  const toggle = byId('af-more-toggle');
  toggle.setAttribute('aria-expanded', String(open));
  setText(toggle, open ? A.moreHide : A.moreShow);
  show(byId('af-more'), open);
}

// ---------------------------------------------------------------------------
// Beside the form: the contract line, "Before you submit", the save line, the hints

const pendingRows = () => form.rows.filter((r) => !r.id);
const liveCount = () => {
  const saved = form.activityId ? ws().effortLines.filter((l) => isLive(l) && l.activityId === form.activityId).length : 0;
  return saved + pendingRows().filter((r) => lineFromRow(r, lineContext()).valid).length;
};

function refreshAside() {
  // Own rows: the total of what is on the form.
  const own = form.rows.reduce((t, r) => t + rowHours(r), 0);
  setText(byId('af-total'), `${A.total} ${formatNumber(own)} h`);

  // The dashed bar: hours so far on the whole activity.
  const hours = hoursSoFar(ws(), form.activityId, pendingRows(), lineContext());
  const bar = el('span', { className: 'mini-bar', attrs: { 'aria-hidden': 'true' } });
  bar.style.width = `${asideBarPx(hours) - 12}px`;
  byId('af-bar').replaceChildren(
    el('span', { className: 'mini-bar-wrap', attrs: { 'aria-hidden': 'true' } }, [bar, arrowHead('waiting')]),
    el('strong', { className: 'mini-hours', text: `${formatNumber(hours)} h` }),
  );

  // Before you submit
  const check = submitChecklist(form.values, liveCount());
  byId('af-checklist').replaceChildren(
    ...check.rows.map((r) => {
      const state = r.done
        ? el('strong', { className: 'check-done', text: r.state })
        : el('a', { className: 'check-needed', text: r.state, attrs: { href: `#${r.field}`, 'aria-label': `${r.label}: ${r.state}` } });
      if (!r.done) {
        state.addEventListener('click', (event) => {
          event.preventDefault();
          focusField(r.field);
        });
      }
      return el('li', {}, [el('span', { text: r.label }), state]);
    }),
  );

  // The save line
  const a = form.activityId ? ws().activities.find((x) => x.id === form.activityId) : null;
  const line =
    a && a.status !== 'draft'
      ? app.demo()
        ? A.keptInDemo
        : `${SCREEN.statusBar.savedAt} ${form.savedAt}.`
      : draftSaveLine({ demo: app.demo(), time: form.savedAt, created: Boolean(form.activityId) });
  setText(byId('af-save-line'), line);

  clearTimeout(hintTimer);
  hintTimer = setTimeout(refreshHints, 200);
}

function refreshHints() {
  if (!isOpen()) return;
  const v = form.values;
  const date = v.requestDate || form.rows.find((r) => r.date)?.date || app.today();
  const hints = instantCheck(ws().baselines, { title: v.title, description: v.description }, date);
  for (const id of ['af-hints', 'af-hints-inline']) {
    const box = byId(id);
    show(box, hints.length > 0);
    box.replaceChildren(...(hints.length ? [el('h3', { text: A.hintsHeading }), ...hints.map((h) => el('p', { text: h.message }))] : []));
  }
}

function focusField(fieldId) {
  if (fieldId === 'af-lines') {
    const first = form.rows[0]?.node ? part(form.rows[0].node, 'line-hours-each') : null;
    (first ?? byId('af-lines')).focus();
    return;
  }
  byId(fieldId)?.focus();
}

/** Go to the first value that could not be saved, opening "more details" when it is in there. */
function focusUnsaved(name) {
  if (name === 'evidence') {
    const i = form.values.evidence.findIndex((e) => evidenceGap(e) !== null);
    const row = byId('af-evidence-list').children[Math.max(i, 0)];
    const gap = i >= 0 ? evidenceGap(form.values.evidence[i]) : 'reference';
    (row ? part(row, gap === 'type' ? 'evidence-type' : 'evidence-reference') : byId('af-proof')).focus();
    return;
  }
  const fieldId = PROBLEMS[name]?.[1];
  const field = fieldId ? byId(fieldId) : byId('af-impact-rows').querySelector('input');
  if (field && byId('af-more').contains(field)) setMoreOpen(true);
  field?.focus();
}

// ---------------------------------------------------------------------------
// Submit for review (never disabled: it says what is still needed)

function alertText(text) {
  setText(byId('af-problem'), text ?? '');
  show(byId('af-problem'), Boolean(text));
}

function onSubmit() {
  alertText(null);
  if (!form.activityId) {
    if (form.notice.length > 0) {
      alertText(A.answerNotice);
      byId('af-notice').querySelector('button, a')?.focus();
      return;
    }
    form.leftTitle = true;
    maybeCreateDraft();
  }
  const check = submitChecklist(form.values, liveCount());
  if (!check.ready || !form.activityId) {
    alertText(check.notSubmittedText ?? A.answerNotice);
    focusField(check.needed[0]?.field ?? 'af-title');
    return;
  }
  const ctx = lineContext();
  const bad = form.rows.find((r) => (r.id || String(r.hoursEach).trim() !== '') && !lineFromRow(r, ctx).valid);
  if (bad) {
    alertText(A.fixLines);
    part(bad.node, 'line-date').focus();
    return;
  }
  // Something typed that could not be saved would be lost on the next page.
  const unsaved = unsavedValues([...form.refused], form.values);
  if (unsaved.text) {
    alertText(unsaved.text);
    focusUnsaved(unsaved.names[0]);
    return;
  }
  const r = submit(ws(), { activityId: form.activityId }, actor(), app.now());
  if (!r.ok) {
    alertText(r.reason);
    return;
  }
  keep(r.workspace);
  const activity = r.workspace.activities.find((a) => a.id === form.activityId);
  app.flash(submittedText(activity.number, r.workspace.settings));
  app.go(activityHash(activity.number));
}
