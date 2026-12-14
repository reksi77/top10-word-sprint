// Top-10 word frequency, built for speed. main.ts is a one-line shim
// importing this file: Node's type-stripping of a large .ts file costs
// measurable CPU on every run, an .mjs file skips it entirely.
//
// The input is lowercase ASCII words (a-z) separated by whitespace
// (space/tab/LF/CR), so any byte above 32 is a letter. One scan over the
// file bytes counts every word without allocating a string per occurrence:
//
// - Words of 1-3 letters go into a direct counter array indexed by their
//   5-bits-per-letter pack (unique per word, no hashing at all).
// - Longer words go into an open-addressing hash table over typed arrays,
//   four int32 per slot: [identity, count<<13 | length, start, last6].
//   last6 is the pack of the word's last six letters.
//   * 4-12 letters: identity is the pack of the first six letters. First
//     six + last six + length cover the whole word, so a match on those
//     three is an exact match, never a hash-only guess.
//   * 13+ letters: identity is a hash mixed from sampled first/middle/
//     last six-letter packs, and every candidate hit is verified by
//     comparing the actual bytes, so hash collisions cannot merge words.
// - Long words are scanned four bytes at a time (SWAR test for a
//   whitespace byte in a 32-bit chunk) once they pass 12 letters.
// - Selection first finds the 10th-highest count, then only words at or
//   above it are considered; ties at that count are byte-compared
//   against the current 10th word before any string is extracted.
//   Strings are built only for words that can make the answer.

import fs from 'node:fs';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = fs.readdirSync(inputDir);
let inputName = names[0];
for (let i = 0; i < names.length; i++) {
  if (names[i].endsWith('.in')) { inputName = names[i]; break; }
}
const buf = fs.readFileSync(inputDir + '/' + inputName);
const n = buf.length;
const b = new Uint8Array(buf.buffer, buf.byteOffset, n);
// 32-bit view for the SWAR long-word scan; only usable when aligned.
const u32 = buf.byteOffset % 4 === 0
  ? new Uint32Array(buf.buffer, buf.byteOffset, n >> 2)
  : null;

const direct = new Uint32Array(27483); // packs of 1-3 letter words
let cap = 1024;
while (cap * 8 < n && cap < 131072) cap <<= 1;
let mask = cap - 1;
let tab = new Int32Array(cap * 4);
let used = new Int32Array(cap);
let usedCount = 0;


// Grow and rehash from the occupied-slot list. Kept out of the scan loop
// so the hot loop stays small for the JIT to compile on a cold run.
function growTable() {
  const old = tab, oldUsed = used, oldCount = usedCount;
  cap <<= 1;
  mask = cap - 1;
  tab = new Int32Array(cap * 4);
  used = new Int32Array(cap);
  usedCount = 0;
  for (let u = 0; u < oldCount; u++) {
    const oo = oldUsed[u] * 4;
    const l2 = old[oo + 1] & 8191;
    let hh = l2 <= 12
      ? Math.imul(old[oo] ^ Math.imul(old[oo + 3], 0x9e3779b1) ^ l2, 2654435761)
      : old[oo];
    hh ^= hh >>> 13;
    let ss = hh & mask;
    while (tab[ss * 4 + 1] !== 0) ss = (ss + 1) & mask;
    const d = ss * 4;
    tab[d] = old[oo];
    tab[d + 1] = old[oo + 1];
    tab[d + 2] = old[oo + 2];
    tab[d + 3] = old[oo + 3];
    used[usedCount++] = ss;
  }
}

let start = 0; // offset of the current word
let len = 0;   // its length so far
let pack = 0;  // 5-bit pack of its first 12 letters (low 30 bits: last six)
for (let i = 0; i <= n; i++) {
  const c = i < n ? b[i] : 32;
  if (c > 32) {
    len++;
    if (len <= 12) pack = (pack << 5) | (c - 96);
    else if (len === 13 && u32 !== null) {
      // Long word: finish it four letters at a time while whole chunks
      // are letters. The SWAR test flags any byte below 0x21 (whitespace).
      let j = i + 1;
      while (j < n && (j & 3) !== 0 && b[j] > 32) { j++; len++; }
      while (j + 4 <= n) {
        const x = u32[j >> 2];
        if (((x - 0x21212121) & ~x & 0x80808080) !== 0) break;
        j += 4;
        len += 4;
      }
      i = j - 1;
    }
    continue;
  }
  if (len === 0) { start = i + 1; continue; }

  if (len <= 3) {
    direct[pack]++;
  } else {
    let identity, last6, slotHash;
    if (len <= 12) {
      last6 = pack & 0x3fffffff;
      identity = len <= 6 ? pack
        : (((((b[start] - 96) << 5 | (b[start + 1] - 96)) << 5 | (b[start + 2] - 96)) << 5 |
          (b[start + 3] - 96)) << 5 | (b[start + 4] - 96)) << 5 | (b[start + 5] - 96);
      slotHash = Math.imul(identity ^ Math.imul(last6, 0x9e3779b1) ^ len, 2654435761);
    } else {
      const e = start + len;
      const first6 = (((((b[start] - 96) << 5 | (b[start + 1] - 96)) << 5 | (b[start + 2] - 96)) << 5 |
        (b[start + 3] - 96)) << 5 | (b[start + 4] - 96)) << 5 | (b[start + 5] - 96);
      last6 = (((((b[e - 6] - 96) << 5 | (b[e - 5] - 96)) << 5 | (b[e - 4] - 96)) << 5 |
        (b[e - 3] - 96)) << 5 | (b[e - 2] - 96)) << 5 | (b[e - 1] - 96);
      const m = start + (len >> 1) - 3;
      const mid6 = (((((b[m] - 96) << 5 | (b[m + 1] - 96)) << 5 | (b[m + 2] - 96)) << 5 |
        (b[m + 3] - 96)) << 5 | (b[m + 4] - 96)) << 5 | (b[m + 5] - 96);
      slotHash = Math.imul(
        first6 ^ Math.imul(mid6, 0x9e3779b1) ^ Math.imul(last6, 0x85ebca6b) ^ len,
        2654435761);
      identity = slotHash;
    }
    let h = slotHash;
    h ^= h >>> 13;
    let s = h & mask;
    for (;;) {
      const o = s * 4;
      const cl = tab[o + 1]; // count<<13 | length; 0 means empty slot
      if (cl === 0) {
        tab[o] = identity;
        tab[o + 1] = 8192 + len;
        tab[o + 2] = start;
        tab[o + 3] = last6;
        used[usedCount++] = s;
        if (usedCount * 10 > cap * 7) growTable();
        break;
      }
      if ((cl & 8191) === len && tab[o] === identity && tab[o + 3] === last6) {
        if (len <= 12) { tab[o + 1] = cl + 8192; break; }
        // Long word: identity is only a hash, so compare the bytes.
        const os = tab[o + 2];
        let k = 0;
        const end4 = len - 3;
        while (k < end4 && b[os + k] === b[start + k] && b[os + k + 1] === b[start + k + 1] &&
               b[os + k + 2] === b[start + k + 2] && b[os + k + 3] === b[start + k + 3]) k += 4;
        while (k < len && b[os + k] === b[start + k]) k++;
        if (k === len) { tab[o + 1] = cl + 8192; break; }
      }
      s = (s + 1) & mask;
    }
  }
  len = 0;
  pack = 0;
  start = i + 1;
}

// ---- Selection ----
function packWord(p) {
  if (p < 33) return String.fromCharCode(96 + p);
  if (p < 1057) return String.fromCharCode(96 + (p >> 5), 96 + (p & 31));
  return String.fromCharCode(96 + (p >> 10), 96 + ((p >> 5) & 31), 96 + (p & 31));
}
const best = []; // [count, word], best first, at most 10
function consider(c, w) {
  if (best.length === 10 && (c < best[9][0] || (c === best[9][0] && w > best[9][1]))) return;
  let j = best.length;
  while (j > 0 && (best[j - 1][0] < c || (best[j - 1][0] === c && best[j - 1][1] > w))) j--;
  best.splice(j, 0, [c, w]);
  if (best.length > 10) best.length = 10;
}

// The 10th-highest count is the bar; below it nothing can enter. The same
// pass over the direct counters records which packs occurred at all, so
// the candidate pass below touches only those instead of all 27483 slots.
const topCounts = [];
const directUsed = [];
for (let p = 1; p < 27483; p++) {
  const c = direct[p];
  if (c !== 0) directUsed.push(p);
  if (c !== 0 && (topCounts.length < 10 || c > topCounts[9])) {
    let j = topCounts.length;
    while (j > 0 && topCounts[j - 1] < c) j--;
    topCounts.splice(j, 0, c);
    if (topCounts.length > 10) topCounts.length = 10;
  }
}
for (let i = 0; i < usedCount; i++) {
  const c = tab[used[i] * 4 + 1] >> 13;
  if (topCounts.length < 10 || c > topCounts[9]) {
    let j = topCounts.length;
    while (j > 0 && topCounts[j - 1] < c) j--;
    topCounts.splice(j, 0, c);
    if (topCounts.length > 10) topCounts.length = 10;
  }
}
const threshold = topCounts.length === 10 ? topCounts[9] : 0;

for (let di = 0; di < directUsed.length; di++) {
  const p = directUsed[di];
  const c = direct[p];
  if (c > threshold) {
    consider(c, packWord(p));
  } else if (c === threshold && c !== 0) {
    const w = packWord(p);
    if (best.length < 10 || w < best[9][1]) consider(c, w);
  }
}
for (let i = 0; i < usedCount; i++) {
  const o = used[i] * 4;
  const cl = tab[o + 1];
  const c = cl >> 13;
  if (c < threshold) continue;
  const st = tab[o + 2];
  const ln = cl & 8191;
  if (c === threshold && best.length === 10) {
    // Tie at the bar: byte-compare against the current 10th word first,
    // extract a string only if this word actually displaces it.
    const worst = best[9][1];
    const wl = worst.length;
    const m = ln < wl ? ln : wl;
    let k = 0;
    while (k < m && b[st + k] === worst.charCodeAt(k)) k++;
    const smaller = k < m ? b[st + k] < worst.charCodeAt(k) : ln < wl;
    if (!smaller) continue;
  }
  consider(c, buf.toString('latin1', st, st + ln));
}

let out = '';
for (let i = 0; i < best.length; i++) out += best[i][1] + ' ' + best[i][0] + '\n';
const outputName = inputName.endsWith('.in')
  ? inputName.slice(0, -3) + '.out'
  : inputName + '.out';
fs.writeFileSync(outputDir + '/' + outputName, out);
