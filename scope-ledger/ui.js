// The page shell: the start page, the demo or the ledger saved in this
// browser, the header, the tabs, the status bar, "Switch person", moving
// between screens, saving, and the last-resort message.
//
// The demo is never saved. It is marked by "?demo" in the address (so a
// reload stays in it) and runs on a demo session from session.js, which never
// touches the browser's store. A saved ledger runs on a saved session: every
// change is saved straight away through session.js and storage.js.
//
// The Data page (5c) works through this file too: a backup records when it
// was exported, adding checked files and replacing the ledger are kept with
// keep(), and erasing goes through session.js. The demo is never saved.

import { SCREEN, ROLES_LINE, APP_NAME } from './content.js';
import { DEMO_WORKSPACE, DEMO_CLOCK } from './demo.js';
import { exportWorkspace, browserStore } from './storage.js';
import { demoSession, savedLedger, commit, startLedger, recordBackup, eraseLedger, changedElsewhere, keepDraftCopy, draftCopyChangedElsewhere, REPLACE_PROBLEM, REPLACE_UNREADABLE } from './session.js';
import { updateSettings } from './setup.js';
import {
  parseRoute,
  activitiesHash,
  dataHash,
  checkHash,
  contractHash,
  longDate,
  companiesView,
  peopleChoices,
  choosePerson,
  defaultPerson,
  restorePerson,
  viewerOf,
  choiceValueOf,
  statusBarText,
  saveProblemView,
  clockTime,
  localDate,
  updatedText,
  reportChoice,
  reportsHash,
} from './view.js';
import { activityMode, canCreate, actorOf } from './forms.js';
import { reviewTabLabel, canReview } from './review.js';
import { setUpReview, renderQueue, renderDecide, renderCheck as renderAiCheck, renderDenied, renderReadingActions, hasUnsaved, resetReview } from './uiReview.js';
import { byId, el, picture, show, setText, openDialog, download } from './uiDom.js';
import { setUpStart, renderStart, renderStartLedger } from './uiStart.js';
import { setUpVideo } from './uiVideo.js';
import { newListState, setUpFilters, renderList, renderActivity } from './uiActivities.js';
import { setUpForm, renderForm, closeForm } from './uiForm.js';
import { setUpJoin, openJoin } from './uiJoin.js';
import { setUpContractView } from './uiContractView.js';
import { setUpLogos } from './uiLogos.js';
import { setUpContract, resetContract, contractAccess, draftPageOpen, renderContract, renderContractDenied, renderDraft, renderCheckDraft, renderSettings } from './uiContract.js';
import { isOwner, viewerAfterSettings } from './contractView.js';
import { setUpReports, renderReports, resetReports } from './uiReports.js';
import { setUpData, renderData, prepareCheck, renderCheck, sizeTotals } from './uiData.js';
import { backupFileName, backupReminder, addedText } from './files.js';
import { visitAddress } from './visits.js';

const store = browserStore();

const state = {
  session: null, // demoSession (in memory only) or a saved session; null on the start page
  person: null,
  list: newListState(),
  lastRoute: null,
  saveState: { kind: 'none' },
  flash: null, // a message for the next screen, shown once
  drawnAddress: null, // the address the screen was last drawn for
  copySaved: false,
  pendingFiles: null, // files chosen on the start page, to check before adding
  startFlash: null, // a message for the start page, shown once
  askWho: false, // after opening a file from a colleague: ask who is viewing
};

/** Opens "Switch person"; set up by setUpPerson. */
let openPerson = () => {};

const isDemo = () => new URLSearchParams(location.search).has('demo');
const workspace = () => state.session?.workspace ?? null;
const timeZone = () => (isDemo() ? DEMO_CLOCK.timeZone : undefined);
const now = () => (isDemo() ? DEMO_CLOCK.now : new Date().toISOString());
const today = () => (isDemo() ? DEMO_CLOCK.today : localDate(new Date()));
const SCREENS = [
  'screen-start',
  'screen-start-ledger',
  'screen-activities',
  'screen-activity',
  'screen-form',
  'screen-data',
  'screen-check',
  'screen-review',
  'screen-review-denied',
  'screen-decide',
  'screen-ai-check',
  'screen-contract',
  'screen-contract-denied',
  'screen-contract-draft',
  'screen-contract-check',
  'screen-contract-settings',
  'screen-reports',
];

// ---------------------------------------------------------------------------
// Last resort: something unexpected went wrong

function showLastResort() {
  setText(byId('top-message-text'), SCREEN.error.lastResort);
  setText(byId('top-message-export'), SCREEN.error.export);
  show(byId('top-message-export'), workspace() !== null);
  show(byId('top-message'), true);
}

window.addEventListener('error', showLastResort);
window.addEventListener('unhandledrejection', showLastResort);
byId('top-message-export').addEventListener('click', () => {
  if (workspace()) download(exportWorkspace(workspace(), new Date()));
});

// ---------------------------------------------------------------------------
// Saving: every change to a saved ledger is saved straight away

/**
 * Keep a change. The demo keeps it in memory only; a saved ledger saves it now.
 * newLedger: a file replaced the whole ledger, so the backup record starts again.
 */
function keep(next, { viewer = viewerOf(state.person), newLedger = false, draftCopy = undefined } = {}) {
  const result = commit(state.session, next, store, { viewer, newLedger, at: now(), draftCopy });
  state.session = result.session;
  state.saveState = result.saveState.kind === 'saved' ? { kind: 'saved', time: clockTime(new Date(), timeZone()) } : result.saveState;
  renderSaveProblem();
  renderStatusBar();
  return result.saveState;
}

/** A save problem is shown at the top as well, because it must be noticed. */
function renderSaveProblem() {
  const problem = saveProblemView(state.saveState);
  show(byId('save-problem'), Boolean(problem));
  if (!problem) return;
  setText(byId('save-problem-text'), problem.text);
  setText(byId('save-problem-export'), problem.exportLabel);
  setText(byId('save-problem-reload'), problem.reloadLabel ?? '');
  show(byId('save-problem-reload'), Boolean(problem.reloadLabel));
}

byId('save-problem-export').addEventListener('click', () => {
  if (workspace()) download(exportWorkspace(workspace(), new Date()));
});
byId('save-problem-reload').addEventListener('click', () => {
  // Another tab saved first: take what is saved now. Nothing here overwrites it.
  state.session = null;
  state.saveState = { kind: 'none' };
  renderSaveProblem();
  state.lastRoute = null;
  render();
});

// ---------------------------------------------------------------------------
// Header, tabs, status bar

function renderCompanies() {
  for (const company of companiesView(workspace().settings)) {
    const box = byId(`company-${company.key}`);
    const words = el('div', {}, [el('div', { className: 'company-role', text: company.role }), el('div', { className: 'company-name', text: company.name })]);
    // A company with no logo shows its name only, never an empty box.
    box.replaceChildren(...(company.logo ? [picture(company.logo, `${company.name} logo`, { className: 'company-logo' })] : []), words);
  }
  setText(byId('open-logos'), SCREEN.header.changeLogos);
}

function renderStatusBar() {
  if (!state.person) return;
  const text = statusBarText(state.person, isDemo() ? { kind: 'demo' } : state.saveState);
  setText(byId('viewing-as'), text.viewingAs);
  setText(byId('open-person'), SCREEN.statusBar.switchPerson);
  // The demo's date is fixed, so say which day it shows, beside "Nothing in the demo is saved."
  setText(byId('save-state'), isDemo() ? `${text.save} ${SCREEN.demo.datePrefix} ${longDate(DEMO_CLOCK.today)}.` : text.save);
  byId('save-state').classList.toggle('is-problem', text.problem);
  // A week without a backup, with changes since: say so, with a link to the Data page.
  const reminder = isDemo() ? null : backupReminder(state.session?.backup ?? null, { now: now(), timeZone: timeZone() });
  show(byId('backup-reminder'), Boolean(reminder));
  if (reminder) {
    setText(byId('backup-reminder-text'), reminder.text);
    setText(byId('backup-reminder-link'), reminder.link);
  }
}

/**
 * Count one visit to the start page or the demo, once for each page load.
 * Never called for someone's own ledger. If the counter is blocked or down,
 * nothing on the page changes.
 */
const counted = new Set();
function countVisit(page) {
  if (counted.has(page)) return;
  counted.add(page);
  const address = visitAddress({
    page,
    host: location.hostname,
    referrer: document.referrer,
    search: location.search,
    automated: navigator.webdriver === true,
    once: String(Math.random()).slice(2, 10),
  });
  if (address) picture(address, '', { referrerPolicy: 'no-referrer' });
}

function showScreen(id) {
  // Who built it: in full where a visitor arrives (the start page and the
  // demo's list), and one quiet line everywhere else, so it never gets in the way of work.
  const full = id === 'screen-start' || (isDemo() && id === 'screen-activities');
  show(byId('maker'), full);
  show(byId('page-author'), !full);
  for (const s of SCREENS) show(byId(s), s === id);
  // Printing a report prints the report only.
  document.body.classList.toggle('is-reports', id === 'screen-reports');
}

function showChrome(visible) {
  show(byId('companies'), visible);
  show(byId('tabs'), visible);
  show(byId('status-bar'), visible);
  show(byId('demo-note'), visible && isDemo());
}

// ---------------------------------------------------------------------------
// Opening a ledger

/** The session for this address: the demo, or the ledger saved here. Null when there is none. */
function ensureSession() {
  if (isDemo()) {
    if (state.session?.mode !== 'demo') {
      state.session = demoSession(structuredClone(DEMO_WORKSPACE));
      state.person = defaultPerson(state.session.workspace);
      state.saveState = { kind: 'demo' };
      Object.assign(state.list, newListState()); // the filters keep this same object
      resetReview();
      resetContract();
      resetReports();
    }
    return state.session;
  }
  if (state.session?.mode === 'demo') state.session = null;
  if (!state.session) {
    const saved = savedLedger(store);
    if (saved.kind !== 'saved') return null;
    state.session = saved.session;
    state.person = restorePerson(saved.session.workspace, saved.session.viewer);
    state.saveState = { kind: 'loaded' };
    Object.assign(state.list, newListState());
    resetReview();
    resetContract();
    resetReports();
  }
  return state.session;
}

const takeFlash = () => {
  const text = state.flash;
  state.flash = null;
  return text;
};

// ---------------------------------------------------------------------------
// Moving between screens

/**
 * Draw the screen for the address.
 * @param {{ announceCount?: boolean, resized?: boolean }} [options] resized: drawn
 *   again only because the window changed size, so a message on screen stays
 */
function render({ announceCount = false, resized = false } = {}) {
  state.drawnAddress = `${location.search}${location.hash}`;
  closeForm(); // save what is still being typed, before another screen takes its place
  const route = parseRoute(location.hash);
  const routeKey = `${isDemo()}|${location.hash}`;
  const moved = state.lastRoute !== null && state.lastRoute !== routeKey;
  const firstTime = state.lastRoute === null;
  state.lastRoute = routeKey;
  const focus = (id) => {
    if (moved || firstTime) byId(id).focus();
  };

  // The start page and "Start my own ledger" (never in the demo).
  if (!isDemo() && (route.name === 'home' || route.name === 'start' || route.name === 'unknown')) {
    state.session = null;
    state.saveState = { kind: 'none' };
    renderSaveProblem();
    showChrome(false);
    const saved = savedLedger(store);
    if (route.name === 'start' && (saved.kind === 'none' || saved.kind === 'saved' || (saved.kind === 'unreadable' && state.copySaved))) {
      showScreen('screen-start-ledger');
      renderStartLedger(saved);
      document.title = `${SCREEN.forms.start.heading} – ${APP_NAME}`;
      focus('start-ledger-heading');
      return;
    }
    showScreen('screen-start');
    countVisit('start');
    show(byId('visits-note'), true);
    const startFlash = state.startFlash;
    state.startFlash = null;
    renderStart(saved, { copySaved: state.copySaved, flash: startFlash });
    document.title = APP_NAME;
    if (moved) byId('start-heading').focus();
    return;
  }

  show(byId('visits-note'), isDemo()); // say it wherever a visit is counted
  if (isDemo()) countVisit('demo');

  const session = ensureSession();
  if (!session) {
    history.replaceState(null, '', `${location.pathname}#/`);
    state.drawnAddress = `${location.search}${location.hash}`;
    state.lastRoute = null;
    render();
    return;
  }
  const ws = session.workspace;
  showChrome(true);
  if (isDemo()) {
    setText(byId('demo-note-text'), SCREEN.demo.note);
    setText(byId('leave-demo'), SCREEN.demo.leave);
  }
  renderCompanies();
  renderStatusBar();
  renderSaveProblem();
  setText(byId('tab-activities'), SCREEN.tabs.activities);
  setText(byId('tab-data'), SCREEN.tabs.data);
  setText(byId('tab-contract'), SCREEN.contract.tab);
  setText(byId('tab-reports'), SCREEN.tabs.reports);
  // The Review tab is for a reviewer: "Review (5)", or plain "Review" when nothing waits.
  const reviewer = canReview(ws, actorOf(state.person));
  setText(byId('tab-review'), reviewTabLabel(ws));
  show(byId('tab-review'), reviewer);
  const onData = route.name === 'data' || route.name === 'check';
  const onReview = ['review', 'decide', 'aiCheck', 'reviewEdit'].includes(route.name);
  const onContract = ['contract', 'contractVersion', 'contractDraft', 'contractCheck', 'contractSettings'].includes(route.name);
  const onReports = route.name === 'reports';
  for (const [id, current] of [
    ['tab-activities', !onData && !onReview && !onContract && !onReports],
    ['tab-review', onReview],
    ['tab-contract', onContract],
    ['tab-reports', onReports],
    ['tab-data', onData],
  ]) {
    if (current) byId(id).setAttribute('aria-current', 'page');
    else byId(id).removeAttribute('aria-current');
  }

  if (route.name === 'check') {
    // "Check before you add" takes the whole screen in place of the Data page.
    // The checked files live only in this page's memory: after a reload there
    // is nothing to show, so the Data page opens instead.
    if (state.pendingFiles) prepareCheck(state.pendingFiles);
    state.pendingFiles = null;
    showScreen('screen-check');
    if (!renderCheck()) {
      history.replaceState(null, '', `${location.pathname}${location.search}${dataHash()}`);
      state.drawnAddress = `${location.search}${location.hash}`;
      state.lastRoute = null;
      render();
      return;
    }
    document.title = `${SCREEN.data.check.heading} – ${APP_NAME}`;
    focus('check-heading');
    return;
  }

  if (onReview) {
    // Only a reviewer can approve work. Anyone else is told so, with no buttons to decide.
    if (!reviewer) {
      showScreen('screen-review-denied');
      document.title = `${renderDenied()} – ${APP_NAME}`;
      focus('denied-heading');
      return;
    }
    if (route.name === 'review') {
      showScreen('screen-review');
      document.title = `${renderQueue()} – ${APP_NAME}`;
      focus('review-heading');
      return;
    }
    if (route.name === 'aiCheck') {
      showScreen('screen-ai-check');
      document.title = `${renderAiCheck({ fresh: moved || firstTime })} – ${APP_NAME}`;
      focus('ai-check-heading');
      return;
    }
    const activity = ws.activities.find((a) => a.number === route.number);
    if (route.name === 'reviewEdit' && activity?.status === 'submitted') {
      // "Edit this activity": the 5b form, where the reviewer can change any field and any team's lines.
      showScreen('screen-form');
      const heading = renderForm({ activity, reviewer: true });
      document.title = `${heading} – ${APP_NAME}`;
      focus('form-heading');
      return;
    }
    showScreen('screen-decide');
    document.title = `${renderDecide(route.number)} – ${APP_NAME}`;
    focus('decide-heading');
    return;
  }

  if (onContract) {
    renderContractRoute(route, { focus, moved, firstTime });
    return;
  }

  if (onReports) {
    const choice = reportChoice(ws, route, today());
    if (choice.fixed) {
      // A month or year that can't be chosen (not started, or outside the contract): the newest that can.
      history.replaceState(null, '', `${location.pathname}${location.search}${reportsHash(choice)}`);
      state.drawnAddress = `${location.search}${location.hash}`;
      state.lastRoute = `${isDemo()}|${location.hash}`;
    }
    showScreen('screen-reports');
    document.title = `${renderReports({ choice, workspace: ws, asOf: today() })} – ${APP_NAME}`;
    focus('reports-heading');
    return;
  }

  if (route.name === 'data') {
    showScreen('screen-data');
    renderData({ fresh: moved || firstTime, flash: takeFlash() });
    document.title = `${SCREEN.data.heading} – ${APP_NAME}`;
    focus('data-heading');
    return;
  }

  if (route.name === 'new') {
    if (!canCreate(ws, state.person)) {
      history.replaceState(null, '', `${location.pathname}${location.search}${activitiesHash()}`);
      state.drawnAddress = `${location.search}${location.hash}`;
      state.lastRoute = null;
      render();
      return;
    }
    showScreen('screen-form');
    const heading = renderForm({ activity: null });
    document.title = `${heading} – ${APP_NAME}`;
    focus('form-heading');
    return;
  }

  if (route.name === 'activity') {
    const activity = ws.activities.find((a) => a.number === route.number);
    const mode = activity ? activityMode(ws, activity, state.person) : null;
    if (mode?.mode === 'edit') {
      showScreen('screen-form');
      const flash = takeFlash();
      const heading = renderForm({ activity });
      if (flash) setText(byId('af-save-line'), flash);
      document.title = `${heading} – ${APP_NAME}`;
      focus('form-heading');
      return;
    }
    showScreen('screen-activity');
    const heading = renderActivity({ workspace: ws, number: route.number, timeZone: timeZone() ?? Intl.DateTimeFormat().resolvedOptions().timeZone, flash: takeFlash(), mode });
    renderReadingActions(activity ?? null);
    document.title = `${heading} – ${APP_NAME}`;
    focus('activity-heading');
    return;
  }

  if (route.name !== 'activities') {
    history.replaceState(null, '', `${location.pathname}${location.search}${activitiesHash()}`);
    state.drawnAddress = `${location.search}${location.hash}`;
    state.lastRoute = `${isDemo()}|${location.hash}`;
  }
  showScreen('screen-activities');
  renderList({ workspace: ws, today: today(), demo: isDemo(), listState: state.list, announceCount, canCreate: canCreate(ws, state.person), isOwner: isOwner(ws, state.person) });
  if (!resized) {
    const flash = takeFlash();
    setText(byId('list-flash'), flash ?? '');
    show(byId('list-flash'), Boolean(flash));
  }
  document.title = `${SCREEN.list.heading} – ${APP_NAME}`;
  if (moved) byId('activities-heading').focus();
  if (state.askWho) {
    // Opened from a colleague's file: ask who is viewing now.
    state.askWho = false;
    openPerson(byId('open-person'));
  }
}

/** Back to the Contract page, in place of an address that has nothing to show. */
function toContract() {
  history.replaceState(null, '', `${location.pathname}${location.search}${contractHash()}`);
  state.drawnAddress = `${location.search}${location.hash}`;
  state.lastRoute = null;
  render();
}

/** The Contract screens: the page itself for everyone; drafting, checking and settings for the contract owner. */
function renderContractRoute(route, { focus }) {
  if (route.name === 'contract' || route.name === 'contractVersion') {
    showScreen('screen-contract');
    const heading = renderContract({ version: route.version ?? null, flash: takeFlash() });
    if (heading === null) return toContract();
    document.title = `${heading} – ${APP_NAME}`;
    focus('contract-heading');
    return undefined;
  }
  if (!contractAccess(route.name)) {
    // Only the contract owner can change this. Anyone else is told so.
    showScreen('screen-contract-denied');
    document.title = `${renderContractDenied()} – ${APP_NAME}`;
    focus('contract-denied-heading');
    return undefined;
  }
  if (route.name === 'contractDraft') {
    if (!draftPageOpen()) return toContract();
    showScreen('screen-contract-draft');
    document.title = `${renderDraft()} – ${APP_NAME}`;
    focus('draft-heading');
    return undefined;
  }
  if (route.name === 'contractCheck') {
    const heading = renderCheckDraft();
    if (heading === null) return toContract();
    showScreen('screen-contract-check');
    document.title = `${heading} – ${APP_NAME}`;
    focus('cd-heading');
    return undefined;
  }
  showScreen('screen-contract-settings');
  document.title = `${renderSettings()} – ${APP_NAME}`;
  focus('settings-heading');
  return undefined;
}

// Changing the address can fire both popstate and hashchange. Draw once, so a
// message meant for the next screen is not used up by the first of the two.
const onAddress = () => {
  if (`${location.search}${location.hash}` !== state.drawnAddress) render();
};
window.addEventListener('hashchange', onAddress);
window.addEventListener('popstate', onAddress);

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.session && !byId('screen-activities').hidden) render({ resized: true });
    if (state.session && !byId('screen-check').hidden) sizeTotals();
  }, 150);
});

/** Go to an address in this ledger (demo or saved), with a message for the next screen. */
function go(hash, flash = null) {
  if (flash) state.flash = flash;
  if (location.hash === hash) {
    // The same address with a new screen, such as the reading page after
    // submitting: treat it as a move, so the focus goes to its heading.
    state.lastRoute = null;
    render();
  } else location.hash = hash;
}

// ---------------------------------------------------------------------------
// Start, open, and leave the demo

function replaceText(saved) {
  return saved.kind === 'unreadable' ? REPLACE_UNREADABLE : REPLACE_PROBLEM(saved.name);
}

function downloadSavedCopy() {
  const saved = savedLedger(store);
  if (saved.kind === 'saved') download(exportWorkspace(saved.session.workspace, new Date()));
  if (saved.kind === 'unreadable') {
    download({ fileName: `scope-ledger-unreadable-${localDate(new Date())}.json`, mimeType: 'application/json', text: saved.raw });
    state.copySaved = true;
  }
}

setUpVideo();
setUpStart({
  onDemo: () => {
    state.session = null;
    history.pushState(null, '', `${location.pathname}?demo${activitiesHash()}`);
    render();
    byId('activities-heading').focus();
  },
  onOpen: () => {
    state.session = null;
    go(activitiesHash());
  },
  onNew: () => go('#/start'),
  onSaveCopy: downloadSavedCopy,
  onExportExisting: downloadSavedCopy,
  replaceText,
  onOpenFile: (ws, { replace }) => {
    // Unreadable data whose copy was saved may be removed, as for "Start my own ledger".
    const unreadableSaved = savedLedger(store).kind === 'unreadable' && state.copySaved;
    const person = defaultPerson(ws);
    const r = startLedger(store, ws, { replace: replace || unreadableSaved, viewer: viewerOf(person), at: now() });
    if (!r.ok) return r;
    state.session = r.session;
    state.person = person;
    state.saveState = { kind: 'saved', time: clockTime(new Date()) };
    state.copySaved = false;
    state.flash = `${replace ? SCREEN.start.file.replaced : SCREEN.start.file.opened} ${SCREEN.start.file.openedWho}`;
    state.askWho = true;
    Object.assign(state.list, newListState());
    go(activitiesHash());
    return r;
  },
  onCheckFile: (file) => {
    state.session = null;
    state.pendingFiles = [file];
    go(checkHash());
  },
  onStart: (ws, { replace }) => {
    const reviewer = defaultPerson(ws);
    const r = startLedger(store, ws, { replace, viewer: viewerOf(reviewer), at: now() });
    if (!r.ok) return r;
    state.session = r.session;
    state.person = reviewer;
    state.saveState = { kind: 'saved', time: clockTime(new Date()) };
    state.copySaved = false;
    state.flash = SCREEN.forms.start.started;
    Object.assign(state.list, newListState());
    go(activitiesHash());
    return r;
  },
});

byId('leave-demo').addEventListener('click', () => {
  // A decision or question typed on the Review screens and not saved: ask first.
  if (hasUnsaved() && !window.confirm(SCREEN.review.unsavedWarning)) return;
  state.session = null;
  history.pushState(null, '', location.pathname);
  render();
  byId('start-heading').focus();
});

// ---------------------------------------------------------------------------
// Switch person. Roles in this version are a demo switch, not access control.

function setUpPerson() {
  const dialog = byId('dialog-person');
  const choice = byId('person-choice');
  const nameField = byId('person-name-field');
  const name = byId('person-name');
  const problem = byId('person-problem');
  let choices = [];

  const showName = () => {
    const chosen = choices.find((c) => c.value === choice.value);
    show(nameField, Boolean(chosen?.needsName));
    if (chosen?.needsName && name.value.trim() === '') name.value = chosen.suggestedName ?? '';
  };

  openPerson = (opener) => {
    choices = peopleChoices(workspace());
    choice.replaceChildren(...choices.map((c) => el('option', { text: c.label, attrs: { value: c.value } })));
    choice.value = choiceValueOf(workspace(), state.person);
    name.value = state.person.kind === 'lead' ? state.person.name : '';
    setText(byId('person-heading'), SCREEN.person.title);
    setText(byId('roles-line'), ROLES_LINE);
    setText(byId('person-switch'), SCREEN.person.switch);
    setText(byId('person-cancel'), SCREEN.person.cancel);
    show(problem, false);
    showName();
    openDialog(dialog, opener);
  };
  byId('open-person').addEventListener('click', (event) => openPerson(event.currentTarget));
  choice.addEventListener('change', () => {
    name.value = '';
    showName();
  });
  byId('person-switch').addEventListener('click', () => {
    const result = choosePerson(workspace(), choice.value, name.value);
    if (!result.ok) {
      setText(problem, result.problem);
      show(problem, true);
      name.focus();
      return;
    }
    state.person = result.person;
    // A saved ledger remembers the choice beside the workspace, never inside it, so it is not exported.
    // The demo keeps it in memory only.
    keep(workspace(), { viewer: viewerOf(result.person) });
    dialog.close();
    state.lastRoute = null;
    render();
  });
  byId('person-cancel').addEventListener('click', () => dialog.close());
}

// ---------------------------------------------------------------------------
// Pop-ups, filters and forms

const host = {
  workspace,
  person: () => state.person,
  demo: isDemo,
  today,
  now,
  timeZone,
  keep: (next) => keep(next),
  setAddress: (hash) => {
    // The new draft's own address, without drawing the form again.
    history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
    state.drawnAddress = `${location.search}${location.hash}`;
    state.lastRoute = `${isDemo()}|${location.hash}`;
  },
  go,
  flash: (text) => {
    state.flash = text;
  },
  openJoin: (activityId, opener, options) => openJoin(activityId, opener, options),
};

// ---------------------------------------------------------------------------
// The Data page

/** Download a backup and record when. Returns the file name, and a problem when it could not be recorded. */
function exportBackup() {
  const at = now();
  const file = exportWorkspace(workspace(), at, {
    fileName: backupFileName(workspace().settings, state.person, { date: today(), time: clockTime(at, timeZone()), demo: isDemo() }),
  });
  download(file);
  const r = recordBackup(state.session, store, at);
  state.session = r.session;
  renderStatusBar(); // the reminder after a week without a backup goes at once
  return { fileName: file.fileName, problem: r.ok ? null : r.problem };
}

const problemText = (saveState) => (saveState.kind === 'problem' ? saveState.message : null);

setUpData({
  workspace,
  person: () => state.person,
  demo: isDemo,
  now,
  today,
  timeZone,
  backup: () => state.session?.backup ?? null,
  exportBackup,
  go,
  add: (next, { backupFirst, added }) => {
    // Another tab or window saved this ledger after this page loaded it: nothing is added.
    if (changedElsewhere(state.session, store)) return SCREEN.data.check.otherTab;
    if (backupFirst) exportBackup();
    const problem = problemText(keep(next));
    if (problem) return problem;
    go(activitiesHash(), isDemo() ? `${addedText(added)} ${SCREEN.data.check.demoAdded}` : addedText(added));
    return null;
  },
  replace: (next) => {
    state.person = restorePerson(next, viewerOf(state.person));
    const saveState = keep(next, { viewer: viewerOf(state.person), newLedger: true });
    Object.assign(state.list, newListState());
    renderCompanies();
    renderStatusBar();
    return problemText(saveState);
  },
  erase: () => {
    const r = eraseLedger(state.session, store);
    if (!r.ok) return r.problem;
    state.session = null;
    state.person = null;
    state.saveState = { kind: 'none' };
    state.startFlash = SCREEN.start.erased;
    go('#/');
    return null;
  },
});

setUpPerson();
setUpFilters(state.list, ({ announceCount }) => render({ announceCount }));
setUpContractView(() => ({ workspace: workspace(), today: today() }));
setUpForm(host);
setUpJoin(host);
setUpReview({
  ...host,
  latest: () => {
    // Another tab saved this ledger after this page loaded it: read what is saved now.
    if (!isDemo() && changedElsewhere(state.session, store)) {
      const saved = savedLedger(store);
      if (saved.kind === 'saved') {
        state.session = saved.session;
        state.saveState = { kind: 'loaded' };
        renderStatusBar();
      }
    }
    return workspace();
  },
  openPerson: (opener) => openPerson(opener),
});
byId('open-join').addEventListener('click', (event) => {
  const route = parseRoute(location.hash);
  const activity = workspace()?.activities.find((a) => a.number === route.number);
  if (activity) openJoin(activity.id, event.currentTarget);
});
setUpContract({
  ...host,
  keep: (next, options = {}) => problemText(keep(next, options)),
  draftCopy: () => state.session?.draftCopy ?? null,
  keepDraftCopy: (copy) => {
    const r = keepDraftCopy(state.session, store, copy);
    state.session = r.session;
    return r.ok ? null : r.problem;
  },
  changedElsewhere: () => changedElsewhere(state.session, store) || draftCopyChangedElsewhere(state.session, store),
  viewer: () => viewerOf(state.person),
  afterSettings: (before, after) => {
    // The person viewing follows a changed name, and is never nobody.
    const was = viewerOf(state.person);
    const viewer = viewerAfterSettings(before, after, was);
    state.person = restorePerson(after, viewer);
    if (JSON.stringify(viewerOf(state.person)) !== JSON.stringify(was)) keep(after, { viewer: viewerOf(state.person) });
    renderCompanies();
    renderStatusBar();
  },
  openPerson: (opener) => openPerson(opener),
});
setUpReports({ demo: isDemo, today });
setUpLogos({
  current: () => ({ workspace: workspace(), person: state.person, demo: isDemo() }),
  onChange: (key, value) => {
    const logos = { ...(workspace().settings.logos ?? { client: null, provider: null }), [key]: value };
    if (isDemo()) {
      // In the demo anyone can try this; the picture stays only in this page's memory.
      const next = structuredClone(workspace());
      next.settings.logos = logos;
      keep(next);
      renderCompanies();
      return null;
    }
    // Logos are a setting, so only the contract owner changes them.
    const r = updateSettings(workspace(), { changes: { logos } }, actorOf(state.person), now());
    if (!r.ok) return r.reason;
    keep(r.workspace);
    renderCompanies();
    return state.saveState.kind === 'problem' ? state.saveState.message : null;
  },
});

setText(byId('app-name'), APP_NAME);
const updated = updatedText(document.lastModified, new Date());
setText(byId('page-updated'), updated ?? '');
show(byId('page-updated'), updated !== null);
setText(byId('visits-note'), SCREEN.visits);
render();
