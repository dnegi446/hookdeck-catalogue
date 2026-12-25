const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36', 'accept-language': 'en-IN,en;q=0.9' };
const tests = [
  ['ddg-html', 'https://html.duckduckgo.com/html/?q=', 'ankhaan himmat sandhu song language singer'],
  ['ddg-lite', 'https://lite.duckduckgo.com/lite/?q=', 'ankhaan himmat sandhu song language singer'],
  ['bing', 'https://www.bing.com/search?q=', 'ankhaan himmat sandhu song language singer'],
  ['brave', 'https://search.brave.com/search?q=', 'ankhaan himmat sandhu song language singer'],
  ['itunes-kw', 'https://itunes.apple.com/search?country=IN&entity=song&limit=10&term=', 'khair'],
  ['yt-search', 'https://www.youtube.com/results?search_query=', 'khair nirvair pannu topic']
];
for (const [n, u, q] of tests) {
  try { const r = await fetch(u + encodeURIComponent(q), { headers: UA, signal: AbortSignal.timeout(20000) }); const t = await r.text();
    const txt = t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    console.log('P', n, r.status, t.length, '|', txt.slice(0, 400)); } catch (e) { console.log('P', n, 'ERR', String(e).slice(0, 80)); }
  await new Promise(r => setTimeout(r, 1500));
}
