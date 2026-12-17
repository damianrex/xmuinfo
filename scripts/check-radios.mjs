// Revisa que cada radio elegida a mano en radio.js responda con audio.
// Uso: node scripts/check-radios.mjs  (con NODE_USE_ENV_PROXY=1 detrás de un proxy)
import { readFile } from 'node:fs/promises';

const src = await readFile(new URL('../radio.js', import.meta.url), 'utf8');
const urls = new Set();
for (const m of src.matchAll(/https:\/\/[^'"`\s]+/g)) {
  const u = m[0];
  if (!/radio-browser|api\.|somafm\.com\/(songs|logos)/.test(u) && !u.includes('${')) urls.add(u);
}
for (const [, c] of src.matchAll(/SOMA\('([\w-]+)'/g)) urls.add(`https://ice1.somafm.com/${c}-128-mp3`);
for (const [, c] of src.matchAll(/RP\('([\w-]+)'/g)) urls.add(`https://stream.radioparadise.com/${c}-192`);
for (const [, c] of src.matchAll(/FIP\('([\w-]+)'/g)) urls.add(`https://icecast.radiofrance.fr/${c}-hifi.aac`);
for (const [, n] of src.matchAll(/NAC\((\d+)/g)) urls.add(`https://sa.mp3.icecast.magma.edge-access.net/sc_rad${n}`);

let bad = 0;
for (const u of urls) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(u, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (iPhone)' } });
    const type = r.headers.get('content-type') || '';
    const ok = r.ok && /audio|mpeg|aac|ogg|octet/.test(type);
    if (!ok) bad++;
    console.log(ok ? 'OK ' : 'MAL', r.status, type.padEnd(12), u);
    ctrl.abort();
  } catch (e) {
    bad++;
    console.log('MAL', e.name, u);
  } finally { clearTimeout(t); }
}
console.log(`${urls.size - bad}/${urls.size} radios OK`);
process.exitCode = bad ? 1 : 0;
