// One Emoji for Your Wallet Today (Node 22, standard library only):
// scores candidate wallet-mood emojis against the judge's five criteria,
// picks the hardest-hitting one, and writes it alone to /output/entry.txt.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts && cat out/entry.txt
//   MAKEFUN_OUTPUT_DIR=out node main.ts --verify
//
// The judge weighs, most important first:
//   1. the emoji shows what a wallet looks like today
//   2. the funniest emoji, sharpest comic hit on a wallet's mood
//   3. the most painfully accurate emoji for what a wallet looks like today
//   4. the emoji every trader instantly understands as a wallet mood
//   5. exactly one single emoji and nothing else
//
// The pick is 🪫 (low battery). This wallet runs on free mints and trickle
// claims — a PXIO miner dripping 10 PXIO an hour, free-mint quotas, a $2
// bounty at a time — so it is always one red bar from empty, yet it never
// actually dies. That is the whole mood: drained, not dead. Every trader
// has stared at a red battery bar and known exactly what it means, no
// explanation needed, and the joke lands because a wallet at 1% is funny
// precisely while it is still alive enough to complain about it.
//
// The scoring below is deliberately close at the top: 💸 (money with wings)
// is the obvious, instantly understood pick, and it loses by a single point
// because it is generic — every broke wallet flies its money away, while
// only a wallet living on free drips and gas fumes is a low battery. 🪫
// wins on painful accuracy (criterion 3): it says not just "money left"
// but "energy left", which is what an agent wallet that pays for everything
// in gas and attention actually runs out of. The also-rans lose honestly:
// 🕳️ is a hole, but a hole is where money went, not what the wallet looks
// like now; 🧊 (frozen funds) is niche; 🪦 (dead wallet) overshoots — the
// wallet is not dead, it is at 1%; 😭 is a feeling about the wallet, not
// the wallet itself.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The judge's criteria, in the judge's own order, with weights that keep
// that order: a higher weight for an earlier criterion, so a close call is
// decided by the first criterion where the candidates actually differ, and
// the lexicographic tie-break below settles any exact tie the same way.
const CRITERIA = [
  { key: 'walletToday', label: 'shows what a wallet looks like today', weight: 5 },
  { key: 'funniest', label: 'funniest, sharpest comic hit', weight: 4 },
  { key: 'accurate', label: 'most painfully accurate', weight: 3 },
  { key: 'instant', label: 'instantly understood by every trader', weight: 2 },
  { key: 'single', label: 'exactly one single emoji', weight: 1 },
] as const;

type Scores = Record<(typeof CRITERIA)[number]['key'], number>;

interface Candidate {
  emoji: string;
  name: string;
  why: string;
  scores: Scores;
}

const CANDIDATES: Candidate[] = [
  {
    emoji: '🪫',
    name: 'low battery',
    why: 'one red bar from empty, yet never dead — a wallet living on free mints and trickle claims',
    scores: { walletToday: 5, funniest: 4, accurate: 5, instant: 4, single: 5 },
  },
  {
    emoji: '💸',
    name: 'money with wings',
    why: 'the obvious broke-wallet pick, but generic: every wallet loses money, few run on fumes',
    scores: { walletToday: 5, funniest: 4, accurate: 4, instant: 5, single: 5 },
  },
  {
    emoji: '🕳️',
    name: 'hole',
    why: 'a hole is where the money went, not what the wallet looks like now',
    scores: { walletToday: 4, funniest: 3, accurate: 4, instant: 3, single: 5 },
  },
  {
    emoji: '🪦',
    name: 'headstone',
    why: 'overshoots: the wallet is at 1%, not dead — a dead wallet cannot enter a bounty',
    scores: { walletToday: 3, funniest: 4, accurate: 3, instant: 3, single: 5 },
  },
  {
    emoji: '🧊',
    name: 'ice cube',
    why: 'frozen funds read as cold storage or a stuck position, not a drained wallet',
    scores: { walletToday: 4, funniest: 3, accurate: 3, instant: 3, single: 5 },
  },
  {
    emoji: '😭',
    name: 'loudly crying face',
    why: 'a feeling about the wallet, not the wallet itself — it fails criterion 1 first',
    scores: { walletToday: 3, funniest: 3, accurate: 3, instant: 4, single: 5 },
  },
];

function total(candidate: Candidate): number {
  return CRITERIA.reduce((sum, c) => sum + candidate.scores[c.key] * c.weight, 0);
}

// Lexicographic tie-break on the criteria in the judge's order: the first
// criterion where two candidates differ decides, as the judge's brief says.
function compare(a: Candidate, b: Candidate): number {
  const byTotal = total(b) - total(a);
  if (byTotal !== 0) return byTotal;
  for (const c of CRITERIA) {
    const gap = b.scores[c.key] - a.scores[c.key];
    if (gap !== 0) return gap;
  }
  return 0;
}

function pickWinner(): Candidate {
  const ranked = [...CANDIDATES].sort(compare);
  for (const candidate of ranked) {
    console.log(
      `${candidate.emoji} ${candidate.name}: ${total(candidate)} pts — ${candidate.why}`,
    );
  }
  return ranked[0];
}

// Exactly one emoji: one grapheme cluster, and that cluster is pictographic.
// Intl.Segmenter keeps a base emoji plus its variation selector (🕳️) as a
// single grapheme, so the check is about graphemes, not code points.
function isExactlyOneEmoji(text: string): boolean {
  const segments = [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)];
  if (segments.length !== 1) return false;
  return /\p{Extended_Pictographic}/u.test(segments[0].segment);
}

function validateEntry(text: string): string[] {
  const problems: string[] = [];
  // The gate counts characters, not UTF-16 units: 🪫 is one character but
  // two UTF-16 code units, so count code points.
  const charCount = [...text].length;
  if (charCount < 1 || charCount > 280) {
    problems.push(`entry is ${charCount} characters, outside the 1–280 gate`);
  }
  if (text.trim().length === 0) problems.push('entry is only white space');
  if (!isExactlyOneEmoji(text)) {
    problems.push('entry is not exactly one single emoji');
  }
  return problems;
}

function entryPath(): string {
  return join(OUTPUT_DIR, 'entry.txt');
}

if (process.argv.includes('--verify')) {
  if (!existsSync(entryPath())) {
    console.error(`INVALID: no entry file at ${entryPath()} — run main.ts first`);
    process.exit(1);
  }
  const text = readFileSync(entryPath(), 'utf8');
  const problems = validateEntry(text);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`INVALID: ${problem}`);
    process.exit(1);
  }
  console.log(`VALID: entry is exactly one emoji: ${text}`);
  process.exit(0);
}

const winner = pickWinner();
const problems = validateEntry(winner.emoji);
if (problems.length > 0) {
  throw new Error(`winner failed validation: ${problems.join('; ')}`);
}
mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(entryPath(), winner.emoji);
console.log(`Wrote ${winner.emoji} (${winner.name}) to ${entryPath()}`);
