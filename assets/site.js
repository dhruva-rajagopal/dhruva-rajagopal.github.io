// Plays a project's film on this page. Without this file, the buttons are plain links to the videos.
const box = document.getElementById('film');
const video = document.getElementById('film-video');
const title = document.getElementById('film-title');
for (const link of document.querySelectorAll('[data-film]')) {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    title.textContent = link.dataset.film;
    video.src = link.href;
    box.showModal();
    video.play().catch(() => {});
  });
}
document.getElementById('film-close').addEventListener('click', () => box.close());
box.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.load(); });

// Count the visit, without cookies. Only on the real site, not on a copy.
if (location.hostname === 'dhruva-rajagopal.github.io' && !navigator.webdriver) {
  const query = new URLSearchParams({ p: '/', rnd: Math.random().toString(36).slice(2) });
  try { const from = new URL(document.referrer); if (from.hostname !== location.hostname) query.set('r', from.origin); } catch { /* the visitor typed the address */ }
  new Image().src = `https://dhruvarajagopal.goatcounter.com/count?${query}`;
}
