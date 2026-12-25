// The Reports tab (Phase 6a): choose a report, who it is for and the period,
// then read it, print it, download its list for Excel or copy it as text.
//
// Every figure and sentence comes from reports.js. This file only draws the
// sections it returns, with textContent and createElement, and never works
// out a number of its own: a bar's length is the only thing measured here.

import { SCREEN, REPORT_WORDS as W, AUDIENCES } from './content.js';
import {
  serviceReviewPack,
  contractYearSummary,
  contractSummary,
  continualImprovementRegister,
  billingFlags,
  reportText,
  formatNumber,
} from './reports.js';
import { reportCsv } from './csv.js';
import { reportCsvFileName } from './files.js';
import { reportsHash, defaultAudience, barShare, companiesView, contractHash } from './view.js';
import { byId, el, picture, arrowHead, show, setText, fillSelect, download, announce } from './uiDom.js';

const S = SCREEN.reports;


let host = null;

const state = {
  kind: null, // the report on screen; the audience starts again when it changes
  audience: 'internal',
  showValue: true,
  registerForCustomer: false, // the customer register needs a clear choice
  top: 'top-beyond', // which "Top 10" list
  open: new Set(), // "Show every activity" and the like, opened for this report
  report: null,
  year: null,
  savedTitle: null,
};

// ---------------------------------------------------------------------------
// Building the report from the choices

function buildReport(ws, choice, asOf) {
  const audience = state.audience;
  const showReferenceValue = state.showValue && Boolean(ws.settings.rate);
  switch (choice.kind) {
    case 'month':
      return serviceReviewPack(ws, { month: choice.month, asOf, audience, showReferenceValue });
    case 'year':
      return contractYearSummary(ws, { year: choice.year, asOf, audience, showReferenceValue });
    case 'contract':
      return contractSummary(ws, { asOf, audience, showReferenceValue });
    case 'improvements':
      return continualImprovementRegister(ws, { asOf, audience, ...(choice.year ? { year: choice.year } : {}) });
    default:
      return billingFlags(ws, { asOf, audience });
  }
}

const hasApprovedList = (ws) => ws.baselines.some((b) => b.status === 'approved');

// ---------------------------------------------------------------------------
// Bars: one scale per list, set by the longest bar, never under 12px

function sizeBar(node, share) {
  // The room kept beside a bar for its number ("1,234.5 h") is --number-room in styles.css.
  node.style.width = `max(12px, calc((100% - var(--number-room, 88px)) * ${share.toFixed(4)}))`;
}

/** A bar beyond the contract line, with its arrow end. */
function beyondBar(kind, share) {
  const bar = el('span', { className: `bar rbar rbar-${kind}`, attrs: { 'aria-hidden': 'true' } });
  sizeBar(bar, share);
  bar.append(el('span', { className: `bar-segment bar-${kind}` }));
  const head = arrowHead(kind);
  head.setAttribute('preserveAspectRatio', 'none');
  bar.append(head);
  return bar;
}

/** A plain bar on the contract side, touching the line. */
function insideBar(kind, share) {
  const bar = el('span', { className: `rbar-in rbar-in-${kind}`, attrs: { 'aria-hidden': 'true' } });
  sizeBar(bar, share);
  return bar;
}

/** "24 h" never breaks between the number and its unit. */
const keepUnits = (text) => String(text).replace(/(\d) h\b/g, '$1\u00a0h');

const hoursText = (hours) => `${formatNumber(hours)} h`;

/** A bar and its number, side by side. Nothing when there are no hours but the number. */
function barCell(kind, hours, largest, { inside = false, unit = true } = {}) {
  const cell = el('div', { className: inside ? 'rbar-cell is-inside' : 'rbar-cell' });
  const share = barShare(hours, largest);
  if (share > 0) cell.append(inside ? insideBar(kind, share) : beyondBar(kind, share));
  cell.append(el('strong', { className: 'rbar-number', text: unit ? hoursText(hours) : formatNumber(hours) }));
  return cell;
}

const largestOf = (rows, key = 'hours') => Math.max(0, ...rows.map((r) => (typeof r[key] === 'number' ? r[key] : 0)));

// ---------------------------------------------------------------------------
// Sections, one drawing for each layout

function sectionHeading(section, report) {
  if (section.title === report.title) return null; // the register and the billing flags
  // The two sides of the red line have their own column heads, so their heading is for screen readers.
  const className = section.layout === 'sides' ? 'visually-hidden' : 'rsection-title';
  return el('h4', { className, text: section.title, attrs: { id: `rs-${section.id}`, tabindex: '-1' } });
}

function sidesSection(section) {
  const largest = largestOf(section.rows);
  const body = section.rows.map((r) =>
    el('tr', {}, [
      el('th', { text: r.label, attrs: { scope: 'row' } }),
      el('td', { className: 'rsides-in' }, [r.side === 'inside' ? barCell(r.kind, r.hours, largest, { inside: true }) : null]),
      el('td', { className: 'rsides-out' }, [r.side === 'beyond' ? barCell(r.kind, r.hours, largest) : null]),
    ]),
  );
  return el('table', { className: 'rsides' }, [
    el('caption', { className: 'visually-hidden', text: section.title }),
    el('thead', {}, [
      el('tr', {}, [
        el('td', {}),
        el('th', { className: 'rsides-in', text: W.inContract, attrs: { scope: 'col' } }),
        el('th', { className: 'rsides-out', text: W.beyond, attrs: { scope: 'col' } }),
      ]),
    ]),
    el('tbody', {}, body),
  ]);
}

function allowanceSection(section) {
  const nodes = [];
  for (const r of section.rows) {
    const track = el('div', { className: 'rallow-track', attrs: { 'aria-hidden': 'true' } });
    const used = el('span', { className: 'rallow-used' });
    used.style.width = `${(r.available > 0 ? Math.min(1, r.used / r.available) : r.used > 0 ? 1 : 0) * 100}%`;
    track.append(used);
    if (typeof r.mark === 'number') {
      const mark = el('span', { className: 'rallow-mark' });
      mark.style.left = `${Math.min(1, Math.max(0, r.mark)) * 100}%`;
      track.append(mark);
    }
    const label = el('span', { className: 'rallow-mark-label', text: r.markLabel ?? '' });
    if (typeof r.mark === 'number') label.style.paddingRight = `${(1 - Math.min(1, Math.max(0, r.mark))) * 100}%`;
    nodes.push(track, el('div', { className: 'rallow-text' }, [el('span', { text: r.text }), label]));
  }
  for (const n of section.note ?? []) nodes.push(el('p', { className: 'rsection-note', text: n }));
  return el('div', { className: 'rallow' }, nodes);
}

function listRow(r, section, largest) {
  if (section.ranked) {
    return el('li', { className: 'rlist-row is-ranked' }, [
      el('span', { className: 'rlist-rank', text: String(r.rank) }),
      el('div', { className: 'rlist-what' }, [
        el('strong', { className: 'rlist-title', text: r.title }),
        el('span', { className: 'visually-hidden', text: ` ${r.number}` }),
        r.line ? el('div', { className: 'rlist-line', text: r.line }) : null,
      ]),
      el('div', { className: 'rlist-bar' }, [barCell('absorbed', r.hours, largest)]),
    ]);
  }
  return el('li', { className: section.compact ? 'rlist-row is-compact' : 'rlist-row' }, [
    el('span', { className: 'rlist-number', text: r.number }),
    el('div', { className: 'rlist-what' }, [el('span', { className: 'rlist-title', text: r.title }), r.line ? el('div', { className: 'rlist-line', text: r.line }) : null]),
    section.compact ? null : el('strong', { className: 'rlist-tag', text: r.tagLabel ?? '' }),
    el('strong', { className: 'rlist-hours', text: hoursText(r.hours) }),
  ]);
}

function listSection(section) {
  const largest = largestOf(section.rows);
  const nodes = [el('ol', { className: section.ranked ? 'rlist is-ranked' : 'rlist' }, section.rows.map((r) => listRow(r, section, largest)))];
  if (section.note) nodes.push(el('p', { className: 'rsection-note', text: section.note }));
  return el('div', {}, nodes);
}

function cellValue(row, column) {
  const v = row[column.key];
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') {
    if (column.blankZero && v === 0) return '';
    return column.unit ? `${formatNumber(v)} ${column.unit}` : formatNumber(v);
  }
  return String(v);
}

function tableSection(section) {
  const barColumn = section.columns.find((c) => c.bar);
  const largest = barColumn ? largestOf(section.rows, barColumn.key) : 0;
  const head = el('tr', {}, section.columns.map((c) => el('th', { className: c.kind === 'number' && !c.bar ? 'is-number' : c.bar ? 'is-bar' : '', text: c.heading, attrs: { scope: 'col' } })));
  const rows = section.rows.map((r) =>
    el(
      'tr',
      { className: r.notStarted ? 'is-not-started' : '' },
      section.columns.map((c, i) => {
        const attrs = { 'data-label': c.heading };
        if (i === 0) return el('th', { text: cellValue(r, c), attrs: { scope: 'row' } });
        if (c.bar) {
          if (r.notStarted) return el('td', { className: 'is-bar', text: W.notStarted, attrs });
          return el('td', { className: 'is-bar', attrs }, [barCell(c.bar, r[c.key] ?? 0, largest, { unit: false })]);
        }
        return el('td', { className: c.kind === 'number' ? 'is-number' : '', text: r.notStarted ? '' : cellValue(r, c), attrs });
      }),
    ),
  );
  const foot = section.total
    ? el('tfoot', {}, [
        el(
          'tr',
          {},
          section.columns.map((c, i) =>
            i === 0
              ? el('th', { text: section.total.label ?? W.total, attrs: { scope: 'row' } })
              : el('td', { className: c.bar ? 'is-bar' : 'is-number', text: cellValue(section.total, c), attrs: { 'data-label': c.heading } }),
          ),
        ),
      ])
    : null;
  return el('table', { className: 'rtable' }, [el('caption', { className: 'visually-hidden', text: section.title }), el('thead', {}, [head]), el('tbody', {}, rows), foot]);
}

function barsSection(section) {
  const largest = largestOf(section.rows);
  return el(
    'ul',
    { className: section.id === 'split' ? 'rbars has-line' : 'rbars' },
    section.rows.map((r) => el('li', { className: 'rbars-row' }, [el('span', { className: 'rbars-label', text: r.label }), barCell('absorbed', r.hours, largest)])),
  );
}

function itemsSection(section) {
  const nodes = [];
  if (section.intro) nodes.push(el('p', { className: 'rsection-intro', text: section.intro }));
  nodes.push(
    el(
      'ul',
      { className: 'ritems' },
      section.rows.map((r) => el('li', {}, [`${r.number} ${r.title}: `, el('strong', { text: keepUnits(hoursText(r.hours)) }), r.after ?? ''])),
    ),
  );
  return el('div', {}, nodes);
}

function paragraph({ strong, text, end }, className = 'rpara') {
  const parts = [];
  if (strong) parts.push(el('strong', { text: strong }));
  if (text) parts.push(`${parts.length ? ' ' : ''}${text}`);
  if (end) parts.push(parts.length ? ' ' : '', el('strong', { text: end }));
  return el('p', { className }, parts);
}

function paragraphsSection(section) {
  return el('div', { className: 'rparas' }, section.rows.map((r) => paragraph(r)));
}

function fullSection(section) {
  return el(
    'div',
    { className: 'rfull' },
    section.rows.map((r) => {
      const details = [];
      for (const d of r.details ?? []) details.push(el('strong', { text: d.strong }), ` ${keepUnits(d.text)} `);
      return el('article', { className: 'rfull-item' }, [
        el('div', { className: 'rfull-head' }, [el('span', { className: 'rfull-number', text: r.number }), el('strong', { className: 'rfull-hours', text: hoursText(r.hours) })]),
        el('h5', { className: 'rfull-title', text: r.title }),
        el('p', { className: 'rfull-done', text: r.whatWasDone }),
        el('p', { className: 'rfull-details' }, details),
      ]);
    }),
  );
}

/** "Used" in the table of periods: green inside the allowance, then blue past the red line for the hours above. */
function usedCell(row, largest) {
  const cell = el('div', { className: 'rused' });
  const bar = el('span', { className: 'rused-bar', attrs: { 'aria-hidden': 'true' } });
  const inside = el('span', { className: 'rused-in' });
  inside.style.width = `${barShare(row.inside, largest) * 100}%`;
  bar.append(inside);
  if (row.above > 0) {
    const above = el('span', { className: 'rused-above' });
    above.style.width = `${barShare(row.above, largest) * 100}%`;
    bar.append(above);
  }
  cell.append(bar, el('span', { className: 'rused-number', text: hoursText(row.used) }));
  return cell;
}

function periodsSection(section) {
  const largest = largestOf(section.rows, 'used');
  const nodes = [];
  if (section.intro) nodes.push(paragraph(section.intro, 'rsection-intro'));
  const head = el('tr', {}, section.columns.map((c) => el('th', { className: c.key === 'label' ? '' : c.key === 'used' ? 'is-used' : 'is-number', text: c.heading, attrs: { scope: 'col' } })));
  const rows = section.rows.map((r) =>
    el(
      'tr',
      {},
      section.columns.map((c) => {
        const attrs = { 'data-label': c.heading };
        if (c.key === 'label') return el('th', { text: r.label, attrs: { scope: 'row' } });
        if (c.key === 'used') return el('td', { className: 'is-used', attrs }, [usedCell(r, largest)]);
        if (c.key === 'above') return el('td', { className: 'is-number' }, [el('strong', { text: r.above > 0 ? hoursText(r.above) : '0' })]);
        return el('td', { className: 'is-number', text: cellValue(r, c), attrs });
      }),
    ),
  );
  const total = section.total;
  const foot = total
    ? el('tfoot', {}, [
        el(
          'tr',
          {},
          section.columns.map((c) =>
            c.key === 'label'
              ? el('th', { text: total.label ?? W.total, attrs: { scope: 'row' } })
              : el('td', { className: c.key === 'used' ? 'is-used' : 'is-number', text: typeof total[c.key] === 'number' ? (c.unit ? hoursText(total[c.key]) : formatNumber(total[c.key])) : '', attrs: { 'data-label': c.heading } }),
          ),
        ),
      ])
    : null;
  nodes.push(el('table', { className: 'rtable rperiods' }, [el('caption', { className: 'visually-hidden', text: section.title }), el('thead', {}, [head]), el('tbody', {}, rows), foot]));
  if (section.note) nodes.push(el('p', { className: 'rsection-note', text: section.note }));
  return el('div', {}, nodes);
}

function proofSection(section) {
  const nodes = [];
  const used = section.total?.hours ?? 0;
  const above = section.total?.above ?? 0;
  const band = el('div', { className: 'rband' });
  const green = el('span', { className: 'rband-in', text: section.bandText });
  const whole = Math.max(used, section.available ?? 0);
  green.style.width = `${(whole > 0 ? Math.min(1, (section.available ?? 0) / whole) : 1) * 100}%`;
  band.append(green);
  if (above > 0) {
    const blue = el('span', { className: 'rband-above', attrs: { 'aria-hidden': 'true' } });
    blue.style.width = `${(above / whole) * 100}%`;
    band.append(blue);
  }
  nodes.push(band);
  for (const p of section.intro ?? []) nodes.push(paragraph(p, 'rsection-intro'));
  if (section.carryRows?.length) {
    nodes.push(
      tableSection({
        title: section.title,
        columns: section.carryColumns,
        rows: section.carryRows,
        total: null,
      }),
    );
  }
  const head = el('tr', {}, section.columns.map((c) => el('th', { className: c.kind === 'number' ? 'is-number' : '', text: c.heading, attrs: { scope: 'col' } })));
  // Three groups of rows, so that on paper the line is never cut off from the activity it stands above.
  const groups = [[]];
  let rows = groups[0];
  for (const r of section.rows) {
    const crossing = r.crossesHere && section.crossing;
    if (crossing) {
      rows = [];
      groups.push(rows);
      rows.push(el('tr', { className: 'rproof-crossing' }, [el('th', { text: section.crossing.text, attrs: { colspan: String(section.columns.length), scope: 'colgroup' } })]));
    }
    rows.push(
      el(
        'tr',
        {},
        section.columns.map((c, i) => {
          const attrs = { 'data-label': c.heading };
          if (i === 0) return el('th', { text: cellValue(r, c), attrs: { scope: 'row' } });
          if (c.key === 'title') return el('td', { className: 'rproof-title', text: r.title, attrs });
          if (c.key === 'above') return el('td', { className: 'is-number', attrs }, [el('strong', { text: cellValue(r, c) })]);
          return el('td', { className: c.kind === 'number' ? 'is-number' : '', text: cellValue(r, c), attrs });
        }),
      ),
    );
    if (crossing) {
      rows = [];
      groups.push(rows);
    }
  }
  const foot = section.total
    ? el('tfoot', {}, [
        el(
          'tr',
          {},
          section.columns.map((c) => {
            if (c.key === 'title') return el('th', { text: section.total.label ?? W.total, attrs: { scope: 'row' } });
            if (c.key === 'hours') return el('td', { className: 'is-number', text: formatNumber(section.total.hours), attrs: { 'data-label': c.heading } });
            if (c.key === 'above') return el('td', { className: 'is-number', text: hoursText(section.total.above), attrs: { 'data-label': c.heading } });
            return el('td', {});
          }),
        ),
      ])
    : null;
  nodes.push(el('table', { className: 'rtable rproof' }, [el('caption', { className: 'visually-hidden', text: section.title }), el('thead', {}, [head]), ...groups.filter((g) => g.length > 0).map((g) => el('tbody', {}, g)), foot]));
  for (const n of section.note ?? []) nodes.push(el('p', { className: 'rsection-note', text: n }));
  return el('div', { className: 'rproof-wrap' }, nodes);
}

function registerSection(section, key) {
  const opened = state.open.has(`${key}|${section.id}`);
  const head = el('tr', {}, [
    el('th', { text: W.number, attrs: { scope: 'col' } }),
    el('th', { text: W.improvement, attrs: { scope: 'col' } }),
    el('th', { text: W.when, attrs: { scope: 'col' } }),
    el('th', { className: 'is-number', text: W.hours, attrs: { scope: 'col' } }),
  ]);
  const rows = section.rows.map((r) =>
    el('tr', {}, [
      el('th', { text: r.number, attrs: { scope: 'row' } }),
      el('td', { attrs: { 'data-label': W.improvement } }, [
        el('div', { text: r.title }),
        r.line ? el('div', { className: 'rlist-line', text: r.line }) : null,
        opened && r.whatWasDone ? el('p', { className: 'rreg-done', text: r.whatWasDone }) : null,
      ]),
      el('td', { className: 'rreg-when', text: r.when ?? '', attrs: { 'data-label': W.when } }),
      el('td', { className: 'is-number', attrs: { 'data-label': W.hours } }, [el('strong', { text: hoursText(r.hours) })]),
    ]),
  );
  const nodes = [el('table', { className: 'rtable rreg' }, [el('caption', { className: 'visually-hidden', text: section.title }), el('thead', {}, [head]), el('tbody', {}, rows)])];
  if (section.more && !opened && section.rows.length) nodes.push(moreButton(section.more, `${key}|${section.id}`, null));
  return el('div', {}, nodes);
}

function flagsSection(section) {
  const head = el('tr', {}, [
    el('th', { text: W.contractCounts, attrs: { scope: 'col' } }),
    el('th', { text: W.countingPeriod, attrs: { scope: 'col' } }),
    el('th', { text: W.asRecorded, attrs: { scope: 'col' } }),
    el('th', { className: 'is-number', text: W.hours, attrs: { scope: 'col' } }),
  ]);
  const rows = section.rows.map((r) =>
    el('tr', {}, [
      el('th', { attrs: { scope: 'row' } }, [el('strong', { text: r.heading }), ...(r.list ?? []).map((a) => el('div', { className: 'rlist-line', text: `${a.number} ${a.title}` }))]),
      el('td', { text: r.periodWords, attrs: { 'data-label': W.countingPeriod } }),
      el('td', { text: r.volumeText ?? '', attrs: { 'data-label': W.asRecorded } }),
      el('td', { className: 'is-number', attrs: { 'data-label': W.hours } }, [el('strong', { text: hoursText(r.hours) })]),
    ]),
  );
  const nodes = [el('table', { className: 'rtable rflags' }, [el('caption', { className: 'visually-hidden', text: section.title }), el('thead', {}, [head]), el('tbody', {}, rows)])];
  if (section.note) nodes.push(el('p', { className: 'rpara', text: section.note }));
  return el('div', {}, nodes);
}

function sectionBody(section, key) {
  switch (section.layout) {
    case 'sides':
      return sidesSection(section);
    case 'allowance':
      return allowanceSection(section);
    case 'list':
      return listSection(section);
    case 'table':
      return tableSection(section);
    case 'bars':
      return barsSection(section);
    case 'items':
      return itemsSection(section);
    case 'paragraphs':
      return paragraphsSection(section);
    case 'full':
      return fullSection(section);
    case 'periods':
      return periodsSection(section);
    case 'proof':
      return proofSection(section);
    case 'register':
      return registerSection(section, key);
    case 'flags':
      return flagsSection(section);
    default:
      return null;
  }
}

/** "Show every activity" and the like: opens the part for this report, then moves focus to it. */
function moreButton(text, openKey, focusId) {
  const button = el('button', { className: 'link-button rmore', text, attrs: { type: 'button', 'aria-expanded': 'false' } });
  button.addEventListener('click', () => {
    state.open.add(openKey);
    drawReport();
    const target = focusId ? byId(focusId) : null;
    if (target) target.focus();
  });
  return button;
}

/** "Top 10" with its two lists to choose from: buttons that say which one is shown. */
function topChoice(sections, chosenId) {
  const buttons = sections.map((s) => {
    const button = el('button', {
      className: 'rtop-choice',
      text: s.choice.label,
      attrs: { type: 'button', 'aria-pressed': String(s.id === chosenId), 'aria-controls': `rs-body-${s.id}` },
    });
    button.addEventListener('click', () => {
      state.top = s.id;
      drawReport();
      const again = [...document.querySelectorAll('.rtop-choice')].find((b) => b.textContent === s.choice.label);
      if (again) again.focus();
    });
    return button;
  });
  return el('div', { className: 'rtop' }, [
    el('h4', { className: 'rsection-title', text: sections[0].title, attrs: { id: 'rs-top', tabindex: '-1' } }),
    el('div', { className: 'rtop-choices', attrs: { role: 'group', 'aria-label': W.topOf } }, buttons),
  ]);
}

function drawSections(report, key) {
  const nodes = [];
  const sections = report.sections;
  const tops = sections.filter((s) => s.choice?.group === 'top');
  const chosenTop = tops.find((s) => s.id === state.top)?.id ?? tops[0]?.id ?? null;
  let i = 0;
  while (i < sections.length) {
    const section = sections[i];
    // Two short breakdowns side by side; the ones behind "Show by team and by type too" wait for it.
    if (section.pair) {
      const group = [];
      while (i < sections.length && sections[i].pair === section.pair) group.push(sections[i++]);
      const more = group.find((s) => s.more)?.more;
      const openKey = `${key}|${section.pair}`;
      if (more && !state.open.has(openKey)) {
        nodes.push(moreButton(more, openKey, `rs-${group[0].id}`));
        continue;
      }
      nodes.push(el('div', { className: 'rpair' }, group.map((s) => el('section', { className: `rsection rsection-${s.layout}` }, [sectionHeading(s, report), sectionBody(s, key)]))));
      continue;
    }
    i += 1;
    if (section.choice?.group === 'top') {
      if (section.id !== chosenTop) continue;
      const head = tops.length > 1 ? topChoice(tops, chosenTop) : sectionHeading(section, report);
      nodes.push(el('section', { className: 'rsection rsection-list', attrs: { id: `rs-body-${section.id}` } }, [head, sectionBody(section, key)]));
      continue;
    }
    if (section.more && section.layout !== 'register') {
      const openKey = `${key}|${section.id}`;
      if (!state.open.has(openKey)) {
        nodes.push(moreButton(section.more, openKey, `rs-${section.id}`));
        continue;
      }
    }
    nodes.push(el('section', { className: `rsection rsection-${section.layout}` }, [sectionHeading(section, report), sectionBody(section, key)]));
  }
  return nodes;
}

function companiesLine(ws, report) {
  const companies = companiesView(ws.settings).map((c) =>
    el('span', { className: 'rcompany' }, [c.logo ? picture(c.logo, `${c.name} logo`, { className: 'rcompany-logo' }) : null, el('strong', { text: c.name })]),
  );
  return el('div', { className: 'rhead' }, [
    el('div', { className: 'rcompanies' }, [companies[0], el('span', { className: 'rcompany-divider', attrs: { 'aria-hidden': 'true' } }), companies[1]]),
    el('p', { className: 'raudience', text: report.audienceLine }),
  ]);
}

// ---------------------------------------------------------------------------
// The screen

let current = null; // { choice, ws, asOf }

function reportKey() {
  const c = current.choice;
  return `${c.kind}|${c.month ?? ''}|${c.year ?? ''}|${state.audience}`;
}

/** Draw the report for the current choices into the article. */
function drawReport() {
  const { ws, choice, asOf } = current;
  const article = byId('report');
  state.report = null;
  const actions = byId('report-actions');

  if (!hasApprovedList(ws)) {
    article.replaceChildren(el('p', { className: 'rempty', text: S.nothingApproved }), el('p', {}, [el('a', { text: S.toContract, attrs: { href: contractHash() } })]));
    show(actions, false);
    return;
  }
  if (choice.kind === 'improvements' && state.audience === 'customer' && !state.registerForCustomer) {
    // It lists work inside the allowance, so the customer version needs a clear choice.
    const button = el('button', { className: 'button', text: S.registerShow, attrs: { type: 'button' } });
    button.addEventListener('click', () => {
      state.registerForCustomer = true;
      drawReport();
      byId('report').querySelector('.rtitle')?.focus();
    });
    article.replaceChildren(el('p', { className: 'rempty', text: S.registerCustomer }), el('p', {}, [button]));
    show(actions, false);
    return;
  }
  const result = buildReport(ws, choice, asOf);
  if (!result.ok) {
    article.replaceChildren(el('p', { className: 'rempty', text: result.problem }));
    show(actions, false);
    return;
  }
  const report = result.report;
  state.report = report;
  show(actions, true);
  const key = reportKey();
  const nodes = [
    companiesLine(ws, report),
    el('h3', { className: 'rtitle', text: report.title, attrs: { id: 'report-title', tabindex: '-1' } }),
    report.subtitle ? el('p', { className: 'rsubtitle', text: report.subtitle }) : null,
    report.lead ? paragraph(report.lead, 'rlead') : null,
    ...drawSections(report, key),
    el('footer', { className: 'rfoot' }, [el('p', { text: (report.footer?.lines ?? [report.footer?.text]).filter(Boolean).join(' ') })]),
  ];
  article.replaceChildren(...nodes.filter(Boolean));
  setPrintSheet(report);
}

/**
 * The footer line and page numbers on every printed page, in the page's
 * margins. Built as a stylesheet in code, because the as-of date changes;
 * nothing here comes from a person's text.
 */
function setPrintSheet(report) {
  if (typeof CSSStyleSheet !== 'function' || !('adoptedStyleSheets' in document)) return;
  const quote = (t) => `"${String(t).replace(/[\\"]/g, (c) => `\\${c}`).replace(/[\r\n]+/g, ' ')}"`;
  const left = report.footer?.printLine ?? W.printFooter;
  const [before, between, after] = W.pageOf('\u0001', '\u0002').split(/[\u0001\u0002]/);
  const pages = `${quote(before)} counter(page) ${quote(between)} counter(pages) ${quote(after ?? '')}`;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(
      `@page { @bottom-left { content: ${quote(left)}; } @bottom-right { content: ${pages}; } }`,
    );
    document.adoptedStyleSheets = [sheet];
  } catch {
    // A browser that can't do this prints the footer at the end of the report only.
  }
}

/** The choices on the left, as the route and memory say. */
function drawChoices(ws, choice) {
  const nav = byId('report-kinds');
  nav.replaceChildren(
    ...S.kinds.map((k) => {
      const link = el('a', { text: k.label, attrs: { href: reportsHash(k.value === 'month' ? { kind: 'month', month: null } : { kind: k.value, year: k.value === 'year' ? choice.year ?? null : null }) } });
      if (k.value === choice.kind) link.setAttribute('aria-current', 'page');
      return link;
    }),
  );
  fillSelect(byId('report-kind-select'), S.kinds, choice.kind);

  const periodField = byId('report-period-field');
  const hasPeriod = choice.kind === 'month' || choice.kind === 'year' || choice.kind === 'improvements';
  show(periodField, hasPeriod && choice.periods.length > 0);
  if (hasPeriod) {
    setText(byId('report-period-label'), S.periodLabel[choice.kind]);
    const value = choice.kind === 'month' ? choice.month : choice.year ? String(choice.year) : '';
    fillSelect(byId('report-period'), choice.periods, value ?? '');
  }

  byId('report-aud-internal').checked = state.audience === 'internal';
  byId('report-aud-customer').checked = state.audience === 'customer';
  const customer = state.audience === 'customer';
  setText(byId('report-customer-note'), S.customerLeftOut);
  setText(byId('report-names-note'), S.namesNote);
  show(byId('report-customer-note'), customer);
  show(byId('report-names-note'), customer);
  const rate = Boolean(ws.settings.rate);
  const valueKinds = choice.kind === 'month' || choice.kind === 'year' || choice.kind === 'contract';
  show(byId('report-value-field'), rate && valueKinds);
  byId('report-value').checked = state.showValue;
  setText(byId('report-excel-note'), S.excelFormat);
}

/**
 * Draw the Reports screen for a choice from view.js reportChoice.
 * @param {{ choice: object, workspace: object, asOf: string, fresh?: boolean }} options
 * @returns {string} the heading, for the page title
 */
export function renderReports({ choice, workspace, asOf }) {
  if (state.kind !== choice.kind) {
    // Each report starts on its own audience; the reference value follows it.
    state.kind = choice.kind;
    state.audience = defaultAudience(choice.kind);
    state.showValue = state.audience === 'internal';
    state.registerForCustomer = false;
  }
  current = { choice, ws: workspace, asOf };
  setText(byId('report-done'), '');
  show(byId('report-copy-field'), false);
  drawChoices(workspace, choice);
  drawReport();
  return state.report ? `${S.heading}: ${state.report.title}` : S.heading;
}

/** Forget the choices: another ledger was opened. */
export function resetReports() {
  state.kind = null;
  state.open.clear();
  state.top = 'top-beyond';
  current = null;
}

function setAudience(audience) {
  if (audience === state.audience) return;
  state.audience = audience;
  // The reference value is on for our team, and off each time the audience changes to the customer.
  state.showValue = audience === 'internal';
  state.registerForCustomer = false;
  drawChoices(current.ws, current.choice);
  drawReport();
  announce(AUDIENCES.find((a) => a.value === audience)?.label ?? '');
}

const flash = (text) => {
  setText(byId('report-done'), text);
};

function beforePrint() {
  if (!state.report || byId('screen-reports').hidden) return;
  if (state.savedTitle === null) state.savedTitle = document.title;
  document.title = state.report.printTitle;
}

function afterPrint() {
  if (state.savedTitle !== null) document.title = state.savedTitle;
  state.savedTitle = null;
}

/**
 * Wire the controls once.
 * @param {{ demo: () => boolean, today: () => string }} h
 */
export function setUpReports(h) {
  host = h;
  byId('report-kind-select').addEventListener('change', (e) => {
    const kind = e.target.value;
    location.hash = reportsHash({ kind, month: null, year: null });
  });
  byId('report-period').addEventListener('change', (e) => {
    const value = e.target.value;
    const kind = current?.choice.kind;
    if (kind === 'month') location.hash = reportsHash({ kind, month: value });
    else location.hash = reportsHash({ kind, year: value ? Number(value) : null });
  });
  byId('report-aud-internal').addEventListener('change', () => setAudience('internal'));
  byId('report-aud-customer').addEventListener('change', () => setAudience('customer'));
  byId('report-value').addEventListener('change', (e) => {
    state.showValue = e.target.checked;
    drawReport();
  });
  byId('report-print').addEventListener('click', () => {
    beforePrint();
    window.print();
  });
  byId('report-excel').addEventListener('click', () => {
    if (!state.report) return;
    const format = byId('csv-format')?.value === 'semicolon' ? 'semicolon' : 'comma';
    const fileName = reportCsvFileName(current.ws.settings, state.report, format, { demo: host.demo(), year: current.choice.year ?? null });
    download({ fileName, mimeType: 'text/csv;charset=utf-8', text: reportCsv(state.report, { format }) });
    flash(`${S.downloaded} ${fileName}.`);
  });
  byId('report-copy').addEventListener('click', async () => {
    if (!state.report) return;
    const text = reportText(state.report);
    const box = byId('report-copy-box');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('blocked');
      await navigator.clipboard.writeText(text);
      show(byId('report-copy-field'), false);
      flash(S.copied);
    } catch {
      // Copying is blocked: show the text selected, and say how to copy it.
      box.value = text;
      show(byId('report-copy-field'), true);
      box.focus();
      box.select();
      flash(S.copyBlocked);
    }
  });
  window.addEventListener('beforeprint', beforePrint);
  window.addEventListener('afterprint', afterPrint);
}
