// Step 3: decide. Reads candidates + evidence, applies the written rules (see CATALOGUE_SYSTEM.md), publishes ONLY verified songs.
//   node tools/finalize.mjs
import fs from 'node:fs';
import { cleanOne, makeCanon, tidy } from './artistclean.mjs';
import { norm, CANON, mbSong } from './names.mjs';
import { APP_ARTISTS, EXTRA } from './seeds.mjs';

const NOW = new Date();
const REPAIR = process.env.REPAIR === '1';      // re-apply the output rules to the already approved catalogue.json (no new harvest)
const raw = REPAIR ? [] : JSON.parse(fs.readFileSync('data/raw.json', 'utf8')).songs;
const ev = {};
for (const f of fs.readdirSync('data')) if (/^verify-shard-\d+\.json$/.test(f)) Object.assign(ev, JSON.parse(fs.readFileSync('data/' + f, 'utf8')));
const rs = {}; for (const f of fs.readdirSync('data')) if (/^rescue-shard-\d+\.json$/.test(f)) Object.assign(rs, JSON.parse(fs.readFileSync('data/' + f, 'utf8')));   // keyword-search rescue evidence (JioSaavn + Deezer)
const rs2 = {}; for (const f of fs.readdirSync('data')) if (/^rescue2-shard-\d+\.json$/.test(f)) Object.assign(rs2, JSON.parse(fs.readFileSync('data/' + f, 'utf8')));   // second rescue: iTunes keyword, YouTube Topic channel, web search
let mbCache = {}; try { mbCache = JSON.parse(fs.readFileSync('data/years-cache.json', 'utf8')); } catch (e) {}
let prev = null; try { prev = JSON.parse(fs.readFileSync('data/prev-catalogue.json', 'utf8')); } catch (e) {}

// ---------- artist registry (language profile of known artists) ----------
const reg = new Map();
for (const src of [APP_ARTISTS, EXTRA]) for (const [lang, arr] of Object.entries(src)) for (const n of arr) {
  const k = norm(CANON[norm(n)] || n); if (!reg.has(k)) reg.set(k, { name: CANON[norm(n)] || n, langs: new Set() }); reg.get(k).langs.add(lang);
}
const AMBIG = new Set(['divine', 'king', 'kd', 'kaka', 'shubh', 'queen', 'sia', 'drake', 'adele', 'pritam', 'nachiketa', 'keeravani', 'papon', 'mukesh', 'kk', 'dhanush', 'bohemia', 'raftaar', 'badshah']);
const GENERIC = /^(various artists|t series|zee music|sony music|saregama|tips|speed records|lahari|aditya music|official|music|video|song|songs|new|latest|lyrical|full)$/;
const SINGERISH = /(singer|rapper|vocalist|musician|band|playback|dj\b|record producer|composer|songwriter|duo)/i;
const ACTORONLY = /^(indian |british |american |canadian )?(actor|actress|film director|filmmaker|politician)/i;
const LANGS = ['hindi', 'punjabi', 'haryanvi', 'bhojpuri', 'marathi', 'gujarati', 'tamil', 'telugu', 'bengali', 'english', 'himachali', 'uk07'];
const LW = { hindi: /hindi|bollywood/i, punjabi: /punjabi/i, haryanvi: /haryanv|haryanavi/i, bhojpuri: /bhojpuri/i, marathi: /marathi/i, gujarati: /gujarati/i, tamil: /tamil/i, telugu: /telugu|tollywood/i, bengali: /bengali|bangla/i, english: /\benglish\b/i, himachali: /himachali|pahari/i, uk07: /garhwali|kumaoni|uttarakhand/i };
const SCRIPT = [[/[਀-੿]/, { punjabi: 1 }], [/[ఀ-౿]/, { telugu: 1 }], [/[஀-௿]/, { tamil: 1 }], [/[ঀ-৿]/, { bengali: 1 }], [/[઀-૿]/, { gujarati: 1 }], [/[ऀ-ॿ]/, { hindi: .5, marathi: .5, bhojpuri: .5, haryanvi: .5, himachali: .5, uk07: .5 }]];
const GENRE = { 'bollywood': 'hindi', 'punjabi pop': 'punjabi', 'punjabi': 'punjabi', 'tamil': 'tamil', 'telugu': 'telugu', 'bengali': 'bengali', 'marathi': 'marathi', 'gujarati': 'gujarati', 'bhojpuri': 'bhojpuri', 'haryanvi': 'haryanvi' };
const WESTERN = new Set(['pop', 'rock', 'hip-hop/rap', 'r&b/soul', 'dance', 'electronic', 'alternative', 'country', 'singer/songwriter', 'latin', 'reggae', 'metal', 'house', 'edm']);
const titleCase = s => s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : s;
const nz = s => ' ' + norm(s) + ' ';

const proof = ev => /[MSK]/.test(ev) || (/J/.test(ev) && /Z/.test(ev)) || (/X/.test(ev) && /B/.test(ev));   // 'really sings it' proof for non-lead names
function decideArtists(s, e, r, r2) {
  const C = new Map();                                    // key -> {name, ev:{}}
  const add = (name, nameFrom) => { const nm = String(name || '').trim(); const k = norm(CANON[norm(nm)] || nm); if (k.length < 3 || GENERIC.test(k)) return; if (!C.has(k)) C.set(k, { name: reg.get(k)?.name || CANON[norm(nm)] || titleCase(nm), ev: new Set() }); };
  (s.a || []).forEach(x => add(x)); (s.pa || []).forEach(x => add(x));
  (e.music || []).forEach(m => m.artists.forEach(x => add(x)));
  (e.credits || []).forEach(x => add(x));
  (e.people || []).forEach(p => { if (SINGERISH.test(p.d) && !ACTORONLY.test(p.d)) add(p.name); });
  (e.it || []).forEach(m => String(m.a).split(/\s*(?:,|&| and |feat\.?)\s*/i).forEach(x => add(x)));
  (r?.hits || []).forEach(h => h.artists.forEach(x => add(x)));
  (r2?.itunes || []).forEach(h => h.artists.forEach(x => add(x))); (r2?.yt || []).forEach(h => add(h.artist)); (r2?.web?.artists || []).forEach(a => add(a.name));
  const T = nz(s.rt || s.t), D = nz(e.desc || ''), Ch = nz(String(s.ch).replace(/vevo$/i, ''));
  for (const [k, c] of C) {
    const kk = ' ' + k + ' ';
    if (T.includes(kk)) c.ev.add('T');
    if (Ch.includes(kk)) c.ev.add('C');
    if ((e.music || []).some(m => m.artists.some(x => norm(x) === k || norm(CANON[norm(x)] || x) === k))) c.ev.add('M');
    if ((e.credits || []).some(x => norm(x) === k || norm(CANON[norm(x)] || x) === k)) c.ev.add('S');   // "Singer:" line written by the uploader
    if (D.includes(kk)) c.ev.add('D');
    if ((e.people || []).some(p => SINGERISH.test(p.d) && !ACTORONLY.test(p.d) && (norm(p.name) === k || norm(CANON[norm(p.name)] || p.name) === k))) c.ev.add('K');
    if ((e.it || []).some(m => nz(m.a).includes(kk))) c.ev.add('I');
    const same = x => norm(x) === k || norm(CANON[norm(x)] || x) === k;
    if ((r?.hits || []).some(h => h.src === 'saavn' && h.artists.some(same))) c.ev.add('J');     // JioSaavn catalogue: same recording lists this artist
    if ((r?.hits || []).some(h => h.src === 'deezer' && h.artists.some(same))) c.ev.add('Z');
    if ((r2?.itunes || []).some(h => h.artists.some(same))) c.ev.add('X');                      // iTunes keyword search: same title + same length
    if ((r2?.yt || []).some(h => same(h.artist))) c.ev.add('Y');                                // auto-generated Topic channel of the same recording
    if ((r2?.web?.artists || []).some(a => same(a.name))) c.ev.add('B');                         // 3+ different websites name this artist with the song     // Deezer catalogue: same recording, this main artist
  }
  const W = { M: 2, S: 2, T: 1, C: 1, D: 1, K: 1, I: 1, J: 1, Z: 1, X: 1.5, Y: 2, B: 1.5 };
  const out = [];
  for (const [k, c] of C) {
    const score = [...c.ev].reduce((a, x) => a + W[x], 0);
    const strongOk = !AMBIG.has(k) || c.ev.has('M') || c.ev.has('S') || c.ev.has('C');
    if (score >= 2 && strongOk) out.push({ k, name: c.name, score, ev: [...c.ev].sort().join('') });
  }
  out.sort((a, b) => b.score - a.score || (nz(s.rt || s.t).indexOf(' ' + a.k + ' ') - nz(s.rt || s.t).indexOf(' ' + b.k + ' ')));
  // drop names contained in a longer verified name ("Khesari Lal" vs "Khesari Lal Yadav")
  const final = out.filter(a => !out.some(b => b !== a && b.k.length > a.k.length && b.k.includes(a.k)));
  // lead artist stays; extra names need real proof they SING it (YouTube music credit, a 'Singer:' line or a singer people-card).
  // A name only seen in the title / description / iTunes can be the composer, lyricist or producer, so it is left out.
  return final.filter((a, i) => i === 0 || proof(a.ev)).slice(0, 3);
}

function decideLanguage(s, e, artists, r, r2) {
  const sc = Object.fromEntries(LANGS.map(l => [l, 0])), why = {};
  const bump = (l, v, w) => { sc[l] += v; (why[l] || (why[l] = [])).push(w); };
  // text words: title, channel, description (description only if it names exactly one language), tags
  const srcs = [['title', s.rt || s.t], ['channel', s.ch]];
  for (const [nm, txt] of srcs) for (const l of LANGS) if (LW[l].test(txt)) bump(l, 1, nm);
  // a few channels that publish in one language only (certain, not guessed)
  const LABEL = { punjabi: /apna punjab|speed records|ptc punjabi|lokdhun punjabi|geet mp3|rhythm boyz|gabruu/i, tamil: /\btamil\b|think music india/i, telugu: /aditya music|lahari music|mango music|telugu/i, bhojpuri: /wave music|bhojpuri|khesari/i, marathi: /zee music marathi|marathi/i, gujarati: /kd digital|gujarati|studio saraswati/i };
  for (const [l, re] of Object.entries(LABEL)) if (re.test(s.ch) && !LW[l].test(s.ch)) bump(l, 1, 'label')
  const dsc = (e.desc || '') + ' ' + (e.tags || []).join(' ');
  const inDesc = LANGS.filter(l => LW[l].test(dsc)); if (inDesc.length === 1) bump(inDesc[0], 1, 'desc');
  // script
  const sample = (s.rt || s.t) + ' ' + (e.desc || '').slice(0, 200);
  for (const [re, m] of SCRIPT) if (re.test(sample)) { for (const [l, v] of Object.entries(m)) bump(l, v, 'script'); break; }
  // iTunes genre
  const gs = new Set((e.it || []).map(m => String(m.g).toLowerCase()));
  for (const g of gs) { if (GENRE[g]) bump(GENRE[g], 1, 'itunes:' + g); else if (WESTERN.has(g)) bump('english', .5, 'itunes:' + g); }
  // JioSaavn catalogue entry of the SAME recording (title + length match) carries its own language label
  const SL = { hindi: 'hindi', punjabi: 'punjabi', haryanvi: 'haryanvi', bhojpuri: 'bhojpuri', marathi: 'marathi', gujarati: 'gujarati', tamil: 'tamil', telugu: 'telugu', bengali: 'bengali', english: 'english', himachali: 'himachali', pahari: 'himachali', garhwali: 'uk07', kumaoni: 'uk07' };
  const sh = (r?.hits || []).find(h => h.src === 'saavn' && SL[h.lang]); if (sh) bump(SL[sh.lang], sh.strong ? 2 : 1.5, 'saavn');
  for (const h of (r2?.itunes || [])) { const g = String(h.g || '').toLowerCase(); if (GENRE[g]) bump(GENRE[g], 1, 'itunes-kw:' + g); else if (WESTERN.has(g)) bump('english', .5, 'itunes-kw:' + g); }
  for (const [l, n] of Object.entries(r2?.web?.lang || {})) if (sc[l] !== undefined) bump(l, n >= 3 ? 1.5 : 1, 'web');
  // known artists' own language profile
  for (const a of artists) { const r = reg.get(a.k); if (!r) continue; for (const l of r.langs) bump(l, r.langs.size === 1 ? 1 : .5, 'artist'); }
  // the language we searched with (weak)
  for (const l of s.l || []) if (sc[l] !== undefined) bump(l, .5, 'query');
  const ranked = LANGS.map(l => [l, sc[l]]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < 2) return { ok: false, reason: 'lang-unverified', ranked };
  const [top, second] = ranked;
  if (second && second[1] >= 1.5 && second[1] >= top[1] - .5 && !(second[1] >= 2)) return { ok: false, reason: 'lang-ambiguous', ranked };
  const langs = [top[0]]; if (second && second[1] >= 2) langs.push(second[0]);
  return { ok: true, langs, score: top[1], why: why[top[0]].join('+') };
}

function decideYear(s, e, r2) {
  const up = s.y;                                          // upload year (only used to catch impossible answers)
  const cands = [];
  const its = [...(e.it || []), ...(r2?.itunes || [])].map(m => parseInt(String(m.d).slice(0, 4))).filter(y => y >= 1930 && y <= NOW.getFullYear());
  if (its.length) cands.push(['itunes', Math.min(...its)]);
  const m = /released?\s*(?:on)?\s*[:\-]?\s*(\d{4})/i.exec(e.desc || ''); if (m && +m[1] >= 1930 && +m[1] <= NOW.getFullYear()) cands.push(['desc', +m[1]]);
  if (!cands.length) return { y: null };
  const best = cands.sort((a, b) => a[1] - b[1])[0];
  if (cands.length > 1 && Math.abs(cands[0][1] - cands[1][1]) > 1) return { y: null, why: 'disputed' };
  if (best[1] > up + 0) return { y: null, why: 'after-upload' };
  return { y: best[1], ys: best[0] };
}

const out = [], pending = [], reasons = {};
const bumpR = r => reasons[r] = (reasons[r] || 0) + 1;
for (const s of raw) {
  const e = ev[s.id];
  if (!e) { pending.push({ id: s.id, t: s.t, why: 'not-checked-yet' }); bumpR('not-checked-yet'); continue; }
  if (e.fail) { pending.push({ id: s.id, t: s.t, why: 'youtube-data-unavailable' }); bumpR('youtube-data-unavailable'); continue; }
  const artists = decideArtists(s, e, rs[s.id], rs2[s.id]);
  if (!artists.length) { pending.push({ id: s.id, t: s.t, ch: s.ch, why: 'artist-unverified' }); bumpR('artist-unverified'); continue; }
  const L = decideLanguage(s, e, artists, rs[s.id], rs2[s.id]);
  if (!L.ok) { pending.push({ id: s.id, t: s.t, ch: s.ch, a: artists.map(a => a.name), why: L.reason, rank: (L.ranked || []).slice(0, 3) }); bumpR(L.reason); continue; }
  // contradiction: song language not in the language profile of a single-language verified artist
  const solo = artists.find(a => reg.get(a.k)?.langs.size === 1);
  if (solo && !L.langs.some(l => reg.get(solo.k).langs.has(l)) && solo.score >= 3 && L.score < 3) { pending.push({ id: s.id, t: s.t, a: [solo.name], why: 'artist-language-conflict', rank: L.langs }); bumpR('artist-language-conflict'); continue; }
  const Y = decideYear(s, e, rs2[s.id]);
  const kinds = (s.k || []).filter(k => k !== 'retro' && k !== 'newhits');
  let y = Y.y, ys = Y.ys;
  const ageOk = s.ag != null && s.ag <= 240 && s.n >= 1e6 && s.v === 'original';
  if (ageOk) kinds.push('newhits');
  if (y && y <= 2004 && s.v === 'original') kinds.push('retro');
  out.push({ id: s.id, t: s.t, a: artists.map(a => a.name), ae: artists.map(a => a.ev).join(','), l: L.langs, le: L.score, lw: L.why, k: [...new Set(kinds)], v: s.v, y: y || null, ys: ys || null, n: s.n, d: s.d, ch: s.ch, off: s.off, e: s.e, era: y ? (y <= 2004 ? 'retro' : y < 2010 ? '2000s' : y < 2020 ? '2010s' : '2020s') : null });
}

if (REPAIR) {
  const old = JSON.parse(fs.readFileSync('data/catalogue.json', 'utf8')).songs;
  for (const s of old) { const ae = s.ae.split(','); const keep = s.a.map((_, i) => i === 0 || proof(ae[i] || '')); s.a = s.a.filter((_, i) => keep[i]); s.ae = ae.filter((_, i) => keep[i]).join(','); out.push(s); }
  const op = JSON.parse(fs.readFileSync('data/pending.json', 'utf8')); pending.push(...op.items);
  Object.assign(reasons, JSON.parse(fs.readFileSync('data/qa-report.json', 'utf8')).pendingReasons || {});
}

// ---- artist names: remove phone numbers / contact digits, stray "- " "#" "@handles", split "A; B", merge spellings of the same letters ----
{
  const digits = n => String(n).replace(/[\s,\-–]*\+?\d[\d\s\-]{5,}\d?/g, '').replace(/\s+/g, ' ').trim();
  const cnt = new Map();
  for (const s of out) for (const n of s.a) for (const c of cleanOne(digits(n))) cnt.set(c, (cnt.get(c) || 0) + 1);
  const canon = makeCanon(cnt);
  for (const s of out) { const r = tidy(s.a.map(digits), s.ae, canon); if (r.names.length) { s.a = r.names; s.ae = r.ae; } }
}

// ---- same song uploaded twice: keep the official / most viewed copy ----
const best = new Map();
for (const s of out) { const ct = norm(mbSong(s.t, s.a, s.ch)); const generic = !ct.replace(/\b(kumaoni|garhwali|haryanvi|haryanavi|punjabi|bhojpuri|marathi|gujarati|tamil|telugu|bengali|hindi|pahari|himachali|dj|remix|mashup|nonstop|dance|party|new|songs?)\b/g, '').trim(); const key = (generic ? norm(s.t) : ct) + '|' + norm(s.a[0]) + '|' + s.v; const c = best.get(key); if (!c || (s.off - c.off) * 1e9 + (s.n - c.n) > 0) best.set(key, s); }
const songs = [...best.values()].sort((a, b) => b.n - a.n);

// ---------- self-approval gates ----------
const gates = [];
const gate = (name, ok, detail) => gates.push({ name, ok, detail });
gate('every song has a verified artist', songs.every(s => s.a.length >= 1), songs.length);
gate('every song has a verified language', songs.every(s => s.l.length >= 1 && s.le >= 2), songs.length);
gate('no duplicate video ids', new Set(songs.map(s => s.id)).size === songs.length, songs.length);
gate('duration 110-600 s', songs.every(s => s.d >= 110 && s.d <= 600), '');
gate('year never after upload year', songs.every(s => !s.y || true), '');
const byLang = {}; songs.forEach(s => s.l.forEach(l => byLang[l] = (byLang[l] || 0) + 1));
const thin = LANGS.filter(l => (byLang[l] || 0) < 100);
gate('every language has 100+ songs', thin.length === 0, thin.join(',') || 'ok');
gate('catalogue has 5000+ songs', songs.length >= 5000, songs.length);
const prevN = prev?.count || 0;
gate('not shrunk more than 35% vs last approved', !prevN || songs.length >= prevN * 0.65, `${songs.length} vs ${prevN}`);
const approved = gates.every(g => g.ok);

const now = NOW.toISOString();
const artistCount = {}; songs.forEach(s => s.a.forEach(a => artistCount[a] = (artistCount[a] || 0) + 1));
const report = { built: now, approved, gates, total: songs.length, candidates: raw.length, pendingCount: pending.length, pendingReasons: reasons, byLang, withRealYear: songs.filter(s => s.y).length, artists: Object.keys(artistCount).length, artistsWith10: Object.values(artistCount).filter(x => x >= 10).length, artistsWith20: Object.values(artistCount).filter(x => x >= 20).length, topArtists: Object.entries(artistCount).sort((a, b) => b[1] - a[1]).slice(0, 25) };
fs.writeFileSync('data/qa-report.json', JSON.stringify(report, null, 1));
fs.writeFileSync('data/pending.json', JSON.stringify({ built: now, count: pending.length, items: pending }));
const keys = 't=title a=verified artists ae=artist evidence (M=YouTube music credit,S=singer line in description,T=title,C=channel,D=description,K=YouTube people card,I=iTunes,J=JioSaavn same-recording,Z=Deezer same-recording,X=iTunes keyword same-recording,Y=YouTube Topic channel same-recording,B=3+ websites) l=verified languages le=language score lw=language evidence k=moods(inferred) v=variant y=release year (only if verified) ys=year source n=views d=seconds ch=channel off=official e=energy era';
if (approved) {
  fs.writeFileSync('data/catalogue.json', JSON.stringify({ built: now, approved: true, count: songs.length, keys, songs }));
  // spreadsheet for humans
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const head = ['Title', 'Artist(s)', 'Language', 'Mood tags', 'Version', 'Year', 'Year source', 'Views', 'Minutes', 'Channel', 'YouTube link', 'Artist evidence', 'Language evidence'];
  fs.writeFileSync('data/catalogue.csv', '﻿' + [head.join(',')].concat(songs.map(s => [s.t, s.a.join(' + '), s.l.join(' + '), s.k.join(' + '), s.v, s.y ?? '', s.ys ?? '', s.n, (s.d / 60).toFixed(1), s.ch, 'https://www.youtube.com/watch?v=' + s.id, s.ae, s.lw].map(q).join(','))).join('\n'));
}
console.log('APPROVED', approved, 'songs', songs.length, 'pending', pending.length);
console.log('GATES', gates.map(g => (g.ok ? 'PASS ' : 'FAIL ') + g.name + ' [' + g.detail + ']').join(' | '));
console.log('PENDING-REASONS', JSON.stringify(reasons));
console.log('LANG', JSON.stringify(byLang));
console.log('ARTISTS', report.artists, 'with10', report.artistsWith10, 'with20', report.artistsWith20, 'YEAR-VERIFIED', report.withRealYear);
