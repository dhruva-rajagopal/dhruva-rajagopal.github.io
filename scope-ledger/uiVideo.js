// The demo video on the start page. Nothing is loaded until someone asks for
// it: the video and its picture get their addresses when the pop-up opens and
// lose them when it closes, which also stops the sound. It never plays by itself.

import { SCREEN } from './content.js';
import { byId, el, show, setText, openDialog } from './uiDom.js';

const V = SCREEN.start.video;
const FILE = 'media/demo.mp4';
const PICTURE = 'media/demo-poster.jpg';

/** Wire the button and the pop-up once. */
export function setUpVideo() {
  const dialog = byId('dialog-video');
  const video = byId('demo-video');
  setText(byId('start-video'), V.button);
  setText(byId('video-heading'), V.heading);
  setText(byId('video-note'), V.note);
  setText(byId('video-problem'), V.problem);
  setText(byId('video-words-heading'), V.wordsHeading);
  byId('video-words').replaceChildren(...V.words.map((text) => el('li', { text })));

  byId('start-video').addEventListener('click', (event) => {
    show(byId('video-problem'), false);
    video.poster = PICTURE;
    video.src = FILE;
    openDialog(dialog, event.currentTarget);
    video.focus();
  });
  byId('video-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
  });
  // Taking the address away can also raise an error event; only a real one is told.
  video.addEventListener('error', () => {
    if (video.hasAttribute('src')) show(byId('video-problem'), true);
  });
}
