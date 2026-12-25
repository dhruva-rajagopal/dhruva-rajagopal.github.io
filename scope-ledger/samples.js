// Fictional demo workspace. Every name, number and reference here is made up.
// Client: Fabrikam Foods. Provider: Northwind Managed Services.
// Pure data: no DOM access. The exported objects are frozen; copy them with
// structuredClone() before changing anything.

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

// Baseline sources quote the made-up contract in tests/fixtures/contract-schedule-2.txt
// (check "found"). S6 quotes change request CR-014, which the page has not seen, so it was checked by hand.
// The suggestion of activity 6 is out of date: its title was edited after the AI check.

// Fixed IDs in UUID format, so the demo data is the same every time it loads.
const BASELINE_V1 = 'ba5e0000-0000-4000-8000-000000000001';
const BASELINE_V2 = 'ba5e0000-0000-4000-8000-000000000002';
const act = (n) => `ac710000-0000-4000-8000-00000000000${n}`;
const line = (n, seq) => `eff00000-0000-4000-8000-000000000${n}0${seq}`;

// People (fictional first names with roles)
const ANA = { name: 'Ana', role: 'Delivery manager' }; // reviewer, also in the Delivery management team
const RAVI = { name: 'Ravi', role: 'Account lead' }; // admin
const LEADS = {
  'Delivery management': { name: 'Meera', team: 'Delivery management' },
  Windows: { name: 'Elif', team: 'Windows' },
  Linux: { name: 'Kai', team: 'Linux' },
  Database: { name: 'Nadia', team: 'Database' },
  Storage: { name: 'Sven', team: 'Storage' },
  Network: { name: 'Kofi', team: 'Network' },
  Development: { name: 'Tomas', team: 'Development' },
};

// ---------------------------------------------------------------------------
// Settings

const settings = {
  projectName: 'Fabrikam Foods managed infrastructure',
  clientName: 'Fabrikam Foods',
  providerName: 'Northwind Managed Services',
  contractStart: '2026-01-01',
  termYears: 3,
  teams: ['Windows', 'Linux', 'Database', 'Storage', 'Network', 'Development', 'Delivery management'],
  reviewers: [{ ...ANA, team: 'Delivery management' }],
  admin: RAVI,
  rate: { amount: 85, currency: 'USD' },
  allowance: { label: 'CIP hours', hours: 2400, per: 'year', carryOver: 'none' },
};

// ---------------------------------------------------------------------------
// Baselines. Each version is complete on its own; v2 repeats v1 and adds S6.

function v1Items() {
  return [
    {
      id: 'S1',
      kind: 'inScope',
      text: 'Monitoring and incident response for in-scope servers and applications',
      keywords: ['monitoring', 'incident', 'alert', 'outage'],
      source: { ref: 'Schedule 2, 3.1', quote: 'monitor in-scope servers and applications 24 hours a day and respond to incidents', check: 'found' },
    },
    {
      id: 'S2',
      kind: 'inScope',
      text: 'Monthly patching of in-scope servers',
      keywords: ['patching', 'patch', 'monthly patching', 'security updates', 'maintenance window'],
      source: { ref: 'Schedule 2, 3.2', quote: 'apply security updates to in-scope servers once a month, in the agreed maintenance window', check: 'found' },
    },
    {
      id: 'S3',
      kind: 'inScope',
      text: 'Standard monthly service report',
      keywords: ['service report', 'monthly report', 'SLA report'],
      source: { ref: 'Schedule 2, 3.3', quote: 'deliver one standard service report each month', check: 'found' },
    },
    {
      id: 'S4',
      kind: 'inScope',
      text: 'Backup and restore of in-scope servers and databases',
      keywords: ['backup', 'restore', 'recovery'],
      source: { ref: 'Schedule 2, 3.4', quote: 'back up in-scope servers and databases daily and restore data on request', check: 'found' },
    },
    {
      id: 'S5',
      kind: 'inScope',
      text: 'Access requests through the service catalogue',
      keywords: ['access request', 'user access', 'permissions', 'service catalogue'],
      source: { ref: 'Schedule 2, 3.5', quote: 'fulfil user access requests raised through the service catalogue', check: 'found' },
    },
    {
      id: 'A1',
      kind: 'allowanceUse',
      text: 'Small enhancements and service improvements agreed in the monthly service review',
      keywords: ['enhancement', 'improvement', 'automation', 'feature'],
      source: { ref: 'Schedule 2, 4.2(a)', quote: 'small enhancements and service improvements agreed in the monthly service review', check: 'found' },
    },
    {
      id: 'A2',
      kind: 'allowanceUse',
      text: 'Ad-hoc reports and analysis requested by the client',
      keywords: ['ad-hoc report', 'analysis', 'dashboard'],
      source: { ref: 'Schedule 2, 4.2(b)', quote: 'ad-hoc reports and analysis requested by the Client', check: 'found' },
    },
    {
      id: 'X1',
      kind: 'exclusion',
      text: 'Cloud policy design and governance',
      keywords: ['cloud policy', 'governance', 'landing zone', 'cloud strategy'],
      source: { ref: 'Schedule 2, 6.1', quote: 'Cloud policy design and governance.', check: 'found' },
    },
    {
      id: 'X2',
      kind: 'exclusion',
      text: 'Security audit evidence collection',
      keywords: ['audit', 'audit evidence', 'auditor'],
      source: { ref: 'Schedule 2, 6.2', quote: 'Collection of evidence for security audits.', check: 'found' },
    },
    {
      id: 'X3',
      kind: 'exclusion',
      text: 'Applications outside the in-scope application list',
      keywords: ['new application', 'third-party application', 'out-of-scope application'],
      source: { ref: 'Schedule 2, 6.3', quote: 'Support for applications that are not on the in-scope application list in Annex B.', check: 'found' },
    },
  ];
}

function resourceUnits() {
  return [
    {
      id: 'RU1',
      name: 'Managed servers',
      unit: 'server',
      baselineVolume: 1200,
      per: 'month',
      varianceBandPct: 5,
      trueUp: 'quarter',
      keywords: ['new server', 'server build', 'decommission'],
      source: { ref: 'Schedule 2, 5.1', quote: 'Managed servers. Baseline 1,200 servers per month.', check: 'found' },
    },
    {
      id: 'RU2',
      name: 'Service requests',
      unit: 'request',
      baselineVolume: 800,
      per: 'month',
      varianceBandPct: 5,
      trueUp: 'quarter',
      keywords: ['service request', 'request volume'],
      source: { ref: 'Schedule 2, 5.2', quote: 'Service requests. Baseline 800 requests per month.', check: 'found' },
    },
  ];
}

const baselines = [
  {
    id: BASELINE_V1,
    version: 1,
    status: 'approved',
    effectiveFrom: '2026-01-01',
    source: 'Master SOW',
    approvedBy: RAVI,
    approvedOn: '2025-12-15',
    items: v1Items(),
    resourceUnits: resourceUnits(),
  },
  {
    id: BASELINE_V2,
    version: 2,
    status: 'approved',
    effectiveFrom: '2026-07-01',
    source: 'CR-014 adds backup for 40 new servers',
    approvedBy: RAVI,
    approvedOn: '2026-06-20',
    items: [
      ...v1Items(),
      {
        id: 'S6',
        kind: 'inScope',
        text: 'Backup and restore for the 40 servers added by CR-014',
        keywords: ['CR-014', 'new servers backup'],
      source: { ref: 'CR-014, section 2', quote: 'back up the 40 servers added by this change request', check: 'byHand' },
      },
    ],
    resourceUnits: resourceUnits(),
  },
];

// ---------------------------------------------------------------------------
// Activities

const noReferences = { changeType: null, rfcs: [], window: null, tickets: [], sprint: '' };

const activities = [
  {
    id: act(1),
    number: 1,
    title: 'Emergency vulnerability fix beyond monthly patching',
    description:
      'The client security lead asked for an emergency fix to a published vulnerability on 140 servers before the next monthly patch cycle. It ran as emergency change RFC-2026-0312 on 12 and 13 March, outside the S2 maintenance window, with six teams involved.',
    updatedAt: '2026-03-20T10:00:00Z',
    type: 'Run',
    serviceCategory: 'Information security',
    trigger: { requester: 'Priya, Client security lead', date: '2026-03-10', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Emergency outside the standard process',
    volume: { count: 140, unit: 'servers' },
    references: {
      changeType: 'Emergency',
      rfcs: ['RFC-2026-0312'],
      window: { start: '2026-03-12T22:00', end: '2026-03-13T04:00' },
      tickets: ['INC-48211'],
      sprint: '',
    },
    sprintImpact: [],
    evidence: [
      { type: 'Request', reference: 'Email from Priya 2026-03-10 - vulnerability fix request.msg', note: 'Asks for the fix before the next monthly patch cycle.' },
      { type: 'Approval', reference: 'Emergency CAB approval RFC-2026-0312.pdf', note: '' },
      { type: 'Change record', reference: 'RFC-2026-0312', note: 'Emergency change, window 12-13 March.' },
    ],
    createdBy: LEADS['Delivery management'],
    status: 'approved',
    suggestion: {
      tag: 'Out of contract',
      clause: 'NONE',
      reason: 'Emergency fix outside the monthly window; S2 covers scheduled monthly patching only.',
      quote: 'an emergency fix to a published vulnerability on 140 servers',
      missingEvidence: [],
      summary:
        'The client security lead asked for an emergency fix to a published vulnerability on 140 servers before the next monthly patch cycle. Emergency change RFC-2026-0312 ran on 12 and 13 March. No baseline item covers emergency patching outside the monthly window.',
      checkedAt: '2026-03-19T15:00:00Z',
    },
    decision: { tag: 'Out of contract', clause: 'NONE', by: ANA, on: '2026-03-20', note: 'Outside the S2 monthly window. No clause covers emergency patching.' },
  },
  {
    id: act(2),
    number: 2,
    title: 'Unplanned partner-feedback feature',
    description:
      'During the Sprint 9 review the client product owner asked for a partner feedback form. The request came after design sign-off, so two planned stories moved to Sprint 10. The monthly service review agreed to deliver the form from CIP hours.',
    updatedAt: '2026-04-28T11:15:00Z',
    type: 'Development',
    serviceCategory: 'Application development',
    trigger: { requester: 'Lucas, Client product owner', date: '2026-04-08', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'New requirement after design sign-off',
    volume: null,
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0455'], window: null, tickets: ['STORY-311'], sprint: 'Sprint 9' },
    sprintImpact: [
      { story: 'STORY-298 Order export', points: 5 },
      { story: 'STORY-302 Supplier search', points: 3 },
    ],
    evidence: [
      { type: 'Request', reference: 'Sprint 9 review minutes 2026-04-08.docx', note: 'Lucas asks for a partner feedback form.' },
      { type: 'Design document', reference: 'Partner feedback form LLD v0.2.docx', note: '' },
    ],
    createdBy: LEADS.Development,
    status: 'approved',
    suggestion: {
      tag: 'CIP',
      clause: 'A1',
      reason: 'The monthly service review agreed to deliver the form from CIP hours, which fits A1, small enhancements agreed in the service review.',
      quote: 'agreed to deliver the form from CIP hours',
      missingEvidence: [],
      summary:
        'The client product owner asked for a partner feedback form during the Sprint 9 review, after design sign-off. Two planned stories moved to the next sprint. The monthly service review agreed to deliver it from CIP hours, so the work fits the A1 allowance use.',
      checkedAt: '2026-04-27T09:00:00Z',
    },
    decision: { tag: 'CIP', clause: 'A1', by: ANA, on: '2026-04-28', note: 'Counts against the Year 1 CIP allowance.' },
  },
  {
    id: act(3),
    number: 3,
    title: 'Cloud policy advice for the new landing zone',
    description:
      'The client cloud architect asked for a tagging and cloud policy proposal for the new landing zone. Advice was given in two meetings and a written proposal.',
    updatedAt: '2026-05-22T17:00:00Z',
    type: 'Advisory',
    serviceCategory: 'Governance and policy',
    trigger: { requester: 'Hana, Client cloud architect', date: '2026-05-18', channel: 'Teams' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    volume: null,
    references: noReferences,
    sprintImpact: [],
    evidence: [{ type: 'Request', reference: 'Teams message from Hana 2026-05-18.png', note: 'Asks for a tagging and cloud policy proposal.' }],
    createdBy: LEADS['Delivery management'],
    status: 'draft',
    suggestion: null,
    decision: null,
  },
  {
    id: act(4),
    number: 4,
    title: 'February monthly patching for Windows servers',
    description:
      'Monthly patching of 310 Windows servers in the February maintenance window. Logged as extra by mistake.',
    updatedAt: '2026-02-20T09:30:00Z',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-02-10', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Beyond contracted frequency',
    volume: { count: 310, unit: 'servers' },
    references: {
      changeType: 'Standard',
      rfcs: [],
      window: { start: '2026-02-14T22:00', end: '2026-02-15T02:00' },
      tickets: ['CHG-10422'],
      sprint: '',
    },
    sprintImpact: [],
    evidence: [
      { type: 'Request', reference: 'CHG-10422', note: 'Monthly patch ticket raised by Jonas.' },
      { type: 'Change record', reference: 'CHG-10422 standard change record', note: '' },
    ],
    createdBy: LEADS.Windows,
    status: 'notExtra',
    suggestion: {
      tag: 'In scope',
      clause: 'S2',
      reason: 'Monthly patching in the agreed maintenance window is listed as S2.',
      quote: 'Monthly patching of 310 Windows servers in the February maintenance window',
      missingEvidence: [],
      summary: 'Windows team patched 310 servers in the February maintenance window under a standard change. This is the regular monthly patching described in S2.',
      checkedAt: '2026-02-19T09:00:00Z',
    },
    decision: { tag: 'In scope', clause: 'S2', by: ANA, on: '2026-02-20', note: 'Regular monthly patching under S2. Kept for learning.' },
  },
  {
    id: act(5),
    number: 5,
    title: 'Server builds above the managed-server baseline',
    description:
      'Client IT operations asked for 75 new servers in August. With these builds the number of managed servers goes above the RU1 baseline of 1,200 plus the 5 percent band.',
    updatedAt: '2026-08-12T09:00:00Z',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-08-03', channel: 'Email' },
    inCatalogue: 'yes',
    reasonCode: 'Above resource-unit baseline',
    volume: { count: 75, unit: 'servers' },
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0871'], window: null, tickets: ['REQ-55120'], sprint: '' },
    sprintImpact: [],
    evidence: [
      { type: 'Request', reference: 'Email from Jonas 2026-08-03 - 75 new servers.msg', note: '' },
      { type: 'Change record', reference: 'RFC-2026-0871', note: '' },
    ],
    createdBy: LEADS.Linux,
    status: 'submitted',
    suggestion: {
      tag: 'Resource unit',
      clause: 'RU1',
      reason: 'The 75 new servers take the managed-server count above the RU1 baseline of 1,200 plus 5 percent.',
      quote: 'asked for 75 new servers in August',
      missingEvidence: ['Server count report for August 2026'],
      summary: 'The client asked for 75 new servers in August. With these builds the managed-server count is above the RU1 baseline and its 5 percent band. This goes to the billing team for the quarterly true-up.',
      checkedAt: '2026-08-12T09:00:00Z',
    },
    decision: null,
  },
  {
    id: act(6),
    number: 6,
    title: 'Request for help from the client team',
    description:
      'A caller asked the Network team for help by phone. The record does not say who called or which system it was about.',
    updatedAt: '2026-09-06T10:10:00Z',
    type: 'Advisory',
    serviceCategory: 'Other',
    trigger: { requester: 'Not recorded (phone call)', date: 'unknown', channel: 'Phone' },
    inCatalogue: 'notSure',
    reasonCode: 'Not in SOW scope',
    volume: null,
    references: noReferences,
    sprintImpact: [],
    evidence: [{ type: 'Request', reference: 'Call note in the Network team channel', note: 'Caller asked for help; no system named.' }],
    createdBy: LEADS.Network,
    status: 'sentBack',
    suggestion: {
      tag: 'Unclear',
      clause: 'NONE',
      reason: 'The record does not say who asked or which system the work was for.',
      quote: 'does not say who called or which system it was about',
      missingEvidence: ['Name of the person who asked', 'System or service the request is about'],
      summary: 'A phone request for help reached the Network team. The record does not name the requester, the system or the outcome, so the baseline cannot be checked.',
      checkedAt: '2026-09-04T09:00:00Z',
    },
    decision: {
      tag: 'Unclear',
      clause: 'NONE',
      by: ANA,
      on: '2026-09-05',
      note: 'Who asked, and which system is this for? Please add the request and any ticket number.',
    },
  },
];

// ---------------------------------------------------------------------------
// Effort lines. Effort = people × hours each.

const effort = (n, seq, team, phase, date, people, hoursEach, note = '') => ({
  id: line(n, seq),
  activityId: act(n),
  team,
  phase,
  date,
  people,
  hoursEach,
  note,
  enteredBy: LEADS[team],
  updatedAt: `${date}T18:00:00Z`,
  removed: false,
});

const effortLines = [
  // Activity 1: 7 lines, Delivery management + 5 teams, 87.5 hours in total
  effort(1, 1, 'Delivery management', 'Coordination meetings', '2026-03-11', 4, 1.5, 'Bridge calls with the client security lead.'), //  6
  effort(1, 2, 'Delivery management', 'Change authorisation', '2026-03-12', 1, 1.5, 'Emergency CAB.'), //  1.5
  effort(1, 3, 'Windows', 'Deployment', '2026-03-12', 4, 6, 'Fix applied to Windows servers.'), // 24
  effort(1, 4, 'Linux', 'Deployment', '2026-03-12', 3, 6, 'Fix applied to Linux servers.'), // 18
  effort(1, 5, 'Database', 'Scope validation', '2026-03-11', 2, 4, 'Checked database hosts in scope of the fix.'), //  8 (reviewer edit: 5 → 4 hours each)
  effort(1, 6, 'Network', 'Analysis and scoping', '2026-03-11', 2, 5, 'Firewall rule review for the exposed service.'), // 10
  effort(1, 7, 'Storage', 'Deployment', '2026-03-13', 4, 5, 'Fix applied to storage controllers.'), // 20

  // Activity 2: Development, 47 hours
  effort(2, 1, 'Development', 'Requirement analysis', '2026-04-09', 2, 3), // 6
  effort(2, 2, 'Development', 'LLD', '2026-04-10', 1, 6), // 6
  effort(2, 3, 'Development', 'Build', '2026-04-14', 3, 7), // 21
  effort(2, 4, 'Development', 'Test', '2026-04-16', 2, 5), // 10
  effort(2, 5, 'Development', 'Deploy', '2026-04-21', 1, 2), // 2
  effort(2, 6, 'Delivery management', 'Sprint impact', '2026-04-10', 1, 2, 'Re-planned Sprint 9 with the client.'), // 2

  // Activity 3: Advisory, 13 hours (draft)
  effort(3, 1, 'Delivery management', 'Analysis', '2026-05-19', 1, 4), // 4
  effort(3, 2, 'Delivery management', 'Meetings', '2026-05-20', 2, 1.5), // 3
  effort(3, 3, 'Delivery management', 'Document preparation', '2026-05-22', 1, 6), // 6

  // Activity 4: logged by mistake, 8 hours
  effort(4, 1, 'Windows', 'Deployment', '2026-02-14', 2, 4), // 8

  // Activity 5: server builds, 38 hours
  effort(5, 1, 'Linux', 'Analysis and scoping', '2026-08-04', 1, 3), // 3
  effort(5, 2, 'Linux', 'Deployment', '2026-08-10', 3, 7), // 21
  effort(5, 3, 'Windows', 'Deployment', '2026-08-11', 2, 7), // 14

  // Activity 6: vague request, 2 hours
  effort(6, 1, 'Network', 'Analysis', '2026-09-02', 1, 2), // 2
];

// Ana's edit of the database line (5 → 4 hours each) is its last change.
effortLines.find((l) => l.id === line(1, 5)).updatedAt = '2026-03-19T14:05:00Z';

// ---------------------------------------------------------------------------
// History (append-only)

const historyId = (n) => `d1570000-0000-4000-8000-00000000000${n}`;

const history = [
  {
    id: historyId(1),
    at: '2026-02-20T09:30:00Z',
    by: ANA,
    activityId: act(4),
    field: 'status',
    from: 'submitted',
    to: 'notExtra',
    note: 'Monthly patching is covered by S2.',
  },
  {
    id: historyId(2),
    at: '2026-03-19T14:05:00Z',
    by: ANA,
    activityId: act(1),
    effortLineId: line(1, 5),
    field: 'hoursEach',
    from: 5,
    to: 4,
    note: 'The change record shows a 4-hour window for the database checks.',
  },
  {
    id: historyId(3),
    at: '2026-03-20T10:00:00Z',
    by: ANA,
    activityId: act(1),
    field: 'status',
    from: 'submitted',
    to: 'approved',
  },
  {
    id: historyId(4),
    at: '2026-04-28T11:15:00Z',
    by: ANA,
    activityId: act(2),
    field: 'status',
    from: 'submitted',
    to: 'approved',
  },
  {
    id: historyId(5),
    at: '2026-09-05T08:45:00Z',
    by: ANA,
    activityId: act(6),
    field: 'status',
    from: 'submitted',
    to: 'sentBack',
    note: 'Who asked, and which system is this for?',
  },
  {
    id: historyId(6),
    at: '2026-09-06T10:10:00Z',
    by: { name: 'Kofi', role: 'Network lead' },
    activityId: act(6),
    field: 'title',
    from: 'Help needed',
    to: 'Request for help from the client team',
    note: 'Edited after send-back.',
  },
];

// ---------------------------------------------------------------------------

// The JSON round trip gives every record its own objects, so changing one
// person or reference in a copy never changes another record.
export const SAMPLE_WORKSPACE = deepFreeze(
  JSON.parse(JSON.stringify({ schemaVersion: 1, settings, baselines, activities, effortLines, history })),
);

/** Expected tag and clause for activities 1–6, for evaluating AI suggestions later. */
export const SAMPLE_ANSWER_KEY = deepFreeze([
  { number: 1, activityId: act(1), tag: 'Out of contract', clause: 'NONE' },
  { number: 2, activityId: act(2), tag: 'CIP', clause: 'A1' },
  { number: 3, activityId: act(3), tag: 'Out of contract', clause: 'X1' },
  { number: 4, activityId: act(4), tag: 'In scope', clause: 'S2' },
  { number: 5, activityId: act(5), tag: 'Resource unit', clause: 'RU1' },
  { number: 6, activityId: act(6), tag: 'Unclear', clause: 'NONE' },
]);
