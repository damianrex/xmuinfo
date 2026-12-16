// Arma data/music.json con los rankings de Apple y busca cada canción en YouTube.
// Corre solo en GitHub Actions. La clave va en el secreto YT_API_KEY.
import { readFile, writeFile } from 'node:fs/promises';

const COUNTRIES = ['ar', 'mx', 'es', 'co', 'cl', 'us', 'gb', 'ca', 'au', 'de', 'fr', 'br']; // Argentina primero
const MAX_SEARCHES = Number(process.env.MAX_SEARCHES || 30); // 100 unidades c/u, cuota diaria 10.000
const KEY = process.env.YT_API_KEY;
const NEW_DAYS = 60;

// genreId de Apple -> estilo de la app
const STYLE_OF = { 12: 'latina', 14: 'pop', 21: 'rock', 20: 'rock', 18: 'hiphop', 7: 'electronica', 17: 'electronica', 15: 'rnb', 6: 'country' };

const read = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
const cache = await read('data/yt-cache.json', {});

const songs = new Map();
for (const c of COUNTRIES) {
  let r;
  for (let i = 0; i < 3; i++) {
    r = await fetch(`https://rss.marketingtools.apple.com/api/v2/${c}/music/most-played/100/songs.json`, { signal: AbortSignal.timeout(20000) }).catch(() => ({ ok: false, status: "timeout" }));
    if (r.ok) break;
    await new Promise(ok => setTimeout(ok, 3000));
  }
  if (!r.ok) { console.warn(c, r.status); continue; }
  const { feed } = await r.json();
  feed.results.forEach((s, i) => {
    const g = s.genres.find(g => g.genreId !== '34');
    const prev = songs.get(s.id);
    if (prev) { prev.charts[c] = i + 1; return; }
    songs.set(s.id, {
      id: s.id,
      title: s.name,
      artist: s.artistName,
      image: s.artworkUrl100.replace('100x100bb', '400x400bb'),
      released: s.releaseDate,
      style: STYLE_OF[g?.genreId] || 'otros',
      charts: { [c]: i + 1 }
    });
  });
}

// Puntaje: Argentina pesa más; luego el resto.
const score = s => Object.entries(s.charts).reduce((a, [c, pos]) => a + (101 - pos) * (c === 'ar' ? 3 : 1), 0);
const list = [...songs.values()].map(s => ({ ...s, score: score(s) })).sort((a, b) => b.score - a.score);

// Buscar en YouTube primero las de Argentina y las nuevas.
const cutoff = Date.now() - NEW_DAYS * 864e5;
const priority = [...list].sort((a, b) =>
  (b.charts.ar ? 2 : 0) + (new Date(b.released) > cutoff ? 1 : 0) - ((a.charts.ar ? 2 : 0) + (new Date(a.released) > cutoff ? 1 : 0)));

let searches = 0;
if (KEY) {
  for (const s of priority) {
    if (cache[s.id] || searches >= MAX_SEARCHES) continue;
    const q = encodeURIComponent(`${s.title} ${s.artist} audio`);
    const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=1&q=${q}&key=${KEY}`);
    searches++;
    if (!r.ok) { console.warn('youtube', r.status, await r.text()); break; }
    const v = (await r.json()).items?.[0]?.id?.videoId;
    if (v) cache[s.id] = v;
  }
} else console.warn('Sin YT_API_KEY: no se buscan videos.');

const out = list.map(({ score, ...s }) => ({ ...s, yt: cache[s.id] || null }));
await writeFile('data/music.json', JSON.stringify({ updated: new Date().toISOString(), songs: out }));
await writeFile('data/yt-cache.json', JSON.stringify(cache, null, 0));
console.log(`${out.length} canciones, ${out.filter(s => s.yt).length} con video, ${searches} búsquedas`);
