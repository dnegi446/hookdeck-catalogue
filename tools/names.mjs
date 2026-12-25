// Turn a messy YouTube title into the bare song name (for MusicBrainz lookups).
export const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ऀ-෿ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const JUNK = /\b(official|full|video|lyrical|lyric|audio|song|songs|hd|4k|8k|music|new|latest|remastered|remaster|version|with lyrics|visualizer|out now|film|movie)\b/gi;
export function mbSong(title, artists = [], channel = '') {
  let t = String(title || '').split('|')[0];
  t = t.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/#\S+/g, ' ');
  t = t.replace(/\b(ft|feat|featuring)\b\.?.*$/i, ' ').replace(/\bfeat\b.*$/i, ' ');
  const known = [...artists, String(channel).replace(/vevo$/i, '').replace(/ - topic$/i, '')].map(norm).filter(Boolean);
  const ns = x => norm(x).replace(/ /g, '');
  const hasArtist = p => { const n = ns(p); return n.length > 2 && known.some(k => k && (n.includes(ns(k)) || ns(k).includes(n))); };
  let parts = t.split(/\s+[-–]\s+|\s*:\s+/).map(x => x.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const flags = parts.map(hasArtist);
    const keep = parts.filter((_, i) => !flags[i]);
    if (keep.length === 1) parts = keep;
    else if (!keep.length) parts = [parts[parts.length - 1]];
    else parts = [keep[0]];                                  // "Song - Movie": song first
  }
  let s = parts[0] || t;
  for (const a of artists) s = s.replace(new RegExp('\\b' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'), ' ');
  s = s.replace(JUNK, ' ').replace(/[-–:,]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return s.length >= 2 ? s : String(title || '').trim();
}

export const CANON = { 'thaman s': 'Thaman', 'khesari lal yadav': 'Khesari Lal', 'ajay atul': 'Ajay-Atul', 'dinesh lal yadav nirahua': 'Nirahua', 'honey singh': 'Yo Yo Honey Singh', 'anirudh ravichander': 'Anirudh', 'harrdy sandhu': 'Hardy Sandhu', 'm m keeravani': 'Keeravani', 'pramod premi yadav': 'Pramod Premi', 'antra singh priyanka': 'Priyanka Singh', 'a r rahman': 'A. R. Rahman', 'ar rahman': 'A. R. Rahman', 'sidhu moosewala': 'Sidhu Moose Wala', 'sp balasubrahmanyam': 'SP Balasubrahmanyam', 's p balasubrahmanyam': 'SP Balasubrahmanyam', 'jubin nautiyal': 'Jubin Nautiyal', 'badshah': 'Badshah', 'ap dhillon': 'AP Dhillon', 'karan aujla': 'Karan Aujla', 'neha kakkar': 'Neha Kakkar', 'mika singh': 'Mika Singh', 'diljit dosanjh': 'Diljit Dosanjh' };
