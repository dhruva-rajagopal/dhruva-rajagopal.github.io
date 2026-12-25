// The Activities screen: the headline figures, the filters and the list with
// the contract line; and one activity, to read. Everything shown comes from
// view.js. Text goes in only through textContent.

import { SCREEN } from './content.js';
import { headlineView, filterOptions, listView, activityDetailView, hasApprovedBaseline, EMPTY_FILTERS, PAGE_SIZE } from './view.js';
import { byId, el, arrowHead, show, setText, announce } from './uiDom.js';

const L = SCREEN.list;
const FILTER_IDS = { status: 'filter-status', team: 'filter-team', type: 'filter-type', month: 'filter-month' };

/** What the list remembers while the person moves around: filters and how many are shown. */
export function newListState() {
  return { filters: { ...EMPTY_FILTERS }, limit: PAGE_SIZE, optionsFor: null, sizes: null };
}

// ---------------------------------------------------------------------------
// Headline, year bars and day count

function renderHeadline(workspace, today) {
  const h = headlineView(workspace, today);
  const headline = byId('headline');
  headline.replaceChildren();
  h.parts.forEach((part, i) => {
    if (i > 0) headline.append(', ');
    const className = part.kind === 'absorbed' ? 'text-absorbed' : part.kind === 'cip' ? 'text-cip' : '';
    headline.append(el('strong', { className, text: part.text }));
  });
  const track = byId('year-track');
  track.style.setProperty('--years', String(h.yearBars.length));
  track.replaceChildren(
    ...h.yearBars.map((y) => {
      const fill = el('span');
      fill.style.width = `${(y.fraction * 100).toFixed(2)}%`;
      return el('span', {}, [fill]);
    }),
  );
  setText(byId('day-count'), h.dayText);
}

// ---------------------------------------------------------------------------
// Filters

function fillSelect(select, options, value) {
  select.replaceChildren(...options.map((o) => el('option', { text: o.label, attrs: { value: o.value } })));
  select.value = options.some((o) => o.value === value) ? value : '';
}

/**
 * Wire the filters once. onChange runs after the state changes.
 */
export function setUpFilters(listState, onChange) {
  for (const [key, id] of Object.entries(FILTER_IDS)) {
    byId(id).addEventListener('change', (event) => {
      listState.filters[key] = event.target.value;
      listState.limit = PAGE_SIZE;
      onChange({ announceCount: true });
    });
  }
  let timer = null;
  byId('filter-search').addEventListener('input', (event) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      listState.filters.search = event.target.value;
      listState.limit = PAGE_SIZE;
      onChange({ announceCount: true });
    }, 200);
  });
  byId('clear-filters').addEventListener('click', () => {
    clearTimeout(timer);
    listState.filters = { ...EMPTY_FILTERS };
    listState.limit = PAGE_SIZE;
    onChange({ announceCount: true });
    byId('filter-status').focus();
  });
  byId('show-more').addEventListener('click', () => {
    const before = byId('activity-rows').children.length;
    listState.limit += PAGE_SIZE;
    onChange({});
    const firstNew = byId('activity-rows').children[before]?.querySelector('a');
    if (firstNew) firstNew.focus();
  });
}

function renderFilters(workspace, listState) {
  if (listState.optionsFor !== workspace) {
    const options = filterOptions(workspace);
    for (const [key, id] of Object.entries(FILTER_IDS)) fillSelect(byId(id), options[key], listState.filters[key]);
    listState.optionsFor = workspace;
  } else {
    for (const [key, id] of Object.entries(FILTER_IDS)) byId(id).value = listState.filters[key];
  }
  const search = byId('filter-search');
  if (search.value !== listState.filters.search) search.value = listState.filters.search;
}

// ---------------------------------------------------------------------------
// The list

/** The space the bars may use, measured from the first row of the table. */
function measure() {
  const row = byId('activity-rows').querySelector('tr');
  if (!row) return null;
  const contract = row.querySelector('.cell-contract');
  const beyond = row.querySelector('.cell-beyond');
  // Leave room beside each bar for its number (up to "1,234.25 h").
  return {
    maxPx: Math.max(40, Math.floor(beyond.clientWidth - 112)),
    contractMaxPx: Math.max(12, Math.floor(contract.clientWidth - 76)),
  };
}

function hoursWithWords(text, words, className = 'hours') {
  return [el('strong', { className, text, attrs: { 'aria-hidden': 'true' } }), el('span', { className: 'visually-hidden', text: words })];
}

function extraBar(extra) {
  const bar = el('span', { className: 'bar', attrs: { 'aria-hidden': 'true' } });
  bar.style.width = `${extra.px}px`;
  for (const s of extra.segments) {
    const segment = el('span', { className: `bar-segment bar-${s.kind}` });
    segment.style.width = `${s.px}px`;
    segment.style.flex = 'none';
    bar.append(segment);
  }
  bar.append(arrowHead(extra.head));
  return bar;
}

/** The plain bar on the contract side, touching the line: CIP inside the allowance, then normal work. */
export function insideBar(inside) {
  const bar = el('span', { className: 'bar-inside', attrs: { 'aria-hidden': 'true' } });
  bar.style.width = `${inside.px}px`;
  for (const s of inside.segments) {
    const segment = el('span', { className: `bar-inside-part bar-inside-${s.kind}` });
    segment.style.width = `${s.px}px`;
    bar.append(segment);
  }
  return bar;
}

function rowNode(row) {
  const contract = el('div', { className: 'bar-row' });
  const beyond = el('div', { className: 'bar-row' });
  if (row.inside) contract.append(...hoursWithWords(row.inside.text, row.inside.label), insideBar(row.inside));
  if (row.extra) beyond.append(extraBar(row.extra), ...hoursWithWords(row.extra.text, row.extra.label));
  if (row.quiet) beyond.append(el('span', { className: 'hours-quiet', text: `${row.quiet.text}, ${row.quiet.label}` }));

  return el('tr', { attrs: { 'data-id': row.id } }, [
    el('td', { className: 'cell-number', text: row.number, attrs: { 'data-label': L.number } }),
    el('th', { className: 'cell-title', attrs: { scope: 'row' } }, [el('a', { text: row.title, attrs: { href: row.href } })]),
    el('td', { className: 'cell-status', text: row.status, attrs: { 'data-label': L.status } }),
    el('td', { className: 'cell-contract', attrs: { 'data-label': L.contract } }, [contract]),
    el('td', { className: 'cell-beyond', attrs: { 'data-label': L.beyond } }, [beyond]),
  ]);
}

/**
 * Draw the list screen.
 * @param {{ workspace, today, demo, listState, announceCount?, canCreate?: boolean }} options
 *   canCreate: the person may start a new activity (a lead, or a reviewer with a team)
 */
export function renderList({ workspace, today, demo, listState, announceCount = false, canCreate = false, isOwner = false }) {
  renderHeadline(workspace, today);
  renderFilters(workspace, listState);
  setText(byId('new-activity'), L.newActivity);
  show(byId('new-activity'), canCreate);
  // Until a contract baseline is approved, say that activities can be submitted now and approved later.
  setText(byId('no-baseline-text'), L.noBaseline);
  show(byId('no-baseline'), !hasApprovedBaseline(workspace));
  // The link to set up the contract list is only for the contract owner, who can do it.
  setText(byId('no-baseline-link'), SCREEN.contract.setUp);
  show(byId('no-baseline-link'), isOwner);

  const draw = (sizes) => {
    const view = listView(workspace, { filters: listState.filters, limit: listState.limit, demo, canCreate, ...(sizes ?? {}) });
    byId('activity-rows').replaceChildren(...view.rows.map(rowNode));
    return view;
  };
  let view = draw(listState.sizes);
  // Bars share one scale set by the space available: measure, and draw again if the space changed.
  const sizes = measure();
  if (sizes && (!listState.sizes || sizes.maxPx !== listState.sizes.maxPx || sizes.contractMaxPx !== listState.sizes.contractMaxPx)) {
    listState.sizes = sizes;
    view = draw(sizes);
  }

  show(byId('activity-table'), view.rows.length > 0);
  setText(byId('list-empty'), view.emptyText ?? '');
  show(byId('list-empty'), view.emptyText !== null);
  setText(byId('list-shown'), view.shownText);
  show(byId('show-more'), view.hasMore);
  setText(byId('filter-count'), view.foundText);
  show(byId('clear-filters'), view.filtersActive);
  if (announceCount) announce(view.emptyText ?? view.foundText ?? view.shownText);
}

// ---------------------------------------------------------------------------
// One activity, to read (drafts and sent-back activities open in the form for those who may edit them)

const A = SCREEN.activity;

function section(heading, children) {
  return el('section', { className: 'record-section' }, [el('h3', { text: heading }), ...children]);
}

function facts(rows) {
  const dl = el('dl', { className: 'facts' });
  for (const r of rows) dl.append(el('dt', { text: r.label }), el('dd', { text: r.value }));
  return dl;
}

function effortTable(effort) {
  const columns = [
    [A.effortDate, 'date'],
    [A.effortTeam, 'team'],
    [A.effortPhase, 'phase'],
    [A.effortPeople, 'people', true],
    [A.effortHoursEach, 'hoursEach', true],
    [A.effortHours, 'hours', true],
    [A.effortNote, 'note'],
    [A.effortEnteredBy, 'enteredBy'],
  ];
  const head = el('tr', {}, columns.map(([label, , num]) => el('th', { text: label, className: num ? 'num' : '', attrs: { scope: 'col' } })));
  const body = effort.lines.map((line) =>
    el(
      'tr',
      {},
      columns.map(([label, key, num]) => el('td', { text: line[key] || '', className: num ? 'num' : '', attrs: { 'data-label': label } })),
    ),
  );
  const total = el('tr', {}, [
    el('th', { text: A.effortTotal, attrs: { scope: 'row', colspan: '5' } }),
    el('td', { text: effort.totalText, className: 'num', attrs: { 'data-label': A.effortTotal } }),
    el('td', { attrs: { colspan: '2' } }),
  ]);
  return el('table', { className: 'record-table' }, [
    el('caption', { className: 'visually-hidden', text: A.effort }),
    el('thead', {}, [head]),
    el('tbody', {}, body),
    el('tfoot', {}, [total]),
  ]);
}

function hoursList(heading, rows) {
  return el('div', {}, [el('h4', { text: heading }), facts(rows.map((r) => ({ label: r.name, value: r.text })))]);
}

function decisionPart(d) {
  if (d.kind === 'decision') {
    return section(d.heading, [
      facts([
        { label: A.status, value: d.statusText },
        { label: A.tag, value: d.tag },
        { label: A.clause, value: d.clause },
        { label: A.clauseText, value: d.clauseText || A.none },
        { label: A.decidedBy, value: `${d.by}, ${d.on}` },
        ...(d.note ? [{ label: A.note, value: d.note }] : []),
      ]),
    ]);
  }
  if (d.kind === 'question') {
    return section(d.heading, [el('p', { text: d.note }), el('p', { className: 'quiet', text: `${d.by}, ${d.on}` })]);
  }
  return section(d.heading, [el('p', { text: d.text })]);
}

/**
 * The activity on the contract line: CIP inside the allowance and normal work
 * touching the line on the contract side, everything else beyond it. Bars on
 * one scale, short enough for the narrowest phone; every bar has its hours and
 * words beside it.
 */
function contractLinePart(line) {
  const all = [...line.inside, ...line.beyond];
  const max = Math.max(...all.map((p) => p.hours));
  const width = (h) => Math.max(12, Math.round((h / max) * 100));
  const inside = line.inside.map((p) => {
    const bar = el('span', { className: `mini-bar bar-inside-${p.kind}`, attrs: { 'aria-hidden': 'true' } });
    bar.style.width = `${width(p.hours)}px`;
    return el('span', { className: 'mini-part' }, [...hoursWithWords(p.text, p.label), bar]);
  });
  const beyond = line.beyond.map((p) => {
    const bar = el('span', { className: 'bar', attrs: { 'aria-hidden': 'true' } });
    bar.style.width = `${width(p.hours) + 12}px`;
    const body = el('span', { className: `bar-segment bar-${p.kind}` });
    bar.append(body, arrowHead(p.kind));
    return el('span', { className: 'mini-part' }, [bar, ...hoursWithWords(p.text, p.label)]);
  });
  return section(line.heading, [
    el('div', { className: 'mini-line' }, [
      el('div', { className: 'mini-line-contract' }, [el('span', { className: 'mini-line-head', text: line.insideHeading }), ...inside]),
      el('div', { className: 'mini-line-beyond' }, [el('span', { className: 'mini-line-head', text: line.beyondHeading }), ...beyond]),
    ]),
  ]);
}

/**
 * Draw one activity, to read. Returns the heading text (for the page title).
 * @param {{ workspace, number, timeZone, flash?: string|null, mode?: { reason, canAddHours } }} options
 *   flash: a message about what just happened (shown once); mode: from activityMode in forms.js
 */
export function renderActivity({ workspace, number, timeZone, flash = null, mode = null }) {
  const heading = byId('activity-heading');
  const body = byId('activity-body');
  setText(byId('activity-back'), A.back);
  setText(byId('activity-flash'), flash ?? '');
  show(byId('activity-flash'), Boolean(flash));
  const v = activityDetailView(workspace, number, { timeZone });
  show(byId('activity-actions'), Boolean(v && mode?.canAddHours));
  setText(byId('open-join'), SCREEN.forms.join.open);
  // Why this person sees the record to read when they might expect to edit it.
  setText(byId('activity-read-reason'), mode?.reason ?? '');
  show(byId('activity-read-reason'), Boolean(v && mode?.reason));
  if (!v) {
    const label = `ACT-${String(number).padStart(4, '0')}`;
    setText(heading, label);
    body.replaceChildren(el('p', { text: A.notFound }));
    return label;
  }
  setText(heading, v.heading);

  const statusLine = el('p', { className: 'record-status' }, [
    el('strong', { text: v.status }),
    el('span', { text: `${v.effort.totalText} ${A.logged}` }),
    v.ownEffort ? el('span', { text: v.ownEffort }) : null,
  ]);

  const evidence = v.evidence.length
    ? el(
        'ul',
        { className: 'plain-list' },
        v.evidence.map((e) =>
          el('li', {}, [el('strong', { text: e.type }), document.createTextNode(`: ${e.reference}`), e.note ? el('span', { className: 'quiet', text: ` (${e.note})` }) : null]),
        ),
      )
    : el('p', { text: A.noEvidence });

  const effortParts = v.effort.lines.length
    ? [
        effortTable(v.effort),
        el('div', { className: 'totals-row' }, [hoursList(A.byTeam, v.effort.byTeam), hoursList(A.byPhase, v.effort.byPhase)]),
      ]
    : [el('p', { text: A.noEffort })];
  if (v.effort.removedCount > 0) effortParts.push(el('p', { className: 'quiet', text: `${A.removedLines}: ${v.effort.removedCount}` }));

  const history = v.history.length
    ? el(
        'ol',
        { className: 'plain-list history-list' },
        v.history.map((h) =>
          el('li', {}, [
            el('span', { className: 'history-when', text: h.when }),
            el('span', {}, [
              el('strong', { text: h.who }),
              document.createTextNode(` ${h.text}`),
              h.note ? el('span', { className: 'quiet', text: ` ${A.note}: ${h.note}` }) : null,
            ]),
          ]),
        ),
      )
    : el('p', { text: A.noHistory });

  body.replaceChildren(
    statusLine,
    section(A.whatWasDone, [el('p', { text: v.description || A.none })]),
    section(A.request, [facts(v.request)]),
    section(A.details, [facts(v.details)]),
    section(A.evidence, [el('p', { className: 'small-text', text: A.evidenceNote }), evidence]),
    section(A.effort, effortParts),
    decisionPart(v.decision),
    v.contractLine ? contractLinePart(v.contractLine) : null,
    section(A.history, [history]),
  );
  return v.heading;
}
