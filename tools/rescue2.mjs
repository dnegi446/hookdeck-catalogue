// Step 2c: SECOND rescue for songs still pending after rescue 1. Three more independent online sources, same-recording rule (title + length):
//   X  Apple iTunes keyword search (no artist needed): same title + length within 6 s -> artist, genre, release date
//   Y  YouTube search: same title + length from an auto-generated "<Artist> - Topic" channel -> that channel IS the label-registered artist
//   B  Web search (Bing) on the full title keywords: artist / language only if several different sites agree
//   node tools/rescue2.mjs <shard> <shards>   (needs data/raw.json, data/pending.json from a finalize pass, optional data/catalogue.json)
import fs from 'node:fs';
import { searchApi, parseDur, getHtml, parseData, sleep } from './yt.mjs';
import { mbSong, norm } from './names.mjs';
import { APP_ARTISTS, EXTRA } from './seeds.mjs';
const shard = +(process.argv[2] || 0), shards = +(process.argv[3] || 1);
const MAX_MIN = +(process.env.RESCUE_MIN || 60), t0 = Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const raw = new Map(JSON.parse(fs.readFileSync('data/raw.json', 'utf8')).songs.map(s => [s.id, s]));
const pend = JSON.parse(fs.readFileSync('data/pending.json', 'utf8')).items.filter(p => ['lang-unverified', 'artist-unverified', 'lang-ambiguous', 'artist-language-conflict'].includes(p.why));
let cache = {}; try { cache = JSON.parse(fs.readFileSync('data/rescue2-cache.json', 'utf8')); } catch (e) {}
const mine = pend.filter((_, i) => i % shards === shard), todo = mine.filter(p => cache[p.id]?.ver !== 1);
log('rescue2 shard', shard + '/' + shards, 'pending', mine.length, 'to search', todo.length);

// dictionary of artist names we can recognise inside web text
const dict = new Map();
for (const src of [APP_ARTISTS, EXTRA]) for (const arr of Object.values(src)) for (const n of arr) dict.set(norm(n), n);
try { for (const s of JSON.parse(fs.readFileSync('data/catalogue.json', 'utf8')).songs) for (const a of s.a) dict.set(norm(a), a); } catch (e) {}
const names = [...dict.keys()].filter(k => k.length >= 4 && !/^(various|official|music|video|songs?)/.test(k));
const LANGW = { hindi: /\bhindi\b/, punjabi: /\bpunjabi\b/, haryanvi: /\bharyan[a-z]*\b/, bhojpuri: /\bbhojpuri\b/, marathi: /\bmarathi\b/, gujarati: /\bgujarati\b/, tamil: /\btamil\b/, telugu: /\btelugu\b/, bengali: /\b(bengali|bangla)\b/, english: /\benglish\b/, himachali: /\b(himachali|pahari)\b/, uk07: /\b(garhwali|kumaoni|uttarakhand[a-z]*)\b/ };

const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36', 'accept-language': 'en-IN,en;q=0.9' };
async function getText(u) { for (let t = 0; t < 2; t++) { try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) }); if (r.status === 429 || r.status === 403) { await sleep(5000); continue; } return await r.text(); } catch (e) { await sleep(1500); } } return null; }
const dec = s => String(s || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&nbsp;|&#0183;|&#32;/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
const stripT = s => norm(dec(s).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(from|ft|feat)\b.*$/i, ' '));
const JUNKQ = /\b(official|full|video|lyrical|lyric|lyrics|audio|song|songs|hd|4k|music|new|latest|remastered|version|with|visualizer|out now|film|movie|status|reels?|shorts?)\b/gi;
const titleOk = (cand, q) => { const c = stripT(cand); if (!c || !q) return false; if (c === q || c.startsWith(q + ' ') || c.endsWith(' ' + q)) return true; const cw = c.split(' ').length, qw = q.split(' ').length; return (qw >= 2 && c.includes(q)) || (cw >= 2 && q.includes(c)); };
function phrases(s) {
  const known = [...(s.a || []), ...(s.pa || [])];
  const out = []; const full = mbSong(s.rt || s.t, known, s.ch);
  const parts = String(s.t || '').split('|')[0].replace(/\[[^\]]*\]|\([^)]*\)|#\S+/g, ' ').split(/\s+[-–]\s+|\s*:\s+/).map(x => x.replace(JUNKQ, ' ').replace(/\s+/g, ' ').trim()).filter(x => x.length >= 3);
  for (const q of [full, ...parts]) { const w = norm(q).split(' ').slice(0, 6).join(' '); if (w.length >= 3 && !out.includes(w)) out.push(w); }
  return out.slice(0, 3);
}

let itAt = 0, itBlocked = 0, bingFail = 0;
async function itunes(q, s) {
  const gap = 3200 - (Date.now() - itAt); if (gap > 0) await sleep(gap); itAt = Date.now();
  const r = await fetch('https://itunes.apple.com/search?country=IN&entity=song&limit=10&term=' + encodeURIComponent(q), { headers: UA, signal: AbortSignal.timeout(20000) }).catch(() => null);
  if (!r || r.status === 403 || r.status === 429) { itBlocked++; await sleep(15000); return []; }
  const j = await r.json().catch(() => null); const hits = [];
  for (const x of (j?.results || [])) {
    const dd = Math.abs((x.trackTimeMillis || 0) / 1000 - s.d); if (!x.trackTimeMillis || dd > 6 || !titleOk(x.trackName, q)) continue;
    hits.push({ title: dec(x.trackName), artists: String(x.artistName).split(/\s*(?:,|&| and |feat\.?)\s*/i).map(a => a.trim()).filter(Boolean).slice(0, 5), g: x.primaryGenreName, d: String(x.releaseDate || '').slice(0, 10), dd });
  }
  return hits;
}
async function ytTopic(q, kw, s) {
  // same recording on YouTube = same song name + length within 6 s. The artist is trusted when it is an auto-generated "<Artist> - Topic" channel,
  // or an artist-named channel whose name is also written in the title of another matching upload (the label's own video).
  const { items } = await searchApi(kw, { pages: 1 }); const m = [];
  for (const it of items.slice(0, 20)) { const dd = Math.abs((parseDur(it.dur) || 0) - s.d); if (dd <= 6 && titleOk(it.title || '', q)) m.push(it); }
  const hits = [];
  for (const it of m) {
    const ch = String(it.channel || '').trim(), isTopic = / - topic$/i.test(ch), nm = ch.replace(/ - topic$/i, '').trim(), k = norm(nm);
    if (k.length < 3) continue;
    const named = m.some(o => o !== it && (' ' + stripT(o.title || '') + ' ').includes(' ' + k + ' '));
    if (isTopic || named) hits.push({ artist: nm, title: it.title, topic: isTopic });
  }
  return hits.slice(0, 3);
}
async function web(q) {
  const html = await getText('https://www.bing.com/search?q=' + encodeURIComponent(q + ' song singer language'));
  const blocks = (html || '').split('class="b_algo"').slice(1, 11);
  if (!blocks.length) { bingFail++; return null; } bingFail = 0;
  return blocks.map(b => { const cite = (/<cite[^>]*>([\s\S]*?)<\/cite>/.exec(b) || [])[1] || ''; const dom = dec(cite.replace(/<[^>]+>/g, '')).split(/[ ›\/]/)[0].replace(/^https?:\/\/|^www\./, '').toLowerCase(); return { dom, tx: norm(dec(b.replace(/<[^>]+>/g, ' ')).slice(0, 700)) }; });
}
function webEvidence(res, phrase) {
  const ph = norm(phrase); const arts = new Map(), langs = {};
  const seenDom = new Set();
  for (const r of res) {
    if (!r.tx.includes(ph) || seenDom.has(r.dom)) continue; seenDom.add(r.dom);
    for (const k of names) if (r.tx.includes(' ' + k + ' ') || r.tx.startsWith(k + ' ') || r.tx.endsWith(' ' + k)) arts.set(k, (arts.get(k) || 0) + 1);
    for (const [l, re] of Object.entries(LANGW)) if (re.test(r.tx)) langs[l] = (langs[l] || 0) + 1;
  }
  return { artists: [...arts].filter(([, n]) => n >= 3).map(([k, n]) => ({ name: dict.get(k), n })).sort((a, b) => b.n - a.n).slice(0, 3), lang: Object.fromEntries(Object.entries(langs).filter(([, n]) => n >= 2)), sites: seenDom.size };
}

async function work(p) {
  const s = raw.get(p.id); if (!s) return null;
  const ph = phrases(s), rec = { ver: 1, q: ph, itunes: [], yt: [], web: null };
  for (const q of ph.slice(0, 2)) { if (itBlocked < 4) rec.itunes.push(...await itunes(q, s)); if (rec.itunes.length) break; }
  const kw0 = norm(String(s.t).split('|')[0].replace(/\[[^\]]*\]|\([^)]*\)|#\S+/g, ' ').replace(JUNKQ, ' ')).split(' ').slice(0, 8).join(' ');
  for (const q of ph.slice(0, 2)) { rec.yt.push(...await ytTopic(q, kw0 + ' ' + (q.length < 12 ? 'official audio' : ''), s)); await sleep(400); if (rec.yt.length) break; }
  if (bingFail < 6) {
    const kw = norm(String(s.t).split('|')[0].replace(/\[[^\]]*\]|\([^)]*\)|#\S+/g, ' ').replace(JUNKQ, ' ')).split(' ').slice(0, 8).join(' ');
    const res = await web(kw); await sleep(1500);
    if (res) rec.web = webEvidence(res, ph[0] || kw);
  }
  return rec;
}
let done = 0, hit = 0;
for (const p of todo) {
  if ((Date.now() - t0) / 60000 > MAX_MIN) { log('time box reached'); break; }
  const r = await work(p).catch(e => { log('err', String(e).slice(0, 80)); return null; }); if (!r) continue;
  cache[p.id] = r; done++; if (r.itunes.length || r.yt.length || r.web?.artists?.length || Object.keys(r.web?.lang || {}).length) hit++;
  if (done % 25 === 0) log('searched', done, 'with evidence', hit, 'bingFail', bingFail, 'itBlocked', itBlocked);
}
log('done', done, 'with evidence', hit);
const out = {}; for (const p of mine) if (cache[p.id]) out[p.id] = cache[p.id];
fs.writeFileSync(`data/rescue2-shard-${shard}.json`, JSON.stringify(out));
