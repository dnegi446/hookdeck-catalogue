const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0 Safari/537.36', 'accept-language': 'en-IN,en;q=0.9' };
for (const q of ['khair nirvair pannu jassi x song singer language', 'ankhaan himmat sandhu song singer language']) {
  for (const [n, u, sp] of [['bing', 'https://www.bing.com/search?q=', 'class="b_algo"'], ['ddg', 'https://html.duckduckgo.com/html/?q=', 'class="result__body']]) {
    const r = await fetch(u + encodeURIComponent(q), { headers: UA }); const h = await r.text(); const bl = h.split(sp).slice(1, 11);
    console.log('R', n, q.slice(0, 20), r.status, h.length, 'blocks', bl.length);
    bl.slice(0, 3).forEach((b, i) => console.log('R  ', n, i, b.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 220)));
    await new Promise(r => setTimeout(r, 2000));
  }
}
