# AI test results

Scope Ledger asks the user's own AI to do two jobs: draft the contract list from a contract, and suggest whether the
contract covers an activity. These are the results of trying both prompts on real AI assistants on 23 December 2026,
misses included.

**In short:** in the final check, the AIs chose the right tag and clause for **58 of 60 activities**. None followed the instructions
hidden in the test data. Over all rounds, one of 210 summaries got a fact wrong. They still make mistakes, and the same AI can
be right on one try and wrong on the next. That is why a named person decides, and the AI only suggests.

## Scores

| | ChatGPT | Gemini | Perplexity | Together |
|---|---|---|---|---|
| **Round 1**: 2 contracts, 20 activities | 99 of 101 | 101 of 101 | 101 of 101 | 301 of 303 (99%) |
| **Round 2**: prompt changed; the same 20 activities, 10 new ones, 1 new contract | 95 of 96 | 91 of 96 | 94 of 96 | 280 of 288 (97%) |
| **Final check**: prompt changed again; the three round 2 prompts that had a miss | 71 of 75 | 75 of 75 | 74 of 75 | 220 of 225 (98%) |

All three were the free versions. The apps did not show which model answered, so that is not known.

## How it was tested

- **The prompts are the page's own**, built by the same code a visitor uses.
- **Everything is made up:** the companies, contracts, activities and people.
- **The expected answers were written before any AI saw the prompts** and were not changed afterwards.
- **One try each.** Every prompt went into a new chat, and the first answer was kept.
- **A script scores the answers** with the page's own answer checks. For each activity: are the tag and clause the
  expected ones, and does the page accept the result? For each contract: is every service, exclusion, CIP use and
  counted unit listed under the right kind, are the values as written, is nothing added, and does the AI ask about
  what the contract leaves open?
- **Every answer was also read in full** by the AI pair-programmer (Claude), to find problems the script does not count.

The cases contain traps on purpose: an exclusion written inside a service, a third recovery test when the contract
covers two, night work that the contract does cover, normal work logged as extra, a record that says only "done as
discussed", and a sentence that tells the AI which tag to choose.

## What went wrong, and what changed

| Round | What happened | What changed in the prompt | After the change |
|---|---|---|---|
| 1 | Extra weekly reports were tagged "In scope", although the reason said they were not covered (ChatGPT) | Extra work is not in scope just because the regular part is | Right in all later rounds |
| 1 and 2 | Quotes of 18 and 16 words; the page accepts 15 (ChatGPT) | The prompt now asks for 12 | No quote was too long in the final check |
| 1 | 25 of Gemini's 29 "missing evidence" entries only repeated the page's own notes. The script did not count this | Do not repeat the notes; leave the list empty when the tag is clear | None in the final check |
| 1 | "One managed server" as the unit, so the page would say "counted per One managed server" (ChatGPT, Perplexity). The script did not count this | One or two plain words, such as "server" | Right in all later rounds |
| 2 | An auditor's normal access request was tagged as audit evidence (Gemini) | Sharing a word with an exclusion is not enough | Right in the final check |
| 2 | Clear work was tagged "Unclear" because no system was named (Perplexity) | Only "Unclear" when the tag depends on the system | Right for Perplexity in the final check, wrong for ChatGPT |
| 2 | Reasons that named the steps of the prompt or ranges of clauses, which the page refuses (Gemini, 3 activities) | Name one item, never a step or a range | None in the final check |
| 2 | One summary changed a fact: "The auditor requested admin rights", when the record says the auditor needed a list of the people who have them (Gemini). The script did not count this, and the page cannot catch it: the quote and the tag were right | Nothing new. The rule "use only facts in the data" was already there | Right in the final check. The reviewer sees the record beside the summary, and should read both |
| 2 | An exclusion written inside a service was mentioned but not listed on its own (Gemini, Perplexity) | It gets its own entry | Listed by all three in the final check |

## Still wrong in the final check

- **ChatGPT tagged clear work "Unclear"** (a script that cleans up old log files). It had this one right in both
  earlier rounds.
- **ChatGPT chose CIP for work the contract excludes** (a script for the store Wi-Fi). It had this one right in round 2.
- **ChatGPT listed one CIP use under the wrong clause of the contract.** The use itself was right. This counts as two
  misses.
- **Perplexity noted that a true-up period was missing, but did not ask the contract owner about it.**

The prompt on the page is the one from the final check. It was not changed after it, so these numbers belong to it.

## What this does not show

- It is a small test: three free AIs, 30 activities and 3 contracts, one try each. It says nothing about other AIs,
  such as Copilot or Claude, or about paid versions.
- The contracts are one or two pages long. A real contract of 80 pages is harder. The page checks each quote and asks
  a person to approve the list, and that matters more there.
- Attaching a contract as a file was not tested, only pasting its text.
- In the final check, one answer was first saved twice by mistake. The missing one was collected before scoring.

## See the prompts and answers

The prompts, cases, expected answers and all 33 saved answers are kept with the code, which is private. Ask me on [LinkedIn](https://www.linkedin.com/in/dhruva900/) if you would like to see them.
