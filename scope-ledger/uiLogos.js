// "Change logos": a picture for the customer and one for the service
// provider. The picture is read in this browser, shrunk to fit 480 × 160
// keeping its shape, and kept as a data: address. It is never sent anywhere.
// SVG and other files are refused: an SVG can carry code.

import { SCREEN } from './content.js';
import { checkLogo, logosOf } from './model.js';
import { isOwner } from './contractView.js';
import { byId, setText, show, openDialog, announce } from './uiDom.js';

const LG = SCREEN.logos;
const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_WIDTH = 480;
const MAX_HEIGHT = 160;

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadPicture(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.alt = '';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('unreadable'));
    image.src = src;
  });
}

/**
 * Shrink a chosen file to fit 480 × 160 (never enlarged) and return a data:
 * address that passes checkLogo, or a plain-English problem.
 */
export async function pictureFromFile(file) {
  if (!file || !TYPES.includes(file.type)) return { ok: false, problem: LG.wrongType };
  let image;
  try {
    image = await loadPicture(await readAsDataUrl(file));
  } catch {
    return { ok: false, problem: LG.unreadable };
  }
  if (!image.naturalWidth || !image.naturalHeight) return { ok: false, problem: LG.unreadable };
  const scale = Math.min(1, MAX_WIDTH / image.naturalWidth, MAX_HEIGHT / image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

  // Keep the kind of picture; try a smaller encoding if it is still too large.
  const tries =
    file.type === 'image/png'
      ? [['image/png'], ['image/webp', 0.85]]
      : [
          [file.type, 0.85],
          [file.type, 0.7],
        ];
  for (const [type, quality] of tries) {
    const address = canvas.toDataURL(type, quality);
    if (checkLogo(address) === null) return { ok: true, address };
  }
  return { ok: false, problem: LG.tooLarge };
}

/**
 * Wire the pop-up once.
 * @param {object} o
 * @param {() => { workspace: object, person: object, demo: boolean }} o.current
 * @param {(key: 'client'|'provider', value: string|null) => string|null} o.onChange returns a problem, or null when saved
 */
export function setUpLogos({ current, onChange }) {
  const dialog = byId('dialog-logos');
  const message = byId('logos-message');

  const say = (text, problem = false) => {
    setText(message, text);
    message.classList.toggle('is-problem', problem);
  };

  const render = () => {
    const { workspace, person, demo } = current();
    const logos = logosOf(workspace.settings);
    const allowed = demo || isOwner(workspace, person);
    setText(byId('logos-heading'), LG.title);
    setText(byId('logos-client-name'), workspace.settings.clientName);
    setText(byId('logos-provider-name'), workspace.settings.providerName);
    for (const key of ['client', 'provider']) {
      setText(byId(`logo-choose-${key}`), LG.choose);
      setText(byId(`logo-remove-${key}`), LG.remove);
      show(byId(`logo-choose-${key}`), allowed);
      show(byId(`logo-remove-${key}`), allowed && logos[key] !== null);
    }
    setText(byId('logos-note'), `${LG.types} ${LG.note}`);
    setText(byId('logos-demo-note'), demo ? LG.demoNote : allowed ? '' : LG.adminOnly);
    show(byId('logos-demo-note'), demo || !allowed);
    setText(byId('logos-close'), LG.close);
  };

  byId('open-logos').addEventListener('click', (event) => {
    say('');
    render();
    openDialog(dialog, event.currentTarget);
  });
  byId('logos-close').addEventListener('click', () => dialog.close());

  for (const key of ['client', 'provider']) {
    const input = byId(`logo-file-${key}`);
    byId(`logo-choose-${key}`).addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      const result = await pictureFromFile(file);
      if (!result.ok) {
        say(result.problem, true);
        announce(result.problem);
        return;
      }
      const problem = onChange(key, result.address);
      say(problem ?? LG.changed, Boolean(problem));
      render();
      byId(`logo-choose-${key}`).focus();
    });
    byId(`logo-remove-${key}`).addEventListener('click', () => {
      const problem = onChange(key, null);
      say(problem ?? LG.removed, Boolean(problem));
      render();
      byId(`logo-choose-${key}`).focus();
    });
  }
}
