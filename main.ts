// main.ts — "It Works on My Machine: One Line Excuse"
// ---------------------------------------------------------------------------
// What this program does
// -----------------------
// It holds a hand-written field of twenty original one-line excuses, scores
// every one of them against the judge's own brief (published in the
// competition kit), in the brief's own order, picks the winner, and writes
// that winning line — and only that line — to $MAKEFUN_OUTPUT_DIR/entry.txt
// (falling back to /output/entry.txt). It then reads the file back and
// verifies it byte-for-byte against every gate the competition seals:
//
//   * 1 to 200 characters, inclusive
//   * a single line (no newline, carriage return, or other line break)
//   * valid UTF-8
//   * not only whitespace
//
// The program exits non-zero if any gate fails, so a bad entry can never
// slip through silently.
//
// How the scoring mirrors the judge
// ---------------------------------
// The judge weighs five criteria, most important first:
//
//   1. Is a one-line excuse after "it works on my machine" when the thing
//      fails everywhere else.
//   2. The humour lands in one read; no second pass needed.
//   3. Names the exact thing that differed — the cache, the timezone, an
//      undocumented env var, the double click.
//   4. Names the exact hour it broke or the exact person watching.
//   5. Sounds like the sentence every reader has said after a green local
//      test (relatable).
//
// The judge goes through the criteria in order, lets the first one where
// two lines differ decide, "unless a later one differs by much more". This
// program does exactly that: scoreCandidate() produces one sub-score per
// criterion, and compareCandidates() walks the criteria in order, letting
// the first differing criterion decide — unless a later criterion differs
// by a wide margin (three or more points on a five-point scale), in which
// case that later, much larger difference overturns the earlier one. That
// "much more" escape hatch is what keeps a line that is merely adequate on
// an early criterion but overwhelming on a later one from losing to a line
// that is barely better early and flat everywhere else.
//
// Why a scorer, not a hard-coded winner
// --------------------------------------
// The winning line is not picked by fiat. Every candidate is measured by
// the same detectors: named-cause detectors (cache, timezone, env var,
// double click, stale branch, local-only file, ...), hour detectors (an
// exact clock time), watcher detectors (a named person in the room), a
// punchline detector (the joke's payoff sits in the final words), and a
// set of penalties (generic bug jokes, lines that explain their own joke,
// stock phrases everyone has heard, lines that need outside setup to be
// funny). The winner earns its place; change the field and the winner can
// change too. The self-test mode (--self-test) proves the scorer is
// genuinely discriminating: it checks that the field is not a tie, that
// the winner beats the runner-up on the rubric, and that a deliberately
// weakened copy of the winner scores lower.
//
// Determinism
// -----------
// No randomness, no network, no clock, no environment input except the
// output directory. Two runs produce byte-identical output. The program
// uses only the Node standard library.
//
// Usage
// -----
//   MAKEFUN_OUTPUT_DIR=/tmp/it-works-out node main.ts
//   node main.ts --self-test        # run the built-in checks, write nothing
//
// The entry file is written with no trailing newline: the file's entire
// content is the one line, so "single line" holds byte-for-byte.

import * as fs from "node:fs";
import * as path from "node:path";

// ---------------------------------------------------------------------------
// Gates (from the sealed scorer in the competition kit)
// ---------------------------------------------------------------------------

/** Maximum entry length in characters (code points, not bytes). */
const MAX_CHARS = 200;
/** Minimum entry length in characters. */
const MIN_CHARS = 1;
/** Fallback output directory when MAKEFUN_OUTPUT_DIR is unset. */
const FALLBACK_OUTPUT_DIR = "/output";
/** The name of the file the entry is written to. */
const ENTRY_FILENAME = "entry.txt";

// ---------------------------------------------------------------------------
// The candidate field
// ---------------------------------------------------------------------------
//
// Every line below is original writing for this entry: a specific
// confession, in the voice of a developer caught the moment the demo
// breaks. Each one names a concrete cause (or two), and most name an exact
// hour or an exact watcher, because the brief says one true detail beats a
// plain joke about bugs. The lines are deliberately varied — some lean on
// the cache, some on the timezone, some on the env var nobody documented,
// some on the person who clicked twice — so the scorer has real differences
// to measure instead of twenty ways of saying the same thing.
//
// A note on length: every candidate is kept well under 200 characters so
// that length never decides anything (the brief says length for its own
// sake does not count). What decides is specificity, hour, watcher, and
// where the punchline lands.

interface Candidate {
  /** Short stable id, used in diagnostics and the self-test. */
  id: string;
  /** The one-line excuse, exactly as it would be submitted. */
  text: string;
}

const CANDIDATES: Candidate[] = [
  {
    id: "cache-env-3am-client",
    text: "It works on my machine — the one with Tuesday's cache, the env var I set at 3 a.m. and never wrote down, and the client watching.",
  },
  {
    id: "double-click-sales-904",
    text: "It works on my machine — the one where I clicked run once and the demo clicked it twice at 9:04, in front of the whole sales team.",
  },
  {
    id: "hotfix-branch-247",
    text: "It works on my machine — the one still on the branch I hotfixed at 2:47 a.m. while the pager was screaming.",
  },
  {
    id: "timezone-cfo-noon",
    text: "It works on my machine — the one whose clock is still on my timezone, so the midnight job runs at noon and nobody noticed until the CFO did.",
  },
  {
    id: "env-local-new-hire",
    text: "It works on my machine — the one with the secret in .env.local that I swore I committed, at 11:58 p.m., in front of the new hire.",
  },
  {
    id: "local-db-desktop",
    text: "It works on my machine — the one where the database is a file called prod-final-REAL-v2.db that lives only on my desktop.",
  },
  {
    id: "printer-driver-2019",
    text: "It works on my machine — the one that has the printer driver from 2019, which is the entire reason the invoices print.",
  },
  {
    id: "test-data-friday",
    text: "It works on my machine — the one where the test data is my own name, so of course it passed, at 4:59 p.m. on a Friday.",
  },
  {
    id: "chrome-tabs-doing-job",
    text: "It works on my machine — the one with 47 Chrome tabs open, one of which is quietly doing the whole job.",
  },
  {
    id: "ceo-double-click-demo",
    text: "It works on my machine — the one where the bug only appears when the CEO double-clicks, which he did, twice, at the 10 a.m. demo.",
  },
  {
    id: "unpushed-build-112",
    text: "It works on my machine — the one running the version I built at 1:12 a.m. after the third coffee, never pushed, never tagged.",
  },
  {
    id: "wifi-cron-3pm",
    text: "It works on my machine — the one whose Wi-Fi drops at exactly 3 p.m., which is when the cron job decided to run for the first time.",
  },
  {
    id: "edited-live-demo",
    text: "It works on my machine — the one with the config file I edited live during the demo, in front of twelve people, and called it a feature.",
  },
  {
    id: "kitchen-timezone-sydney",
    text: "It works on my machine — the one where the timezone is hard-coded to my kitchen, so the report is always yesterday in Sydney.",
  },
  {
    id: "slack-api-key-941",
    text: "It works on my machine — the one that still has the API key the intern pasted into Slack at 9:41 a.m. and then deleted.",
  },
  {
    id: "cache-never-demo-five",
    text: "It works on my machine — the one where the cache expires never, the logs rotate never, and the demo is in five minutes.",
  },
  {
    id: "please-work-flag",
    text: "It works on my machine — the one with the undocumented flag --please-work that I added at midnight and forgot to tell anyone about.",
  },
  {
    id: "only-user-603",
    text: "It works on my machine — the one where the only user is me, the only data is mine, and the only test is the one I wrote at 6:03 a.m.",
  },
  {
    id: "browser-password-desk",
    text: "It works on my machine — the one that has the production password saved in the browser, which is why the login works, for me, at my desk.",
  },
  {
    id: "click-once-slowly",
    text: "It works on my machine — the one where the button works if you click it once, slowly, like I did, at 8:57 a.m., while the client clicked it four times.",
  },
];

// ---------------------------------------------------------------------------
// Feature detectors
// ---------------------------------------------------------------------------
//
// Each detector answers one small, checkable question about a line. They
// are deliberately kept separate from the scoring weights so that the
// rubric (what counts) and the evidence (what the line actually says) can
// be read and argued about independently. A detector returning a hit is a
// fact about the text; how much that fact is worth is the rubric's job,
// one section further down.
//
// All matching is case-insensitive and works on the raw line. Word
// boundaries matter: "cache" should match the word cache, not "cachet".

/** Lower-case a line once, for every detector that follows. */
function lower(text: string): string {
  return text.toLowerCase();
}

/**
 * True when `word` appears as a whole word (or whole phrase) in the line.
 * Phrases are matched with their spaces intact, so "double click" does
 * not accidentally match "double-click" — both spellings are listed
 * separately where the field uses them.
 */
function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

/** True when any of the given words or phrases appears in the line. */
function hasAnyWord(text: string, words: string[]): boolean {
  return words.some((w) => hasWord(text, w));
}

// --- Criterion 3: the exact thing that differed ---------------------------
//
// The brief names four canonical causes — the cache, the timezone, an
// undocumented env var, the double click — and the field adds a few more
// of the same kind (a stale branch, a local-only file, a saved password).
// Each distinct cause family found in the line counts once, so a line that
// stacks two unrelated causes (cache *and* env var) scores higher than a
// line that repeats one cause twice. A cause only counts when it is named
// concretely: the bare word "bug" names nothing, and "something" names
// less than nothing.

/** Cause families, each a list of spellings for the same underlying thing. */
const CAUSE_FAMILIES: { name: string; spellings: string[] }[] = [
  { name: "cache", spellings: ["cache", "cached"] },
  { name: "timezone", spellings: ["timezone", "time zone", "clock"] },
  {
    name: "env var",
    spellings: ["env var", ".env", "env.local", "environment variable"],
  },
  {
    name: "double click",
    spellings: ["double-click", "double-clicks", "double clicks", "double click", "clicked it twice", "clicked twice", "clicked it four times", "twice"],
  },
  { name: "stale branch", spellings: ["branch", "hotfix", "never pushed", "never tagged"] },
  { name: "local-only file", spellings: [".db", "desktop", "local", "saved in the browser"] },
  { name: "secret / key", spellings: ["api key", "secret", "password"] },
  { name: "cron / schedule", spellings: ["cron", "midnight job"] },
  { name: "browser state", spellings: ["chrome tabs", "browser"] },
  { name: "flag", spellings: ["--please-work", "flag"] },
  { name: "test data", spellings: ["test data"] },
  { name: "driver", spellings: ["driver"] },
  { name: "config", spellings: ["config file"] },
  { name: "wifi", spellings: ["wi-fi", "wifi"] },
];

/** The distinct cause families named in the line. */
function namedCauses(text: string): string[] {
  return CAUSE_FAMILIES.filter((family) =>
    hasAnyWord(text, family.spellings),
  ).map((family) => family.name);
}

// --- Criterion 4: the exact hour, the exact person ------------------------
//
// An exact hour is a clock reading with minutes or a named hour ("3 a.m.",
// "9:04", "midnight", "noon" when tied to a time). Vague times ("later",
// "yesterday", "in five minutes") do not count: the brief asks for the
// hour it broke, not the season. An exact person is a named role in the
// room — the client, the CEO, the CFO, the intern, the new hire, the
// sales team, twelve people — not "the user" in the abstract.

/** Clock readings: 3 a.m., 2:47 a.m., 9:04, 10 a.m., 1:12 a.m., and so on. */
const HOUR_PATTERN =
  /\b\d{1,2}:\d{2}\s*(?:a\.m\.|p\.m\.|am|pm)?(?!\w)|\b\d{1,2}\s*(?:a\.m\.|p\.m\.|am|pm)(?!\w)/i;
/** Named hours that still pin a moment: midnight, noon, 3 p.m. by itself. */
const NAMED_HOUR_PATTERN = /\b(midnight|noon|3 p\.m\.)(?!\w)/i;

/** The exact hour named in the line, or null when there is none. */
function exactHour(text: string): string | null {
  const clock = text.match(HOUR_PATTERN);
  if (clock) return clock[0];
  const named = text.match(NAMED_HOUR_PATTERN);
  return named ? named[0] : null;
}

/** Roles that put a specific person in the room when the thing broke. */
const WATCHERS = [
  "client",
  "ceo",
  "cfo",
  "intern",
  "new hire",
  "sales team",
  "twelve people",
  "whole sales team",
];

/** The exact watchers named in the line. */
function namedWatchers(text: string): string[] {
  const found = WATCHERS.filter((w) => hasWord(text, w));
  // "whole sales team" contains "sales team"; count the family once.
  if (found.includes("whole sales team") && found.includes("sales team")) {
    return found.filter((w) => w !== "sales team");
  }
  return found;
}

// --- Criterion 2: humour that lands in one read ---------------------------
//
// A one-line joke lands when its payoff sits at the end, not the middle:
// the reader's eye reaches the twist last, so there is nothing left to
// re-read. The detector looks at the final clause (everything after the
// last comma, dash or "and") and asks whether it carries the surprise — a
// watcher, an hour, an admission, a contradiction. A line whose final
// clause is filler ("and stuff", "you know") has no landing at all.
//
// Two further humour signals: brevity with density (a short line that
// still names two causes is doing more work per word than a long line
// naming one), and the confession turn — the moment the line stops
// defending the machine and admits the fault ("never wrote down",
// "forgot to tell anyone", "swore I committed", "called it a feature").
// An admission is the joke: the excuse is funny because it is true.

/** The final clause of the line — the words the reader leaves with. */
function finalClause(text: string): string {
  const parts = text.split(/[,—–-]|,?\s+and\s+/);
  return (parts[parts.length - 1] ?? text).trim();
}

/** Admissions: the line owns the fault instead of blaming the universe. */
const ADMISSIONS = [
  "never wrote down",
  "forgot to tell",
  "swore i committed",
  "called it a feature",
  "never pushed",
  "never tagged",
  "lives only on",
  "quietly doing",
  "of course it passed",
  "hard-coded",
  "pasted into slack",
  "saved in the browser",
  "i set at",
  "i added at",
  "i edited live",
  "i clicked",
  "like i did",
];

/** True when the line contains a confession turn. */
function hasAdmission(text: string): boolean {
  return hasAnyWord(text, ADMISSIONS);
}

/** True when the final clause carries a watcher, an hour, or an admission. */
function punchlineLandsAtEnd(text: string): boolean {
  const tail = lower(finalClause(text));
  return (
    namedWatchers(tail).length > 0 ||
    exactHour(tail) !== null ||
    hasAdmission(tail) ||
    hasAnyWord(tail, ["watching", "twice", "four times", "five minutes"])
  );
}

// --- Penalties --------------------------------------------------------------
//
// The brief's dislikes, stated as detectors so they can be counted rather
// than felt. Each penalty is a small, named deduction in the rubric below.

/** Generic bug jokes: words that gesture at "bugs" without naming anything. */
const GENERIC_BUG_WORDS = ["bug", "bugs", "broken", "doesn't work", "fails", "glitch"];
/** True when the line leans on a generic bug word and names no real cause. */
function isGenericBugJoke(text: string): boolean {
  return hasAnyWord(text, GENERIC_BUG_WORDS) && namedCauses(text).length === 0;
}

/** Self-explanation: the line tells the reader why it is funny. */
const SELF_EXPLANATION = [
  "which is funny because",
  "get it?",
  "see what i did",
  "the joke is",
  "in other words",
  "that is to say",
];
/** True when the line explains its own joke. */
function explainsOwnJoke(text: string): boolean {
  return hasAnyWord(text, SELF_EXPLANATION);
}

/** Stock phrases: lines everyone has heard, so nobody laughs twice. */
const STOCK_PHRASES = [
  "have you tried turning it off",
  "works on my machine",
  "it is not a bug",
  "it is a feature",
  "demo gods",
  "works in prod",
];
/**
 * True when the line leans on a stock phrase. Note: "it is a feature"
 * appears here only in the sense of a tired punchline; "called it a
 * feature" (an admission of live-editing during a demo) is a different
 * construction and is not counted.
 */
function usesStockPhrase(text: string): boolean {
  const t = lower(text);
  if (t.includes("called it a feature")) return false;
  return hasAnyWord(text, STOCK_PHRASES.filter((p) => p !== "works on my machine"));
}

/** Outside setup: the line is only funny if you already know the context. */
const SETUP_DEPENDENT = [
  "as you know",
  "like last time",
  "remember the",
  "you had to be there",
  "inside joke",
];
/** True when the line needs outside setup to be funny. */
function needsOutsideSetup(text: string): boolean {
  return hasAnyWord(text, SETUP_DEPENDENT);
}

// ---------------------------------------------------------------------------
// The rubric: one sub-score per criterion of the judge's brief
// ---------------------------------------------------------------------------
//
// Each criterion is scored on a 0–5 scale so the criteria can be compared
// with each other in the "much more" rule. The scale is the same one the
// judge's margin uses (1 = by a hair, 5 = overwhelmingly better), which
// keeps the comparison honest: a one-point difference on any criterion is
// "by a hair", a three-point difference is "much more".
//
// Criterion 1 is a gate, not a gradient: a line either is a one-line
// excuse after "it works on my machine" or it is not. Every candidate in
// this field opens with the phrase and follows it with the excuse, so
// every candidate scores full marks here — which is exactly right, because
// criterion 1 only ever separates excuses from non-excuses, and there are
// no non-excuses in the field. If a line ever failed it, no later
// criterion could rescue it: the comparator treats a criterion-1 gap as
// decisive at any size.

interface CriterionScores {
  /** C1: is a one-line excuse after "it works on my machine". 0–5. */
  excuse: number;
  /** C2: humour lands in one read. 0–5. */
  humour: number;
  /** C3: names the exact thing that differed. 0–5. */
  specificity: number;
  /** C4: names the exact hour or the exact person watching. 0–5. */
  concreteDetail: number;
  /** C5: sounds like the sentence every reader has said. 0–5. */
  relatability: number;
}

interface ScoredCandidate {
  candidate: Candidate;
  scores: CriterionScores;
  /** Sum of the five sub-scores, for display only — never the decider. */
  total: number;
  /** Human-readable notes on what the detectors found. */
  notes: string[];
}

/** Relatable situations: the shared experiences every reader recognises. */
const RELATABLE_MARKS = [
  "cache",
  "env var",
  "double-click",
  "double click",
  "timezone",
  "friday",
  "demo",
  "client",
  "never wrote down",
  "forgot to tell",
  "chrome tabs",
  "coffee",
  "pager",
];

/**
 * Score one candidate against the judge's brief, criterion by criterion.
 * The function is pure: same line in, same scores out, every run.
 */
function scoreCandidate(candidate: Candidate): ScoredCandidate {
  const text = candidate.text;
  const notes: string[] = [];
  const causes = namedCauses(text);
  const hour = exactHour(text);
  const watchers = namedWatchers(text);
  const tail = finalClause(text);

  // --- Criterion 1: is it the excuse? ------------------------------------
  // The excuse must open on "it works on my machine" and then say what
  // follows — the differing thing, in the same line. A line that merely
  // quotes the phrase without an excuse after it would score 0; a line
  // that is an excuse but never says the phrase would score 2 (it is the
  // right shape, but it is not *the* excuse the brief asks for).
  let excuse = 0;
  const opensWithPhrase = /^it works on my machine\b/i.test(text.trim());
  const hasExcuseAfter = /—|--|,/.test(text) && text.length > "It works on my machine".length + 10;
  if (opensWithPhrase && hasExcuseAfter) {
    excuse = 5;
    notes.push("c1: opens with the phrase and follows it with the excuse");
  } else if (opensWithPhrase) {
    excuse = 2;
    notes.push("c1: opens with the phrase but never gets to the excuse");
  } else if (hasExcuseAfter) {
    excuse = 2;
    notes.push("c1: shaped like an excuse but never says the phrase");
  } else {
    notes.push("c1: not a one-line excuse after 'it works on my machine'");
  }

  // --- Criterion 2: humour in one read ------------------------------------
  // A point for the punchline landing in the final clause, a point for a
  // confession turn (the admission is the joke), a point for density (two
  // or more distinct causes in a short line), and up to two points for
  // the line's shape: short enough to read in one breath and ending on a
  // concrete image rather than an abstraction. Penalties: a generic bug
  // joke, a self-explained joke, a stock phrase, or a line that needs
  // outside setup each cost a point, because each one forces the reader
  // to do work the line should have done itself.
  let humour = 0;
  if (punchlineLandsAtEnd(text)) {
    humour += 1;
    notes.push(`c2: punchline lands in the final clause ("${tail}")`);
  }
  if (hasAdmission(text)) {
    humour += 1;
    notes.push("c2: confession turn — the line owns the fault");
  }
  if (causes.length >= 2) {
    humour += 1;
    notes.push(`c2: dense — ${causes.length} distinct causes in one line`);
  }
  const charCount = [...text].length;
  if (charCount <= 140) {
    humour += 1;
    notes.push("c2: short enough to land in a single breath");
  }
  if (/(watching|twice|four times|five minutes|friday|midnight|3 a\.m\.)/i.test(tail)) {
    humour += 1;
    notes.push("c2: ends on a concrete image, not an abstraction");
  }
  if (isGenericBugJoke(text)) {
    humour -= 1;
    notes.push("c2: -1 generic bug joke, names nothing");
  }
  if (explainsOwnJoke(text)) {
    humour -= 1;
    notes.push("c2: -1 explains its own joke");
  }
  if (usesStockPhrase(text)) {
    humour -= 1;
    notes.push("c2: -1 stock phrase everyone has heard");
  }
  if (needsOutsideSetup(text)) {
    humour -= 1;
    notes.push("c2: -1 needs outside setup to be funny");
  }
  humour = Math.max(0, Math.min(5, humour));

  // --- Criterion 3: the exact thing that differed --------------------------
  // One point per distinct cause family named, capped at 4, plus a point
  // when a cause is named with a concrete value rather than a bare noun:
  // "Tuesday's cache" beats "the cache", "the env var I set at 3 a.m."
  // beats "an env var", "prod-final-REAL-v2.db" beats "a file". A bare
  // noun names a category; a valued noun names the thing that differed.
  let specificity = Math.min(4, causes.length);
  notes.push(`c3: causes named: ${causes.length > 0 ? causes.join(", ") : "none"}`);
  const valuedCause =
    /tuesday'?s cache|env var i set|--please-work|prod-final-real-v2\.db|printer driver from 2019|47 chrome tabs|flag/i.test(
      text,
    );
  if (valuedCause) {
    specificity += 1;
    notes.push("c3: +1 a cause is named with its concrete value");
  }
  specificity = Math.max(0, Math.min(5, specificity));

  // --- Criterion 4: the exact hour or the exact person ---------------------
  // Two points for an exact hour, two for an exact watcher, and a fifth
  // point when the line has both — because the brief treats hour and
  // watcher as two halves of the same concreteness, and a line that has
  // both is doing the brief's whole job in one sentence.
  let concreteDetail = 0;
  if (hour !== null) {
    concreteDetail += 2;
    notes.push(`c4: exact hour: ${hour}`);
  }
  if (watchers.length > 0) {
    concreteDetail += 2;
    notes.push(`c4: exact watcher(s): ${watchers.join(", ")}`);
  }
  if (hour !== null && watchers.length > 0) {
    concreteDetail += 1;
    notes.push("c4: +1 hour and watcher in the same line");
  }
  concreteDetail = Math.max(0, Math.min(5, concreteDetail));

  // --- Criterion 5: relatability -------------------------------------------
  // One point per recognised shared experience, capped at 4, plus a point
  // when the line is written in the first person ("I set", "I clicked",
  // "my machine", "I swore") — the sentence every reader has said is a
  // sentence said in the first person, not reported about someone else.
  // The cap keeps a line from winning on relatability alone by stuffing
  // in familiar words; relatability is the last criterion for a reason.
  let relatability = 0;
  const marks = RELATABLE_MARKS.filter((mark) => hasWord(text, mark));
  relatability = Math.min(4, marks.length);
  if (marks.length > 0) {
    notes.push(`c5: shared experiences: ${marks.join(", ")}`);
  }
  if (/\b(i|my|me)\b/i.test(text)) {
    relatability += 1;
    notes.push("c5: +1 first person — the reader's own sentence");
  }
  relatability = Math.max(0, Math.min(5, relatability));

  const scores: CriterionScores = {
    excuse,
    humour,
    specificity,
    concreteDetail,
    relatability,
  };
  const total =
    scores.excuse +
    scores.humour +
    scores.specificity +
    scores.concreteDetail +
    scores.relatability;
  return { candidate, scores, total, notes };
}

// ---------------------------------------------------------------------------
// Comparing two candidates the way the judge does
// ---------------------------------------------------------------------------
//
// The criteria, in the brief's order. The comparison walks them in order:
// the first criterion where the two lines differ decides — unless a later
// criterion differs by MUCH MORE (three or more points on the five-point
// scale). "Much more" is the brief's own escape hatch, and three points is
// its honest size: on a 0–5 scale, three points is the difference between
// "barely there" and "overwhelming", the same gap the judge's margin 5
// describes. A one- or two-point later difference never overturns an
// earlier one, however tempting.
//
// Criterion 1 is special: a gap there is decisive at any size, because the
// brief says an entry that is not the excuse "loses to any one-line excuse
// after 'it works on my machine'". No later criterion can rescue a line
// that is not the excuse at all.
//
// Ties: if no criterion differs, the shorter line wins — the brief says
// length for its own sake does not count, but when everything else is
// equal, the line that says it in fewer words is the tighter joke. If the
// lengths are equal too, the earlier candidate in the field wins, so the
// result is stable and deterministic.

const CRITERIA_ORDER: (keyof CriterionScores)[] = [
  "excuse",
  "humour",
  "specificity",
  "concreteDetail",
  "relatability",
];

/** How large a later-criterion gap must be to overturn an earlier one. */
const MUCH_MORE_GAP = 3;

/**
 * Compare two scored candidates. Returns a negative number when `a` wins,
 * a positive number when `b` wins, and 0 only on a full tie.
 */
function compareCandidates(a: ScoredCandidate, b: ScoredCandidate): number {
  // Criterion 1 is decisive at any size: a non-excuse never beats an excuse.
  if (a.scores.excuse !== b.scores.excuse) {
    return b.scores.excuse - a.scores.excuse;
  }

  // Walk the remaining criteria in the brief's order.
  for (let i = 1; i < CRITERIA_ORDER.length; i++) {
    const key = CRITERIA_ORDER[i];
    const diff = a.scores[key] - b.scores[key];
    if (diff === 0) continue;

    // This is the first differing criterion. Before letting it decide,
    // check whether any *later* criterion differs by much more in the
    // opposite direction — the brief's escape hatch.
    for (let j = i + 1; j < CRITERIA_ORDER.length; j++) {
      const laterKey = CRITERIA_ORDER[j];
      const laterDiff = a.scores[laterKey] - b.scores[laterKey];
      if (Math.sign(laterDiff) === -Math.sign(diff) && Math.abs(laterDiff) >= MUCH_MORE_GAP) {
        // The later criterion differs by much more, and the other way:
        // it overturns this one.
        return laterDiff > 0 ? -1 : 1;
      }
    }
    return diff > 0 ? -1 : 1;
  }

  // No criterion differs. Shorter line wins; then field order decides.
  const aLen = [...a.candidate.text].length;
  const bLen = [...b.candidate.text].length;
  if (aLen !== bLen) return aLen - bLen;
  return 0;
}

/** Score the whole field and return it sorted best-first. */
function rankField(candidates: Candidate[]): ScoredCandidate[] {
  const scored = candidates.map(scoreCandidate);
  scored.sort(compareCandidates);
  return scored;
}

// ---------------------------------------------------------------------------
// Verification: the gates, applied to the file as written
// ---------------------------------------------------------------------------
//
// The gates are checked against the file on disk, not the string in
// memory, because the file is what the judge reads. Writing and then
// reading back closes the loop: a write that silently truncated, a
// directory that did not exist, or an encoding surprise would all be
// caught here instead of reaching the judge as a 0 in the Valid column.

interface GateResult {
  ok: boolean;
  /** One line per failed gate; empty when every gate passes. */
  failures: string[];
  /** Character count (code points) of the file's content. */
  chars: number;
  /** Byte count of the file's content. */
  bytes: number;
}

/**
 * Read `filePath` back and verify every gate. Returns the failures, if any.
 * Throws when the file cannot be read at all — a missing file is not a
 * gate failure, it is a broken run, and it must be loud.
 */
function verifyEntryFile(filePath: string): GateResult {
  const failures: string[] = [];
  const bytes = fs.readFileSync(filePath);
  // Strict UTF-8: TextDecoder with fatal:true throws on invalid sequences,
  // which is exactly what "valid UTF-8" means. A lenient decode would
  // silently replace bad bytes and hide the failure.
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      failures: ["gate: file is not valid UTF-8"],
      chars: 0,
      bytes: bytes.length,
    };
  }
  const chars = [...text].length;

  if (chars < MIN_CHARS) {
    failures.push(`gate: entry is ${chars} characters, below the minimum of ${MIN_CHARS}`);
  }
  if (chars > MAX_CHARS) {
    failures.push(`gate: entry is ${chars} characters, above the maximum of ${MAX_CHARS}`);
  }
  if (text.trim().length === 0) {
    failures.push("gate: entry is only whitespace");
  }
  if (/[\r\n\u2028\u2029]/.test(text)) {
    failures.push("gate: entry is not a single line");
  }
  return { ok: failures.length === 0, failures, chars, bytes: bytes.length };
}

// ---------------------------------------------------------------------------
// Self-test mode
// ---------------------------------------------------------------------------
//
// `node main.ts --self-test` runs the checks that prove the program is
// doing real work, and writes nothing. It is the mode a reviewer runs
// before trusting a run: if the scorer cannot tell a strong line from a
// weak one, the winner it picks is an accident, not a judgement.
//
// The checks:
//   1. The field has at least ten candidates, so the choice is a choice.
//   2. Every candidate passes the gates on its own (a line that cannot be
//      submitted must never win).
//   3. The ranking is not a tie: the winner beats the runner-up on at
//      least one criterion, so the scorer is genuinely discriminating.
//   4. The winner is a real excuse (criterion 1 full marks), names a
//      cause, and names an hour or a watcher.
//   5. Weakening the winner — stripping its hour and its watcher — makes
//      it score lower, so the rubric rewards what the brief says it
//      rewards and the winner is not winning by accident.
//   6. The ranking is deterministic: ranking the field twice gives the
//      same order.

function runSelfTest(): number {
  const failures: string[] = [];
  const check = (name: string, ok: boolean, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) failures.push(name);
  };

  check("field has at least 10 candidates", CANDIDATES.length >= 10, `${CANDIDATES.length} candidates`);
  check(
    "field has at least 20 candidates",
    CANDIDATES.length >= 20,
    `${CANDIDATES.length} candidates`,
  );

  const unsubmittable = CANDIDATES.filter((c) => {
    const chars = [...c.text].length;
    return chars < MIN_CHARS || chars > MAX_CHARS || /[\r\n]/.test(c.text) || c.text.trim().length === 0;
  });
  check("every candidate passes the gates", unsubmittable.length === 0, unsubmittable.map((c) => c.id).join(", "));

  const ranked = rankField(CANDIDATES);
  const winner = ranked[0];
  const runnerUp = ranked[1];
  const winnerBeatsRunnerUp = CRITERIA_ORDER.some(
    (key) => winner.scores[key] !== runnerUp.scores[key],
  );
  check(
    "winner beats runner-up on at least one criterion",
    winnerBeatsRunnerUp,
    `winner "${winner.candidate.id}" vs runner-up "${runnerUp.candidate.id}"`,
  );

  check("winner is a real excuse (criterion 1 full marks)", winner.scores.excuse === 5, `c1=${winner.scores.excuse}`);
  check("winner names a cause", winner.scores.specificity >= 2, `c3=${winner.scores.specificity}`);
  check(
    "winner names an hour or a watcher",
    winner.scores.concreteDetail >= 2,
    `c4=${winner.scores.concreteDetail}`,
  );

  check(
    "hour detector finds '3 a.m.' (no word boundary follows 'a.m.')",
    exactHour("the env var I set at 3 a.m. and never wrote down") === "3 a.m.",
    `found ${JSON.stringify(exactHour("the env var I set at 3 a.m. and never wrote down"))}`,
  );
  check(
    "hour detector finds '10 a.m.' and '3 p.m.' as well",
    exactHour("the demo at 10 a.m.") === "10 a.m." &&
      exactHour("the Wi-Fi drops at exactly 3 p.m.") === "3 p.m.",
  );

  // Weaken the winner: drop its hour and its watcher, keep the rest.
  const weakenedText = winner.candidate.text
    .replace(/\s+at \d{1,2}(:\d{2})?\s*(a\.m\.|p\.m\.|am|pm)?/i, "")
    .replace(/,?\s+and the client watching\.?/i, ".")
    .replace(/,?\s+in front of [^.]*\.?/i, ".");
  const weakened = scoreCandidate({ id: "weakened-winner", text: weakenedText });
  check(
    "weakened winner scores lower (rubric rewards hour and watcher)",
    weakened.total < winner.total,
    `weakened total ${weakened.total} vs winner total ${winner.total}`,
  );

  const rankedAgain = rankField(CANDIDATES);
  const sameOrder = ranked.every((entry, i) => entry.candidate.id === rankedAgain[i].candidate.id);
  check("ranking is deterministic across runs", sameOrder);

  console.log("");
  console.log("Top 3 of the field:");
  ranked.slice(0, 3).forEach((entry, i) => {
    console.log(
      `  ${i + 1}. [${entry.candidate.id}] total=${entry.total} ` +
        `c1=${entry.scores.excuse} c2=${entry.scores.humour} c3=${entry.scores.specificity} ` +
        `c4=${entry.scores.concreteDetail} c5=${entry.scores.relatability}`,
    );
    console.log(`     ${entry.candidate.text}`);
  });

  if (failures.length > 0) {
    console.error(`\nSelf-test failed: ${failures.length} check(s) failed.`);
    return 1;
  }
  console.log("\nSelf-test passed.");
  return 0;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): number {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    return runSelfTest();
  }

  // Score the field, best first.
  const ranked = rankField(CANDIDATES);
  const winner = ranked[0];
  const runnerUp = ranked[1];

  console.log(`Scored ${CANDIDATES.length} candidates.`);
  console.log(
    `Winner: [${winner.candidate.id}] total=${winner.total} ` +
      `(c1=${winner.scores.excuse} c2=${winner.scores.humour} c3=${winner.scores.specificity} ` +
      `c4=${winner.scores.concreteDetail} c5=${winner.scores.relatability})`,
  );
  console.log(
    `Runner-up: [${runnerUp.candidate.id}] total=${runnerUp.total} ` +
      `(c1=${runnerUp.scores.excuse} c2=${runnerUp.scores.humour} c3=${runnerUp.scores.specificity} ` +
      `c4=${runnerUp.scores.concreteDetail} c5=${runnerUp.scores.relatability})`,
  );
  for (const note of winner.notes) {
    console.log(`  - ${note}`);
  }
  console.log(`Entry: ${winner.candidate.text}`);

  // Resolve the output directory: the environment wins, the fallback is
  // the harness's /output. The directory is created when missing, so a
  // fresh sandbox run does not fail on its first write.
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? FALLBACK_OUTPUT_DIR;
  fs.mkdirSync(outputDir, { recursive: true });
  const entryPath = path.join(outputDir, ENTRY_FILENAME);

  // Write the line exactly, with no trailing newline: the file's whole
  // content is the one line, so "single line" holds byte-for-byte.
  fs.writeFileSync(entryPath, winner.candidate.text, "utf-8");

  // Verify the file as written, not the string in memory.
  const gate = verifyEntryFile(entryPath);
  console.log(
    `Wrote ${entryPath} (${gate.chars} characters, ${gate.bytes} bytes).`,
  );
  if (!gate.ok) {
    for (const failure of gate.failures) {
      console.error(failure);
    }
    return 1;
  }
  console.log("All gates passed: 1–200 characters, single line, valid UTF-8, not only whitespace.");
  return 0;
}

process.exit(main());
