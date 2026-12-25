// The demo's made-up AI answer, for "Use a made-up AI answer" on the AI
// check. Only the demo offers it: a person's own ledger never shows it. It is
// built from the activities in the prompt, so it works whatever the demo
// holds, including after the example files were added. With two or more
// activities, the last one quotes words from another activity, so the page
// refuses it and the visitor sees a refused result as well.
//
// The tag for each activity comes from the instant check against the
// baseline in force, so it reads like a real answer. It is labelled as made
// up on the screen, and it is only ever a suggestion.

import { instantCheck } from './instantCheck.js';
import { displayNumber, activityCheckDate, allowanceOf } from './model.js';
import { ownWords } from './promptBuilder.js';
import { CLAUSE_NONE, CLAUSE_ALLOWANCE } from './content.js';

const REASONS = Object.freeze({
  exclusion: ['Out of contract', 'The record describes work that the contract list excludes in writing.'],
  resourceUnit: ['Resource unit', 'The work is about units that a resource unit in the contract list counts.'],
  inScope: ['In scope', 'An included item in the contract list covers this work as it was done.'],
  allowanceUse: ['CIP', 'The work fits an allowance use in the contract list.'],
  none: ['Out of contract', 'The record says what was done and no item in the contract list covers it.'],
});

/** The first words of an activity's own text, at least 3 and at most 8: a quote the page can find. */
function firstWords(workspace, activity) {
  for (const text of ownWords(workspace, activity)) {
    const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    if (words.length >= 3) return words.slice(0, Math.min(8, words.length)).join(' ').replace(/[.,;:!?]+$/, '');
  }
  return '';
}

/** One made-up result for an activity: the demo's own earlier suggestion when it has one, otherwise from the instant check. */
function resultFor(workspace, activity, baseline) {
  const s = activity.suggestion;
  if (s) {
    return { activity: displayNumber(activity.number), tag: s.tag, clause: s.clause, reason: s.reason, quote: s.quote, missingEvidence: [...(s.missingEvidence ?? [])], summary: s.summary };
  }
  const allowanceOn = allowanceOf(workspace.settings).hours > 0;
  const date = activityCheckDate(activity, workspace.effortLines) ?? '';
  const hint = instantCheck(workspace.baselines, activity, date).find((h) => h.kind !== 'allowanceUse' || allowanceOn);
  const [tag, reason] = REASONS[hint?.kind ?? 'none'];
  let clause = hint?.id ?? CLAUSE_NONE;
  if (tag === 'CIP' && !baseline.items.some((i) => i.kind === 'allowanceUse')) clause = CLAUSE_ALLOWANCE;
  return {
    activity: displayNumber(activity.number),
    tag,
    clause,
    reason,
    quote: firstWords(workspace, activity),
    missingEvidence: [],
    summary: `${reason} The reviewer decides.`,
  };
}

/** The made-up answer for one prompt's batch, as a fenced json block like a real AI's reply. */
export function madeUpAnswer(workspace, batch) {
  const baseline = workspace.baselines.find((b) => b.id === batch.baselineId);
  const activities = batch.activityIds.map((id) => workspace.activities.find((a) => a.id === id));
  const results = activities.map((a) => resultFor(workspace, a, baseline));
  if (results.length >= 2) results[results.length - 1].quote = results[0].quote; // refused: the words are not in this activity
  return ['```json', JSON.stringify({ results, questions: [] }, null, 2), '```'].join('\n');
}
