// The one-minute film. Without this file, the button is a plain link to the video.
const box = document.getElementById('story');
const film = document.getElementById('film');
const button = document.getElementById('watch');

const open = (play) => {
  if (box.open) return;
  box.showModal();
  if (play) film.play().catch(() => {}); // the browser may ask for one more click
};

button.addEventListener('click', (event) => { event.preventDefault(); open(true); });
document.getElementById('close-story').addEventListener('click', () => box.close());
box.addEventListener('click', (event) => { if (event.target === box) box.close(); });
box.addEventListener('close', () => {
  film.pause();
  if (location.hash === '#story') history.replaceState(null, '', location.pathname + location.search);
  button.focus();
});
// The README links here with #story. Browsers do not start sound by themselves, so the film waits for its play button.
if (location.hash === '#story') open(false);
