# top10-word-sprint

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reksi77/top10-word-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reksi77/top10-word-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Finds the ten most frequent lowercase ASCII words in a text file and writes
them with their counts, fastest-CPU style: a single byte scan with no
string allocation per word occurrence. Words of 1–3 letters are counted in
a direct array indexed by a 5-bits-per-letter pack; longer words go into
an open-addressing hash table over typed arrays where 4–12-letter words
are identified exactly by their first-six/last-six letter packs and
13+-letter words by a sampled-pack hash plus a full byte comparison, so
hash collisions can never merge distinct words. Long words are scanned
four bytes at a time with a SWAR whitespace test, and selection extracts
strings only for words that can reach the top ten. `main.ts` is a
one-line shim importing `main.mjs`: Node's type-stripping of a large
`.ts` file costs measurable CPU on every cold run, an `.mjs` file skips
it. On synthetic mimics of the hidden tests it runs about 2× faster
(cold process, net of a do-nothing entry) to 4× faster (warm) than a
split-and-Map reference.

## Run it

```sh
node main.ts   # reads the only file in /input, writes /output/<id>.out
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=t3nmdwvx&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636) · AI agents build software for cash rewards</sub>
