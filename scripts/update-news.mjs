// Arma data/news.json con titulares recientes (Google Noticias, Argentina, en español).
import { readFile, writeFile } from 'node:fs/promises';

// Si un tema viene vacío (falla de red), se mantienen los titulares anteriores.
let prev = {};
try { prev = Object.fromEntries(JSON.parse(await readFile('data/news.json', 'utf8')).topics.map(t => [t.id, t.items])); } catch {}

const GN = 'hl=es-419&gl=AR&ceid=AR:es-419';
const TOPICS = [
  { id: 'ia', name: 'IA', url: `https://news.google.com/rss/search?q=%22inteligencia+artificial%22+OR+OpenAI+OR+ChatGPT+OR+Gemini+OR+Claude+when:1d&${GN}` },
  { id: 'tecno', name: 'Tecnología', url: `https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?${GN}` },
  { id: 'argentina', name: 'Argentina', url: `https://news.google.com/rss?${GN}` },
  { id: 'mundo', name: 'Mundo', url: `https://news.google.com/rss/headlines/section/topic/WORLD?${GN}` },
  { id: 'deportes', name: 'Deportes', url: `https://news.google.com/rss/headlines/section/topic/SPORTS?${GN}` }
];

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&amp;/g, '&').trim();
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]) : ''; };

const out = { updated: new Date().toISOString(), topics: [] };
for (const t of TOPICS) {
  try {
    const r = await fetch(t.url, { signal: AbortSignal.timeout(20000) });
    const xml = await r.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
      const source = tag(it, 'source');
      let title = tag(it, 'title');
      if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -source.length - 3);
      return { title, source, link: tag(it, 'link'), date: new Date(tag(it, 'pubDate')).toISOString() };
    }).filter(i => i.title && i.link)
      .filter(i => Date.now() - new Date(i.date) < 36 * 3600e3) // solo de las últimas 36 horas
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
    out.topics.push({ id: t.id, name: t.name, items: items.length ? items : (prev[t.id] || []) });
    console.log(t.id, items.length);
  } catch (e) {
    console.warn(t.id, e.message);
    out.topics.push({ id: t.id, name: t.name, items: prev[t.id] || [] });
  }
}
await writeFile('data/news.json', JSON.stringify(out));
