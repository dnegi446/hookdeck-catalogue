import fs from 'node:fs';
import { getHtml, parseData, sleep } from './yt.mjs';
const ids = JSON.parse(fs.readFileSync(new URL('./probe-ids.json', import.meta.url)));
const { html } = await getHtml('https://www.youtube.com/'); const { key, ver } = parseData(html);
const H = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36', 'accept-language': 'en-IN,en;q=0.9', cookie: 'CONSENT=YES+cb; SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg', 'content-type': 'application/json' };
const ctx = { client: { clientName: 'WEB', clientVersion: ver, hl: 'en', gl: 'IN' } };
function* walk(o, path = '') { if (!o || typeof o !== 'object') return; yield [path, o]; for (const k in o) yield* walk(o[k], path + '/' + k); }
for (const it of ids) {
  // A) next
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/next?key=' + key, { method: 'POST', headers: H, body: JSON.stringify({ context: ctx, videoId: it.id }), signal: AbortSignal.timeout(25000) });
    const j = await r.json();
    const rows = [];
    for (const [p, o] of walk(j)) {
      if (o.videoAttributeViewModel) { const v = o.videoAttributeViewModel; rows.push('ATTR ' + JSON.stringify([v.title, v.subtitle, v.secondarySubtitle?.content]).slice(0, 200)); }
      if (o.carouselLockupRenderer) rows.push('CAROUSEL ' + JSON.stringify(o.carouselLockupRenderer.infoRows?.map(r => [r.infoRowRenderer?.title?.simpleText, r.infoRowRenderer?.defaultMetadata?.simpleText || r.infoRowRenderer?.defaultMetadata?.runs?.map(x => x.text).join('')])).slice(0, 300));
      if (o.metadataRowRenderer) rows.push('MROW ' + JSON.stringify([o.metadataRowRenderer.title?.simpleText, o.metadataRowRenderer.contents?.[0]?.simpleText || o.metadataRowRenderer.contents?.[0]?.runs?.map(x => x.text).join('')]).slice(0, 200));
    }
    const desc = [...walk(j)].find(([p, o]) => o.attributedDescription)?.[1]?.attributedDescription?.content || '';
    console.log('NEXT', it.t.slice(0, 28), '| status', r.status, '| rows', rows.length, '|', rows.slice(0, 5).join(' || '), '| DESC', desc.slice(0, 260).replace(/\n/g, ' / '));
  } catch (e) { console.log('NEXT', it.t.slice(0, 28), 'ERR', e.message); }
  // B) player
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/player?key=' + key, { method: 'POST', headers: H, body: JSON.stringify({ context: ctx, videoId: it.id }), signal: AbortSignal.timeout(25000) });
    const j = await r.json(); const mf = j.microformat?.playerMicroformatRenderer || {};
    console.log('PLAYER', it.t.slice(0, 28), '| status', j.playabilityStatus?.status, '| embed', j.playabilityStatus?.playableInEmbed, '| publish', mf.publishDate, '| cat', mf.category, '| desc', (j.videoDetails?.shortDescription || '').slice(0, 160).replace(/\n/g, ' / '));
  } catch (e) { console.log('PLAYER', it.t.slice(0, 28), 'ERR', e.message); }
  await sleep(700);
}
// C) iTunes
for (const it of ids.slice(0, 8)) {
  try {
    const r = await fetch('https://itunes.apple.com/search?entity=song&limit=4&country=IN&term=' + encodeURIComponent(it.t.split(/[-|(:]/)[0] + ' ' + it.a), { signal: AbortSignal.timeout(20000) });
    const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch {}
    console.log('ITUNES', it.t.slice(0, 24), '/', it.a, '| status', r.status, '|', JSON.stringify((j.results || []).map(x => [x.trackName, x.artistName, x.primaryGenreName, (x.releaseDate || '').slice(0, 10), x.collectionName?.slice(0, 20)])).slice(0, 380));
  } catch (e) { console.log('ITUNES', it.t.slice(0, 24), 'ERR', e.message); }
  await sleep(3200);
}
// D) MusicBrainz release language
const UA = { 'user-agent': 'HookDeck/1.0 (https://github.com/dnegi446/hookdeck)' };
for (const [t, a] of [['Tum Hi Ho', 'Arijit Singh'], ['Excuses', 'AP Dhillon'], ['Vaathi Coming', 'Anirudh Ravichander']]) {
  try {
    const r = await fetch('https://musicbrainz.org/ws/2/recording/?fmt=json&limit=2&query=' + encodeURIComponent(`recording:"${t}" AND artist:"${a}"`), { headers: UA, signal: AbortSignal.timeout(20000) });
    const j = r.ok ? await r.json() : {}; const rec = j.recordings?.[0];
    console.log('MB1', t, r.status, JSON.stringify(rec ? [rec.title, rec['first-release-date'], rec.releases?.slice(0, 2).map(x => [x.id, x.title])] : null).slice(0, 300));
    const rid = rec?.releases?.[0]?.id;
    if (rid) { await sleep(1300); const r2 = await fetch('https://musicbrainz.org/ws/2/release/' + rid + '?fmt=json', { headers: UA, signal: AbortSignal.timeout(20000) }); const j2 = r2.ok ? await r2.json() : {}; console.log('MB2', t, r2.status, JSON.stringify(j2['text-representation']), j2.country, j2.date); }
  } catch (e) { console.log('MB', t, 'ERR', e.message); }
  await sleep(1300);
}
