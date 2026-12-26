// Draws the page from the run's data. All text goes in as text, never as HTML.
const at = (id) => document.getElementById(id);
const D = JSON.parse(at('data').textContent);
const SIGN = { waiting: '?', escalated: '↑', approved: '…', renewed: '✓', handover: '→', p1: '!', closed: '–' };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (tag, text, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const add = (parent, ...children) => { parent.append(...children); return parent; };
const stateOn = (cert, day) => (cert.runs.find(([, first, days]) => day >= first && day < first + days) ?? [null])[0];

// The wall: one square per certificate, coloured by its state on the chosen day
const squares = D.certs.map((cert, i) => { const b = el('button', '', 'sq'); b.type = 'button'; b.addEventListener('click', () => select(i, true)); at('wall').append(b); return b; });
const counts = {};
for (const [state, name] of [['', 'Not due yet'], ...Object.entries(D.states)]) { const n = el('b', '0'), li = el('li'); counts[state] = n; const box = el('i', SIGN[state] ?? '', state || 'sq'); box.setAttribute('aria-hidden', 'true'); at('legend').append(add(li, box, n, el('span', name))); }
const slider = at('day');
function showDay() {
  const day = Number(slider.value), total = {};
  D.certs.forEach((cert, i) => { const s = stateOn(cert, day) ?? ''; total[s] = (total[s] ?? 0) + 1; squares[i].className = `sq ${s}`; squares[i].textContent = SIGN[s] ?? ''; squares[i].setAttribute('aria-label', `${cert.id}, ${cert.apps}: ${D.states[s] ?? 'not due yet'}`); });
  for (const s in counts) counts[s].textContent = total[s] ?? 0;
  const label = `Day ${day + 1} of ${D.days}: ${D.dates[day]}`; at('day-text').textContent = label; slider.setAttribute('aria-valuetext', label);
}
let timer = 0;
const stop = () => { clearInterval(timer); timer = 0; at('play').textContent = '▶︎ Play the 90 days'; };
at('play').addEventListener('click', () => {
  if (timer) { stop(); return; }
  if (Number(slider.value) >= D.days - 1) slider.value = 0;
  at('play').textContent = 'Stop'; showDay();
  timer = setInterval(() => { slider.value = Number(slider.value) + 1; showDay(); if (Number(slider.value) >= D.days - 1) stop(); }, reduced ? 400 : 110);
});
slider.addEventListener('input', () => { stop(); showDay(); });

// One certificate
const events = (cert) => { const ul = el('ul', undefined, 'events'); for (const e of cert.timeline) { const div = el('div'); add(div, el('span', e.k, 'kind'), el('span', `  ${e.who}`, 'small'), el('p', e.x)); ul.append(add(el('li'), el('span', e.t, 'small'), div)); } return ul; };
const mails = (cert) => { const div = el('div'); for (const m of cert.emails) { const s = add(el('summary'), el('span', `${m.t}  `, 'small'), m.s); if (m.failed) s.append(el('span', '  (sending failed)', 'bad')); div.append(add(el('details'), s, el('p', `To: ${m.to}${m.cc ? `. Copy: ${m.cc}` : ''}`, 'small'), el('pre', m.b))); } return div; };
const list = (rows) => { const dl = el('dl'); for (const [name, value] of rows) { const dd = el('dd'); for (const v of [value].flat()) dd.append(el('p', v)); add(dl, el('dt', name), dd); } return dl; };
const change = ({ change: c }) => (c ? list([['Number', `${c.number} (${c.type})`], ['State', c.state], ['Opened', c.opened], ['Applications', c.applications], ['Environment', c.environment], ['Windows offered', c.offered], ['Window chosen', c.chosen], ['Approvals', c.approvals.length ? c.approvals.map((a) => `${a.result} by ${a.name} (${a.role}), ${a.time}`) : 'None recorded'], ...(c.notes.length ? [['Work notes', c.notes]] : [])]) : el('p', 'No change request was raised for this certificate.'));
const incident = ({ incident: i }) => list([['Number', `${i.number} (${i.priority})`], ['Opened', i.opened], ['State', i.state], ['Assigned to', i.assigned_to], ['Description', i.description]]);
const picks = [...document.querySelectorAll('.pick button')];
function select(i, move) {
  const cert = D.certs[i], last = cert.runs.at(-1)[0];
  squares.forEach((b, j) => b.setAttribute('aria-pressed', i === j)); picks.forEach((b) => b.setAttribute('aria-pressed', b.dataset.cert === cert.id));
  at('site').textContent = `${cert.apps}: ${cert.site}`; at('meta').textContent = `${cert.id}. ${cert.env === 'Prod' ? 'Production' : 'Not production'}, ${cert.tier} tier, ${cert.type}, ${cert.method}. Expires ${cert.expiry}.`;
  at('outcome').textContent = cert.outcome; at('outcome').className = `out ${last}`;
  const bar = at('bar'), pct = (d) => `${(100 * d) / D.days}%`; bar.replaceChildren();
  for (const [state, first, days] of cert.runs) { const s = el('span', undefined, state); s.style.left = pct(first); s.style.width = pct(days); s.title = `${D.states[state]}: ${days} ${days === 1 ? 'day' : 'days'}`; bar.append(s); }
  for (const [d, name] of D.months) { const m = el('em', name); m.style.left = pct(d); bar.append(m); }
  if (cert.expiry_day >= 0 && cert.expiry_day <= D.days) { const u = el('u'); u.style.left = pct(cert.expiry_day); u.title = `Expires ${cert.expiry}`; bar.append(u); }
  bar.setAttribute('aria-label', cert.runs.map(([s, , n]) => `${D.states[s]}: ${n} ${n === 1 ? 'day' : 'days'}`).join('. '));
  const views = [[`What happened (${cert.timeline.length})`, events], [`E-mails (${cert.emails.length})`, mails], ['Change request', change], ...(cert.incident ? [['P1 incident', incident]] : [])];
  const buttons = views.map(([name, draw], j) => { const b = el('button', name, 'pill'); b.type = 'button'; b.addEventListener('click', () => view(j)); return b; });
  const view = (j) => { buttons.forEach((b, k) => b.setAttribute('aria-pressed', j === k)); at('view').replaceChildren(views[j][1](cert)); at('view').scrollTop = 0; };
  at('tabs').replaceChildren(...buttons); view(0);
  if (move && innerWidth <= 1040) at('site').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
}
for (const b of picks) b.addEventListener('click', () => select(D.certs.findIndex((c) => c.id === b.dataset.cert), true));

// The tests
for (const t of D.evals) at('sets').append(add(el('li'), el('b', t.set), el('span', t.result), el('p', t.meaning, 'small')));
if (D.lessons) {
  const L = D.lessons; at('first').textContent = L.first_run.replace('/', ' of '); at('rerun').textContent = L.rerun.replace('/', ' of ');
  for (const [id, text, bug] of L.gaps) { const li = add(el('li'), `${id}: ${text}`); if (bug) li.append(el('span', ' The one real safety bug.', 'bad')); at('gaps').append(li); }
  for (const [name, text] of L.principles) at('principles').append(add(el('li'), el('b', `${name}: `), text));
  at('breaks').textContent = `The 5 cases are now fixed tests, and ${L.breaks} deliberate breaks are all caught. The next blind set is empty, waiting for an independent reviewer.`;
}
slider.max = D.days - 1; slider.value = D.days - 1; showDay(); select(D.certs.findIndex((c) => c.id === picks[0].dataset.cert), false);

// The visitor counter: one tiny picture, no script and no cookies, and only on the public page.
if (location.hostname === 'dhruva-rajagopal.github.io' && !navigator.webdriver) {
  const query = new URLSearchParams({ p: '/cert-lifecycle-agent/demo/', rnd: Math.random().toString(36).slice(2) });
  try { const from = new URL(document.referrer); if (from.hostname !== location.hostname) query.set('r', from.origin); } catch { /* the visitor typed the address */ }
  new Image().src = `https://dhruvarajagopal.goatcounter.com/count?${query}`;
}
