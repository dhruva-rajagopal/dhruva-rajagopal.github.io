// The demo page of the AI Dispatch Desk. It replays recorded, made-up requests: no AI runs here.
// Every word is put on the page as plain text, never as HTML.
const DATA = JSON.parse(document.getElementById('desk-data').textContent);
const at = (id) => document.getElementById(id);
const make = (tag, className, ...parts) => { const node = document.createElement(tag); if (className) node.className = className; node.append(...parts); return node; };
const initials = (name) => name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase();
const clockTime = (request) => request.sent.slice(11);
const hour = (request) => Number(request.sent.slice(11, 13)) + Number(request.sent.slice(14, 16)) / 60;
const LEVEL = { P1: 'P1, critical', P2: 'P2, high', P3: 'P3, medium', P4: 'P4, low' };

// The clock: midnight is at the top. Circles that would cover each other move apart a little.
const RADIUS = 45.5;
const sorted = [...DATA].sort((a, b) => hour(a) - hour(b));
const places = sorted.map(hour);
for (let round = 0; round < 300; round++) {
  for (let i = 1; i < places.length; i++) {
    const missing = 0.68 - (places[i] - places[i - 1]);
    if (missing > 0) { places[i] += missing / 2; places[i - 1] -= missing / 2; }
  }
}
const point = (hours, radius) => { const angle = hours / 24 * 2 * Math.PI - Math.PI / 2; return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)]; };
const place = (node, [x, y]) => { node.style.left = `${x}%`; node.style.top = `${y}%`; return node; };
[[0, 'midnight'], [6, '6 am'], [12, 'noon'], [18, '6 pm']].forEach(([hours, words]) => at('clock').append(place(make('span', 'hour', words), point(hours, hours % 12 ? 33.5 : 36))));

const buttons = [];
sorted.forEach((request, i) => {
  const dot = place(make('button', `dot ${request.priority}`, initials(request.user)), point(places[i], RADIUS));
  dot.type = 'button';
  dot.title = `${clockTime(request)}, ${request.user}`;
  dot.setAttribute('aria-label', `${clockTime(request)}, ${request.user}, priority ${request.priority}`);
  dot.dataset.id = request.id;
  buttons.push(dot);
  at('clock').append(dot);
  at('choose').append(new Option(`${clockTime(request)}  ${request.user}: ${request.preview.slice(0, 44)}${request.preview.length > 44 ? '…' : ''}`, request.id));
});
document.querySelectorAll('.pick button').forEach((button) => buttons.push(button));

function show(id, remember = true) {
  const request = DATA.find((one) => one.id === id) ?? DATA.find((one) => one.id === 'PING002') ?? DATA[0];
  buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.id === request.id)));
  at('choose').value = request.id;
  at('title').textContent = `${clockTime(request)}: ${request.user}, ${request.site}`;
  at('about').textContent = `${request.day}, India time. ${LEVEL[request.priority] ?? request.priority}.`;
  at('messages').replaceChildren(...request.chat.map((message) => {
    const text = make('div', 'bubble', make('div', 'who', `${message.name}, ${message.time.slice(0, 5)}`), message.text);
    return make('div', `msg ${message.side}`, make('span', 'face', message.side === 'agent' ? 'AI' : initials(message.name)), text);
  }));
  at('timeline').replaceChildren(...request.timeline.map((event) => make('li', event.type, make('span', 'small', event.time), make('span', 'mark'), make('span', '', event.title))));
  at('ticket').replaceChildren(...Object.entries(request.ticket).flatMap(([name, value]) => [make('dt', '', name), make('dd', '', value)]));
  at('agents').replaceChildren(...request.agents.map((message) => make('li', '', make('div', 'who', `${message.from} to ${message.to}, ${message.time.slice(0, 5)}`), message.text)));
  at('notes').replaceChildren(...request.notes.map((note) => make('li', '', note)));
  if (remember) history.replaceState(null, '', `#${request.id}`);
}
// On a phone the conversation is below the clock, so a choice also brings it into view.
const open = (id) => { show(id); if (matchMedia('(max-width: 1040px)').matches) at('title').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
buttons.forEach((button) => button.addEventListener('click', () => open(button.dataset.id)));
at('choose').addEventListener('change', (event) => open(event.target.value));
addEventListener('hashchange', () => show(location.hash.slice(1), false));
show(location.hash.slice(1), false);

// The visitor counter: one tiny picture, no script and no cookies, and only on the public page.
if (location.hostname === 'dhruva-rajagopal.github.io' && !navigator.webdriver) {
  const query = new URLSearchParams({ p: '/ai-dispatch-desk/demo/', rnd: Math.random().toString(36).slice(2) });
  try { const from = new URL(document.referrer); if (from.hostname !== location.hostname) query.set('r', from.origin); } catch { /* the visitor typed the address */ }
  new Image().src = `https://dhruvarajagopal.goatcounter.com/count?${query}`;
}
