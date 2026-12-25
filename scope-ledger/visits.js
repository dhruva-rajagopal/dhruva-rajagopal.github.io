// The visitor counter: counts visits to the start page and the demo, and
// nothing else. It never counts while someone uses their own ledger, and no
// word or number from a ledger is ever part of the address.
//
// It asks GoatCounter for one small picture, with no script and no cookies.
// The page's security policy allows that one address and no other. What is
// sent: which of the two pages was opened, the site the visitor came from
// (its name only, never the full address), and a campaign name from the link.
//
// Pure functions, no page access: ui.js loads the picture.

export const COUNTER_SITE = 'https://dhruvarajagopal.goatcounter.com';

/** Only the public page is counted: not a copy on someone's computer, and not a fork. */
const COUNTED_HOST = 'dhruva-rajagopal.github.io';

const PAGES = Object.freeze({ start: '/scope-ledger/', demo: '/scope-ledger/demo' });

/** "https://www.linkedin.com" from the address the visitor came from, or '' when there is none or it is this site. */
export function cameFrom(referrer) {
  try {
    const url = new URL(referrer);
    return /^https?:$/.test(url.protocol) && url.hostname !== COUNTED_HOST ? url.origin : '';
  } catch {
    return '';
  }
}

/** The campaign in a link such as "?campaign=linkedin": letters, digits and hyphens only, or ''. */
export function campaignFrom(search) {
  const name = new URLSearchParams(search).get('campaign') ?? '';
  return /^[A-Za-z0-9-]{1,30}$/.test(name) ? name.toLowerCase() : '';
}

/**
 * The address of the counting picture, or null when nothing may be counted.
 * @param {{ page: 'start'|'demo'|string|null, host: string, referrer?: string,
 *   search?: string, automated?: boolean, once: string }} visit
 *   once = any random text, so the browser does not reuse an earlier picture
 */
export function visitAddress({ page, host, referrer = '', search = '', automated = false, once }) {
  if (!Object.hasOwn(PAGES, page ?? '') || host !== COUNTED_HOST || automated) return null;
  const query = new URLSearchParams({ p: PAGES[page] });
  const from = cameFrom(referrer);
  if (from) query.set('r', from);
  const campaign = campaignFrom(search);
  if (campaign) query.set('q', `?campaign=${campaign}`);
  query.set('rnd', once);
  return `${COUNTER_SITE}/count?${query}`;
}
