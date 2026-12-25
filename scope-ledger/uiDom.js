// Small helpers for building the page. Text only ever goes in through
// textContent, never as markup. Every picture gets an alt text.

/** The element with this id. */
export const byId = (id) => document.getElementById(id);

/**
 * Make an element.
 * @param {string} tag
 * @param {{ className?: string, text?: string, attrs?: Record<string, string> }} [options]
 * @param {(Node|null|undefined|false)[]} [children]
 */
export function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  for (const [name, value] of Object.entries(attrs ?? {})) node.setAttribute(name, value);
  for (const child of children) if (child) node.append(child);
  return node;
}

/** A picture. alt is required: "" for a picture that only decorates. */
export function picture(src, alt, { className, width, height, referrerPolicy } = {}) {
  const node = document.createElement('img');
  node.alt = alt;
  if (referrerPolicy) node.referrerPolicy = referrerPolicy; // before src, so it applies to the request
  node.src = src;
  if (className) node.className = className;
  if (width) node.width = width;
  if (height) node.height = height;
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

/** The arrow end of a bar beyond the contract line. */
export function arrowHead(kind) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', `bar-head head-${kind}`);
  svg.setAttribute('viewBox', '0 0 12 32');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG, 'path');
  // Waiting for review is an outline: leave the side against the body open.
  path.setAttribute('d', kind === 'waiting' ? 'M0 1 L11 16 L0 31' : 'M0 0 L12 16 L0 32 Z');
  svg.append(path);
  return svg;
}

/** Show or hide. */
export function show(node, visible) {
  node.hidden = !visible;
}

/** Replace a node's text. */
export function setText(node, text) {
  node.textContent = text ?? '';
}

/** Say something to screen readers through the page's live region. */
export function announce(text) {
  const region = byId('announcer');
  if (!region) return;
  region.textContent = '';
  // A short wait makes screen readers read the same message again.
  setTimeout(() => {
    region.textContent = text;
  }, 50);
}

/**
 * Open a <dialog> as a pop-up. The browser keeps focus inside and closes it
 * with Escape; when it closes, focus goes back to the button that opened it.
 */
export function openDialog(dialog, opener) {
  const back = () => {
    dialog.removeEventListener('close', back);
    if (opener && document.contains(opener)) opener.focus();
  };
  dialog.addEventListener('close', back);
  dialog.showModal();
}

/** Save text as a file the person downloads. Nothing leaves the browser. */
export function download({ fileName, mimeType, text }) {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = el('a', { attrs: { href: url, download: fileName } });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A copy of a <template> in index.html: the rows of fields made while the
 * person works (effort lines, evidence, sprint impact). Every field in a
 * template already has its label in index.html.
 */
export function fromTemplate(id) {
  return byId(id).content.firstElementChild.cloneNode(true);
}

/** The element marked data-field="name" inside a row. */
export const part = (row, name) => row.querySelector(`[data-field="${name}"]`);

/** Fill a select with { value, label } options and choose a value. */
export function fillSelect(select, options, value) {
  select.replaceChildren(...options.map((o) => el('option', { text: o.label, attrs: { value: o.value } })));
  select.value = options.some((o) => o.value === value) ? value : (options[0]?.value ?? '');
}

/** Show a problem beside a field (or hide it when the text is empty), and mark the field. */
export function fieldProblem(problemNode, field, text) {
  setText(problemNode, text ?? '');
  show(problemNode, Boolean(text));
  if (field) {
    if (text) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
  }
}
