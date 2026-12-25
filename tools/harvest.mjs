// HookDeck catalogue builder. Runs on GitHub Actions (no key, no paid service).
//   node tools/harvest.mjs [--quick] [--years]
// Output: data/catalogue.json + data/report.txt
import fs from 'node:fs';
import { searchApi as search, sleep, parseViews, parseAgeDays, parseDur } from './yt.mjs';
import { mbSong } from './names.mjs';
import { APP_ARTISTS, EXTRA, LANGS, KINDS } from './seeds.mjs';

fs.mkdirSync('data', { recursive: true });
const QUICK = process.argv.includes('--quick');
const YEARS = process.argv.includes('--years');
const RAW_ONLY = process.argv.includes('--raw');   // stop after the candidate list: verification happens in later steps
const PAGES = QUICK ? 1 : 2;
const MB_MIN = +(process.env.MB_MIN || 60);
const NOW = new Date();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ऀ-෿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const OFFICIAL = /(t-series|t series|zee music|sony music|saregama|speed records|tips (official|music|punjabi|haryanvi|films)|times music|lahari|aditya music|think music|desi melodies|eros now|yash raj|universal music|warner|vevo|anand audio|jjust music|white hill|rhythm|geet mp3|amar audio|sur sagar|ptc punjabi|t-series regional|zee music company|tseries|venus|ultra bollywood|shemaroo|goldmines|gaana|jiosaavn|muzik247|vyrl|dharma|red ribbon|hungama|sa re ga ma|bhakti sagar|kk records|surinder films|panj-aab|chaar diwari|jass records|brown town|island records|republic records|atlantic records|columbia records|interscope|rca records|capitol|parlophone|big machine|spinnin|armada|ultra music|monstercat)/i;
const TOPIC = / - topic$/i;
const SPAM = /(jukebox|nonstop|non-stop|non stop|\b\d+\s*(hour|hr)s?\b|full album|playlist|top \d+|best of|mix \d{4}|1 hour|10 hours|status|ringtone|reaction|tutorial|karaoke|lyrics only|trailer|teaser|making of|behind the scenes|interview|live stream|podcast)/i;
const VARIANT = [['remix', /\b(remix|dj|bass boosted|club mix|edm|trap mix|dhol mix)\b/i], ['lofi', /\b(lofi|lo-fi|slowed|reverb|chill mix)\b/i], ['cover', /\b(cover|recreat|unplugged|acoustic|reprise|version)\b/i], ['mashup', /\bmashup\b/i], ['instr', /\b(instrumental|bgm|ringtone|karaoke)\b/i]];

// ---- artist lookup (names from the app lists + extras) ----
const allArtists = new Map(); // norm -> {name, langs:Set}
for (const [lang, arr] of Object.entries(APP_ARTISTS)) for (const n of arr) add(n, lang);
for (const [lang, arr] of Object.entries(EXTRA)) for (const n of arr) add(n, lang);
function add(name, lang) { const k = norm(name); if (!k) return; if (!allArtists.has(k)) allArtists.set(k, { name, langs: new Set() }); allArtists.get(k).langs.add(lang); }
const artistKeys = [...allArtists.keys()].sort((a, b) => b.length - a.length);
const aliasFix = { 'honey singh': 'yo yo honey singh', 'a r rahman': 'a r rahman', 'ar rahman': 'a r rahman', 'sidhu moosewala': 'sidhu moose wala', 'harrdy sandhu': 'hardy sandhu', 'khesari lal yadav': 'khesari lal', 'anirudh ravichander': 'anirudh', 'thaman s': 'thaman', 'ajay atul': 'ajay-atul' };
// names that are also ordinary words: only trusted when the CHANNEL carries the name
const AMBIG = new Set(['divine','king','kd','kaka','shubh','queen','sia','drake','adele','pritam','pandavaas','nachiketa','keeravani','papon','mukesh','kk']);
// one canonical spelling per artist
const CANON = { 'thaman s': 'Thaman', 'khesari lal yadav': 'Khesari Lal', 'ajay atul': 'Ajay-Atul', 'dinesh lal yadav nirahua': 'Nirahua', 'honey singh': 'Yo Yo Honey Singh', 'anirudh ravichander': 'Anirudh', 'harrdy sandhu': 'Hardy Sandhu', 'm m keeravani': 'Keeravani', 'pramod premi yadav': 'Pramod Premi', 'antra singh priyanka': 'Priyanka Singh', 'a r rahman': 'A. R. Rahman', 'sonu nigam marathi': 'Sonu Nigam', 'sid sriram': 'Sid Sriram', 'raju punjabi': 'Raju Punjabi' };
function findArtists(title, channel) {
  const t = ' ' + norm(title) + ' ', c = ' ' + norm(channel.replace(TOPIC, '')) + ' ';
  const out = new Set();
  for (const k of artistKeys) {
    const inT = t.includes(' ' + k + ' '), inC = c.includes(' ' + k + ' ');
    if (!inT && !inC) continue;
    if (AMBIG.has(k) && !inC) continue;
    out.add(CANON[k] || allArtists.get(k).name);
  }
  return [...out].slice(0, 3);
}
// explicit language words in title/channel beat the language we searched with
const LANGWORDS = [['telugu', /\btelugu\b/i], ['tamil', /\btamil\b/i], ['bhojpuri', /\bbhojpuri\b/i], ['haryanvi', /\bharyanvi\b|\bharyanavi\b/i], ['punjabi', /\bpunjabi\b/i], ['marathi', /\bmarathi\b/i], ['gujarati', /\bgujarati\b/i], ['bengali', /\bbengali\b|\bbangla\b/i], ['himachali', /\bhimachali\b|\bpahari\b/i], ['uk07', /\bgarhwali\b|\bkumaoni\b|\buttarakhand/i]];

// ---- collect ----
const raw = new Map(); // id -> record
let searches = 0, failedSearches = 0;
async function run(q, ctx, pages = PAGES) {
  searches++;
  let r; try { r = await search(q, { pages }); } catch (e) { r = null; }
  if (!r || !r.items.length) { await sleep(1500); try { r = await search(q, { pages }); } catch (e) { r = null; } }
  if (!r || !r.items.length) { failedSearches++; return 0; }
  let n = 0;
  let rank = 0;
  for (const it of r.items) {
    rank++;
    if (!it.id) continue;
    let rec = raw.get(it.id);
    if (!rec) { rec = { id: it.id, title: it.title || '', ch: it.channel || '', views: parseViews(it.views), age: parseAgeDays(it.age), dur: parseDur(it.dur), langs: new Set(), kinds: new Set(), seeds: new Set() }; raw.set(it.id, rec); n++; }
    if (ctx.artist) {
      if (norm((it.title || '') + ' ' + (it.channel || '')).includes(norm(ctx.artist))) { rec.seeds.add(ctx.artist); rec.langs.add(ctx.lang); }
      else if (rank <= 20) { (rec.prob || (rec.prob = new Set())).add(ctx.artist); rec.langs.add(ctx.lang); }   // YouTube ranked it for this artist, name not in the title: "probable", confirmed later
      continue;
    }
    if (ctx.lang) rec.langs.add(ctx.lang);
    if (ctx.kind) rec.kinds.add(ctx.kind);
  }
  return n;
}
let okRuns = 0;
async function pool(tasks, conc) {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: conc }, async () => {
    while (i < tasks.length) { const t = tasks[i++]; await t(); if (done === 11 && raw.size === 0) { console.error('First 12 searches returned nothing: YouTube is blocking this runner. Stopping.'); process.exit(2); } if (++done % 50 === 0) log('searches', done + '/' + tasks.length, 'raw', raw.size); await sleep(400); }
  }));
}

const tasks = [];
for (const [lang, L] of Object.entries(LANGS)) {
  for (const [kind, K] of Object.entries(KINDS)) for (const q of (QUICK ? K.q.slice(0, 1) : K.q)) tasks.push(() => run(`${L.word} ${q}`, { lang, kind }));
}
const seedArtists = new Map(); // name -> Set(lang)
for (const [lang, arr] of Object.entries(APP_ARTISTS)) for (const n of arr) { (seedArtists.get(n) || seedArtists.set(n, new Set()).get(n)).add(lang); }
for (const [lang, arr] of Object.entries(EXTRA)) for (const n of arr) { (seedArtists.get(n) || seedArtists.set(n, new Set()).get(n)).add(lang); }
for (const [name, langs] of seedArtists) for (const lang of langs) {
  const w = (lang === 'hindi' || lang === 'english') ? '' : ' ' + lang.replace('himachali', 'himachali pahari').replace('uk07', 'garhwali');
  tasks.push(() => run(`${name}${w} songs`, { lang, artist: name }, QUICK ? 1 : 3));
  if (!QUICK) tasks.push(() => run(`${name}${w} official video`, { lang, artist: name }));
}
log('tasks', tasks.length, QUICK ? '(quick)' : '');
await pool(tasks, 1);
log('raw videos', raw.size, 'searches', searches, 'failed', failedSearches);

// ---- filter ----
const drop = { dur: 0, spam: 0, lowQuality: 0, noTitle: 0 };
let kept = [];
for (const r of raw.values()) {
  if (!r.title) { drop.noTitle++; continue; }
  if (r.dur < 110 || r.dur > 600) { drop.dur++; continue; }
  if (SPAM.test(r.title)) { drop.spam++; continue; }
  const official = OFFICIAL.test(r.ch) || TOPIC.test(r.ch);
  const arts = findArtists(r.title, r.ch);
  const ownChannel = arts.some(a => norm(r.ch).includes(norm(a)));
  const strong = r.views >= 2e6;               // 20 lakh+ views
  const okay = r.views >= 1e6 && arts.length;  // unknown channel: needs 10 lakh+ views AND a known artist in the title
  if (!(official || ownChannel || strong || okay)) { drop.lowQuality++; continue; }
  r.official = official || ownChannel; r.arts = arts; kept.push(r);
}
log('after filter', kept.length, JSON.stringify(drop));

// ---- verify playable in an embed (oEmbed answers 200 only for videos that can be embedded) ----
const bad = new Set(); let oe = 0;
async function oembed(r) {
  for (let t = 0; t < 2; t++) {
    try {
      const res = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + r.id));
      if (res.status === 200) { const j = await res.json(); r.author = j.author_name; r.otitle = j.title; return; }
      if (res.status === 401 || res.status === 403 || res.status === 404) { bad.add(r.id); return; }
    } catch (e) {}
    await sleep(800);
  }
}
{ let i = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (i < kept.length) { const r = kept[i++]; await oembed(r); if (++oe % 500 === 0) log('oembed', oe + '/' + kept.length, 'blocked', bad.size); } })); }
kept = kept.filter(r => !bad.has(r.id));
log('embeddable', kept.length, 'blocked', bad.size);

// ---- tag ----
function songName(title) {
  let t = title.replace(/\((official|full|video|lyrical|lyric|audio|song|hd|4k|8k)[^)]*\)|\[(official|full|video|lyrical|lyric|audio|song|hd|4k|8k)[^\]]*\]/gi, '').replace(/\b(official|full|video song|lyrical video|lyric video|hd|4k|8k|audio)\b/gi, '');
  t = t.split(/\s*[|]\s*/)[0].trim().replace(/^[-–:\s]+/, '').replace(/^(video|audio|song|new)\s*[-–:]\s*/i, '').replace(/#\S+/g, '');
  t = t.replace(/\s{2,}/g, ' ').replace(/[-–:,\s]+$/, '').trim();
  return t.length >= 3 ? t : title;
}
const recs = [];
for (const r of kept) {
  const kinds = new Set(r.kinds);
  kinds.delete('newhits'); kinds.delete('retro');            // these two are worked out from year/age below, not from search words
  for (const [k, K] of Object.entries(KINDS)) if (K.words.test(r.title)) { if (['party', 'dance', 'chill', 'sad', 'workout', 'wedding', 'devotional', 'rap', 'romantic', 'patriotic'].includes(k)) kinds.add(k); }
  let variant = 'original'; for (const [v, re] of VARIANT) if (re.test(r.title)) { variant = v; break; }
  const seedA = [...r.seeds].map(x => CANON[norm(x)] || x);
  const artists = [...new Set([...r.arts, ...seedA.filter(x => !AMBIG.has(norm(x)) || norm(r.ch).includes(norm(x)))])].slice(0, 3);
  if (!artists.length && TOPIC.test(r.ch)) artists.push(r.ch.replace(TOPIC, '').trim());
  const probable = !artists.length && r.prob ? [...r.prob].map(x => CANON[norm(x)] || x).filter(x => !AMBIG.has(norm(x))).slice(0, 1) : [];
  const ageD = r.age ?? 365 * 3;
  const upYear = NOW.getFullYear() - Math.round(ageD / 365);
  const energy = [...kinds].some(k => ['party', 'dance', 'workout', 'rap'].includes(k)) ? 'high' : [...kinds].some(k => ['sad', 'chill', 'devotional'].includes(k)) ? 'low' : 'mid';
  let langs = [...r.langs]; for (const [lg, re] of LANGWORDS) if (re.test(r.title + ' ' + r.ch)) { langs = [lg]; break; }
  if (!langs.length && !artists.length && !probable.length) continue;   // origin unknown: skip
  recs.push({ id: r.id, rt: r.otitle || r.title, t: songName(r.otitle || r.title), a: artists, pa: probable, ag: r.age ?? null, l: langs, k: [...kinds], v: variant, y: upYear, ys: 'upload', n: r.views, d: r.dur, ch: r.author || r.ch, off: r.official ? 1 : 0, e: energy });
}

// ---- dedupe the same song re-uploaded: keep the official / most viewed copy ----
const best = new Map();
for (const s of recs) {
  const key = norm(s.t).replace(/\b(official|video|song|lyrical|full)\b/g, '').trim() + '|' + norm(s.a[0] || s.ch) + '|' + s.v;
  const cur = best.get(key);
  if (!cur || (s.off - cur.off) * 1e9 + (s.n - cur.n) > 0) best.set(key, s);
}
let songs = [...best.values()];
log('after dedupe', songs.length, '(removed', recs.length - songs.length + ')');

if (RAW_ONLY) {
  for (const x of songs) { x.rt = x.rt; }
  fs.writeFileSync('data/raw.json', JSON.stringify({ built: NOW.toISOString(), count: songs.length, songs }));
  log('raw candidates written', songs.length);
  process.exit(0);
}
// ---- MusicBrainz: confirm artist + real release year (1 request/sec, time-boxed, cached across runs) ----
const CACHE = 'data/years-cache.json';
let cache = {}; try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch (e) {}
const asArr = v => Array.isArray(v) ? v : [v || 0, 0];
if (YEARS) {
  const t0 = Date.now(); let tried = 0, years = 0, confirmed = 0, mbFail = 0;
  const todo = songs.filter(s => (s.a[0] || s.pa[0]) && s.v === 'original').sort((x, y) => y.n - x.n);
  for (const s of todo) {
    const artist = s.a[0] || s.pa[0], mt = mbSong(s.rt, [...s.a, ...s.pa], s.ch), key = norm(mt) + '|' + norm(artist);
    if (key in cache) { const [y, c] = asArr(cache[key]); if (y) { s.y = y; s.ys = 'mb'; years++; } if (c && !s.a.length) { s.a = [artist]; s.pa = []; confirmed++; } continue; }
    if (Date.now() - t0 > MB_MIN * 60 * 1000) continue;
    tried++;
    try {
      const q = `recording:"${mt.replace(/["\\]/g, '')}" AND artist:"${artist.replace(/["\\]/g, '')}"`;
      let res = null;
      for (let t = 0; t < 3; t++) {
        res = await fetch('https://musicbrainz.org/ws/2/recording/?fmt=json&limit=6&query=' + encodeURIComponent(q), { headers: { 'user-agent': 'HookDeck/1.0 (https://github.com/dnegi446/hookdeck)' }, signal: AbortSignal.timeout(20000) });
        if (res.status !== 503 && res.status !== 429) break;
        await sleep(4000 * (t + 1));
      }
      if (res.status === 200) {
        mbFail = 0;
        const j = await res.json(); let yr = 0, conf = 0; const na = norm(artist);
        for (const rec of j.recordings || []) {
          if (rec.score < 90) continue;
          const credit = (rec['artist-credit'] || []).some(c => { const n = norm(c.name || c.artist?.name); return n && (n.includes(na) || na.includes(n)); });
          if (!credit) continue;
          conf = 1; const y = parseInt((rec['first-release-date'] || '').slice(0, 4));
          if (y > 1930 && y <= NOW.getFullYear() && (!yr || y < yr)) yr = y;
        }
        cache[key] = [yr, conf];
        if (yr) { s.y = yr; s.ys = 'mb'; years++; }
        if (conf && !s.a.length) { s.a = [artist]; s.pa = []; confirmed++; }
      } else if (++mbFail >= 25) { log('musicbrainz keeps refusing, stopping this phase'); break; }
    } catch (e) { if (++mbFail >= 25) break; }
    await sleep(1100);
  }
  fs.writeFileSync(CACHE, JSON.stringify(cache));
  log('musicbrainz: tried', tried, 'songs with real year', years, 'artists confirmed', confirmed, 'cache', Object.keys(cache).length);
}
// era from the (best known) year
for (const s of songs) s.era = s.y < 2000 ? 'retro' : s.y < 2010 ? '2000s' : s.y < 2020 ? '2010s' : '2020s';
const RETRO_ARTISTS = new Set(['kishore kumar','lata mangeshkar','mohammed rafi','asha bhosle','mukesh','kumar sanu','alka yagnik','udit narayan','hemanta mukherjee','sp balasubrahmanyam','ilaiyaraaja','gurdas maan','surjit bindrakhia','michael jackson','queen','abba','bee gees','elvis presley','mohan singh chauhan','anand shinde','vaishali samant','babbu maan'].map(norm));
const RETRO_WORDS = /\b(90s|80s|70s|60s|purane|puraane|evergreen|golden era|retro|old is gold|classic)\b/i;
for (const s of songs) {
  if (s.v === 'original' && (s.ys === 'mb' ? s.y <= 2004 : (s.a.some(x => RETRO_ARTISTS.has(norm(x))) || RETRO_WORDS.test(s.rt || s.t)))) s.k.push('retro');
  if (s.ys !== 'mb' && s.k.includes('retro') && s.a.some(x => RETRO_ARTISTS.has(norm(x)))) s.ys = 'hint';
  if (s.ag != null && s.ag <= 240 && s.n >= 1e6 && s.v === 'original') s.k.push('newhits');
  if (s.k.includes('retro')) { s.era = 'retro'; s.k = s.k.filter(x => x !== 'newhits'); }
}

// ---- write ----
songs.sort((a, b) => b.n - a.n);
fs.mkdirSync('data', { recursive: true });

fs.writeFileSync('data/catalogue.json', JSON.stringify({ built: NOW.toISOString(), count: songs.length, keys: 't=title a=artists pa=probable artist ag=age days l=languages k=kinds v=variant y=year ys=year source n=views d=seconds ch=channel off=official e=energy era', songs }));
const by = (f) => { const m = {}; for (const s of songs) for (const x of [].concat(f(s))) m[x] = (m[x] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const lines = [];
lines.push(`TOTAL ${songs.length}  (raw ${raw.size}, kept-by-quality ${kept.length + bad.size}, embeddable ${kept.length})`);
lines.push('LANG ' + by(s => s.l).map(x => x.join(':')).join(' '));
lines.push('KIND ' + by(s => s.k).map(x => x.join(':')).join(' '));
lines.push('VARIANT ' + by(s => s.v).map(x => x.join(':')).join(' '));
lines.push('ERA ' + by(s => s.era).map(x => x.join(':')).join(' '));
lines.push('WITH_ARTIST ' + songs.filter(s => s.a.length).length + '  PROBABLE_ONLY ' + songs.filter(s => !s.a.length && s.pa.length).length + '  NO_ARTIST ' + songs.filter(s => !s.a.length && !s.pa.length).length + '  OFFICIAL ' + songs.filter(s => s.off).length + '  REAL_YEAR ' + songs.filter(s => s.ys === 'mb').length);
lines.push('ARTISTS_DISTINCT ' + by(s => s.a).length);
lines.push('TOP_ARTISTS ' + by(s => s.a).slice(0, 40).map(x => x.join(':')).join(' '));
const perLK = {}; for (const s of songs) for (const l of s.l) for (const k of s.k) { const kk = l + '/' + k; perLK[kk] = (perLK[kk] || 0) + 1; }
lines.push('LANG/KIND ' + Object.entries(perLK).sort((a, b) => b[1] - a[1]).map(x => x.join(':')).join(' '));
fs.writeFileSync('data/report.txt', lines.join('\n') + '\n');
console.log(lines.join('\n'));
const sample = songs.filter((_, i) => i % Math.ceil(songs.length / 25) === 0).map(s => `SAMPLE ${s.id} | ${s.t} | ${s.a.join(', ') || (s.pa.length ? '?' + s.pa[0] : '-')} | ${s.l.join('+')} | ${s.k.join('+')} | ${s.v} | ${s.y}${s.ys === 'mb' ? '*' : ''} | ${s.n} | ${s.ch}`);
console.log(sample.join('\n'));
