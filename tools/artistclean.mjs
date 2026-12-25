// HookDeck · tidy artist names that come from YouTube credits: stray "- ", "#", "@handles", hidden direction marks,
// glued-together CamelCase, and the same artist written twice. Used by finalize.mjs and when building app-data/songs.json.
const HIDDEN = /[​-‏‪-‮⁦-⁩﻿]/g;
const camel = w => /^([A-Z][a-z]{2,}){2,}$/.test(w) ? w.replace(/([a-z])([A-Z])/g, '$1 $2') : w;   // each part 3+ letters, so DaBaby stays
const titleCase = w => w.replace(/\b[a-z]/g, c => c.toUpperCase());
// one raw name -> list of clean names (a line like "#A #B" holds two artists; an empty list means nothing usable)
export function cleanOne(raw) {
  let s = String(raw).replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim();
  const parts = (s.match(/#/g) || []).length > 1 ? s.split('#') : s.includes(';') ? s.split(';') : [s];   // "#A #B" and "A; B" hold several artists
  const out = [];
  for (let p of parts) {
    p = p.replace(/\s@\S+/g, '')                       // "Name @handle" -> "Name"
         .replace(/^[\s\-–—~#@:|.,;'"‘’“”*_]+/, '').replace(/(?<!\b\p{L})[\s\-–—~#@:|.,;'"‘’“”*_]+$/u, '')
         .replace(/[‘’“”]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    if (!p) continue;
    if (!p.includes(' ')) p = camel(p);
    if (/^[a-z0-9]+$/.test(p)) p = titleCase(p.replace(/(official|music|vevo)$/i, '')) || p;   // lower-case handle
    if (p.length >= 2) out.push(p);
  }
  return out;
}
const key = n => n.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// Build a function that maps any name to one canonical spelling (the one used by most songs; same letters = same artist).
export function makeCanon(countByName) {
  const best = new Map();
  for (const [n, c] of countByName) { const k = key(n); const b = best.get(k); if (!b || c > b.c || (c === b.c && n.includes(' ') && !b.n.includes(' '))) best.set(k, { n, c }); }
  return n => (best.get(key(n)) || { n }).n;
}
// names (array) + evidence string -> cleaned names + evidence, same order, no repeats
export function tidy(names, ae, canon) {
  const ev = String(ae || '').split(','), na = [], ne = [], seen = new Set();
  names.forEach((n, i) => { for (const c0 of cleanOne(n)) { const c = canon ? canon(c0) : c0, k = key(c); if (seen.has(k)) continue; seen.add(k); na.push(c); ne.push(ev[i] || ''); } });
  return { names: na, ae: ne.join(',') };
}
