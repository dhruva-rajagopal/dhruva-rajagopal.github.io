// The Contract view pop-up: the contract years, hours each month on the flat
// contract line, the chosen month's figures, where the absorbed hours went,
// and the year in words. Every number comes from view.js (totals.js and
// reports.js underneath).

import { SCREEN } from './content.js';
import { contractView, chartScrollLeft, chartNeedsSwipe } from './view.js';
import { byId, el, show, setText, openDialog } from './uiDom.js';

const CV = SCREEN.contractView;

/**
 * Wire the pop-up once.
 * @param {() => { workspace: object, today: string }} current what to show when it opens
 */
export function setUpContractView(current) {
  const dialog = byId('dialog-contract');
  const state = { year: undefined, month: undefined, table: false, afterYear: null };

  const render = (focusSelector) => {
    const { workspace, today } = current();
    const v = contractView(workspace, { today, year: state.year, month: state.month });
    state.year = v.year;

    setText(byId('cv-heading'), v.title);
    setText(byId('cv-dates'), v.datesText);
    setText(byId('cv-close'), CV.close);
    renderYears(v, state, render);
    setText(byId('cv-months-heading'), v.monthsHeading);
    setText(byId('cv-toggle-table'), state.table ? CV.showChart : CV.showTable);
    renderChart(v, state, render);
    renderTable(v);
    show(byId('cv-chart-wrap'), !state.table);
    show(byId('cv-legend'), !state.table);
    show(byId('cv-table-wrap'), state.table);
    renderLegend(v);
    renderMonth(v);
    renderWhere(v);
    setText(byId('cv-words-heading'), v.wordsHeading);
    byId('cv-words').replaceChildren(...v.words.map((s) => el('p', { text: s })));
    if (focusSelector) dialog.querySelector(focusSelector)?.focus({ preventScroll: true });
  };

  // On a narrow screen the chart scrolls sideways (the page does not). Keep the
  // chosen month in view, and say there are more months when they do not fit.
  const keepChosenMonthInView = () => {
    const wrap = byId('cv-chart-wrap');
    const swipe = byId('cv-swipe');
    setText(swipe, CV.swipe);
    if (state.table || wrap.hidden) {
      show(swipe, false);
      return;
    }
    const overflows = chartNeedsSwipe(wrap.scrollWidth, wrap.clientWidth);
    show(swipe, overflows);
    const chosen = wrap.querySelector('.cv-m[aria-pressed="true"]');
    if (!chosen) return;
    wrap.scrollLeft = chartScrollLeft({
      itemLeft: chosen.offsetLeft - wrap.firstElementChild.offsetLeft,
      itemWidth: chosen.offsetWidth,
      viewWidth: wrap.clientWidth,
      contentWidth: wrap.scrollWidth,
      scrollLeft: wrap.scrollLeft,
    });
  };

  state.afterYear = () => {
    byId('cv-chart-wrap').scrollLeft = 0;
    keepChosenMonthInView();
  };

  byId('open-contract-view').addEventListener('click', (event) => {
    state.year = undefined;
    state.month = undefined;
    state.table = false;
    render();
    byId('cv-chart-wrap').scrollLeft = 0;
    openDialog(dialog, event.currentTarget);
    keepChosenMonthInView();
  });
  window.addEventListener('resize', () => {
    if (dialog.open) keepChosenMonthInView();
  });
  byId('cv-close').addEventListener('click', () => dialog.close());
  byId('cv-toggle-table').addEventListener('click', () => {
    state.table = !state.table;
    render('#cv-toggle-table');
    keepChosenMonthInView();
  });
}

function renderYears(v, state, render) {
  const box = byId('cv-years');
  box.style.setProperty('--years', String(v.years.length));
  box.replaceChildren(
    ...v.years.map((y) => {
      const fill = el('span', { className: 'cv-year-fill' });
      fill.style.width = `${(y.fraction * 100).toFixed(2)}%`;
      const parts = [el('span', { className: 'cv-year-track', attrs: { 'aria-hidden': 'true' } }, [fill]), el('span', { className: 'cv-year-label', text: y.label })];
      if (!y.started) return el('div', { className: 'cv-year cv-year-off' }, parts);
      const button = el('button', { className: 'cv-year', attrs: { type: 'button', 'aria-pressed': String(y.selected), 'data-year': String(y.year) } }, parts);
      button.addEventListener('click', () => {
        state.year = y.year;
        state.month = undefined;
        render(`[data-year="${y.year}"]`);
        state.afterYear?.();
      });
      return button;
    }),
  );
}

function renderChart(v, state, render) {
  const chart = byId('cv-chart');
  chart.style.setProperty('--months', String(v.columns));
  chart.replaceChildren(
    ...v.months.map((m) => {
      const above = el('span', { className: 'cv-m-above' });
      above.style.height = `${v.abovePx}px`;
      const below = el('span', { className: 'cv-m-below' });
      below.style.height = `${v.belowPx}px`;
      if (m.started) {
        above.append(el('span', { className: 'cv-m-total', text: m.totalText }));
        for (const s of m.above) {
          const seg = el('span', { className: `cv-seg cv-seg-${s.kind}` });
          seg.style.height = `${s.px}px`;
          above.append(seg);
        }
        for (const s of m.below) {
          const seg = el('span', { className: `cv-seg cv-seg-${s.kind}` });
          seg.style.height = `${s.px}px`;
          below.append(seg);
        }
        below.append(el('span', { className: 'cv-m-inside', text: m.insideText }));
      }
      const name = el('span', { className: 'cv-m-name', text: m.name }, [m.yearMark ? el('span', { className: 'cv-m-year', text: m.yearMark }) : null]);
      const parts = [above, el('span', { className: 'cv-m-line' }), below, name];
      if (!m.started) {
        // No bar for a month that has not started; its name stays, with words for screen readers.
        return el('div', { className: 'cv-m' }, [...parts, el('span', { className: 'visually-hidden', text: m.aria })]);
      }
      const button = el('button', { className: 'cv-m', attrs: { type: 'button', 'aria-pressed': String(m.selected), 'aria-label': m.aria, 'data-month': m.key } }, parts);
      button.addEventListener('click', () => {
        state.month = m.key;
        render(`[data-month="${m.key}"]`);
      });
      return button;
    }),
  );
}

function renderTable(v) {
  const head = el('tr', {}, v.table.columns.map((c) => el('th', { text: c, attrs: { scope: 'col' } })));
  const rows = v.table.rows.map((r) => el('tr', {}, r.map((cell, i) => el(i === 0 ? 'th' : 'td', { text: cell, attrs: i === 0 ? { scope: 'row' } : {} }))));
  const foot = v.table.totalRow
    ? [el('tfoot', {}, [el('tr', {}, v.table.totalRow.map((cell, i) => el(i === 0 ? 'th' : 'td', { text: cell, attrs: i === 0 ? { scope: 'row' } : {} })))])]
    : [];
  byId('cv-table-wrap').replaceChildren(
    el('table', { className: 'cv-table' }, [el('caption', { className: 'visually-hidden', text: v.monthsHeading }), el('thead', {}, [head]), el('tbody', {}, rows), ...foot]),
  );
}

function renderLegend(v) {
  byId('cv-legend').replaceChildren(
    ...v.legend.flatMap((group) => [
      el('strong', { className: 'cv-legend-head', text: group.heading }),
      el(
        'span',
        { className: 'cv-legend-items' },
        group.items.map((item) => el('span', {}, [el('span', { className: `swatch swatch-${item.kind}`, attrs: { 'aria-hidden': 'true' } }), document.createTextNode(item.text)])),
      ),
    ]),
  );
}

function renderMonth(v) {
  const box = byId('cv-month');
  if (!v.monthPanel) {
    box.replaceChildren(el('p', { className: 'small-text', text: v.pickMonthText }));
    return;
  }
  box.replaceChildren(
    el('h3', { text: v.monthPanel.heading }),
    ...v.monthPanel.groups.flatMap((g) => [
      el('h4', { className: 'cv-month-group', text: g.heading }),
      ...g.rows.map((r) => el('div', { className: 'cv-month-row' }, [el('span', { text: r.label }), el('strong', { text: r.text })])),
    ]),
    el('p', { className: 'small-text', text: v.pickMonthText }),
  );
}

function renderWhere(v) {
  setText(byId('cv-where-heading'), v.where.heading);
  const box = byId('cv-where');
  if (v.where.emptyText) {
    box.replaceChildren(el('p', { text: v.where.emptyText }));
    return;
  }
  const grid = el('div', { className: 'cv-where-grid' });
  for (const r of v.where.rows) {
    const bar = el('span', { attrs: { 'aria-hidden': 'true' } });
    bar.style.width = `${r.widthPct}%`;
    grid.append(el('span', { text: r.name }), el('span', { className: 'cv-where-bar' }, [bar, el('strong', { text: r.text })]));
  }
  box.replaceChildren(grid);
}
