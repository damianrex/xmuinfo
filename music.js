// Música: radios de pura música por estilo, de cualquier país.
// Arriba van las elegidas sin anuncios (SomaFM y Radio Paradise, mantenidas por sus oyentes);
// abajo, las más votadas de ese estilo en radio-browser.info.

const SOMA = (id, name, desc) => ({ id: `soma-${id}`, name, desc, url: `https://ice1.somafm.com/${id}-128-mp3`, noAds: true });
const RP = (id, name, desc) => ({ id: `rp-${id}`, name, desc, url: `https://stream.radioparadise.com/${id}-192`, noAds: true });

const GENRES = [
  { id: 'mix', name: 'De todo', tags: ['top 40', 'hits'], picks: [
    RP('mp3', 'Radio Paradise', 'Rock, pop y de todo, elegido a mano'),
    RP('global', 'Radio Paradise Global', 'Música de todo el mundo'),
    SOMA('indiepop', 'Indie Pop Rocks', 'Indie y pop alternativo'),
    SOMA('poptron', 'PopTron', 'Electropop y synthpop')
  ]},
  { id: 'trap', name: 'Trap', tags: ['trap'], picks: [
    SOMA('fluid', 'Fluid', 'Hip-hop instrumental y beats')
  ]},
  { id: 'reggaeton', name: 'Reggaetón', tags: ['reggaeton', 'urbano'], picks: [] },
  { id: 'rock', name: 'Rock', tags: ['rock'], picks: [
    RP('rock', 'Radio Paradise Rock', 'Rock clásico y nuevo, sin cortes'),
    SOMA('bagel', 'BAGeL Radio', 'Rock alternativo'),
    SOMA('metal', 'Metal Detector', 'Metal'),
    SOMA('seventies', 'Left Coast 70s', 'Rock de los 70')
  ]},
  { id: 'rocknacional', name: 'Rock nacional', tags: ['rock nacional', 'rock argentino', 'rock en español'], picks: [] },
  { id: 'pop', name: 'Pop', tags: ['pop'], picks: [
    SOMA('indiepop', 'Indie Pop Rocks', 'Indie y pop alternativo'),
    SOMA('u80s', 'Underground 80s', 'Pop y new wave de los 80')
  ]},
  { id: 'electronica', name: 'Electrónica', tags: ['electronic', 'house', 'techno'], picks: [
    SOMA('beatblender', 'Beat Blender', 'Deep house y downtempo'),
    SOMA('thetrip', 'The Trip', 'Progressive house y trance'),
    SOMA('defcon', 'DEF CON Radio', 'Electrónica para concentrarse'),
    SOMA('cliqhop', 'cliqhop idm', 'IDM y electrónica experimental')
  ]},
  { id: 'hiphop', name: 'Hip-Hop', tags: ['hip hop', 'hiphop', 'rap'], picks: [
    SOMA('fluid', 'Fluid', 'Hip-hop instrumental y beats')
  ]},
  { id: 'chill', name: 'Chill', tags: ['chillout', 'lounge'], picks: [
    SOMA('groovesalad', 'Groove Salad', 'Chill y downtempo, la más escuchada de SomaFM'),
    RP('mellow', 'Radio Paradise Mellow', 'Tranqui, para la ruta'),
    SOMA('lush', 'Lush', 'Voces suaves y electrónica'),
    SOMA('secretagent', 'Secret Agent', 'Lounge con onda de película')
  ]},
  { id: 'cumbia', name: 'Cumbia', tags: ['cumbia'], picks: [] },
  { id: 'jazz', name: 'Jazz', tags: ['jazz'], picks: [
    SOMA('sonicuniverse', 'Sonic Universe', 'Jazz moderno'),
    SOMA('7soul', 'Seven Inch Soul', 'Soul y funk clásico')
  ]},
  { id: 'reggae', name: 'Reggae', tags: ['reggae'], picks: [
    SOMA('reggae', 'Heavyweight Reggae', 'Reggae y roots')
  ]},
  { id: 'country', name: 'Country', tags: ['country'], picks: [
    SOMA('bootliquor', 'Boot Liquor', 'Americana y country')
  ]}
];

const Music = {
  el: document.getElementById('music-list'),
  chips: document.getElementById('music-styles'),
  current: localStorage.getItem('xmu:genre') || 'mix',
  more: [],

  init() {
    this.chips.innerHTML = GENRES.map(g => `<button class="chip" data-id="${g.id}">${g.name}</button>`).join('');
    this.chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (b) this.select(b.dataset.id);
    });
    this.el.addEventListener('click', e => this.onClick(e));
    this.select(GENRES.some(g => g.id === this.current) ? this.current : 'mix');
  },

  genre() { return GENRES.find(g => g.id === this.current); },

  async select(id) {
    this.current = id;
    localStorage.setItem('xmu:genre', id);
    this.chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.id === id));
    this.chips.querySelector('.chip.active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    const g = this.genre();
    this.more = [];
    this.render(true);
    const lists = await Promise.all(g.tags.map(tag => radioAPI(`/json/stations/search?${new URLSearchParams({
      tag, hidebroken: 'true', order: 'votes', reverse: 'true', limit: '40', bitrateMin: '64'
    })}`).catch(() => [])));
    const seen = new Set(g.picks.map(p => p.name.toLowerCase()));
    const pickNames = g.picks.map(p => p.name.toLowerCase());
    const more = lists.flat()
      .filter(s => !pickNames.some(n => s.name.toLowerCase().includes(n)))
      .sort((a, b) => b.votes - a.votes)
      .map(s => ({ ...Radio.map(s), country: s.country }))
      .filter(s => s.url?.startsWith('https') && !seen.has(s.name.toLowerCase()) && seen.add(s.name.toLowerCase()))
      .slice(0, 30);
    if (this.current !== id) return;
    this.more = more;
    this.render(false);
  },

  row(s) {
    const fav = Favs.has(s.id);
    const sub = s.desc || [s.country, s.tags].filter(Boolean).join(' · ');
    return `<li class="row station" data-st="${s.id}">
      <span class="logo">${s.logo ? `<img src="${UI.esc(s.logo)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${UI.esc(s.name.slice(0, 2).toUpperCase())}</b></span>
      <div class="meta"><strong>${UI.esc(s.name)}</strong><span>${s.noAds ? '<em class="tag">SIN ANUNCIOS</em> ' : ''}${UI.esc(sub)}</span></div>
      <button class="fav ${fav ? 'on' : ''}" data-fav="${s.id}" aria-label="Favorita">${fav ? '★' : '☆'}</button>
    </li>`;
  },

  render(loading) {
    const g = this.genre();
    const first = g.picks[0] || this.more[0];
    this.el.innerHTML = `
      ${first ? `<button class="cta" data-st="${first.id}"><span>▶</span> Poner ${UI.esc(g.name.toLowerCase())}</button>` : ''}
      ${g.picks.length ? `<h2>Sin anuncios</h2><ol class="list">${g.picks.map(s => this.row(s)).join('')}</ol>` : ''}
      <h2>${g.id === 'mix' ? 'Más radios' : `Más radios de ${UI.esc(g.name.toLowerCase())}`}</h2>
      ${loading ? UI.loading() : this.more.length ? `<ol class="list">${this.more.map(s => this.row(s)).join('')}</ol>` : '<p class="lead">No encontré más radios de este estilo.</p>'}`;
  },

  find(id) {
    return this.genre().picks.find(s => s.id === id) || this.more.find(s => s.id === id) || Favs.all().find(s => s.id === id);
  },

  onClick(e) {
    const fav = e.target.closest('[data-fav]');
    if (fav) { Favs.toggle(this.find(fav.dataset.fav)); return this.render(false); }
    const st = e.target.closest('[data-st]');
    if (!st) return;
    const s = this.find(st.dataset.st);
    Player.play({ src: s.url, title: s.name, subtitle: s.desc || this.genre().name, artwork: s.logo, live: true });
  }
};
