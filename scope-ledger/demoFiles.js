// Example files for the demo's Data page: what made-up colleagues might send
// the reviewer. They are built from the demo data with the same edit
// functions the screens use, so they pass every check, and they are the same
// every time (fixed ids and times). Nothing here is ever saved.
//
// 1. Kai, lead of Linux: answers the question on ACT-0032 and submits it again,
//    and logs a new activity, ACT-0034 in his copy. His copy is older for
//    ACT-0030: he added 3 Linux hours to it on 24 November, while it was still
//    waiting, and never got the file with Ana's approval of 25 November. So
//    the approved ACT-0030 comes back for review when his file is added.
// 2. Kofi, lead of Network: adds Network hours to ACT-0033, and logs a new
//    activity that is also ACT-0034 in his copy, so it gets the next number.
// 3. Ravi, the admin: the ledger of the contract before this one. It is for a
//    different contract, so the check leaves it out and says why.

import { DEMO_WORKSPACE } from './demo.js';
import { createActivity, editField, addEffortLine, submit } from './history.js';
import { startNewLedger } from './setup.js';
import { exportWorkspace } from './storage.js';

/** Ids that look like the demo's own: fixed, so the files are the same every time. */
function idMaker(prefix) {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
  };
}

/** Apply edits one after another; any refusal is a mistake in this file. */
function run(workspace, steps) {
  let ws = workspace;
  for (const [action, change, actor, at, newId] of steps) {
    const r = action(ws, change, actor, at, { newId });
    if (!r.ok) throw new Error(`Demo example file: ${r.reason}`);
    ws = r.workspace;
  }
  return ws;
}

const numberOf = (ws, number) => ws.activities.find((a) => a.number === number).id;

/**
 * A lead's older copy of one activity: as it was before the reviewer's
 * decision, still waiting for review, without the decision's history entry.
 */
function beforeDecision(ws, number, waitingSince) {
  const activity = ws.activities.find((a) => a.number === number);
  const decidedAt = ws.history.filter((h) => h.activityId === activity.id && h.field === 'status' && h.from === 'submitted').map((h) => h.at);
  const first = decidedAt.sort()[0];
  return {
    ...ws,
    activities: ws.activities.map((a) => (a.id === activity.id ? { ...a, status: 'submitted', decision: null, updatedAt: waitingSince } : a)),
    history: ws.history.filter((h) => !(h.activityId === activity.id && h.at >= first)),
  };
}

function linuxFile() {
  const kai = { name: 'Kai', team: 'Linux' };
  const newId = idMaker('de5c1000');
  let ws = beforeDecision(structuredClone(DEMO_WORKSPACE), 30, '2026-11-24T12:00:00.000Z');
  // 24 November, while ACT-0030 was still waiting: 3 Linux hours of log exports for the auditors.
  ws = run(ws, [
    [
      addEffortLine,
      { activityId: numberOf(ws, 30), line: { phase: 'Analysis', date: '2026-11-20', people: 1, hoursEach: 3, note: 'Second list from the auditors: server log exports.' } },
      kai,
      '2026-11-24T19:30:00.000Z',
      newId,
    ],
  ]);
  const portal = numberOf(ws, 32);
  const t = (minutes) => new Date(Date.UTC(2026, 11, 20, 19, minutes)).toISOString();
  const evidence = ws.activities.find((a) => a.id === portal).evidence;
  ws = run(ws, [
    [editField, { activityId: portal, field: 'trigger.requester', value: 'Lina, supplier portal owner' }, kai, t(0), newId],
    [editField, { activityId: portal, field: 'trigger.date', value: '2026-11-20' }, kai, t(1), newId],
    [editField, { activityId: portal, field: 'trigger.channel', value: 'Email' }, kai, t(2), newId],
    [
      editField,
      {
        activityId: portal,
        field: 'evidence',
        value: [...evidence, { type: 'Request', reference: 'Email from the supplier portal owner, 20 November 2026', note: 'Asks for a written restart plan before the December freeze.' }],
      },
      kai,
      t(3),
      newId,
    ],
    [submit, { activityId: portal }, kai, t(4), newId],
  ]);

  const created = createActivity(
    ws,
    {
      activity: {
        title: 'Certificate renewal for the supplier portal',
        type: 'Run',
        description:
          'The supplier portal certificate was due to expire on 19 December. The owner asked us to renew it two weeks early, outside the yearly certificate run, and to test the login of three suppliers after the change.',
        trigger: { requester: 'Lina, supplier portal owner', date: '2026-12-14', channel: 'Email' },
        evidence: [{ type: 'Request', reference: 'Email from the supplier portal owner, 14 December 2026', note: '' }],
      },
    },
    kai,
    t(10),
    { newId },
  );
  if (!created.ok) throw new Error(`Demo example file: ${created.reason}`);
  ws = created.workspace;
  const certificate = ws.activities.at(-1).id;
  ws = run(ws, [
    [addEffortLine, { activityId: certificate, line: { phase: 'Deployment', date: '2026-12-18', people: 2, hoursEach: 3 } }, kai, t(11), newId],
    [addEffortLine, { activityId: certificate, line: { phase: 'Post-implementation review', date: '2026-12-19', people: 1, hoursEach: 1.5 } }, kai, t(12), newId],
    [submit, { activityId: certificate }, kai, t(13), newId],
  ]);
  return { ws, at: t(40), name: 'fabrikam-foods-managed-infrastructure-linux-kai-2026-12-20-1640.json' };
}

function networkFile() {
  const kofi = { name: 'Kofi', team: 'Network' };
  const newId = idMaker('de5c2000');
  let ws = structuredClone(DEMO_WORKSPACE);
  const t = (minutes) => new Date(Date.UTC(2026, 11, 21, 12, minutes)).toISOString();
  ws = run(ws, [
    [addEffortLine, { activityId: numberOf(ws, 33), line: { phase: 'Deployment', date: '2026-12-12', people: 1, hoursEach: 4, note: 'Firewall rules for the recovery site during the test.' } }, kofi, t(0), newId],
  ]);
  const created = createActivity(
    ws,
    {
      activity: {
        title: 'Firewall rules for the new warehouse scanners',
        type: 'Run',
        description:
          'The warehouse team added 40 handheld scanners in a new building. We opened and tested the firewall rules they need to reach the stock system, which the contract list does not name.',
        trigger: { requester: 'Bruno, warehouse operations manager', date: '2026-12-15', channel: 'Ticket' },
        evidence: [{ type: 'Request', reference: 'Ticket NET-2291', note: '' }],
      },
    },
    kofi,
    t(10),
    { newId },
  );
  if (!created.ok) throw new Error(`Demo example file: ${created.reason}`);
  ws = created.workspace;
  const scanners = ws.activities.at(-1).id;
  ws = run(ws, [
    [addEffortLine, { activityId: scanners, line: { phase: 'Analysis and scoping', date: '2026-12-15', people: 1, hoursEach: 2 } }, kofi, t(11), newId],
    [addEffortLine, { activityId: scanners, line: { phase: 'Deployment', date: '2026-12-17', people: 2, hoursEach: 2.5 } }, kofi, t(12), newId],
    [submit, { activityId: scanners }, kofi, t(13), newId],
  ]);
  return { ws, at: t(15), name: 'fabrikam-foods-managed-infrastructure-network-kofi-2026-12-21-0915.json' };
}

function previousContractFile() {
  const s = DEMO_WORKSPACE.settings;
  const r = startNewLedger({
    projectName: 'Fabrikam Foods 2023 to 2025',
    clientName: s.clientName,
    providerName: s.providerName,
    contractStart: '2023-01-01',
    termYears: 3,
    teams: [...s.teams],
    reviewers: structuredClone(s.reviewers),
    admin: structuredClone(s.admin),
    allowance: structuredClone(s.allowance),
  });
  if (!r.ok) throw new Error(`Demo example file: ${r.reason}`);
  return { ws: r.workspace, at: '2025-12-19T12:30:00.000Z', name: 'fabrikam-foods-2023-to-2025-ravi-2025-12-19-0930.json' };
}

/** The same ledger as an older page wrote it: CIP hours as { label, hoursPerYear }. */
function olderShape(ws) {
  const { label, hours } = ws.settings.allowance;
  return { ...ws, settings: { ...ws.settings, allowance: { label, hoursPerYear: hours } } };
}

let made = null;

/**
 * The three example files, as the Data page reads chosen files:
 * [{ name, size, text, note }]. Made once, the first time they are asked for.
 */
export function demoExampleFiles() {
  if (!made) {
    made = [
      [linuxFile(), 'Kai, lead of Linux'],
      [networkFile(), 'Kofi, lead of Network'],
      [previousContractFile(), 'Ravi, contract owner'],
    ].map(([file, from], i) => {
      // Kai's file comes from an older copy of the page, which wrote the CIP
      // hours as { hoursPerYear }. It is brought up to date when it is read.
      const ws = i === 0 ? olderShape(file.ws) : file.ws;
      const text = exportWorkspace(ws, file.at).text;
      return Object.freeze({ name: file.name, size: text.length, text, from });
    });
    Object.freeze(made);
  }
  return made;
}
