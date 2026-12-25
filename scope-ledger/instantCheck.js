// Instant check: compare an activity's title and description with the
// baseline in force, before any AI is involved. Pure functions, no DOM access.
// Hints only: they never block.
//
// Matches baseline item keywords, resource-unit names and resource-unit
// keywords: whole words, ignoring case, and regular plurals both ways
// (audit/audits, patch/patches, server build/server builds). Returns at most
// 3 hints: exclusions first, then resource units, in-scope items and
// allowance uses.

import { isIsoDate } from './contractYears.js';
import { baselineFor } from './model.js';
import { sameWord } from './similarity.js';

export const MAX_HINTS = 3;

const ORDER = ['exclusion', 'resourceUnit', 'inScope', 'allowanceUse'];

const MESSAGES = Object.freeze({
  inScope: (item, keyword) =>
    `This mentions ${keyword}, which ${item.id} covers (${item.text}). If the work went beyond ${item.id}, say how in the description.`,
  resourceUnit: (ru) => `This may count toward ${ru.id} (${ru.name}). If so, it goes to the billing team.`,
  exclusion: (item) => `This matches ${item.id} (${item.text}), which the contract excludes.`,
  allowanceUse: (item) => `This may count against the CIP allowance (${item.id}).`,
});

/**
 * The text as words, each with the characters that come before the next word.
 * A phrase may only run across spaces, hyphens, slashes or underscores, never
 * across sentence punctuation.
 */
function wordsWithGaps(text) {
  const result = [];
  const pattern = /[\p{L}\p{N}]+/gu;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    if (result.length > 0) {
      const previous = result[result.length - 1];
      previous.joinsNext = /^[\s\-_/]+$/u.test(text.slice(previous.end, match.index));
    }
    result.push({ word: match[0], end: match.index + match[0].length, joinsNext: false });
  }
  return result;
}

/**
 * True when the phrase appears in the text as whole words, ignoring case,
 * extra spaces and a regular plural on any word.
 */
export function containsWholeWords(text, phrase) {
  if (typeof text !== 'string' || typeof phrase !== 'string') return false;
  const wanted = (phrase.match(/[\p{L}\p{N}]+/gu) ?? []);
  if (wanted.length === 0) return false;
  const found = wordsWithGaps(text);
  for (let start = 0; start + wanted.length <= found.length; start++) {
    let ok = true;
    for (let k = 0; k < wanted.length && ok; k++) {
      ok = sameWord(found[start + k].word, wanted[k]) && (k === wanted.length - 1 || found[start + k].joinsNext);
    }
    if (ok) return true;
  }
  return false;
}

/** The approved baseline with the latest start, for when the activity date is unknown. */
function latestApproved(baselines) {
  return baselines
    .filter((b) => b.status === 'approved')
    .reduce((best, b) => (!best || b.effectiveFrom > best.effectiveFrom ? b : best), null);
}

/**
 * Hints for an activity's text.
 * @param {object[]} baselines all baseline versions
 * @param {{ title?: string, description?: string }} activity
 * @param {string} date the trigger date. When it is "unknown" or empty, the
 *   latest approved baseline is used.
 * @returns {{ kind: string, id: string, keyword: string, message: string }[]}
 */
export function instantCheck(baselines, activity, date) {
  const baseline = isIsoDate(date) ? baselineFor(baselines, date) : latestApproved(baselines ?? []);
  if (!baseline) return [];
  const text = [activity?.title, activity?.description].filter((t) => typeof t === 'string').join('\n');
  if (text.trim() === '') return [];

  const hints = [];
  for (const item of baseline.items) {
    const keyword = item.keywords.find((k) => containsWholeWords(text, k));
    if (keyword) hints.push({ kind: item.kind, id: item.id, keyword, message: MESSAGES[item.kind](item, keyword) });
  }
  for (const ru of baseline.resourceUnits) {
    const keyword = [ru.name, ...(ru.keywords ?? [])].find((k) => containsWholeWords(text, k));
    if (keyword) hints.push({ kind: 'resourceUnit', id: ru.id, keyword, message: MESSAGES.resourceUnit(ru) });
  }
  // Stable sort: within a kind, hints keep the baseline's order.
  return hints.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).slice(0, MAX_HINTS);
}
