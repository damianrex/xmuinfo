// Radio: emisoras de Argentina en vivo (radio-browser.info, gratis y sin clave).

const RADIO_SERVERS = ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info', 'https://fi1.api.radio-browser.info'];

async function radioAPI(path) {
  for (const base of RADIO_SERVERS) {
    try {
      const r = await fetch(base + path, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return await r.json();
    } catch {}
  }
  throw new Error('radio');
}

const Favs = {
  all() { return JSON.parse(localStorage.getItem('xmu:radiofavs') || '[]'); },
  has(id) { return this.all().some(s => s.id === id); },
  toggle(st) {
    const list = this.all();
    const i = list.findIndex(s => s.id === st.id);
    i >= 0 ? list.splice(i, 1) : list.unshift(st);
    localStorage.setItem('xmu:radiofavs', JSON.stringify(list));
  }
};

const Radio = {
  el: document.getElementById('radio-list'),
  input: document.getElementById('radio-search'),
  stations: [],

  init() {
    this.el.addEventListener('click', e => this.onClick(e));
    let t;
    this.input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => this.load(this.input.value.trim()), 400);
    });
    this.load('');
  },

  map(s) {
    return {
      id: s.stationuuid,
      name: s.name.trim(),
      url: s.url_resolved,
      logo: s.favicon && s.favicon.startsWith('https') ? s.favicon : '',
      tags: (s.tags || '').split(',').filter(Boolean).slice(0, 2).join(' · '),
      city: s.state || ''
    };
  },

  async load(q) {
    this.el.innerHTML = UI.loading();
    try {
      const params = new URLSearchParams({
        countrycode: 'AR', hidebroken: 'true', order: 'clickcount', reverse: 'true', limit: '80'
      });
      if (q) params.set('name', q);
      const data = await radioAPI(`/json/stations/search?${params}`);
      // Solo https: el iPhone bloquea audio http dentro de una app segura.
      const seen = new Set();
      this.stations = data.map(s => this.map(s))
        .filter(s => s.url?.startsWith('https') && !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()));
      this.render(q);
    } catch {
      this.el.innerHTML = UI.error('No se pudieron cargar las radios.', () => this.load(q));
    }
  },

  tile(s) {
    const fav = Favs.has(s.id);
    return `<li class="row station" data-st="${s.id}">
      <span class="logo">${s.logo ? `<img src="${UI.esc(s.logo)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${UI.esc(s.name.slice(0, 2).toUpperCase())}</b></span>
      <div class="meta"><strong>${UI.esc(s.name)}</strong><span>${UI.esc([s.city, s.tags].filter(Boolean).join(' · '))}</span></div>
      <button class="fav ${fav ? 'on' : ''}" data-fav="${s.id}" aria-label="Favorita">${fav ? '★' : '☆'}</button>
    </li>`;
  },

  render(q) {
    const favs = Favs.all();
    this.el.innerHTML = `
      ${!q && favs.length ? `<h2>Tus favoritas</h2><ol class="list">${favs.map(s => this.tile(s)).join('')}</ol>` : ''}
      <h2>${q ? 'Resultados' : 'Más escuchadas'}</h2>
      ${this.stations.length ? `<ol class="list">${this.stations.map(s => this.tile(s)).join('')}</ol>`
        : '<p class="lead">No encontré radios con ese nombre.</p>'}`;
  },

  find(id) { return this.stations.find(s => s.id === id) || Favs.all().find(s => s.id === id); },

  onClick(e) {
    const fav = e.target.closest('[data-fav]');
    if (fav) {
      Favs.toggle(this.find(fav.dataset.fav));
      return this.render(this.input.value.trim());
    }
    const row = e.target.closest('[data-st]');
    if (!row) return;
    const s = this.find(row.dataset.st);
    Player.play({ src: s.url, title: s.name, subtitle: 'Radio en vivo', artwork: s.logo, live: true });
    // Avisa a radio-browser que se escuchó (mejora el ranking).
    fetch(`${RADIO_SERVERS[0]}/json/url/${s.id}`).catch(() => {});
  }
};
