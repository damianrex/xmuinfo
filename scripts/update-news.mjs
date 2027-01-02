// Arma data/news.json con titulares recientes (Google Noticias, Argentina, en español).
import { readFile, writeFile } from 'node:fs/promises';

// Si un tema viene vacío (falla de red), se mantienen los titulares anteriores.
let prev = {};
try { prev = Object.fromEntries(JSON.parse(await readFile('data/news.json', 'utf8')).topics.map(t => [t.id, t.items])); } catch {}

const GN = 'hl=es-419&gl=AR&ceid=AR:es-419';
const TOPICS = [
  { id: 'ia', name: 'IA', url: `https://news.google.com/rss/search?q=%22inteligencia+artificial%22+OR+OpenAI+OR+ChatGPT+OR+Gemini+OR+Claude+when:1d&${GN}` },
  { id: 'tecno', name: 'Tecnología', url: `https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?${GN}` },
  { id: 'argentina', name: 'Argentina', url: `https://news.google.com/rss?${GN}`, backup: 'Argentina' },
  { id: 'mundo', name: 'Mundo', url: `https://news.google.com/rss/headlines/section/topic/WORLD?${GN}`, backup: 'internacional OR mundo' },
  { id: 'deportes', name: 'Deportes', url: `https://news.google.com/rss/headlines/section/topic/SPORTS?${GN}`, backup: 'fútbol OR deportes' }
];

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&').trim();
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]) : ''; };

const out = { updated: new Date().toISOString(), topics: [] };
for (const t of TOPICS) {
  try {
    const get = async url => (await fetch(url, { signal: AbortSignal.timeout(20000) })).text();
    let xml = await get(t.url);
    // Días flojos (feriados): los titulares de portada envejecen; se suma una búsqueda del último día.
    if (t.backup) {
      const recent = [...xml.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)].filter(([, d]) => Date.now() - new Date(d) < 36 * 3600e3).length;
      if (recent < 10) xml += await get(`https://news.google.com/rss/search?q=${encodeURIComponent(t.backup + ' when:1d')}&${GN}`).catch(() => '');
    }
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
      const source = tag(it, 'source');
      let title = tag(it, 'title');
      if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
      return { title, source, link: tag(it, 'link'), date: new Date(tag(it, 'pubDate')).toISOString() };
    }).filter(i => i.title && i.link)
      // Fuera los "titulares" que son solo el nombre de una sección ("Noticias Mundo", "Últimas noticias").
      .filter(i => i.title.split(/\s+/).length >= 4)
      .sort((a, b) => b.date.localeCompare(a.date));
    // Solo de las últimas 36 horas; en días flojos (feriados) completa con las de 48 h
    // y con las que ya teníamos, sin repetir. La app igual esconde las de más de 48 h.
    const within = h => i => Date.now() - new Date(i.date) < h * 3600e3;
    let fresh = items.filter(within(36));
    if (fresh.length < 10) {
      const seen = new Set();
      fresh = [...items, ...(prev[t.id] || [])].filter(within(48))
        .filter(i => { const k = i.title.toLowerCase(); return !seen.has(k) && seen.add(k); })
        .sort((a, b) => b.date.localeCompare(a.date));
    }
    fresh = fresh.slice(0, 40);
    out.topics.push({ id: t.id, name: t.name, items: fresh.length ? fresh : (prev[t.id] || []) });
    console.log(t.id, fresh.length);
  } catch (e) {
    console.warn(t.id, e.message);
    out.topics.push({ id: t.id, name: t.name, items: prev[t.id] || [] });
  }
}
await writeFile('data/news.json', JSON.stringify(out));
