// Validation for settings, baselines, activities, effort lines and history.
// Pure functions, no DOM access.
//
// Every validator returns a list of problems: [{ field, message }].
// `field` is the path to the value (for example "activities[2].title") and
// `message` is a plain-English sentence that names the field. An empty list
// means the value is valid.

import {
  TYPES,
  PHASES,
  SERVICE_CATEGORIES,
  REASON_CODES,
  CHANNELS,
  EVIDENCE_TYPES,
  REQUEST_EVIDENCE,
  IN_CATALOGUE,
  CHANGE_TYPES,
  CURRENCIES,
  PERIODS,
  ALLOWANCE_PERIODS,
  CARRY_OVERS,
  DEFAULT_ALLOWANCE_LABEL,
  STATUSES,
  TAGS,
  TAG_NAMES,
  CLAUSE_NONE,
  CLAUSE_ALLOWANCE,
  BASELINE_STATUSES,
  ITEM_KINDS,
  JUDGEMENT_WORDS,
  NOT_GIVEN,
} from './content.js';
import { isIsoDate, isInTerm, termRange } from './contractYears.js';

export const SCHEMA_VERSION = 1;

export const LIMITS = Object.freeze({
  name: { min: 1, max: 80 },
  teams: { min: 1, max: 30 },
  reviewers: { min: 1, max: 5 },
  termYears: { min: 1, max: 5 },
  allowanceHours: { min: 0, max: 100000 },
  baselineSource: { min: 1, max: 200 },
  itemText: { min: 3, max: 200 },
  keywordsPerItem: 12,
  keyword: { min: 1, max: 60 },
  varianceBandPct: { min: 0, max: 50 },
  title: { min: 5, max: 120 },
  description: { min: 20, max: 1000 },
  reference: { min: 1, max: 300 },
  shortText: { min: 1, max: 80 },
  note: { min: 0, max: 200 },
  decisionNote: { min: 0, max: 300 },
  people: { min: 1, max: 200 },
  hoursEach: { min: 0.25, max: 24, step: 0.25 },
  reasonWords: 25,
  summaryWords: 60,
  quoteWords: 15, // AI suggestion quote, copied from the activity
  quoteMinWords: 3, // a shorter quote cannot tell activities apart
  sourceRef: { min: 1, max: 80 }, // where the contract says it: section or page
  sourceQuoteWords: 25, // words copied from the contract
  logoCharacters: 80000, // a logo picture's data: address
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_TIME =
  /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)?$/;

const STATUS_VALUES = STATUSES.map((s) => s.value);
const EVIDENCE_VALUES = EVIDENCE_TYPES.map((e) => e.value);
const IN_CATALOGUE_VALUES = IN_CATALOGUE.map((c) => c.value);
const ITEM_PREFIX = Object.fromEntries(ITEM_KINDS.map((k) => [k.kind, k.prefix]));
const ITEM_LABEL = Object.fromEntries(ITEM_KINDS.map((k) => [k.kind, k.label]));
const CLAUSE_HINT = Object.fromEntries(TAGS.map((t) => [t.tag, t.clauseHint]));

/** The clause shapes each tag accepts. Whether the clause exists is checked against a baseline. */
const CLAUSE_SHAPE = Object.freeze({
  'In scope': /^S\d+$/,
  'Resource unit': /^RU\d+$/,
  CIP: new RegExp(`^(A\\d+|${CLAUSE_ALLOWANCE})$`),
  'Out of contract': new RegExp(`^(X\\d+|${CLAUSE_NONE})$`),
  Unclear: new RegExp(`^${CLAUSE_NONE}$`),
});

// ---------------------------------------------------------------------------
// Small helpers

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const problem = (field, message) => ({ field, message });
const listOf = (values) => values.join(', ');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function checkText(errors, field, label, value, min, max) {
  if (typeof value !== 'string') {
    errors.push(problem(field, min > 0 ? `${label} is required.` : `${label} must be text.`));
    return;
  }
  const length = value.trim().length;
  if (length === 0 && min > 0) {
    errors.push(problem(field, `${label} is required.`));
  } else if (length < min || length > max) {
    const range = min > 0 ? `${min} to ${max} characters` : `at most ${max} characters`;
    errors.push(problem(field, `${label} must be ${range} (it is ${length}).`));
  }
}

function checkChoice(errors, field, label, value, options) {
  if (!options.includes(value)) {
    errors.push(problem(field, `${label} must be one of: ${listOf(options)}.`));
  }
}

function checkPerson(errors, field, label, person, secondKey = 'role', secondLabel = 'role') {
  if (!isObject(person)) {
    errors.push(problem(field, `${label} is required (name and ${secondLabel}).`));
    return;
  }
  checkText(errors, `${field}.name`, `${label} name`, person.name, LIMITS.name.min, LIMITS.name.max);
  checkText(errors, `${field}.${secondKey}`, `${label} ${secondLabel}`, person[secondKey], LIMITS.name.min, LIMITS.name.max);
}

function checkTextList(errors, field, label, list, min, max) {
  if (!Array.isArray(list)) {
    errors.push(problem(field, `${label} must be a list.`));
    return;
  }
  list.forEach((entry, i) => checkText(errors, `${field}[${i}]`, `${label} entry ${i + 1}`, entry, min, max));
}

const sameName = (a, b) =>
  typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

function duplicates(values) {
  const seen = new Set();
  const repeated = new Set();
  for (const value of values) {
    const key = String(value).trim().toLowerCase();
    if (seen.has(key)) repeated.add(value);
    seen.add(key);
  }
  return [...repeated];
}

const ALLOWANCE_PERIOD_VALUES = ALLOWANCE_PERIODS.map((p) => p.value);
const CARRY_OVER_VALUES = CARRY_OVERS.map((c) => c.value);

/**
 * The CIP allowance of a settings object: { hours, per, carryOver }, also for
 * an older shape ({ hoursPerYear }) and for a missing one (0 hours a year).
 * Every reader of the allowance goes through this, so nothing assumes a year.
 */
export function allowanceOf(settings) {
  const a = upgradeAllowance(settings?.allowance);
  return { hours: typeof a?.hours === 'number' ? a.hours : 0, per: a?.per ?? 'year', carryOver: a?.carryOver ?? 'none' };
}

/**
 * An allowance in the current shape. Older ledgers and files have
 * `hoursPerYear`: that means `per: "year"` and no carry-over. A missing
 * `carryOver` also means none. Anything that is not an object is returned as
 * it is, for validation to report.
 */
export function upgradeAllowance(allowance) {
  if (!isObject(allowance)) return allowance;
  const { hoursPerYear, ...rest } = allowance;
  const upgraded = { ...rest };
  if (hoursPerYear !== undefined && rest.hours === undefined) {
    upgraded.hours = hoursPerYear;
    upgraded.per = rest.per ?? 'year';
  }
  if (upgraded.label === undefined) upgraded.label = DEFAULT_ALLOWANCE_LABEL;
  if (upgraded.per === undefined && upgraded.hours !== undefined) upgraded.per = 'year';
  if (upgraded.carryOver === undefined || upgraded.carryOver === null) upgraded.carryOver = 'none';
  return upgraded;
}

/**
 * A workspace in the current shape, for every way in: saved data, a file
 * opened, a file added, the demo's example files. Runs before anything is
 * checked or compared, so an old and a new file of the same contract never
 * look different. Returns a new object when something changed; the one passed
 * in is never changed. `schemaVersion` stays 1.
 */
export function upgradeWorkspace(workspace) {
  if (!isObject(workspace) || !isObject(workspace.settings) || !isObject(workspace.settings.allowance)) return workspace;
  const before = workspace.settings.allowance;
  const after = upgradeAllowance(before);
  const same = Object.keys(before).length === Object.keys(after).length && Object.keys(after).every((k) => before[k] === after[k]);
  if (same) return workspace;
  return { ...workspace, settings: { ...workspace.settings, allowance: after } };
}

/** Number of words in a text, split on white space. */
export function countWords(text) {
  return typeof text === 'string' ? text.trim().split(/\s+/).filter(Boolean).length : 0;
}

const UTC_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,3})?Z$/;

/** True for a UTC date and time such as 2026-03-20T10:00:00Z or 2026-03-20T10:00:00.000Z. */
export function isUtcDateTime(value) {
  if (typeof value !== 'string') return false;
  const match = UTC_DATE_TIME.exec(value);
  return Boolean(match) && isIsoDate(match[1]);
}

/** True for an effort line that still counts (not removed). */
export function isLive(line) {
  return isObject(line) && line.removed !== true;
}

/** True for a date and time such as 2026-03-12T22:00 or 2026-03-12T22:00:00Z. */
export function isIsoDateTime(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_TIME.exec(value);
  return Boolean(match) && isIsoDate(match[1]);
}

/** The short display number shown next to an activity, for example ACT-0007. */
export function displayNumber(number) {
  return `ACT-${String(number).padStart(4, '0')}`;
}

/** Effort for one line: people × hours each. */
export function lineHours(line) {
  return line.people * line.hoursEach;
}

// ---------------------------------------------------------------------------
// Judgement words

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const JUDGEMENT_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}_])(?:${[...JUDGEMENT_WORDS]
    .sort((a, b) => b.length - a.length)
    .map((w) => escapeRegExp(w).replace(/ /g, '\\s+'))
    .join('|')})(?![\\p{L}\\p{N}_])`,
  'giu',
);

/** The judgement words a text uses, lower case, each listed once. */
export function findJudgementWords(text) {
  if (typeof text !== 'string') return [];
  const found = new Set();
  for (const match of text.matchAll(JUDGEMENT_PATTERN)) found.add(match[0].toLowerCase().replace(/\s+/g, ' '));
  return [...found];
}

function checkNoJudgementWords(errors, field, label, text) {
  const words = findJudgementWords(text);
  if (words.length > 0) {
    errors.push(problem(field, `${label} uses judgement words (${listOf(words)}). Describe the facts instead.`));
  }
}

// ---------------------------------------------------------------------------
// Settings

export function isReviewer(name, settings) {
  return Array.isArray(settings?.reviewers) && settings.reviewers.some((r) => sameName(r?.name, name));
}

/** The reviewer's team in Settings, or null when they have none (or are not a reviewer). */
export function reviewerTeam(name, settings) {
  const reviewer = Array.isArray(settings?.reviewers) ? settings.reviewers.find((r) => sameName(r?.name, name)) : null;
  return typeof reviewer?.team === 'string' ? reviewer.team : null;
}

// ---------------------------------------------------------------------------
// Logos

/** The two built-in demo logos, served from docs/img/. */
export const LOGO_BUILTINS = Object.freeze({
  'builtin:sample-customer': 'img/sample-customer.svg',
  'builtin:sample-provider': 'img/sample-provider.svg',
});

const LOGO_TYPES = Object.freeze({ png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' });
const LOGO_LABELS = Object.freeze({ client: 'Customer logo', provider: 'Service provider logo' });

/** The bytes of a base64 text, or null when it is not well-formed base64. */
function base64Bytes(text) {
  if (text.length === 0 || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  try {
    const binary = globalThis.atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

const startsWith = (bytes, signature, at = 0) => signature.every((b, i) => bytes[at + i] === b);
const contains = (bytes, signature) => {
  for (let i = 0; i + signature.length <= bytes.length; i += 1) if (startsWith(bytes, signature, i)) return true;
  return false;
};

/** Whether the bytes are a whole picture of the stated type: the right start, and not cut off. */
function isWholePicture(type, bytes) {
  if (type === 'png') {
    // PNG signature, and the IEND chunk that ends every PNG.
    return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) && contains(bytes, [0x49, 0x45, 0x4e, 0x44]);
  }
  if (type === 'jpeg') {
    // Start of image, and an end-of-image marker after it.
    return startsWith(bytes, [0xff, 0xd8, 0xff]) && contains(bytes.subarray(3), [0xff, 0xd9]);
  }
  // WebP: "RIFF", a size, "WEBP"; the size must fit inside the data.
  if (!startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) || !startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return false;
  const size = bytes[4] | (bytes[5] << 8) | (bytes[6] << 16) | (bytes[7] << 24);
  return size >= 4 && size + 8 <= bytes.length;
}

/**
 * Check one logo value: null, a built-in demo name, or a PNG, JPEG or WebP
 * picture as a base64 data: address of at most 80,000 characters. SVG and
 * any other address are refused: an SVG can carry code, and a web address
 * would make the page contact a server.
 * @returns {string|null} a plain-English problem, or null when the value is fine
 */
export function checkLogo(value, label = 'Logo') {
  if (value === null) return null;
  if (typeof value !== 'string') return `${label} must be a PNG, JPG or WebP picture, or left empty.`;
  if (value.startsWith('builtin:')) {
    return Object.hasOwn(LOGO_BUILTINS, value) ? null : `${label} "${value}" is not one of the built-in demo logos.`;
  }
  if (/^data:image\/svg/i.test(value)) return `${label} cannot be an SVG picture, because an SVG can carry code. Use a PNG, JPG or WebP picture.`;
  if (!/^data:/i.test(value)) {
    return `${label} must be a picture kept in the ledger (PNG, JPG or WebP), not a web address or a file path.`;
  }
  const match = /^data:image\/(png|jpeg|webp);base64,(.*)$/s.exec(value);
  if (!match) return `${label} must be a PNG, JPG or WebP picture.`;
  if (value.length > LIMITS.logoCharacters) {
    return `${label} must be at most ${LIMITS.logoCharacters.toLocaleString('en-US')} characters (it is ${value.length.toLocaleString('en-US')}). Choose a smaller picture.`;
  }
  const bytes = base64Bytes(match[2]);
  if (!bytes || !isWholePicture(match[1], bytes)) return `${label} is broken: the picture cannot be read. Choose the picture again.`;
  return null;
}

/** The logos in settings, with a missing entry (an older file) counted as both null. */
export function logosOf(settings) {
  const logos = settings?.logos;
  return { client: logos?.client ?? null, provider: logos?.provider ?? null };
}

function checkLogos(errors, path, logos) {
  if (logos === undefined || logos === null) return; // an older file: both null
  if (!isObject(logos)) {
    errors.push(problem(path, 'Logos must have a customer and a service provider entry, each a picture or empty.'));
    return;
  }
  for (const key of Object.keys(logos)) {
    if (!Object.hasOwn(LOGO_LABELS, key)) errors.push(problem(path, `Logos has an unknown entry "${key}". Only client and provider are allowed.`));
  }
  for (const [key, label] of Object.entries(LOGO_LABELS)) {
    const message = checkLogo(logos[key] ?? null, label);
    if (message) errors.push(problem(`${path}.${key}`, message));
  }
}

export function validateSettings(settings, path = 'settings') {
  if (!isObject(settings)) return [problem(path, 'Settings are missing.')];
  const errors = [];
  const { min, max } = LIMITS.name;

  checkText(errors, `${path}.projectName`, 'Project name', settings.projectName, min, max);
  checkText(errors, `${path}.clientName`, 'Client name', settings.clientName, min, max);
  checkText(errors, `${path}.providerName`, 'Provider name', settings.providerName, min, max);

  if (!isIsoDate(settings.contractStart)) {
    errors.push(problem(`${path}.contractStart`, 'Contract start must be a real date written as YYYY-MM-DD.'));
  }
  const term = settings.termYears;
  if (!Number.isInteger(term) || term < LIMITS.termYears.min || term > LIMITS.termYears.max) {
    errors.push(problem(`${path}.termYears`, 'Contract term must be a whole number of years from 1 to 5.'));
  }

  const teams = settings.teams;
  if (!Array.isArray(teams) || teams.length < LIMITS.teams.min || teams.length > LIMITS.teams.max) {
    errors.push(problem(`${path}.teams`, 'Teams must list 1 to 30 team names.'));
  } else {
    teams.forEach((team, i) => checkText(errors, `${path}.teams[${i}]`, `Team ${i + 1} name`, team, min, max));
    for (const name of duplicates(teams)) {
      errors.push(problem(`${path}.teams`, `Team name "${name}" appears more than once. Team names must be unique.`));
    }
  }

  const reviewers = settings.reviewers;
  if (!Array.isArray(reviewers) || reviewers.length < LIMITS.reviewers.min || reviewers.length > LIMITS.reviewers.max) {
    errors.push(problem(`${path}.reviewers`, 'Reviewers must list 1 to 5 people, each with a name and role.'));
  } else {
    reviewers.forEach((r, i) => {
      checkPerson(errors, `${path}.reviewers[${i}]`, `Reviewer ${i + 1}`, r);
      // Optional: a reviewer with a team (such as a delivery manager) also logs that team's effort.
      if (isObject(r) && r.team !== undefined && r.team !== null && !(Array.isArray(teams) && teams.includes(r.team))) {
        errors.push(problem(`${path}.reviewers[${i}].team`, `Reviewer ${i + 1} team "${r.team}" is not one of the teams in Settings.`));
      }
    });
    for (const name of duplicates(reviewers.map((r) => r?.name ?? ''))) {
      errors.push(problem(`${path}.reviewers`, `Reviewer name "${name}" appears more than once. Reviewer names must be unique.`));
    }
  }

  checkPerson(errors, `${path}.admin`, 'Contract owner', settings.admin);

  if (settings.rate !== undefined && settings.rate !== null) {
    const rate = settings.rate;
    if (!isObject(rate)) {
      errors.push(problem(`${path}.rate`, 'Rate must have an amount and a currency, or be left empty.'));
    } else {
      if (typeof rate.amount !== 'number' || !Number.isFinite(rate.amount) || rate.amount <= 0) {
        errors.push(problem(`${path}.rate.amount`, 'Rate amount must be a number greater than 0.'));
      }
      checkChoice(errors, `${path}.rate.currency`, 'Rate currency', rate.currency, CURRENCIES);
    }
  }

  checkLogos(errors, `${path}.logos`, settings.logos);

  const allowance = settings.allowance;
  if (!isObject(allowance)) {
    errors.push(problem(`${path}.allowance`, 'Allowance is required: the CIP hours, how often they come round, and whether unused hours carry over (0 hours turns the CIP tag off).'));
  } else {
    checkText(errors, `${path}.allowance.label`, 'Allowance label', allowance.label, min, max);
    const hours = allowance.hours;
    if (typeof hours !== 'number' || !Number.isFinite(hours) || hours < LIMITS.allowanceHours.min || hours > LIMITS.allowanceHours.max) {
      errors.push(problem(`${path}.allowance.hours`, 'CIP hours must be a number from 0 to 100000.'));
    }
    if (!ALLOWANCE_PERIOD_VALUES.includes(allowance.per)) {
      errors.push(problem(`${path}.allowance.per`, 'CIP hours must come round each month, quarter, half-year or year.'));
    }
    if (!CARRY_OVER_VALUES.includes(allowance.carryOver)) {
      errors.push(problem(`${path}.allowance.carryOver`, 'Whether unused CIP hours carry over must be none, contractYear or contract.'));
    } else if (allowance.carryOver === 'contractYear' && allowance.per === 'year') {
      errors.push(problem(`${path}.allowance.carryOver`, 'With CIP hours a year, unused hours cannot carry over until the contract year ends: that would mean the same as not carrying over. Choose none or contract.'));
    }
    if (Object.hasOwn(allowance, 'hoursPerYear')) {
      errors.push(problem(`${path}.allowance.hoursPerYear`, 'CIP hours are written as hours, per and carryOver now, not hoursPerYear.'));
    }
  }

  return errors;
}

// ---------------------------------------------------------------------------
// Baselines

/** How a source quote was checked against the contract. */
export const SOURCE_CHECKS = Object.freeze(['found', 'byHand', 'notChecked']);

/**
 * Optional source of a baseline item or resource unit: { ref, quote, check? },
 * where the contract says it (section or page, up to 80 characters) and up
 * to 25 words copied from it. `check` says how the quote was checked:
 * found by the page in the pasted text, checked by hand, or not checked yet.
 * Absent or null means no source was recorded.
 */
function checkSource(errors, field, label, source) {
  if (source === undefined || source === null) return;
  if (!isObject(source)) {
    errors.push(problem(field, `${label} source must have a reference and a quote, or be left empty.`));
    return;
  }
  checkText(errors, `${field}.ref`, `${label} source reference`, source.ref, LIMITS.sourceRef.min, LIMITS.sourceRef.max);
  if (typeof source.quote !== 'string' || source.quote.trim() === '') {
    errors.push(problem(`${field}.quote`, `${label} source quote is required.`));
  } else if (countWords(source.quote) > LIMITS.sourceQuoteWords) {
    errors.push(problem(`${field}.quote`, `${label} source quote must be at most ${LIMITS.sourceQuoteWords} words copied from the contract (it is ${countWords(source.quote)}).`));
  }
  if (source.check !== undefined && !SOURCE_CHECKS.includes(source.check)) {
    errors.push(problem(`${field}.check`, `${label} source check must be one of: ${listOf(SOURCE_CHECKS)}.`));
  }
  const extra = Object.keys(source).filter((k) => k !== 'ref' && k !== 'quote' && k !== 'check');
  if (extra.length > 0) errors.push(problem(field, `${label} source has an unknown field "${extra[0]}".`));
}

/** The ids of a baseline's items and resource units whose source quote has not been checked. */
export function uncheckedSources(baseline) {
  return [...(baseline?.items ?? []), ...(baseline?.resourceUnits ?? [])]
    .filter((entry) => isObject(entry) && isObject(entry.source) && entry.source.check === 'notChecked')
    .map((entry) => entry.id);
}

export function validateBaseline(baseline, path = 'baseline') {
  if (!isObject(baseline)) return [problem(path, 'The contract version is missing.')];
  const errors = [];

  if (typeof baseline.id !== 'string' || !UUID.test(baseline.id)) {
    errors.push(problem(`${path}.id`, 'The contract version ID is missing or not in the expected format.'));
  }
  if (!Number.isInteger(baseline.version) || baseline.version < 1) {
    errors.push(problem(`${path}.version`, 'The contract version number must be a whole number of 1 or more.'));
  }
  checkChoice(errors, `${path}.status`, 'Contract version status', baseline.status, BASELINE_STATUSES);
  if (!isIsoDate(baseline.effectiveFrom)) {
    errors.push(problem(`${path}.effectiveFrom`, 'The contract version start date must be a real date written as YYYY-MM-DD.'));
  }
  checkText(errors, `${path}.source`, 'What created the contract version', baseline.source, LIMITS.baselineSource.min, LIMITS.baselineSource.max);

  if (baseline.status === 'approved') {
    checkPerson(errors, `${path}.approvedBy`, 'Contract version approver', baseline.approvedBy);
    if (!isIsoDate(baseline.approvedOn)) {
      errors.push(problem(`${path}.approvedOn`, 'An approved contract version needs an approval date written as YYYY-MM-DD.'));
    }
  } else if (baseline.status === 'draft') {
    if (baseline.approvedBy !== null) {
      errors.push(problem(`${path}.approvedBy`, 'A draft contract version cannot have an approver yet.'));
    }
    if (baseline.approvedOn !== null) {
      errors.push(problem(`${path}.approvedOn`, 'A draft contract version cannot have an approval date yet.'));
    }
  }

  const ids = [];

  if (!Array.isArray(baseline.items)) {
    errors.push(problem(`${path}.items`, 'Contract items must be a list.'));
  } else {
    baseline.items.forEach((item, i) => {
      const field = `${path}.items[${i}]`;
      if (!isObject(item)) {
        errors.push(problem(field, `Contract item ${i + 1} is missing.`));
        return;
      }
      const knownKind = Object.hasOwn(ITEM_PREFIX, item.kind);
      if (!knownKind) {
        errors.push(problem(`${field}.kind`, `Contract item kind must be one of: ${listOf(Object.keys(ITEM_PREFIX))}.`));
      }
      if (typeof item.id !== 'string' || (knownKind && !new RegExp(`^${ITEM_PREFIX[item.kind]}\\d+$`).test(item.id))) {
        const shape = knownKind ? `${ITEM_PREFIX[item.kind]} followed by a number, such as ${ITEM_PREFIX[item.kind]}1` : 'S#, X# or A#';
        errors.push(problem(`${field}.id`, `Contract item ID "${item.id}" must be ${shape}.`));
      }
      ids.push(item.id);
      const label = knownKind ? `${ITEM_LABEL[item.kind]} item ${item.id} text` : `Contract item ${i + 1} text`;
      checkText(errors, `${field}.text`, label, item.text, LIMITS.itemText.min, LIMITS.itemText.max);
      if (!Array.isArray(item.keywords) || item.keywords.length > LIMITS.keywordsPerItem) {
        errors.push(problem(`${field}.keywords`, `Keywords for item ${item.id} must be a list of 0 to 12 words or phrases.`));
      } else {
        checkTextList(errors, `${field}.keywords`, `Keyword for item ${item.id}`, item.keywords, LIMITS.keyword.min, LIMITS.keyword.max);
      }
      checkSource(errors, `${field}.source`, `Item ${item.id}`, item.source);
    });

    if (baseline.status === 'approved' && !baseline.items.some((it) => it?.kind === 'inScope')) {
      errors.push(problem(`${path}.items`, 'An approved contract version needs at least one included item.'));
    }

    for (const { kind, label } of ITEM_KINDS) {
      const texts = baseline.items.filter((it) => it?.kind === kind && typeof it.text === 'string').map((it) => it.text);
      for (const text of duplicates(texts)) {
        errors.push(problem(`${path}.items`, `${label} text "${text.trim()}" appears more than once (ignoring case).`));
      }
    }
  }

  if (!Array.isArray(baseline.resourceUnits)) {
    errors.push(problem(`${path}.resourceUnits`, 'Resource units must be a list (it may be empty).'));
  } else {
    baseline.resourceUnits.forEach((ru, i) => {
      const field = `${path}.resourceUnits[${i}]`;
      if (!isObject(ru)) {
        errors.push(problem(field, `Resource unit ${i + 1} is missing.`));
        return;
      }
      if (typeof ru.id !== 'string' || !/^RU\d+$/.test(ru.id)) {
        errors.push(problem(`${field}.id`, `Resource unit ID "${ru.id}" must be RU followed by a number, such as RU1.`));
      }
      ids.push(ru.id);
      checkText(errors, `${field}.name`, `Resource unit ${ru.id} name`, ru.name, LIMITS.name.min, LIMITS.name.max);
      checkText(errors, `${field}.unit`, `Resource unit ${ru.id} unit`, ru.unit, LIMITS.shortText.min, LIMITS.shortText.max);
      if (typeof ru.baselineVolume !== 'number' || !Number.isFinite(ru.baselineVolume) || ru.baselineVolume < 0) {
        errors.push(problem(`${field}.baselineVolume`, `Resource unit ${ru.id} volume must be a number of 0 or more.`));
      }
      checkChoice(errors, `${field}.per`, `Resource unit ${ru.id} "per"`, ru.per, PERIODS);
      const band = ru.varianceBandPct;
      if (typeof band !== 'number' || !Number.isFinite(band) || band < LIMITS.varianceBandPct.min || band > LIMITS.varianceBandPct.max) {
        errors.push(problem(`${field}.varianceBandPct`, `Resource unit ${ru.id} variance band must be a percentage from 0 to 50.`));
      }
      checkChoice(errors, `${field}.trueUp`, `Resource unit ${ru.id} true-up`, ru.trueUp, PERIODS);
      if (!Array.isArray(ru.keywords) || ru.keywords.length > LIMITS.keywordsPerItem) {
        errors.push(problem(`${field}.keywords`, `Keywords for resource unit ${ru.id} must be a list of 0 to 12 words or phrases.`));
      } else {
        checkTextList(errors, `${field}.keywords`, `Keyword for resource unit ${ru.id}`, ru.keywords, LIMITS.keyword.min, LIMITS.keyword.max);
      }
      checkSource(errors, `${field}.source`, `Resource unit ${ru.id}`, ru.source);
    });
  }

  for (const id of duplicates(ids.filter((id) => typeof id === 'string'))) {
    errors.push(problem(`${path}.items`, `Item ID ${id} is used more than once in this contract version.`));
  }

  const unchecked = uncheckedSources(baseline);
  if (baseline.status === 'approved' && unchecked.length > 0) {
    errors.push(problem(`${path}.items`, `An approved contract version cannot have a quote that has not been checked (${listOf(unchecked)}).`));
  }

  return errors;
}

/**
 * Rules across versions: version numbers are unique, each version starts
 * later than the one before it, the first starts on the contract start date,
 * and every version starts inside the contract term.
 */
export function validateBaselineVersions(baselines, settings, path = 'baselines') {
  if (!Array.isArray(baselines)) return [problem(path, 'Contract versions must be a list.')];
  const errors = [];
  const indexed = baselines
    .map((b, index) => ({ b, index }))
    .filter(({ b }) => isObject(b) && Number.isInteger(b.version) && isIsoDate(b.effectiveFrom))
    .sort((x, y) => x.b.version - y.b.version);

  for (const version of duplicates(indexed.map(({ b }) => b.version))) {
    errors.push(problem(path, `Contract version ${version} appears more than once.`));
  }

  indexed.forEach(({ b, index }, i) => {
    const field = `${path}[${index}].effectiveFrom`;
    if (i > 0) {
      const prev = indexed[i - 1].b;
      if (prev.version !== b.version && !(b.effectiveFrom > prev.effectiveFrom)) {
        errors.push(
          problem(
            field,
            `Version ${b.version} of the contract list must start later than version ${prev.version}, which starts on ${prev.effectiveFrom} (it starts on ${b.effectiveFrom}).`,
          ),
        );
      }
    }
    if (isObject(settings) && isIsoDate(settings.contractStart) && Number.isInteger(settings.termYears)) {
      if (i === 0 && b.effectiveFrom !== settings.contractStart) {
        errors.push(
          problem(field, `Version 1 of the contract list must start on the contract start date (${settings.contractStart}).`),
        );
      }
      if (!isInTerm(b.effectiveFrom, settings.contractStart, settings.termYears)) {
        errors.push(problem(field, `Version ${b.version} of the contract list must start inside the contract term.`));
      }
    }
  });

  return errors;
}

/** The approved baseline version in force on a date, or null when there is none. */
export function baselineFor(baselines, date) {
  if (!Array.isArray(baselines) || !isIsoDate(date)) return null;
  let best = null;
  for (const b of baselines) {
    if (b?.status !== 'approved' || !isIsoDate(b.effectiveFrom) || b.effectiveFrom > date) continue;
    if (!best || b.effectiveFrom > best.effectiveFrom) best = b;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Tag ↔ clause

/**
 * Checks that a clause fits a tag. Without a baseline only the shape is
 * checked (S#, RU#, A#/ALLOWANCE, X#/NONE, NONE). With a baseline the clause
 * must also exist in it, and CIP must use an A# item when the baseline lists
 * allowance uses, or ALLOWANCE when it lists none.
 * @returns {string|null} a plain-English problem, or null when it fits
 */
export function checkTagClause(tag, clause, baseline = null) {
  if (!TAG_NAMES.includes(tag)) return `Tag must be one of: ${listOf(TAG_NAMES)}.`;
  if (typeof clause !== 'string' || !CLAUSE_SHAPE[tag].test(clause)) {
    return `The tag "${tag}" needs a clause that is ${CLAUSE_HINT[tag]}, not "${clause}".`;
  }
  if (!baseline) return null;

  const items = Array.isArray(baseline.items) ? baseline.items : [];
  const units = Array.isArray(baseline.resourceUnits) ? baseline.resourceUnits : [];
  const has = (kind) => items.some((it) => it.kind === kind && it.id === clause);
  const v = baseline.version;

  switch (tag) {
    case 'In scope':
      return has('inScope') ? null : `Clause ${clause} is not an in-scope item in contract version ${v}.`;
    case 'Resource unit':
      return units.some((ru) => ru.id === clause) ? null : `Clause ${clause} is not a resource unit in contract version ${v}.`;
    case 'CIP': {
      const uses = items.filter((it) => it.kind === 'allowanceUse').map((it) => it.id);
      if (uses.length === 0) {
        return clause === CLAUSE_ALLOWANCE
          ? null
          : `Contract version ${v} lists no allowance uses, so the CIP tag needs the clause ${CLAUSE_ALLOWANCE}.`;
      }
      if (clause === CLAUSE_ALLOWANCE) {
        return `Contract version ${v} lists allowance uses, so the CIP tag needs one of: ${listOf(uses)}.`;
      }
      return uses.includes(clause) ? null : `Clause ${clause} is not an allowance use in contract version ${v}.`;
    }
    case 'Out of contract':
      return clause === CLAUSE_NONE || has('exclusion') ? null : `Clause ${clause} is not an exclusion in contract version ${v}.`;
    default:
      return null; // Unclear: NONE only, already checked
  }
}

// ---------------------------------------------------------------------------
// Activities

/** Clause ids written in a text, such as S2, X1, A1 or RU1, each once. */
export function clauseMentions(text) {
  return [...new Set(String(text ?? '').match(/(?<![\p{L}\p{N}-])(?:RU|S|X|A)\d+(?![\p{L}\p{N}])/gu) ?? [])];
}

/** The text of one clause of a baseline (item text and keywords, or a resource unit's name, unit and keywords), or ''. */
export function clauseText(baseline, id) {
  const item = baseline?.items?.find((i) => i?.id === id);
  if (item) return [item.text, ...(item.keywords ?? [])].join('. ');
  const ru = baseline?.resourceUnits?.find((r) => r?.id === id);
  if (ru) return [ru.name, ru.unit, ...(ru.keywords ?? [])].join('. ');
  return '';
}

/** The clauses a suggestion cites: its own clause and any clause its reason or summary mentions. */
export function citedClauses(s) {
  return [...new Set([s?.clause, ...clauseMentions(s?.reason), ...clauseMentions(s?.summary)].filter((c) => typeof c === 'string' && c !== ''))];
}

/** An activity's own words for checking a suggestion: title, description, volume, evidence notes, category and reason code. */
export function activityOwnText(activity) {
  if (!isObject(activity)) return '';
  return [
    activity.title,
    activity.description,
    activity.volume ? `${activity.volume.count} ${activity.volume.unit}` : '',
    ...(Array.isArray(activity.evidence) ? activity.evidence.map((e) => e?.note) : []),
    activity.serviceCategory,
    activity.reasonCode,
  ]
    .filter((t) => typeof t === 'string' && t !== '')
    .join('\n');
}

/**
 * Judgement words a text uses that the allowed text (the activity's own words
 * and the clauses cited) does not: "critical vulnerability" is a technical
 * term when the activity says it.
 */
export function judgementWordsNotIn(text, allowedText = '') {
  const allowed = new Set(findJudgementWords(allowedText));
  return findJudgementWords(text).filter((w) => !allowed.has(w));
}

function checkJudgementWordsAgainst(errors, field, label, text, allowedText) {
  const words = judgementWordsNotIn(text, allowedText);
  if (words.length > 0) {
    errors.push(problem(field, `${label} uses judgement words (${listOf(words)}). Describe the facts instead.`));
  }
}

/** allowedText: the activity's own words and the text of the clauses it cites. */
function validateSuggestion(s, path, allowedText = '') {
  if (!isObject(s)) return [problem(path, 'AI suggestion must be an object or empty.')];
  const errors = [];
  const tagProblem = checkTagClause(s.tag, s.clause);
  if (tagProblem) errors.push(problem(`${path}.clause`, `AI suggestion: ${tagProblem}`));

  for (const [key, label, limit] of [
    ['reason', 'AI suggestion reason', LIMITS.reasonWords],
    ['summary', 'AI suggestion summary', LIMITS.summaryWords],
  ]) {
    const text = s[key];
    if (typeof text !== 'string' || text.trim() === '') {
      errors.push(problem(`${path}.${key}`, `${label} is required.`));
      continue;
    }
    const words = countWords(text);
    if (words > limit) errors.push(problem(`${path}.${key}`, `${label} must be at most ${limit} words (it is ${words}).`));
    checkJudgementWordsAgainst(errors, `${path}.${key}`, label, text, allowedText);
  }

  if (typeof s.quote !== 'string' || s.quote.trim() === '') {
    errors.push(problem(`${path}.quote`, 'AI suggestion quote is required.'));
  } else if (countWords(s.quote) > LIMITS.quoteWords) {
    errors.push(problem(`${path}.quote`, `AI suggestion quote must be at most ${LIMITS.quoteWords} words (it is ${countWords(s.quote)}).`));
  } else if (countWords(s.quote) < LIMITS.quoteMinWords) {
    errors.push(problem(`${path}.quote`, `AI suggestion quote must be at least ${LIMITS.quoteMinWords} words copied from the activity (it is ${countWords(s.quote)}).`));
  }
  if (!isUtcDateTime(s.checkedAt)) {
    errors.push(problem(`${path}.checkedAt`, 'AI suggestion "checked at" must be a UTC date and time, such as 2026-08-12T09:00:00Z.'));
  }

  if (!Array.isArray(s.missingEvidence)) {
    errors.push(problem(`${path}.missingEvidence`, 'AI suggestion missing evidence must be a list (it may be empty).'));
  } else {
    checkTextList(errors, `${path}.missingEvidence`, 'AI suggestion missing evidence', s.missingEvidence, 1, LIMITS.note.max);
    s.missingEvidence.forEach((text, i) =>
      checkJudgementWordsAgainst(errors, `${path}.missingEvidence[${i}]`, 'AI suggestion missing evidence', text, allowedText),
    );
  }
  return errors;
}

function validateDecision(d, path, settings) {
  if (!isObject(d)) return [problem(path, 'Reviewer decision must be an object or empty.')];
  const errors = [];
  const tagProblem = checkTagClause(d.tag, d.clause);
  if (tagProblem) errors.push(problem(`${path}.clause`, `Reviewer decision: ${tagProblem}`));
  checkPerson(errors, `${path}.by`, 'Decision reviewer', d.by);
  if (isObject(d.by) && isObject(settings) && !isReviewer(d.by.name, settings)) {
    errors.push(problem(`${path}.by`, 'Decision must be made by one of the reviewers named in Settings.'));
  }
  if (!isIsoDate(d.on)) errors.push(problem(`${path}.on`, 'Decision date must be a real date written as YYYY-MM-DD.'));
  if (d.note !== undefined && d.note !== null) {
    checkText(errors, `${path}.note`, 'Decision note', d.note, LIMITS.decisionNote.min, LIMITS.decisionNote.max);
  }
  return errors;
}

/** A choice that may stay empty in any status; anything filled in must be one of the options. */
function checkOptionalChoice(errors, field, label, value, options) {
  if (isBlank(value)) return;
  checkChoice(errors, field, label, value, options);
}

/** True when a request date is not given: empty, or "unknown" from an older file. Both mean the same. */
export function isDateNotGiven(date) {
  return isBlank(date) || date === 'unknown';
}

/** An optional value as screens, reports and CSV show it: "Not given" when it is empty. */
export function orNotGiven(value) {
  return isBlank(value) ? NOT_GIVEN : value;
}

/** A request date as screens, reports and CSV show it: the date, or "Not given" (also for "unknown"). */
export function requestDateShown(date) {
  return isDateNotGiven(date) ? NOT_GIVEN : date;
}

/**
 * Checks one activity on its own. Drafts may leave the fields that are only
 * needed for submission empty; anything filled in must still be valid.
 * Use submissionErrors() for the submission requirements.
 */
/**
 * citedText: the text of the clauses the AI suggestion cites, from the
 * baseline in force (validateWorkspace passes it). Judgement words in the
 * suggestion are allowed when the activity's own words or that text use them.
 */
export function validateActivity(activity, settings, path = 'activity', { citedText = '' } = {}) {
  if (!isObject(activity)) return [problem(path, 'Activity is missing.')];
  const a = activity;
  const errors = [];
  const isDraft = a.status === 'draft';

  if (typeof a.id !== 'string' || !UUID.test(a.id)) {
    errors.push(problem(`${path}.id`, 'Activity ID is missing or not in the expected format.'));
  }
  if (!Number.isInteger(a.number) || a.number < 1) {
    errors.push(problem(`${path}.number`, 'Activity number must be a whole number of 1 or more.'));
  }
  checkText(errors, `${path}.title`, 'Title', a.title, LIMITS.title.min, LIMITS.title.max);
  // The 20-character minimum applies on submission (see submissionErrors); a draft may be shorter or empty.
  checkText(errors, `${path}.description`, 'Description', a.description, 0, LIMITS.description.max);
  if (!isUtcDateTime(a.updatedAt)) {
    errors.push(problem(`${path}.updatedAt`, 'Last updated time must be a UTC date and time such as 2026-03-20T10:00:00Z.'));
  }
  checkChoice(errors, `${path}.type`, 'Type', a.type, TYPES);
  checkChoice(errors, `${path}.status`, 'Status', a.status, STATUS_VALUES);
  checkOptionalChoice(errors, `${path}.serviceCategory`, 'Service category', a.serviceCategory, SERVICE_CATEGORIES);

  // Trigger: who asked, when and how
  if (!isObject(a.trigger)) {
    errors.push(problem(`${path}.trigger`, 'Trigger is missing (requester, date and channel).'));
  } else {
    const t = a.trigger;
    if (!(isDraft && isBlank(t.requester))) {
      checkText(errors, `${path}.trigger.requester`, 'Requester', t.requester, LIMITS.name.min, LIMITS.name.max);
    }
    // The date may stay empty in any status; empty means the same as "unknown".
    if (!isDateNotGiven(t.date) && !isIsoDate(t.date)) {
      errors.push(problem(`${path}.trigger.date`, 'Date of the request must be a real date written as YYYY-MM-DD, or left empty.'));
    }
    checkOptionalChoice(errors, `${path}.trigger.channel`, 'Trigger channel', t.channel, CHANNELS);
  }

  checkOptionalChoice(errors, `${path}.inCatalogue`, 'In service catalogue', a.inCatalogue, IN_CATALOGUE_VALUES);
  checkOptionalChoice(errors, `${path}.reasonCode`, 'Reason code', a.reasonCode, REASON_CODES);

  if (a.volume !== null && a.volume !== undefined) {
    if (!isObject(a.volume)) {
      errors.push(problem(`${path}.volume`, 'Volume must have a count and a unit, or be left empty.'));
    } else {
      if (typeof a.volume.count !== 'number' || !Number.isFinite(a.volume.count) || a.volume.count <= 0) {
        errors.push(problem(`${path}.volume.count`, 'Volume count must be a number greater than 0.'));
      }
      checkText(errors, `${path}.volume.unit`, 'Volume unit', a.volume.unit, LIMITS.shortText.min, LIMITS.shortText.max);
    }
  }

  // References: change type, RFCs, change window, tickets, sprint
  if (!isObject(a.references)) {
    errors.push(problem(`${path}.references`, 'References are missing (change type, RFCs, window, tickets, sprint).'));
  } else {
    const r = a.references;
    if (r.changeType !== null) checkChoice(errors, `${path}.references.changeType`, 'Change type', r.changeType, CHANGE_TYPES);
    checkTextList(errors, `${path}.references.rfcs`, 'RFC', r.rfcs, LIMITS.shortText.min, LIMITS.shortText.max);
    checkTextList(errors, `${path}.references.tickets`, 'Ticket', r.tickets, LIMITS.shortText.min, LIMITS.shortText.max);
    checkText(errors, `${path}.references.sprint`, 'Sprint', r.sprint, 0, LIMITS.shortText.max);
    if (r.window !== null) {
      const okPoint = (v) => isIsoDate(v) || isIsoDateTime(v);
      if (!isObject(r.window) || !okPoint(r.window.start) || !okPoint(r.window.end)) {
        errors.push(problem(`${path}.references.window`, 'Change window needs a start and an end (date, or date and time), or must be left empty.'));
      } else if (r.window.end < r.window.start) {
        errors.push(problem(`${path}.references.window`, 'Change window end must not be before its start.'));
      }
    }
  }

  // Sprint impact: Development only
  if (!Array.isArray(a.sprintImpact)) {
    errors.push(problem(`${path}.sprintImpact`, 'Sprint impact must be a list (it may be empty).'));
  } else {
    if (a.sprintImpact.length > 0 && a.type !== 'Development') {
      errors.push(problem(`${path}.sprintImpact`, 'Sprint impact is only for Development activities.'));
    }
    a.sprintImpact.forEach((s, i) => {
      const field = `${path}.sprintImpact[${i}]`;
      if (!isObject(s)) {
        errors.push(problem(field, `Sprint impact entry ${i + 1} is missing.`));
        return;
      }
      checkText(errors, `${field}.story`, `Sprint impact story ${i + 1}`, s.story, LIMITS.title.min, LIMITS.title.max);
      if (typeof s.points !== 'number' || !Number.isFinite(s.points) || s.points <= 0) {
        errors.push(problem(`${field}.points`, `Sprint impact story ${i + 1} points must be a number greater than 0.`));
      }
    });
  }

  // Evidence: a file name or link, never the file content
  if (!Array.isArray(a.evidence)) {
    errors.push(problem(`${path}.evidence`, 'Evidence must be a list (it may be empty while in draft).'));
  } else {
    a.evidence.forEach((e, i) => {
      const field = `${path}.evidence[${i}]`;
      if (!isObject(e)) {
        errors.push(problem(field, `Evidence item ${i + 1} is missing.`));
        return;
      }
      checkChoice(errors, `${field}.type`, `Evidence item ${i + 1} type`, e.type, EVIDENCE_VALUES);
      checkText(errors, `${field}.reference`, `Evidence item ${i + 1} reference`, e.reference, LIMITS.reference.min, LIMITS.reference.max);
      if (typeof e.reference === 'string' && /[\r\n]/.test(e.reference)) {
        errors.push(problem(`${field}.reference`, `Evidence item ${i + 1} reference must be one line: a file name or a link, not the file content.`));
      }
      checkText(errors, `${field}.note`, `Evidence item ${i + 1} note`, e.note, LIMITS.note.min, LIMITS.note.max);
    });
  }

  if (!isObject(a.createdBy)) {
    errors.push(problem(`${path}.createdBy`, 'Created by is required (name and team).'));
  } else {
    checkText(errors, `${path}.createdBy.name`, 'Created by name', a.createdBy.name, LIMITS.name.min, LIMITS.name.max);
    if (Array.isArray(settings?.teams) && !settings.teams.includes(a.createdBy.team)) {
      errors.push(problem(`${path}.createdBy.team`, `Created by team "${a.createdBy.team}" is not one of the teams in Settings.`));
    }
  }

  if (a.suggestion !== null && a.suggestion !== undefined) {
    errors.push(...validateSuggestion(a.suggestion, `${path}.suggestion`, `${activityOwnText(a)}\n${citedText}`));
  }
  const decision = a.decision ?? null;
  if (decision !== null) errors.push(...validateDecision(decision, `${path}.decision`, settings));

  // Status ↔ decision
  const field = `${path}.decision`;
  switch (a.status) {
    case 'draft':
    case 'submitted':
      if (decision !== null) errors.push(problem(field, `A ${a.status} activity cannot have a reviewer decision yet.`));
      break;
    case 'approved':
      if (decision === null) errors.push(problem(field, 'An approved activity needs the reviewer decision.'));
      else if (decision.tag === 'In scope') errors.push(problem(field, 'An activity decided as In scope is not extra: its status must be "notExtra", not "approved".'));
      else if (decision.tag === 'Unclear') errors.push(problem(field, 'An approved activity cannot be tagged Unclear. Send it back with a question instead.'));
      break;
    case 'notExtra':
      if (decision === null || decision.tag !== 'In scope') {
        errors.push(problem(field, 'Status "notExtra" needs a reviewer decision with the tag In scope.'));
      }
      break;
    case 'sentBack':
      if (decision === null || isBlank(decision.note)) {
        errors.push(problem(field, 'A sent-back activity needs the reviewer\'s question in the decision note.'));
      }
      break;
    default:
      break;
  }

  return errors;
}

/**
 * What still blocks submission. Only six things are needed (CLAUDE.md section
 * 4): title, type, what was done (20–1000 characters), who asked, proof of the
 * request (an evidence item of type Request) and one live effort line.
 * Nothing else may block a submission. Each message starts with the name the
 * form uses, so the screen can say what is still needed.
 */
export const SUBMIT_NEEDS = Object.freeze([
  { key: 'title', label: 'Title' },
  { key: 'type', label: 'Type of work' },
  { key: 'description', label: 'What was done' },
  { key: 'trigger.requester', label: 'Who asked' },
  { key: 'evidence', label: 'Proof of the request' },
  { key: 'effortLines', label: 'Hours' },
]);

export function submissionErrors(activity, effortLines, path = 'activity') {
  if (!isObject(activity)) return [problem(path, 'Activity is missing.')];
  const errors = [];
  const need = (key, message) => errors.push(problem(`${path}.${key}`, message));

  const titleLength = typeof activity.title === 'string' ? activity.title.trim().length : 0;
  if (titleLength < LIMITS.title.min || titleLength > LIMITS.title.max) {
    need('title', `Title is needed before submitting: ${LIMITS.title.min} to ${LIMITS.title.max} characters (it is ${titleLength}).`);
  }
  if (!TYPES.includes(activity.type)) need('type', `Type of work is needed before submitting: ${TYPES.join(', ')}.`);
  const descriptionLength = typeof activity.description === 'string' ? activity.description.trim().length : 0;
  const { min, max } = LIMITS.description;
  if (descriptionLength < min || descriptionLength > max) {
    need('description', `What was done is needed before submitting: ${min} to ${max} characters (it is ${descriptionLength}).`);
  }
  if (isBlank(activity.trigger?.requester)) need('trigger.requester', 'Who asked is needed before submitting: their name and role.');
  const evidence = Array.isArray(activity.evidence) ? activity.evidence : [];
  if (!evidence.some((e) => e?.type === REQUEST_EVIDENCE)) {
    need('evidence', 'Proof of the request is needed before submitting: a link or file name of type "Request (who asked)".');
  }
  const lines = Array.isArray(effortLines) ? effortLines : [];
  if (!lines.some((l) => isLive(l) && l.activityId === activity.id)) {
    need('effortLines', 'Hours are needed before submitting: add at least one effort line.');
  }
  return errors;
}

/**
 * The date used to find the baseline in force for an activity: the trigger
 * date, or the earliest live effort-line date when the trigger date is unknown.
 */
export function activityCheckDate(activity, effortLines) {
  if (isIsoDate(activity?.trigger?.date)) return activity.trigger.date;
  const dates = (Array.isArray(effortLines) ? effortLines : [])
    .filter((l) => isLive(l) && l.activityId === activity?.id && isIsoDate(l.date))
    .map((l) => l.date)
    .sort();
  return dates[0] ?? null;
}

// ---------------------------------------------------------------------------
// Effort lines

/** A lead may add or edit lines only for their own team; a reviewer may edit any line. */
export function canEditEffortLine(actor, line, settings) {
  if (!isObject(actor) || !isObject(line)) return false;
  if (isReviewer(actor.name, settings)) return true;
  return typeof actor.team === 'string' && actor.team === line.team;
}

export function validateEffortLine(line, activity, settings, path = 'effortLine') {
  if (!isObject(line)) return [problem(path, 'Effort line is missing.')];
  const errors = [];

  if (typeof line.id !== 'string' || !UUID.test(line.id)) {
    errors.push(problem(`${path}.id`, 'Effort line ID is missing or not in the expected format.'));
  }
  if (!isObject(activity) || line.activityId !== activity.id) {
    errors.push(problem(`${path}.activityId`, 'Effort line must belong to an existing activity.'));
  }

  if (Array.isArray(settings?.teams) && !settings.teams.includes(line.team)) {
    errors.push(problem(`${path}.team`, `Effort line team "${line.team}" is not one of the teams in Settings.`));
  }

  // A removed line keeps the phase it had, even if the activity's type changed later.
  const phases = isObject(activity) ? PHASES[activity.type] : undefined;
  if (phases && line.removed !== true && !phases.includes(line.phase)) {
    errors.push(
      problem(`${path}.phase`, `Phase "${line.phase}" does not belong to the ${activity.type} type. Choose one of: ${listOf(phases)}.`),
    );
  }

  if (!isIsoDate(line.date)) {
    errors.push(problem(`${path}.date`, 'Effort line date must be a real date written as YYYY-MM-DD.'));
  } else if (isObject(settings) && isIsoDate(settings.contractStart) && Number.isInteger(settings.termYears)) {
    if (settings.termYears >= 1 && settings.termYears <= 5 && !isInTerm(line.date, settings.contractStart, settings.termYears)) {
      const term = termRange(settings.contractStart, settings.termYears);
      errors.push(problem(`${path}.date`, `Effort line date must fall inside the contract term (${term.start} to ${term.end}).`));
    }
  }

  const { people, hoursEach } = line;
  if (!Number.isInteger(people) || people < LIMITS.people.min || people > LIMITS.people.max) {
    errors.push(problem(`${path}.people`, 'People must be a whole number from 1 to 200.'));
  }
  const h = LIMITS.hoursEach;
  if (
    typeof hoursEach !== 'number' ||
    !Number.isFinite(hoursEach) ||
    hoursEach < h.min ||
    hoursEach > h.max ||
    !Number.isInteger(hoursEach / h.step)
  ) {
    errors.push(problem(`${path}.hoursEach`, 'Hours each must be from 0.25 to 24, in steps of a quarter hour (0.25).'));
  }

  checkText(errors, `${path}.note`, 'Effort line note', line.note, LIMITS.note.min, LIMITS.note.max);

  if (!isUtcDateTime(line.updatedAt)) {
    errors.push(problem(`${path}.updatedAt`, 'Effort line last updated time must be a UTC date and time such as 2026-03-20T10:00:00Z.'));
  }
  if (typeof line.removed !== 'boolean') {
    errors.push(problem(`${path}.removed`, 'Effort line "removed" must be true or false.'));
  }

  if (!isObject(line.enteredBy)) {
    errors.push(problem(`${path}.enteredBy`, 'Entered by is required (name and team).'));
  } else {
    checkText(errors, `${path}.enteredBy.name`, 'Entered by name', line.enteredBy.name, LIMITS.name.min, LIMITS.name.max);
    if (isObject(settings) && !canEditEffortLine(line.enteredBy, line, settings)) {
      errors.push(
        problem(`${path}.enteredBy`, `A lead may only add effort lines for their own team. This line is for "${line.team}".`),
      );
    }
  }

  return errors;
}

// ---------------------------------------------------------------------------
// History (append-only)

export function validateHistoryEntry(entry, path = 'history') {
  if (!isObject(entry)) return [problem(path, 'History entry is missing.')];
  const errors = [];
  if (typeof entry.id !== 'string' || !UUID.test(entry.id)) {
    errors.push(problem(`${path}.id`, 'History entry ID is missing or not in the expected format.'));
  }
  if (!isIsoDateTime(entry.at)) {
    errors.push(problem(`${path}.at`, 'History time must be a date and time such as 2026-03-19T14:05:00Z.'));
  }
  checkPerson(errors, `${path}.by`, 'History "by"', entry.by);
  if (typeof entry.activityId !== 'string' || !UUID.test(entry.activityId)) {
    errors.push(problem(`${path}.activityId`, 'History activity ID is missing or not in the expected format.'));
  }
  if (entry.effortLineId !== undefined && (typeof entry.effortLineId !== 'string' || !UUID.test(entry.effortLineId))) {
    errors.push(problem(`${path}.effortLineId`, 'History effort line ID is not in the expected format.'));
  }
  checkText(errors, `${path}.field`, 'History field', entry.field, LIMITS.shortText.min, LIMITS.shortText.max);
  if (!Object.hasOwn(entry, 'from') || !Object.hasOwn(entry, 'to')) {
    errors.push(problem(path, 'History entry needs both "from" and "to" values.'));
  }
  if (entry.note !== undefined) {
    checkText(errors, `${path}.note`, 'History note', entry.note, LIMITS.decisionNote.min, LIMITS.decisionNote.max);
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Whole workspace

export function validateWorkspace(workspace) {
  if (!isObject(workspace)) return [problem('workspace', 'Workspace is missing.')];
  const ws = workspace;
  if (ws.schemaVersion !== SCHEMA_VERSION) {
    return [problem('schemaVersion', `Unknown schema version "${ws.schemaVersion}". This page reads version ${SCHEMA_VERSION}.`)];
  }

  const errors = [];
  const settings = ws.settings;
  errors.push(...validateSettings(settings));
  const settingsOk = errors.length === 0;

  for (const key of ['baselines', 'activities', 'effortLines', 'history']) {
    if (!Array.isArray(ws[key])) errors.push(problem(key, `The workspace "${key}" list is missing.`));
  }
  if (errors.some((e) => ['baselines', 'activities', 'effortLines', 'history'].includes(e.field))) return errors;

  ws.baselines.forEach((b, i) => errors.push(...validateBaseline(b, `baselines[${i}]`)));
  errors.push(...validateBaselineVersions(ws.baselines, settingsOk ? settings : null));
  for (const id of duplicates(ws.baselines.map((b) => b?.id))) {
    errors.push(problem('baselines', `Contract version ID ${id} is used more than once.`));
  }

  const activitiesById = new Map();
  ws.activities.forEach((a, i) => {
    const inForce = isObject(a) && isObject(a.suggestion) ? baselineFor(ws.baselines, activityCheckDate(a, ws.effortLines)) : null;
    const citedText = inForce ? citedClauses(a.suggestion).map((id) => clauseText(inForce, id)).join('\n') : '';
    errors.push(...validateActivity(a, settings, `activities[${i}]`, { citedText }));
    if (isObject(a)) activitiesById.set(a.id, a);
  });
  for (const id of duplicates(ws.activities.map((a) => a?.id))) {
    errors.push(problem('activities', `Activity ID ${id} is used more than once.`));
  }
  for (const number of duplicates(ws.activities.map((a) => a?.number))) {
    errors.push(problem('activities', `Activity number ${displayNumber(number)} is used more than once.`));
  }

  ws.effortLines.forEach((line, i) => {
    errors.push(...validateEffortLine(line, activitiesById.get(line?.activityId), settings, `effortLines[${i}]`));
  });
  for (const id of duplicates(ws.effortLines.map((l) => l?.id))) {
    errors.push(problem('effortLines', `Effort line ID ${id} is used more than once.`));
  }

  // Rules that need more than one record
  ws.activities.forEach((a, i) => {
    if (!isObject(a)) return;
    const path = `activities[${i}]`;
    if (a.status !== 'draft' && STATUS_VALUES.includes(a.status)) {
      errors.push(...submissionErrors(a, ws.effortLines, path));
    }

    const checkDate = activityCheckDate(a, ws.effortLines);
    const baseline = checkDate ? baselineFor(ws.baselines, checkDate) : null;
    for (const key of ['suggestion', 'decision']) {
      const record = a[key];
      if (!isObject(record) || checkTagClause(record.tag, record.clause)) continue; // shape problems reported already
      const label = key === 'decision' ? 'Reviewer decision' : 'AI suggestion';
      if (!baseline) {
        // A question (Unclear, NONE) names no contract item, so it needs no
        // baseline: work can be sent back before any baseline is approved.
        if (record.tag === 'Unclear') continue;
        errors.push(problem(`${path}.${key}`, `${label}: there is no approved contract list in force on ${checkDate ?? 'the activity date'}.`));
        continue;
      }
      const clauseProblem = checkTagClause(record.tag, record.clause, baseline);
      if (clauseProblem) errors.push(problem(`${path}.${key}.clause`, `${label}: ${clauseProblem}`));
      if (record.tag === 'CIP' && isObject(settings?.allowance) && allowanceOf(settings).hours === 0) {
        errors.push(problem(`${path}.${key}.tag`, `${label}: the CIP tag is not used because the allowance is 0 hours per ${ALLOWANCE_PERIODS.find((p) => p.value === allowanceOf(settings).per)?.noun ?? 'year'}.`));
      }
    }
  });

  ws.history.forEach((entry, i) => {
    const path = `history[${i}]`;
    errors.push(...validateHistoryEntry(entry, path));
    if (isObject(entry) && typeof entry.activityId === 'string' && !activitiesById.has(entry.activityId)) {
      errors.push(problem(`${path}.activityId`, 'History entry refers to an activity that does not exist.'));
    }
  });
  for (const id of duplicates(ws.history.map((h) => h?.id))) {
    errors.push(problem('history', `History entry ID ${id} is used more than once.`));
  }

  return errors;
}
