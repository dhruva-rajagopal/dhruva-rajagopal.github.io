// The fuller fictional workspace people see in the demo (CLAUDE.md section 7A,
// "Demo data"). Every name, number and reference here is made up.
// Pure data: no DOM access. The exported workspace is frozen; the screens copy
// it before changing anything, and the demo is never saved.
//
// - The same made-up companies, contract, people and baselines as samples.js
//   (samples.js stays as it is, for the tests), plus the two built-in logos.
// - 33 activities over 2026. Hours by month of the effort date match the
//   table in CLAUDE.md, and a test checks them:
//     Absorbed  12, 18.5, 87.5, 24, 31, 46, 22, 38, 64, 27, 41, 16  (427)
//     CIP used  96, 120, 110, 167, 142, 180, 155, 134, 171, 188, 162, 75  (1,700)
//     Passed to billing  38 in August, 22 in October  (60)
//     Waiting for review  14 in November, 26 in December  (40)
//     Not extra  6, 8, 0, 4, 10, 0, 5, 12, 3, 0, 6, 2  (56)
// - The demo's clock is fixed at 21 December 2026, 14:05 in São Paulo.

import { SAMPLE_WORKSPACE } from './samples.js';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

/** The demo's fixed clock: 21 December 2026, 14:05 in São Paulo (UTC−3). */
export const DEMO_CLOCK = deepFreeze({
  now: '2026-12-21T17:05:00Z',
  today: '2026-12-21',
  time: '14:05',
  timeZone: 'America/Sao_Paulo',
});

// Fixed IDs in UUID format, so the demo is the same every time it opens.
const pad = (n, width) => String(n).padStart(width, '0');
const activityId = (n) => `de300000-0000-4000-8000-${pad(n, 12)}`;
const lineId = (n, seq) => `de3e0000-0000-4000-8000-${pad(n * 100 + seq, 12)}`;
const historyId = (n) => `de310000-0000-4000-8000-${pad(n, 12)}`;

// People: fictional first names with roles, as in samples.js
const ANA = { name: 'Ana', role: 'Delivery manager' }; // reviewer, in the Delivery management team
const LEADS = {
  'Delivery management': { name: 'Meera', team: 'Delivery management' },
  Windows: { name: 'Elif', team: 'Windows' },
  Linux: { name: 'Kai', team: 'Linux' },
  Database: { name: 'Nadia', team: 'Database' },
  Storage: { name: 'Sven', team: 'Storage' },
  Network: { name: 'Kofi', team: 'Network' },
  Development: { name: 'Tomas', team: 'Development' },
};
const ANA_AS_LEAD = { name: 'Ana', team: 'Delivery management' };

const noReferences = () => ({ changeType: null, rfcs: [], window: null, tickets: [], sprint: '' });

// ---------------------------------------------------------------------------
// Activities. `lines` are [team, phase, date, people, hoursEach, note?, enteredBy?].
// `decided` is [tag, clause, date, note]; `status` follows from it.

const plans = [
  {
    n: 1,
    title: 'Investigation of slow logins at the head office',
    description:
      'Staff at the head office reported logins taking several minutes each morning. The Network team traced it to a full log disk on a domain controller and cleared it. It was logged as extra because the calls came outside the service desk.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Owen, Client store operations manager', date: '2026-01-07', channel: 'Phone' },
    inCatalogue: 'notSure',
    reasonCode: 'Not in SOW scope',
    references: { ...noReferences(), tickets: ['INC-47102'] },
    evidence: [{ type: 'Request', reference: 'INC-47102', note: 'Ticket raised after the phone call.' }],
    lines: [
      ['Network', 'Analysis and scoping', '2026-01-08', 1, 4],
      ['Network', 'Closure', '2026-01-09', 1, 2],
    ],
    decided: ['In scope', 'S1', '2026-01-14', 'Incident response for an in-scope server is S1.'],
  },
  {
    n: 2,
    title: 'Automatic clean-up of temporary files on file servers',
    description:
      'The January service review agreed to use CIP hours for a scheduled job that removes temporary files older than 30 days on the 42 Windows file servers. The Windows team wrote the job, raised the change and rolled it out in two waves.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-01-12', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    volume: { count: 42, unit: 'servers' },
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0104'], window: null, tickets: [], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-01-12.docx', note: 'Item 4: clean-up job agreed from CIP hours.' },
      { type: 'Change record', reference: 'RFC-2026-0104', note: '' },
    ],
    lines: [
      ['Windows', 'Analysis and scoping', '2026-01-14', 2, 8],
      ['Windows', 'Change raised (RFC)', '2026-01-21', 1, 4],
      ['Windows', 'Deployment', '2026-01-28', 4, 19, 'First wave: 20 servers.'],
      ['Windows', 'Deployment', '2026-02-11', 4, 12, 'Second wave: 22 servers.'],
      ['Windows', 'Post-implementation review', '2026-02-18', 2, 8],
    ],
    decided: ['CIP', 'A1', '2026-02-20', 'Agreed in the January service review.'],
  },
  {
    n: 3,
    title: 'Tagging rules for the new cloud subscriptions',
    description:
      'The client cloud architect asked for tagging rules and a cloud policy for cost centres before three new cloud subscriptions open. Ana wrote the proposal and walked the client team through it. Cloud policy design is excluded from the contract.',
    type: 'Advisory',
    serviceCategory: 'Governance and policy',
    trigger: { requester: 'Hana, Client cloud architect', date: '2026-01-16', channel: 'Teams' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Teams message from Hana 2026-01-16.png', note: 'Asks for tagging rules before the subscriptions open.' },
      { type: 'Design document', reference: 'Cloud tagging rules v1.0.docx', note: '' },
    ],
    createdBy: ANA_AS_LEAD,
    lines: [
      ['Delivery management', 'Analysis', '2026-01-19', 1, 4, '', ANA_AS_LEAD],
      ['Delivery management', 'Document preparation', '2026-01-22', 1, 8, '', ANA_AS_LEAD],
    ],
    decided: ['Out of contract', 'X1', '2026-01-27', 'Cloud policy work is excluded by X1.'],
  },
  {
    n: 4,
    title: 'Questions on the January service report',
    description:
      'The client finance controller sent eleven questions about the availability figures in the January service report. Meera answered them in writing and in a call, and counted it as extra because of the number of questions.',
    type: 'Run',
    serviceCategory: 'Reporting and analytics',
    trigger: { requester: 'Marta, Client finance controller', date: '2026-02-03', channel: 'Email' },
    inCatalogue: 'yes',
    reasonCode: 'Beyond contracted frequency',
    references: noReferences(),
    evidence: [{ type: 'Request', reference: 'Email from Marta 2026-02-03 - report questions.msg', note: 'Eleven questions on availability.' }],
    lines: [
      ['Delivery management', 'Analysis and scoping', '2026-02-04', 1, 3],
      ['Delivery management', 'Coordination meetings', '2026-02-06', 1, 5],
    ],
    decided: ['In scope', 'S3', '2026-02-09', 'Explaining the standard monthly report is part of S3.'],
  },
  {
    n: 5,
    title: 'Self-service password reset for store staff',
    description:
      'Store staff call the service desk to reset passwords about 300 times a month. The February service review agreed to build a self-service reset page from CIP hours. The Development team designed, built and tested it, and it went live in March.',
    type: 'Development',
    serviceCategory: 'Access and identity',
    trigger: { requester: 'Owen, Client store operations manager', date: '2026-02-12', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0233'], window: null, tickets: ['STORY-140'], sprint: 'Sprint 4' },
    sprintImpact: [{ story: 'STORY-131 Store rota export', points: 3 }],
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-02-12.docx', note: 'Item 2: self-service reset agreed from CIP hours.' },
      { type: 'Design document', reference: 'Password reset page LLD v1.1.docx', note: '' },
    ],
    lines: [
      ['Development', 'Requirement analysis', '2026-02-16', 2, 8],
      ['Development', 'LLD', '2026-02-24', 2, 20],
      ['Development', 'Build', '2026-03-09', 4, 20],
      ['Development', 'Test', '2026-03-20', 2, 12],
      ['Development', 'Deploy', '2026-03-26', 2, 3],
    ],
    decided: ['CIP', 'A1', '2026-03-31', 'Agreed in the February service review.'],
  },
  {
    n: 6,
    title: 'Expired certificate replaced on the payment gateway at night',
    description:
      'The certificate on the payment gateway expired at 23:00 on a Saturday and card payments in the web shop stopped. The client asked us to replace it that night. Certificates for the gateway belong to the payments supplier, and no contract item covers this work.',
    type: 'Run',
    serviceCategory: 'Information security',
    trigger: { requester: 'Priya, Client security lead', date: '2026-02-21', channel: 'Phone' },
    inCatalogue: 'no',
    reasonCode: 'Emergency outside the standard process',
    references: { changeType: 'Emergency', rfcs: ['RFC-2026-0219'], window: { start: '2026-02-22T00:30', end: '2026-02-22T03:00' }, tickets: ['INC-47788'], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Call note from Priya 2026-02-21 23:10.txt', note: 'Asks for the certificate to be replaced tonight.' },
      { type: 'Change record', reference: 'RFC-2026-0219', note: 'Emergency change raised after the call.' },
    ],
    lines: [
      ['Network', 'Analysis and scoping', '2026-02-21', 1, 2.5],
      ['Network', 'Deployment', '2026-02-22', 2, 4],
      ['Windows', 'Deployment', '2026-02-22', 1, 6],
      ['Delivery management', 'Coordination meetings', '2026-02-22', 1, 2],
    ],
    decided: ['Out of contract', 'NONE', '2026-02-26', 'Night work on a supplier certificate. Nothing in the contract list covers it.'],
  },
  {
    n: 7,
    title: 'Emergency vulnerability fix beyond monthly patching',
    description:
      'The client security lead asked for an emergency fix to a published vulnerability on 140 servers before the next monthly patch cycle. It ran as emergency change RFC-2026-0312 on 12 and 13 March, outside the S2 maintenance window, with six teams involved.',
    type: 'Run',
    serviceCategory: 'Information security',
    trigger: { requester: 'Priya, Client security lead', date: '2026-03-10', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Emergency outside the standard process',
    volume: { count: 140, unit: 'servers' },
    references: { changeType: 'Emergency', rfcs: ['RFC-2026-0312'], window: { start: '2026-03-12T22:00', end: '2026-03-13T04:00' }, tickets: ['INC-48211'], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Email from Priya 2026-03-10 - vulnerability fix request.msg', note: 'Asks for the fix before the next monthly patch cycle.' },
      { type: 'Approval', reference: 'Emergency CAB approval RFC-2026-0312.pdf', note: '' },
      { type: 'Change record', reference: 'RFC-2026-0312', note: 'Emergency change, window 12-13 March.' },
    ],
    lines: [
      ['Delivery management', 'Coordination meetings', '2026-03-11', 5, 1.5, 'Bridge calls and the emergency CAB.'],
      ['Windows', 'Deployment', '2026-03-12', 4, 6, 'Fix applied to Windows servers.'],
      ['Linux', 'Deployment', '2026-03-12', 3, 6, 'Fix applied to Linux servers.'],
      ['Database', 'Scope validation', '2026-03-11', 2, 4, 'Checked database hosts in scope of the fix.'],
      ['Network', 'Analysis and scoping', '2026-03-11', 2, 5, 'Firewall rule review for the exposed service.'],
      ['Storage', 'Deployment', '2026-03-13', 4, 5, 'Fix applied to storage controllers.'],
    ],
    suggestion: {
      tag: 'Out of contract',
      clause: 'NONE',
      reason: 'Emergency fix outside the monthly window; S2 covers scheduled monthly patching only.',
      quote: 'an emergency fix to a published vulnerability on 140 servers',
      missingEvidence: [],
      summary:
        'The client security lead asked for an emergency fix to a published vulnerability on 140 servers before the next monthly patch cycle. Emergency change RFC-2026-0312 ran on 12 and 13 March. No item in the contract list covers emergency patching outside the monthly window.',
      checkedAt: '2026-03-19T15:00:00Z',
    },
    decided: ['Out of contract', 'NONE', '2026-03-20', 'Outside the S2 monthly window. No clause covers emergency patching.'],
  },
  {
    n: 8,
    title: 'Security awareness session for store managers',
    description:
      'The client asked for a one-hour security awareness session for 60 store managers, run twice, covering phishing and card data at the till. Meera prepared the slides and two team members ran the sessions. Training is not part of the contract.',
    type: 'Advisory',
    serviceCategory: 'Information security',
    trigger: { requester: 'Priya, Client security lead', date: '2026-04-01', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Priya 2026-04-01 - awareness sessions.msg', note: '' },
      { type: 'Meeting invite or minutes', reference: 'Invite - store manager security session 15 April.ics', note: 'Two sessions, 30 managers each.' },
    ],
    lines: [
      ['Delivery management', 'Document preparation', '2026-04-06', 1, 10],
      ['Delivery management', 'Meetings', '2026-04-15', 2, 7],
    ],
    decided: ['Out of contract', 'NONE', '2026-04-20', 'Training is not in the contract list.'],
  },
  {
    n: 9,
    title: 'Access for new warehouse supervisors',
    description:
      'Eight new warehouse supervisors needed access to the stock system and the shared drive. The requests came through the service catalogue in one batch. They were logged as extra because there were eight at once.',
    type: 'Run',
    serviceCategory: 'Access and identity',
    trigger: { requester: 'Leo, Client logistics manager', date: '2026-04-08', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Beyond contracted frequency',
    volume: { count: 8, unit: 'users' },
    references: { ...noReferences(), tickets: ['REQ-51230'] },
    evidence: [{ type: 'Request', reference: 'REQ-51230', note: 'Catalogue request for eight users.' }],
    lines: [['Windows', 'Deployment', '2026-04-09', 1, 4]],
    decided: ['In scope', 'S5', '2026-04-13', 'Access requests through the catalogue are S5, whatever the number.'],
  },
  {
    n: 10,
    title: 'Sales order dashboard for the regional managers',
    description:
      'The head of sales analytics asked for a dashboard of daily sales orders by region for the four regional managers. The April service review agreed to deliver it from CIP hours as ad-hoc analysis. The Development and Database teams built the data feed and the dashboard.',
    type: 'Development',
    serviceCategory: 'Reporting and analytics',
    trigger: { requester: 'Elena, Client head of sales analytics', date: '2026-04-03', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'New requirement after design sign-off',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0381'], window: null, tickets: ['STORY-188'], sprint: 'Sprint 7' },
    sprintImpact: [],
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-04-03.docx', note: 'Item 5: dashboard agreed from CIP hours.' },
      { type: 'Design document', reference: 'Sales order dashboard HLD v0.3.docx', note: '' },
    ],
    lines: [
      ['Development', 'Requirement analysis', '2026-04-07', 2, 12],
      ['Development', 'HLD', '2026-04-13', 1, 15],
      ['Development', 'Build', '2026-04-24', 4, 20, 'Dashboard pages.'],
      ['Database', 'Build', '2026-04-28', 2, 24, 'Data feed from the order database.'],
      ['Development', 'Test', '2026-05-06', 2, 16],
      ['Development', 'Deploy', '2026-05-11', 2, 4],
    ],
    decided: ['CIP', 'A2', '2026-05-14', 'Ad-hoc analysis agreed in the April service review.'],
  },
  {
    n: 11,
    title: 'Records retention rules for the finance file shares',
    description:
      'The client finance controller asked for written retention rules for the finance file shares: what to keep, for how long, and who may delete. The Storage team listed what is stored and Meera drafted the rules with the client. Writing client policies is not in the SOW.',
    type: 'Advisory',
    serviceCategory: 'Governance and policy',
    trigger: { requester: 'Marta, Client finance controller', date: '2026-05-08', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Marta 2026-05-08 - retention rules.msg', note: '' },
      { type: 'Design document', reference: 'Finance share retention rules v1.0.docx', note: 'Signed off by the client on 28 May.' },
    ],
    lines: [
      ['Delivery management', 'Analysis', '2026-05-12', 1, 6],
      ['Storage', 'Analysis', '2026-05-13', 1, 5, 'Listed folders, sizes and owners.'],
      ['Delivery management', 'Document preparation', '2026-05-19', 1, 12],
      ['Delivery management', 'Review', '2026-05-26', 2, 4],
    ],
    decided: ['Out of contract', 'NONE', '2026-06-01', 'Policy writing for the client. No item in the contract list covers it.'],
  },
  {
    n: 12,
    title: 'Restore of order history after a failed import',
    description:
      'A failed nightly import overwrote two days of order history in the order database. The Database team restored it from the backup taken the night before and checked the totals with the client.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-05-14', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Customer-driven rework',
    references: { ...noReferences(), tickets: ['INC-49930'] },
    evidence: [{ type: 'Request', reference: 'INC-49930', note: 'Restore requested by client IT operations.' }],
    lines: [
      ['Database', 'Analysis and scoping', '2026-05-14', 1, 3],
      ['Database', 'Deployment', '2026-05-15', 1, 7],
    ],
    decided: ['In scope', 'S4', '2026-05-18', 'Restoring data on request is S4.'],
  },
  {
    n: 13,
    title: 'Alerts for failed nightly price uploads',
    description:
      'Price files for the stores sometimes fail to upload at night and nobody knows until the morning. The May service review agreed to use CIP hours for an alert that tells the store support team within 15 minutes. The Development team built and tested it.',
    type: 'Development',
    serviceCategory: 'Application development',
    trigger: { requester: 'Owen, Client store operations manager', date: '2026-05-15', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0502'], window: null, tickets: ['STORY-207'], sprint: 'Sprint 10' },
    evidence: [{ type: 'Request', reference: 'Service review minutes 2026-05-15.docx', note: 'Item 3: price upload alert agreed from CIP hours.' }],
    lines: [
      ['Development', 'Requirement analysis', '2026-05-18', 2, 9],
      ['Development', 'Build', '2026-05-27', 4, 21],
      ['Development', 'Test', '2026-06-05', 3, 20],
      ['Development', 'Deploy', '2026-06-09', 2, 15],
    ],
    decided: ['CIP', 'A1', '2026-06-12', 'Agreed in the May service review.'],
  },
  {
    n: 14,
    title: 'Landing zone network design for the new cloud region',
    description:
      'The client is opening a second cloud region and asked for the landing zone network design: address ranges, routing to the stores and firewall zones. The Network team produced the design over three workshops. Landing zone design is cloud policy and governance work, which the contract excludes.',
    type: 'Advisory',
    serviceCategory: 'Cloud and platform',
    trigger: { requester: 'Hana, Client cloud architect', date: '2026-06-01', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Hana 2026-06-01 - second region design.msg', note: '' },
      { type: 'Meeting invite or minutes', reference: 'Landing zone workshop notes 3, 10 and 17 June.docx', note: '' },
      { type: 'Design document', reference: 'Second region network design v1.2.pdf', note: '' },
    ],
    lines: [
      ['Network', 'Analysis', '2026-06-03', 2, 8],
      ['Network', 'Meetings', '2026-06-10', 3, 4],
      ['Network', 'Document preparation', '2026-06-17', 1, 14],
      ['Delivery management', 'Review', '2026-06-19', 1, 4],
    ],
    decided: ['Out of contract', 'X1', '2026-06-24', 'Landing zone design falls under X1.'],
  },
  {
    n: 15,
    title: 'Network health checks for the stores',
    description:
      'Store routers drop off the network a few times a week and the stores report it late. The June service review agreed to use CIP hours for automatic health checks on the routers of all 85 stores, with a daily summary. The Network team built and rolled them out.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Owen, Client store operations manager', date: '2026-06-12', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    volume: { count: 85, unit: 'stores' },
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0610'], window: null, tickets: [], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-06-12.docx', note: 'Item 6: store health checks agreed from CIP hours.' },
      { type: 'Change record', reference: 'RFC-2026-0610', note: '' },
    ],
    lines: [
      ['Network', 'Analysis and scoping', '2026-06-15', 2, 15],
      ['Network', 'Change raised (RFC)', '2026-06-22', 1, 12],
      ['Network', 'Deployment', '2026-06-29', 4, 12, 'First 40 stores.'],
      ['Network', 'Deployment', '2026-07-08', 5, 19, 'Remaining 45 stores.'],
      ['Network', 'Post-implementation review', '2026-07-15', 3, 20],
    ],
    decided: ['CIP', 'A1', '2026-07-20', 'Agreed in the June service review.'],
  },
  {
    n: 16,
    title: 'Backup set-up for the servers added by CR-014',
    description:
      'CR-014 added 40 new servers to the contract from July. The Storage team added them to the nightly backup and ran a test restore. Sven logged it as extra because the servers were new to the contract.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-07-06', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Not in SOW scope',
    volume: { count: 40, unit: 'servers' },
    references: { ...noReferences(), tickets: ['REQ-53318'] },
    evidence: [{ type: 'Request', reference: 'REQ-53318', note: 'Add the CR-014 servers to backup.' }],
    lines: [['Storage', 'Deployment', '2026-07-07', 1, 5]],
    decided: ['In scope', 'S6', '2026-07-09', 'CR-014 added backup for these servers as S6.'],
  },
  {
    n: 17,
    title: 'Questionnaire on the new logistics partner',
    description:
      "The client's procurement team asked us to answer a 90-question questionnaire about the systems of their new logistics partner, so they could assess the partner. Meera and a colleague gathered the answers. Assessing the client's suppliers is not in the SOW.",
    type: 'Advisory',
    serviceCategory: 'Governance and policy',
    trigger: { requester: 'Leo, Client logistics manager', date: '2026-07-10', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [{ type: 'Request', reference: 'Email from Leo 2026-07-10 - partner questionnaire.msg', note: '' }],
    lines: [
      ['Delivery management', 'Analysis', '2026-07-13', 1, 6],
      ['Delivery management', 'Document preparation', '2026-07-20', 2, 8],
    ],
    decided: ['Out of contract', 'NONE', '2026-07-24', "Work for the client's supplier assessment. Not in the contract list."],
  },
  {
    n: 18,
    title: 'Builds for 75 new servers in the stores',
    description:
      'Client IT operations asked for 75 new servers in August for the new till system in the stores. With these server builds the number of managed servers goes above the RU1 volume of 1,200 plus the 5 percent band.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-08-03', channel: 'Email' },
    inCatalogue: 'yes',
    reasonCode: 'Above resource-unit baseline',
    volume: { count: 75, unit: 'servers' },
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0871'], window: null, tickets: ['REQ-55120'], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Email from Jonas 2026-08-03 - 75 new servers.msg', note: '' },
      { type: 'Change record', reference: 'RFC-2026-0871', note: '' },
    ],
    lines: [
      ['Linux', 'Analysis and scoping', '2026-08-04', 1, 3],
      ['Linux', 'Deployment', '2026-08-10', 3, 7],
      ['Windows', 'Deployment', '2026-08-11', 2, 7],
    ],
    decided: ['Resource unit', 'RU1', '2026-09-02', 'For the Q3 true-up. The August server count confirms 1,268 servers.'],
  },
  {
    n: 19,
    title: 'Test environment moved to a separate subscription',
    description:
      'The client moved its test environment to a separate cloud subscription to split the costs. The Linux and Database teams moved 14 test servers and two test databases and checked them with the client testers. Moving environments between subscriptions is not in the SOW.',
    type: 'Run',
    serviceCategory: 'Cloud and platform',
    trigger: { requester: 'Hana, Client cloud architect', date: '2026-08-14', channel: 'Teams' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    volume: { count: 14, unit: 'servers' },
    references: { changeType: 'Normal', rfcs: ['RFC-2026-0902'], window: { start: '2026-08-24', end: '2026-08-25' }, tickets: [], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Teams message from Hana 2026-08-14.png', note: 'Asks for the move before the September release.' },
      { type: 'Change record', reference: 'RFC-2026-0902', note: '' },
    ],
    lines: [
      ['Linux', 'Analysis and scoping', '2026-08-17', 1, 6],
      ['Linux', 'Deployment', '2026-08-24', 2, 10],
      ['Database', 'Deployment', '2026-08-25', 1, 8],
      ['Linux', 'Closure', '2026-08-28', 1, 4],
    ],
    decided: ['Out of contract', 'NONE', '2026-09-03', 'Moving environments is not covered by any item.'],
  },
  {
    n: 20,
    title: 'Monthly capacity forecast for the finance systems',
    description:
      'The client finance controller asked for a forecast of disk, memory and database growth for the finance systems over the next 18 months. The August service review agreed to deliver it from CIP hours as ad-hoc analysis.',
    type: 'Advisory',
    serviceCategory: 'Reporting and analytics',
    trigger: { requester: 'Marta, Client finance controller', date: '2026-08-05', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-08-05.docx', note: 'Item 4: capacity forecast agreed from CIP hours.' },
      { type: 'Other', reference: 'Finance capacity forecast 2026-2027.xlsx', note: '' },
    ],
    lines: [
      ['Database', 'Analysis', '2026-08-07', 2, 15],
      ['Linux', 'Analysis', '2026-08-14', 2, 20],
      ['Delivery management', 'Document preparation', '2026-08-21', 4, 16],
      ['Delivery management', 'Meetings', '2026-09-04', 3, 8],
      ['Database', 'Review', '2026-09-11', 2, 18],
    ],
    decided: ['CIP', 'A2', '2026-09-15', 'Ad-hoc analysis agreed in the August service review.'],
  },
  {
    n: 21,
    title: 'Disk space alerts on the file servers',
    description:
      'Disk space alerts fired on six file servers over two weeks. The Windows team cleared old logs and extended two volumes. Elif recorded it as extra because of how many alerts came in.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-08-26', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Beyond contracted frequency',
    volume: { count: 6, unit: 'servers' },
    references: { ...noReferences(), tickets: ['INC-51877', 'INC-51902'] },
    evidence: [{ type: 'Request', reference: 'INC-51877', note: 'First of the alerts.' }],
    lines: [
      ['Windows', 'Analysis and scoping', '2026-08-26', 2, 6],
      ['Windows', 'Closure', '2026-09-01', 1, 3],
    ],
    decided: ['In scope', 'S1', '2026-09-04', 'Handling alerts on in-scope servers is S1.'],
  },
  {
    n: 22,
    title: 'Parcel tracking from the new carrier',
    description:
      'The client asked for parcel tracking from the new carrier to show in the supplier portal. The supplier portal is a third-party application that is not on the in-scope application list in Annex B. The Development team built and tested the link in Sprint 19.',
    type: 'Development',
    serviceCategory: 'Application development',
    trigger: { requester: 'Leo, Client logistics manager', date: '2026-09-03', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-1004'], window: null, tickets: ['STORY-351'], sprint: 'Sprint 19' },
    sprintImpact: [{ story: 'STORY-344 Supplier invoice upload', points: 5 }],
    evidence: [
      { type: 'Request', reference: 'Email from Leo 2026-09-03 - carrier tracking.msg', note: '' },
      { type: 'Design document', reference: 'Carrier tracking link LLD v1.0.docx', note: '' },
    ],
    lines: [
      ['Development', 'Requirement analysis', '2026-09-07', 2, 6],
      ['Development', 'Build', '2026-09-16', 3, 12],
      ['Development', 'Test', '2026-09-22', 2, 6],
      ['Development', 'Deploy', '2026-09-24', 1, 4],
    ],
    decided: ['Out of contract', 'X3', '2026-09-29', 'The supplier portal is outside the in-scope list (X3).'],
  },
  {
    n: 23,
    title: "Automated checks for leavers' accounts",
    description:
      'Accounts of staff who left were sometimes still active weeks later. The September service review agreed to use CIP hours for a daily check that compares the HR leavers list with active accounts and disables matches. The Windows team built and rolled it out.',
    type: 'Run',
    serviceCategory: 'Access and identity',
    trigger: { requester: 'Priya, Client security lead', date: '2026-09-04', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-1011'], window: null, tickets: [], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-09-04.docx', note: 'Item 2: leaver checks agreed from CIP hours.' },
      { type: 'Change record', reference: 'RFC-2026-1011', note: '' },
    ],
    lines: [
      ['Windows', 'Analysis and scoping', '2026-09-08', 2, 12],
      ['Windows', 'Change raised (RFC)', '2026-09-15', 1, 7],
      ['Windows', 'Deployment', '2026-09-25', 4, 20],
      ['Windows', 'Deployment', '2026-10-06', 4, 20, 'Second domain.'],
      ['Windows', 'Post-implementation review', '2026-10-13', 2, 10],
    ],
    decided: ['CIP', 'A1', '2026-10-16', 'Agreed in the September service review.'],
  },
  {
    n: 24,
    title: 'Extra service requests during the store refit',
    description:
      'The refit of 20 stores raised 960 service requests in October, against the RU2 volume of 800 requests a month. The Windows team handled the extra requests and Meera tracked the count with the client.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Owen, Client store operations manager', date: '2026-10-19', channel: 'Email' },
    inCatalogue: 'yes',
    reasonCode: 'Above resource-unit baseline',
    volume: { count: 960, unit: 'requests' },
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Owen 2026-10-19 - refit requests.msg', note: '' },
      { type: 'Other', reference: 'Service request count October 2026.xlsx', note: '960 requests in the month.' },
    ],
    lines: [
      ['Delivery management', 'Analysis and scoping', '2026-10-20', 1, 4],
      ['Windows', 'Deployment', '2026-10-23', 3, 6],
    ],
    decided: ['Resource unit', 'RU2', '2026-11-04', 'For the Q4 true-up.'],
  },
  {
    n: 25,
    title: 'Data protection impact assessment for the loyalty scheme',
    description:
      'The client data protection officer asked for help with the impact assessment for the new loyalty scheme: where customer data is stored, who can reach it and how long it is kept. Meera and the Database team answered and reviewed the draft. This advisory work is not in the SOW.',
    type: 'Advisory',
    serviceCategory: 'Governance and policy',
    trigger: { requester: 'Sofia, Client data protection officer', date: '2026-10-09', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Sofia 2026-10-09 - loyalty DPIA.msg', note: '' },
      { type: 'Design document', reference: 'Loyalty scheme DPIA v0.4 with our answers.docx', note: '' },
    ],
    lines: [
      ['Delivery management', 'Analysis', '2026-10-12', 1, 8],
      ['Database', 'Analysis', '2026-10-14', 1, 5],
      ['Delivery management', 'Document preparation', '2026-10-21', 1, 10],
      ['Delivery management', 'Review', '2026-10-28', 2, 2],
    ],
    decided: ['Out of contract', 'NONE', '2026-11-02', 'Advisory work for the client. No item in the contract list covers it.'],
  },
  {
    n: 26,
    title: 'Supplier invoice matching script',
    description:
      'The finance team matches supplier invoices to orders by hand. The October service review agreed to use CIP hours for a script that matches them overnight and lists the ones it cannot match. The Development team designed, built and tested it.',
    type: 'Development',
    serviceCategory: 'Application development',
    trigger: { requester: 'Marta, Client finance controller', date: '2026-10-16', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-1140'], window: null, tickets: ['STORY-402'], sprint: 'Sprint 22' },
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-10-16.docx', note: 'Item 3: invoice matching agreed from CIP hours.' },
      { type: 'Design document', reference: 'Invoice matching LLD v1.0.docx', note: '' },
    ],
    lines: [
      ['Development', 'Requirement analysis', '2026-10-19', 2, 8],
      ['Development', 'LLD', '2026-10-26', 4, 18],
      ['Development', 'Build', '2026-11-09', 5, 20],
      ['Development', 'Test', '2026-11-18', 3, 16],
      ['Development', 'Deploy', '2026-11-24', 2, 7],
    ],
    decided: ['CIP', 'A1', '2026-11-27', 'Agreed in the October service review.'],
  },
  {
    n: 27,
    title: 'Shared mailbox access for the stock control team',
    description:
      'The stock control team asked for access to the shared stock mailbox for three new members. The request came through the service catalogue. It was recorded as extra because it came in on a public holiday.',
    type: 'Run',
    serviceCategory: 'Access and identity',
    trigger: { requester: 'Leo, Client logistics manager', date: '2026-11-30', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Out-of-hours work not covered',
    volume: { count: 3, unit: 'users' },
    references: { ...noReferences(), tickets: ['REQ-58841'] },
    evidence: [{ type: 'Request', reference: 'REQ-58841', note: '' }],
    lines: [['Windows', 'Deployment', '2026-12-02', 1, 2]],
    decided: ['In scope', 'S5', '2026-12-04', 'A catalogue access request is S5.'],
  },
  {
    n: 28,
    title: 'Acceptable use policy update for remote staff',
    description:
      'The client asked us to update its acceptable use policy for staff who work from home: home networks, personal devices and printing. Meera drafted the changes and reviewed them with the client. Writing client policies is not in the SOW.',
    type: 'Advisory',
    serviceCategory: 'Governance and policy',
    trigger: { requester: 'Sofia, Client data protection officer', date: '2026-11-27', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Sofia 2026-11-27 - remote use policy.msg', note: '' },
      { type: 'Design document', reference: 'Acceptable use policy v3 with tracked changes.docx', note: '' },
    ],
    lines: [
      ['Delivery management', 'Analysis', '2026-12-01', 1, 4],
      ['Delivery management', 'Document preparation', '2026-12-03', 1, 9],
      ['Delivery management', 'Review', '2026-12-07', 1, 3],
    ],
    decided: ['Out of contract', 'NONE', '2026-12-10', 'Policy writing for the client. Not in the contract list.'],
  },
  {
    n: 29,
    title: 'November patching for Windows servers',
    description:
      'Monthly patching of 318 Windows servers in the November maintenance window. The lead logged it as extra because the window ran two hours longer than usual.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Jonas, Client IT operations', date: '2026-11-10', channel: 'Ticket' },
    inCatalogue: 'yes',
    reasonCode: 'Out-of-hours work not covered',
    volume: { count: 318, unit: 'servers' },
    references: { changeType: 'Standard', rfcs: [], window: { start: '2026-11-14T22:00', end: '2026-11-15T04:00' }, tickets: ['CHG-11980'], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'CHG-11980', note: 'Monthly patch ticket.' },
      { type: 'Change record', reference: 'CHG-11980 standard change record', note: '' },
    ],
    lines: [['Windows', 'Deployment', '2026-11-14', 2, 3]],
    decided: ['In scope', 'S2', '2026-12-05', 'Monthly patching in the window is S2, even when the window runs long.'],
  },
  {
    n: 30,
    title: 'Audit evidence for the finance team',
    description:
      "The client's internal auditors asked for evidence of server access reviews and backup tests for the finance systems for the year so far. Three teams collected screenshots and exports, and Meera put the audit evidence pack together. Audit evidence collection is excluded from the contract.",
    type: 'Advisory',
    serviceCategory: 'Information security',
    trigger: { requester: 'Aisha, Client internal audit manager', date: '2026-11-02', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Email from Aisha 2026-11-02 - audit evidence list.msg', note: 'Lists 23 evidence items.' },
      { type: 'Other', reference: 'Finance audit evidence pack 2026.zip', note: 'Sent to the auditors on 20 November.' },
    ],
    lines: [
      ['Windows', 'Analysis', '2026-11-04', 2, 6],
      ['Linux', 'Analysis', '2026-11-05', 1, 8],
      ['Database', 'Analysis', '2026-11-05', 1, 7],
      ['Delivery management', 'Document preparation', '2026-11-12', 1, 10],
      ['Delivery management', 'Review', '2026-11-19', 1, 4],
    ],
    suggestion: {
      tag: 'Out of contract',
      clause: 'X2',
      reason: 'Collecting evidence for the internal auditors matches X2, security audit evidence collection, which the contract excludes.',
      quote: 'asked for evidence of server access reviews and backup tests',
      missingEvidence: [],
      summary:
        "The client's internal auditors asked for evidence of server access reviews and backup tests for the finance systems. Three teams collected it and the evidence pack was put together. This matches the X2 exclusion.",
      checkedAt: '2026-11-24T12:00:00Z',
    },
    decided: ['Out of contract', 'X2', '2026-11-25', 'Audit evidence collection is excluded by X2.'],
  },
  {
    n: 31,
    title: 'Stock report by region',
    description:
      'The client logistics manager asked for a one-off report of stock levels and stock turns by region for the year-end planning. The November service review agreed to deliver it from CIP hours as an ad-hoc report.',
    type: 'Advisory',
    serviceCategory: 'Reporting and analytics',
    trigger: { requester: 'Leo, Client logistics manager', date: '2026-12-01', channel: 'Meeting' },
    inCatalogue: 'no',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [
      { type: 'Request', reference: 'Service review minutes 2026-12-01.docx', note: 'Item 5: stock report agreed from CIP hours.' },
      { type: 'Other', reference: 'Stock by region 2026.xlsx', note: '' },
    ],
    lines: [
      ['Database', 'Analysis', '2026-12-03', 2, 12, 'Queries on the stock database.'],
      ['Delivery management', 'Document preparation', '2026-12-08', 3, 12],
      ['Delivery management', 'Review', '2026-12-11', 3, 5],
    ],
    suggestion: {
      tag: 'CIP',
      clause: 'A2',
      reason: 'An ad-hoc report the service review agreed to deliver from CIP hours fits A2.',
      quote: 'agreed to deliver it from CIP hours as an ad-hoc report',
      missingEvidence: [],
      summary: 'The client logistics manager asked for a one-off report of stock levels by region. The service review agreed to deliver it from CIP hours, so it counts against the allowance under A2.',
      checkedAt: '2026-12-14T13:00:00Z',
    },
    decided: ['CIP', 'A2', '2026-12-15', 'Ad-hoc report agreed in the November service review.'],
  },
  {
    n: 32,
    title: 'Restart plan for the supplier portal',
    description:
      'After two outages the client asked for a written plan to restart the supplier portal in the right order. The Linux and Development teams wrote down the steps. The lead thinks it is extra, but the record does not say who asked.',
    type: 'Run',
    serviceCategory: 'Application development',
    trigger: { requester: 'Not recorded (call to the Linux team)', date: 'unknown', channel: 'Phone' },
    inCatalogue: 'notSure',
    reasonCode: 'Not in SOW scope',
    references: noReferences(),
    evidence: [{ type: 'Request', reference: 'Call note in the Linux team channel 2026-11-20', note: 'Caller asked for a restart plan.' }],
    lines: [
      ['Linux', 'Analysis and scoping', '2026-11-23', 2, 4],
      ['Development', 'Analysis and scoping', '2026-11-24', 1, 6],
    ],
    sentBack: ['2026-12-04', 'Who asked for the plan, and on which date? Please add the request, such as an email or a ticket.'],
  },
  {
    n: 33,
    title: 'Extra disaster recovery test for payroll',
    description:
      'The contract includes one disaster recovery test a year for payroll, done in May. After a change to the payroll database the client asked for a second test in December. The Storage and Database teams restored payroll to the recovery site and checked it with the payroll team.',
    type: 'Run',
    serviceCategory: 'Infrastructure operations',
    trigger: { requester: 'Marta, Client finance controller', date: '2026-12-07', channel: 'Email' },
    inCatalogue: 'no',
    reasonCode: 'Beyond contracted frequency',
    references: { changeType: 'Normal', rfcs: ['RFC-2026-1288'], window: { start: '2026-12-12T08:00', end: '2026-12-12T18:00' }, tickets: [], sprint: '' },
    evidence: [
      { type: 'Request', reference: 'Email from Marta 2026-12-07 - second DR test.msg', note: '' },
      { type: 'Change record', reference: 'RFC-2026-1288', note: '' },
    ],
    lines: [
      ['Storage', 'Analysis and scoping', '2026-12-09', 1, 4],
      ['Database', 'Deployment', '2026-12-12', 2, 6],
      ['Storage', 'Deployment', '2026-12-12', 2, 4],
      ['Delivery management', 'Coordination meetings', '2026-12-12', 1, 2],
    ],
    submittedOn: '2026-12-16T12:30:00Z',
    suggestion: {
      tag: 'Out of contract',
      clause: 'NONE',
      reason: 'The contract includes one disaster recovery test a year; this second test is beyond it and no item covers it.',
      quote: 'the client asked for a second test in December',
      missingEvidence: ['Record of the May disaster recovery test'],
      summary:
        'After a change to the payroll database the client asked for a second disaster recovery test in December. The contract includes one test a year, done in May. No item in the contract list covers a second test.',
      checkedAt: '2026-12-17T11:00:00Z',
    },
  },
];

// ---------------------------------------------------------------------------
// Build the records

const at = (date, time = '13:00:00') => `${date}T${time}Z`;

const activities = [];
const effortLines = [];
const history = [];
let historyCount = 0;
const addHistory = (entry) => history.push({ id: historyId((historyCount += 1)), ...entry });

for (const p of plans) {
  const id = activityId(p.n);
  const firstTeam = p.lines[0][0];
  const createdBy = p.createdBy ?? LEADS[firstTeam];

  p.lines.forEach(([team, phase, date, people, hoursEach, note = '', enteredBy], i) => {
    effortLines.push({
      id: lineId(p.n, i + 1),
      activityId: id,
      team,
      phase,
      date,
      people,
      hoursEach,
      note,
      enteredBy: enteredBy ?? LEADS[team],
      updatedAt: at(date, '20:00:00'),
      removed: false,
    });
  });

  let status = 'submitted';
  let decision = null;
  let updatedAt = p.submittedOn ?? null;
  if (p.decided) {
    const [tag, clause, on, note] = p.decided;
    status = tag === 'In scope' ? 'notExtra' : 'approved';
    decision = { tag, clause, by: ANA, on, note };
    updatedAt = at(on);
    addHistory({ at: updatedAt, by: ANA, activityId: id, field: 'status', from: 'submitted', to: status, note });
  } else if (p.sentBack) {
    const [on, question] = p.sentBack;
    status = 'sentBack';
    decision = { tag: 'Unclear', clause: 'NONE', by: ANA, on, note: question };
    updatedAt = at(on);
    addHistory({ at: updatedAt, by: ANA, activityId: id, field: 'status', from: 'submitted', to: 'sentBack', note: question });
  }

  activities.push({
    id,
    number: p.n,
    title: p.title,
    description: p.description,
    updatedAt,
    type: p.type,
    serviceCategory: p.serviceCategory,
    trigger: p.trigger,
    inCatalogue: p.inCatalogue,
    reasonCode: p.reasonCode,
    volume: p.volume ?? null,
    references: p.references,
    sprintImpact: p.sprintImpact ?? [],
    evidence: p.evidence,
    createdBy,
    status,
    suggestion: p.suggestion ?? null,
    decision,
  });
}

// The reviewer's edit before approving activity 7: the database line went from 5 to 4 hours each.
addHistory({
  at: '2026-03-19T14:05:00Z',
  by: ANA,
  activityId: activityId(7),
  effortLineId: lineId(7, 4),
  field: 'hoursEach',
  from: 5,
  to: 4,
  note: 'The change record shows a 4-hour window for the database checks.',
});
effortLines.find((l) => l.id === lineId(7, 4)).updatedAt = '2026-03-19T14:05:00Z';
history.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));

const settings = {
  ...structuredClone(SAMPLE_WORKSPACE.settings),
  logos: { client: 'builtin:sample-customer', provider: 'builtin:sample-provider' },
};

/** The demo workspace. Frozen: copy it with structuredClone() before changing anything. */
export const DEMO_WORKSPACE = deepFreeze(
  JSON.parse(
    JSON.stringify({
      schemaVersion: 1,
      settings,
      baselines: structuredClone(SAMPLE_WORKSPACE.baselines),
      activities,
      effortLines,
      history,
    }),
  ),
);
