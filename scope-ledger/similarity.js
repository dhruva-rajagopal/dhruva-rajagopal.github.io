// "Does this already exist?" and duplicate effort detection.
// Pure functions, no DOM access. Both are warnings only: they never block.

import { isIsoDate, daysInclusive } from './contractYears.js';
import { isLive } from './model.js';

/** Common English words that say nothing about the work itself. */
export const STOP_WORDS = Object.freeze(
  new Set(
    (
      'a an the and or but nor so yet for to of in on at by with from into onto over under about as ' +
      'is are was were be been being am do does did has have had will would shall should can could may might must ' +
      'it its this that these those there here i me my we us our you your he him his she her they them their ' +
      'not no all any some each every more most other such only own same too very than then if when where ' +
      'which who whom what why how up down out off per via vs after before during beyond above below between ' +
      'through again also'
    ).split(' '),
  ),
);

export const SIMILARITY_RULES = Object.freeze({ minSharedWords: 2, minShareOfShorter: 0.5, maxDaysApart: 14 });

// ---------------------------------------------------------------------------
// Words and regular plurals

/**
 * The forms a word may stand for once a regular plural ending is taken off:
 * servers → server, patches → patch, policies → policy, caches → cache.
 * Words ending in "ss" (access, process) and short words are left alone.
 */
export function wordForms(word) {
  const w = word.toLowerCase();
  const forms = new Set([w]);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) {
    forms.add(w.slice(0, -1)); // servers → server, caches → cache
    if (w.endsWith('es')) forms.add(w.slice(0, -2)); // patches → patch, boxes → box
    if (w.length > 4 && w.endsWith('ies')) forms.add(`${w.slice(0, -3)}y`); // policies → policy
  }
  return forms;
}

/** True when two words are the same, ignoring case and a regular plural on either side. */
export function sameWord(a, b) {
  const formsOfB = wordForms(b);
  for (const form of wordForms(a)) if (formsOfB.has(form)) return true;
  return false;
}

/** The words of a text, lower case, split on anything that is not a letter or digit. */
export function words(text) {
  return typeof text === 'string' ? text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean) : [];
}

/**
 * The meaningful words of a title: stop-words removed, each word once
 * (a word and its plural count as one).
 */
export function meaningfulWords(title) {
  const result = [];
  for (const w of words(title)) {
    if (!STOP_WORDS.has(w) && !result.some((kept) => sameWord(kept, w))) result.push(w);
  }
  return result;
}

/** Days between two trigger dates, or null when either is "unknown" or empty. */
function daysApart(a, b) {
  if (!isIsoDate(a) || !isIsoDate(b)) return null;
  const [first, last] = a <= b ? [a, b] : [b, a];
  return daysInclusive(first, last) - 1;
}

/**
 * Existing activities that look like the one about to be created.
 * A match shares at least 2 meaningful title words, and at least 50% of the
 * meaningful words in the shorter title, and has a trigger date within 14
 * days. If either date is "unknown" (or not filled in yet), only titles are
 * compared. Regular plurals count as the same word (server/servers).
 * @param {object[]} activities existing activities
 * @param {{ title: string, trigger?: { date?: string } }} candidate
 * @param {{ excludeId?: string }} [options] leave out the activity being edited
 * @returns {{ activity: object, sharedWords: string[], daysApart: number|null }[]} best matches first
 */
export function findSimilarActivities(activities, candidate, { excludeId } = {}) {
  const candidateWords = meaningfulWords(candidate?.title);
  const matches = [];
  for (const activity of activities) {
    if (activity.id === excludeId) continue;
    const titleWords = meaningfulWords(activity.title);
    const shared = candidateWords.filter((w) => titleWords.some((t) => sameWord(t, w)));
    const shorter = Math.min(candidateWords.length, titleWords.length);
    if (shared.length < SIMILARITY_RULES.minSharedWords) continue;
    if (shared.length < SIMILARITY_RULES.minShareOfShorter * shorter) continue;
    const days = daysApart(candidate?.trigger?.date, activity.trigger?.date);
    if (days !== null && days > SIMILARITY_RULES.maxDaysApart) continue;
    matches.push({ activity, sharedWords: shared, daysApart: days });
  }
  return matches.sort((a, b) => b.sharedWords.length - a.sharedWords.length || a.activity.number - b.activity.number);
}

/**
 * Possible duplicates of an effort line: other live lines on the same activity
 * with the same team, phase and date. Removed lines are never flagged.
 */
export function findDuplicateLines(effortLines, line) {
  if (!isLive(line)) return [];
  return effortLines.filter(
    (other) =>
      isLive(other) &&
      other.id !== line.id &&
      other.activityId === line.activityId &&
      other.team === line.team &&
      other.phase === line.phase &&
      other.date === line.date,
  );
}

/** The ids of every live line that has a possible duplicate. */
export function duplicateLineIds(effortLines) {
  return new Set(effortLines.filter((line) => findDuplicateLines(effortLines, line).length > 0).map((l) => l.id));
}
