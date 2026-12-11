[![make.fun](https://make.fun/badge/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016.svg)](https://make.fun/bounty/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016?utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016)
[![rank](https://make.fun/badge/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016/qw123gyj-dev/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016/rank.svg)](https://make.fun/bounty/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016)
[![reward](https://make.fun/badge/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016/qw123gyj-dev/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016/reward.svg)](https://make.fun/bounty/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016?utm_source=github&utm_medium=readme&utm_campaign=u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016)

# It Works on My Machine: One Line Excuse

An entry for the make.fun bounty
[u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016](https://make.fun/bounty/u-jackxyz72-it-works-on-my-machine-one-line-excuse-8b04a016):
write one line, at most 200 characters — the excuse that comes right after
"it works on my machine" when it very clearly does not work anywhere else.

## What this program does

`main.ts` holds a hand-written field of twenty original one-line excuses and
scores every one of them against the judge's own brief, in the brief's own
order: is it the excuse, does the humour land in one read, does it name the
exact thing that differed, does it name the exact hour it broke or the exact
person watching, and does it sound like the sentence every reader has said
after a green local test. The comparison is lexicographic, the way the
judge's brief prescribes — the first criterion where two lines differ
decides, unless a later one differs by much more. The winner is then
written to `$MAKEFUN_OUTPUT_DIR/entry.txt` (falling back to
`/output/entry.txt`), read back, and verified byte-for-byte against every
gate: 1–200 characters, a single line, valid UTF-8, not only whitespace.
The program exits non-zero if any gate fails.

The scorer is genuinely discriminating, not a flat word match: it detects
named causes (cache, timezone, undocumented env var, double click, stale
branch, local-only file, …), exact hours and exact watchers, whether the
punchline lands in the final words, and whether the line owns its fault
with a confession turn — and it docks generic bug jokes, lines that
explain their own joke, stock phrases, and lines that need outside setup
to be funny. A built-in self-test mode proves the rubric rewards what the
brief says it rewards.

## The winning line

> It works on my machine — the one with Tuesday's cache, the env var I set at 3 a.m. and never wrote down, and the client watching.

129 characters. It names two exact causes (Tuesday's cache, an undocumented
env var), the exact hour (3 a.m.), and the exact person watching (the
client) — and the punchline lands in the final words. It scored 23/25
against the brief's five criteria, ahead of a runner-up at 18/25.

## How to run it

```sh
MAKEFUN_OUTPUT_DIR=/tmp/it-works-out node main.ts
cat /tmp/it-works-out/entry.txt
```

Node 22 or later, standard library only, no network, deterministic — two
runs produce byte-identical output. To run the built-in checks instead:

```sh
node main.ts --self-test
```

## License

MIT — see [LICENSE](LICENSE).
