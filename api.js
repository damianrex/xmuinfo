// Datos de Apple (rankings de Argentina). Todo gratis y sin clave.
// Se intenta fetch normal y, si el navegador lo bloquea por CORS, JSONP.

const COUNTRY = 'ar';

function jsonp(url) {
  return new Promise((resolve, reject) => {
    const cb = `__xmu${Date.now()}${Math.floor(Math.random() * 1e6)}`;
    const s = document.createElement('script');
    const done = () => { delete window[cb]; s.remove(); clearTimeout(t); };
    const t = setTimeout(() => { done(); reject(new Error('timeout')); }, 12000);
    window[cb] = data => { done(); resolve(data); };
    s.onerror = () => { done(); reject(new Error('jsonp')); };
    s.src = url + (url.includes('?') ? '&' : '?') + `callback=${cb}`;
    document.head.appendChild(s);
  });
}

async function getJSON(url) {
  const key = `xmu:cache:${url}`;
  const cached = JSON.parse(sessionStorage.getItem(key) || 'null');
  if (cached && Date.now() - cached.t < 30 * 60 * 1000) return cached.d;
  let data;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
  } catch {
    data = await jsonp(url);
  }
  try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d: data })); } catch {}
  return data;
}

const big = img => (img || '').replace(/\/\d+x\d+(bb)?\.(jpg|png)$/, '/400x400bb.jpg');

function parseFeed(data) {
  const entries = data?.feed?.entry || [];
  return (Array.isArray(entries) ? entries : [entries]).map(e => ({
    id: e.id?.attributes?.['im:id'],
    title: e['im:name']?.label,
    artist: e['im:artist']?.label,
    image: big(e['im:image']?.at(-1)?.label),
    released: e['im:releaseDate']?.label ? new Date(e['im:releaseDate'].label) : null,
    genre: e.category?.attributes?.label
  }));
}

const API = {
  async topPodcasts(genreId) {
    const g = genreId ? `/genre=${genreId}` : '';
    return parseFeed(await getJSON(`https://itunes.apple.com/${COUNTRY}/rss/toppodcasts/limit=50${g}/json`));
  },

  async searchPodcasts(term) {
    const data = await getJSON(`https://itunes.apple.com/search?media=podcast&entity=podcast&limit=40&country=${COUNTRY}&term=${encodeURIComponent(term)}`);
    return (data.results || []).map(r => ({
      id: String(r.collectionId), title: r.collectionName, artist: r.artistName,
      image: big(r.artworkUrl600 || r.artworkUrl100), genre: r.primaryGenreName
    }));
  },

  async episodes(podcastId) {
    const data = await getJSON(
      `https://itunes.apple.com/lookup?id=${podcastId}&country=${COUNTRY}&media=podcast&entity=podcastEpisode&limit=30`
    );
    return (data.results || [])
      .filter(r => r.wrapperType === 'podcastEpisode' && r.episodeUrl)
      .map(r => ({
        id: String(r.trackId),
        title: r.trackName,
        podcast: r.collectionName,
        url: r.episodeUrl,
        date: new Date(r.releaseDate),
        minutes: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 60000) : null,
        image: big(r.artworkUrl600 || r.artworkUrl160)
      }));
  }
};
