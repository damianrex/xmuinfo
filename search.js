// Buscador de música: busca en YouTube y reproduce dentro de la app.
// Usa una clave de YouTube Data API que se guarda solo en este teléfono.

const YTKey = {
  get() { return localStorage.getItem('xmu:ytkey') || ''; },
  set(k) { localStorage.setItem('xmu:ytkey', k.trim()); },
  clear() { localStorage.removeItem('xmu:ytkey'); }
};

const decodeHTML = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };

async function ytSearch(q, max = 15) {
  const key = YTKey.get();
  if (!key) throw new Error('nokey');
  const params = new URLSearchParams({
    part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true',
    maxResults: String(max), regionCode: 'AR', relevanceLanguage: 'es', q, key
  });
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (r.status === 400 || r.status === 403) {
    const err = await r.json().catch(() => ({}));
    const reason = err?.error?.errors?.[0]?.reason || '';
    throw new Error(reason.includes('quota') ? 'quota' : 'badkey');
  }
  if (!r.ok) throw new Error('net');
  const data = await r.json();
  return (data.items || []).map(it => ({
    yt: it.id.videoId,
    title: decodeHTML(it.snippet.title),
    artist: decodeHTML(it.snippet.channelTitle.replace(/ - Topic$|VEVO$/, '')),
    image: it.snippet.thumbnails?.high?.url || it.snippet.thumbnails?.default?.url
  }));
}

const Search = {
  form: document.getElementById('music-search'),
  input: document.querySelector('#music-search input'),
  out: document.getElementById('search-results'),
  results: [],

  init() {
    this.form.addEventListener('submit', e => { e.preventDefault(); this.run(this.input.value.trim()); this.input.blur(); });
    this.input.addEventListener('input', () => { if (!this.input.value) this.close(); });
    this.out.addEventListener('click', e => this.onClick(e));
    this.out.addEventListener('submit', e => this.onKey(e));
  },

  open() {
    document.getElementById('music-styles').hidden = true;
    document.getElementById('music-list').hidden = true;
    this.out.hidden = false;
  },

  close() {
    this.out.hidden = true;
    this.out.innerHTML = '';
    document.getElementById('music-styles').hidden = false;
    document.getElementById('music-list').hidden = false;
  },

  keyForm(msg = '') {
    return `<form class="list-form" data-key-form>
      ${msg ? `<p class="warn">${msg}</p>` : ''}
      <label>Para buscar cualquier tema necesitás una <b>clave gratis de YouTube</b>.</label>
      <p>1. Con cualquier cuenta de Gmail entrá a <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank">YouTube Data API</a>, creá un proyecto y tocá <b>Habilitar</b>.<br>
      2. En <a href="https://console.cloud.google.com/apis/credentials" target="_blank">Credenciales</a> tocá <b>Crear credenciales → Clave de API</b>.<br>
      3. Copiala y pegala acá. Queda guardada solo en este teléfono.</p>
      <input class="search" name="key" placeholder="AIza..." autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="cta" type="submit">Guardar clave</button>
    </form>`;
  },

  async run(q) {
    if (!q) return this.close();
    this.open();
    if (!YTKey.get()) { this.pending = q; this.out.innerHTML = this.keyForm(); return; }
    this.out.innerHTML = UI.loading();
    try {
      this.results = await ytSearch(q);
      this.out.innerHTML = this.results.length ? `
        <h2>Resultados</h2>
        <ol class="list">${this.results.map((s, i) => `
          <li class="row" data-r="${i}">
            <img src="${s.image}" alt="" loading="lazy" class="wide">
            <div class="meta"><strong>${UI.esc(s.title)}</strong><span>${UI.esc(s.artist)}</span></div>
          </li>`).join('')}</ol>
        <button class="link" data-close>Volver a los estilos</button>`
        : '<p class="lead">No encontré nada con eso.</p><button class="link" data-close>Volver a los estilos</button>';
    } catch (e) {
      if (e.message === 'badkey') { YTKey.clear(); this.pending = q; this.out.innerHTML = this.keyForm('La clave no funcionó. Revisá que esté bien copiada y que YouTube Data API esté habilitada.'); }
      else if (e.message === 'quota') this.out.innerHTML = '<p class="lead">Llegaste al límite de búsquedas de hoy. Mañana se renueva.</p>';
      else this.out.innerHTML = UI.error('No se pudo buscar.', () => this.run(q));
    }
  },

  onKey(e) {
    if (!e.target.matches('[data-key-form]')) return;
    e.preventDefault();
    const k = e.target.key.value.trim();
    if (!/^AIza[\w-]{30,}$/.test(k)) return alertBox('Eso no parece una clave de YouTube. Empieza con "AIza".');
    YTKey.set(k);
    alertBox('Clave guardada.');
    this.run(this.pending || this.input.value.trim());
  },

  onClick(e) {
    if (e.target.closest('[data-close]')) { this.input.value = ''; return this.close(); }
    const row = e.target.closest('[data-r]');
    if (row) MusicPlayer.start(this.results, Number(row.dataset.r));
  }
};
