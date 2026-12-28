// Radio: radios de pura música por estilo, de todo el mundo, más las de Argentina.
// Primero las sin anuncios (Radio Paradise, FIP, KEXP, SomaFM, NTS: viven de donaciones o son públicas);
// abajo, las más votadas de cada estilo en radio-browser.info (gratis y sin clave).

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
    if (!st) return;
    const list = this.all();
    const i = list.findIndex(s => s.id === st.id);
    i >= 0 ? list.splice(i, 1) : list.unshift(st);
    localStorage.setItem('xmu:radiofavs', JSON.stringify(list));
  }
};

// Radios sin anuncios, probadas
const st = (id, name, desc, url) => ({ id, name, desc, url, noAds: true });
const SOMA = (c, name, desc) => ({ ...st(`soma-${c}`, name, `SomaFM · ${desc}`, `https://ice1.somafm.com/${c}-128-mp3`), logo: `https://somafm.com/logos/256/${c}256.png` });
const RP = (c, name, desc) => st(`rp-${c}`, name, desc, `https://stream.radioparadise.com/${c}-192`);
const FIP = (c, name, desc) => st(`fip-${c}`, name, `Francia · ${desc}`, `https://icecast.radiofrance.fr/${c}-hifi.aac`);
const KEXP = st('kexp', 'KEXP', 'Seattle · indie y rock, la mejor radio alternativa', 'https://kexp.streamguys1.com/kexp160.aac');
const NTS1 = st('nts1', 'NTS 1', 'Londres · de todo, en vivo', 'https://stream-relay-geo.ntslive.net/stream');
const NTS2 = st('nts2', 'NTS 2', 'Londres · electrónica y rarezas', 'https://stream-relay-geo.ntslive.net/stream2');
const NAC = (n, name, desc) => st(`nac-${n}`, name, `Argentina · ${desc}`, `https://sa.mp3.icecast.magma.edge-access.net/sc_rad${n}`);
const TRIPLEJ = st('triplej', 'Triple J', 'Australia · radio pública joven: indie, hip-hop y electrónica', 'https://abc.streamguys1.com/live/triplejnsw/icecast.audio');
const DOUBLEJ = st('doublej', 'Double J', 'Australia · radio pública: rock e indie de siempre', 'https://abc.streamguys1.com/live/doublejnsw/icecast.audio');
const JAZZ24 = st('jazz24', 'Jazz24', 'EE.UU. · jazz las 24 horas', 'https://knkx-live-a.edge.audiocdn.com/6285_256k');
const KCRW = st('kcrw', 'KCRW Eclectic 24', 'Los Ángeles · de todo, elegido por DJs', 'https://streams.kcrw.com/e24_mp3');
const WFMU = st('wfmu', 'WFMU', 'Nueva Jersey · radio libre, de todo y raro', 'https://stream0.wfmu.org/freeform-128k');
// Con anuncios pero muy buenas para su estilo
const ads = (id, name, desc, url) => ({ id, name, desc, url, noAds: false });
const LOS40URBAN = ads('los40urban', 'LOS40 Urban', 'España · reggaetón y urbano', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_URBAN.mp3');
const LOS40 = ads('los40', 'LOS40', 'España · los hits del momento', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40.mp3');
const PLAZA = st('plaza', 'Nightwave Plaza', 'Vaporwave y synth, para la ruta de noche', 'https://radio.plaza.one/mp3');

// Navidad: aparece solo del 1 de diciembre al 6 de enero.
const _d = new Date();
const XMAS = (_d.getMonth() === 11 || (_d.getMonth() === 0 && _d.getDate() <= 6)) ? [
  { id: 'navidad', name: '🎄 Navidad', tags: ['christmas', 'navidad'], picks: [
    SOMA('christmas', 'Christmas Lounge', 'clásicos navideños tranqui'),
    SOMA('xmasrocks', 'Christmas Rocks!', 'navidad en clave rock'),
    SOMA('jollysoul', 'Jolly Ol\' Soul', 'navidad soul y funk'),
    SOMA('xmasinfrisko', 'Xmas in Frisko', 'navidad rara y divertida')
  ]}
] : [];

const GENRES = [
  { id: 'mejores', name: 'Las mejores', tags: [], picks: [
    RP('mp3', 'Radio Paradise', 'EE.UU. · rock, pop y de todo, elegido a mano'),
    FIP('fip', 'FIP', 'de todo, la radio más linda de Francia'),
    KEXP,
    FIP('fipnouveautes', 'FIP Nouveautés', 'solo música nueva'),
    TRIPLEJ,
    KCRW,
    NAC(39, 'Nacional Rock', 'radio pública, rock argentino'),
    SOMA('groovesalad', 'Groove Salad', 'chill y downtempo'),
    NTS1,
    WFMU
  ]},
  { id: 'hiphop', name: 'Trap / Hip-Hop', tags: ['trap', 'hip hop', 'rap'], picks: [
    FIP('fiphiphop', 'FIP Hip-Hop', 'rap y hip-hop'),
    TRIPLEJ,
    SOMA('fluid', 'Fluid', 'beats e hip-hop instrumental'),
    LOS40URBAN
  ]},
  { id: 'reggaeton', name: 'Reggaetón', tags: ['reggaeton', 'urbano', 'latin urban'], picks: [LOS40URBAN] },
  { id: 'rock', name: 'Rock', tags: ['rock', 'classic rock'], picks: [
    RP('rock', 'Radio Paradise Rock', 'EE.UU. · rock clásico y nuevo'),
    FIP('fiprock', 'FIP Rock', 'rock de todas las épocas'),
    KEXP,
    DOUBLEJ,
    SOMA('seventies', 'Left Coast 70s', 'rock de los 70')
  ]},
  { id: 'rocknacional', name: 'Rock nacional', tags: ['rock nacional', 'rock argentino', 'rock en español'], picks: [
    NAC(39, 'Nacional Rock', 'radio pública, rock argentino')
  ]},
  { id: 'pop', name: 'Pop', tags: ['pop', 'top 40'], picks: [
    FIP('fippop', 'FIP Pop', 'pop de todo el mundo'),
    FIP('fipnouveautes', 'FIP Nouveautés', 'solo música nueva'),
    SOMA('indiepop', 'Indie Pop Rocks', 'indie y pop alternativo'),
    SOMA('poptron', 'PopTron', 'electropop'),
    SOMA('u80s', 'Underground 80s', 'pop y new wave de los 80'),
    LOS40
  ]},
  { id: 'electronica', name: 'Electrónica', tags: ['electronic', 'house', 'techno'], picks: [
    FIP('fipelectro', 'FIP Electro', 'electrónica'),
    TRIPLEJ,
    SOMA('beatblender', 'Beat Blender', 'deep house'),
    SOMA('thetrip', 'The Trip', 'progressive y trance'),
    SOMA('dubstep', 'Dub Step Beyond', 'dubstep y bass'),
    NTS2
  ]},
  { id: 'chill', name: 'Chill', tags: ['chillout', 'lounge'], picks: [
    SOMA('groovesalad', 'Groove Salad', 'chill y downtempo'),
    RP('mellow', 'Radio Paradise Mellow', 'EE.UU. · tranqui, para la ruta'),
    PLAZA,
    SOMA('lush', 'Lush', 'voces suaves'),
    SOMA('secretagent', 'Secret Agent', 'lounge de película')
  ]},
  { id: 'cumbia', name: 'Cumbia', tags: ['cumbia'], picks: [] },
  { id: 'metal', name: 'Metal', tags: ['metal', 'heavy metal'], picks: [
    FIP('fipmetal', 'FIP Metal', 'metal'),
    SOMA('metal', 'Metal Detector', 'metal')
  ]},
  { id: 'groove', name: 'Funk / Soul', tags: ['funk', 'soul'], picks: [
    FIP('fipgroove', 'FIP Groove', 'funk, soul y groove'),
    SOMA('7soul', 'Seven Inch Soul', 'soul clásico')
  ]},
  { id: 'jazz', name: 'Jazz', tags: ['jazz'], picks: [
    FIP('fipjazz', 'FIP Jazz', 'jazz'),
    JAZZ24,
    SOMA('sonicuniverse', 'Sonic Universe', 'jazz moderno')
  ]},
  { id: 'reggae', name: 'Reggae', tags: ['reggae'], picks: [
    FIP('fipreggae', 'FIP Reggae', 'reggae y dub'),
    SOMA('reggae', 'Heavyweight Reggae', 'roots')
  ]},
  { id: 'mundo', name: 'Música del mundo', tags: ['world music'], picks: [
    FIP('fipworld', 'FIP Monde', 'músicas del mundo'),
    RP('global', 'Radio Paradise Global', 'EE.UU. · de todo el mundo'),
    KCRW,
    WFMU
  ]},
  { id: 'folklore', name: 'Folklore', tags: ['folklore', 'folklore argentino'], picks: [
    NAC(38, 'Nacional Folklórica', 'radio pública, folklore')
  ]},
  { id: 'country', name: 'Country', tags: ['country'], picks: [
    SOMA('bootliquor', 'Boot Liquor', 'americana y country')
  ]},
  ...XMAS,
  { id: 'argentina', name: 'Argentina', country: 'AR', picks: [
    NAC(39, 'Nacional Rock', 'radio pública, rock argentino'),
    NAC(38, 'Nacional Folklórica', 'radio pública, folklore')
  ]}
];

// Qué canción está sonando (solo en radios que lo publican abiertamente).
const NowPlaying = {
  timer: null,
  stop() { clearInterval(this.timer); this.timer = null; this.last = ''; },
  start(s) {
    this.stop();
    let fetcher = null;
    if (s.id.startsWith('soma-')) {
      const ch = s.id.slice(5);
      fetcher = async () => {
        const d = await (await fetch(`https://somafm.com/songs/${ch}.json`, { cache: 'no-store' })).json();
        const x = d.songs?.[0];
        return x && { title: x.title, artist: x.artist };
      };
    } else if (s.id === 'kexp') {
      fetcher = async () => {
        const d = await (await fetch('https://api.kexp.org/v2/plays/?limit=1', { cache: 'no-store' })).json();
        const x = d.results?.[0];
        return x?.play_type === 'trackplay' ? { title: x.song, artist: x.artist, art: x.image_uri } : null;
      };
    }
    if (!fetcher) return;
    const tick = async () => {
      if (Player.current?.src !== s.url) return this.stop();
      try {
        const song = await fetcher();
        const key = song ? `${song.title}|${song.artist}` : '';
        if (song && key !== this.last) { this.last = key; Player.setSong(song, s); }
      } catch {}
    };
    tick();
    this.timer = setInterval(tick, 20000);
  }
};

// Bandera del país a partir del código (AR → 🇦🇷)
const flag = cc => /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map(c => 0x1F1E6 + c.charCodeAt(0) - 65)) : '';

const Radio = {
  el: document.getElementById('radio-list'),
  chips: document.getElementById('radio-genres'),
  input: document.getElementById('radio-search'),
  current: localStorage.getItem('xmu:genre2') || 'mejores',
  more: [],
  query: '',

  init() {
    this.chips.innerHTML = GENRES.map(g => `<button class="chip" data-id="${g.id}">${g.name}</button>`).join('');
    this.chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (b) { this.input.value = ''; this.query = ''; this.select(b.dataset.id); }
    });
    this.el.addEventListener('click', e => this.onClick(e));
    let t;
    this.input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { this.query = this.input.value.trim(); this.select(this.current); }, 450);
    });
    this.select(GENRES.some(g => g.id === this.current) ? this.current : 'mejores');
  },

  genre() { return GENRES.find(g => g.id === this.current); },

  map(s) {
    return {
      id: s.stationuuid,
      name: s.name.trim(),
      url: s.url_resolved,
      logo: s.favicon && s.favicon.startsWith('https') ? s.favicon : '',
      desc: [flag(s.countrycode) + ' ' + (s.countrycode === 'AR' ? (s.state || 'Argentina') : s.country), (s.tags || '').split(',').filter(Boolean).slice(0, 2).join(', ')].filter(x => x && x.trim()).join(' · ')
    };
  },

  async select(id) {
    this.current = id;
    localStorage.setItem('xmu:genre2', id);
    this.chips.hidden = !!this.query;
    this.chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.id === id));
    if (!this.query) this.chips.querySelector('.chip.active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    const g = this.genre();
    this.more = [];
    this.render(true);

    const base = { hidebroken: 'true', order: 'votes', reverse: 'true', limit: '40', bitrateMin: '64' };
    let calls;
    if (this.query) calls = [{ ...base, name: this.query }];
    else if (g.country) calls = [{ ...base, countrycode: g.country, order: 'clickcount', limit: '80' }];
    else calls = (g.tags || []).map(tag => ({ ...base, tag }));

    const lists = await Promise.all(calls.map(p => radioAPI(`/json/stations/search?${new URLSearchParams(p)}`).catch(() => [])));
    const picks = this.query ? [] : g.picks;
    const pickNames = picks.map(p => p.name.toLowerCase());
    const seen = new Set();
    const more = lists.flat()
      // Solo las que funcionan bien en iPhone: chequeo reciente OK, sin error SSL, formato MP3/AAC.
      .filter(s => s.lastcheckok === 1 && !s.ssl_error && /^(MP3|AAC|AAC\+)$/i.test(s.codec || ''))
      .sort((a, b) => (b.votes || 0) - (a.votes || 0))
      .filter(s => !pickNames.some(n => s.name.toLowerCase().includes(n)))
      .map(s => this.map(s))
      // Solo https: el iPhone bloquea audio http dentro de una app segura.
      // Sin repetidas: "Radio Mitre", "RADIO MITRE " y "Radio-Mitre" cuentan como la misma.
      .filter(s => { const k = s.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, ''); return s.url?.startsWith('https') && !seen.has(k) && seen.add(k); })
      .slice(0, 40);
    if (this.current !== id) return;
    this.more = more;
    this.render(false);
  },

  row(s) {
    const fav = Favs.has(s.id);
    const on = this.playing?.id === s.id;
    return `<li class="row station${on ? ' on-air' : ''}" data-st="${s.id}">
      <span class="logo">${s.logo ? `<img src="${UI.esc(s.logo)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${UI.esc(s.name.slice(0, 2).toUpperCase())}</b></span>
      <div class="meta"><strong>${UI.esc(s.name)}</strong><span>${s.noAds ? '<em class="tag">SIN ANUNCIOS</em> ' : ''}${s.id.startsWith('soma-') || s.id === 'kexp' ? '<em class="tag">♪ CANCIÓN</em> ' : ''}${UI.esc(s.desc || '')}</span></div>
      <button class="fav ${fav ? 'on' : ''}" data-fav="${s.id}" aria-label="Favorita">${fav ? '★' : '☆'}</button>
    </li>`;
  },

  render(loading) {
    const g = this.genre();
    const favs = Favs.all();
    const picks = this.query ? [] : g.picks;
    const last = JSON.parse(localStorage.getItem('xmu:last') || 'null');
    const first = picks[0] || this.more[0];
    const moreTitle = this.query ? 'Resultados' : g.country ? 'Más escuchadas de Argentina' : picks.length ? 'Más radios' : `Radios de ${g.name.toLowerCase()}`;
    this.el.innerHTML = `
      ${!this.query && g.id === 'mejores' && last ? `<button class="cta" data-last><span>▶</span> Seguir con ${UI.esc(last.name)}</button>`
        : !this.query && first ? `<button class="cta" data-st="${first.id}"><span>▶</span> Poner ${UI.esc(g.name.toLowerCase())}</button>` : ''}
      ${!this.query && g.id === 'mejores' && Saved.all().length ? `<h2>Tus canciones</h2><ol class="list">${Saved.all().slice(0, 10).map((x, i) => `
        <li class="row"><span class="xlogo">♥</span>
          <a class="meta song-link" href="${UI.esc(Saved.ytm(x))}" target="_blank" rel="noopener"><strong>${UI.esc(x.title)}</strong><span>${UI.esc(x.artist)} · Buscar en YT Music ↗</span></a>
          <button class="fav on" data-unsave="${i}" aria-label="Quitar">✕</button></li>`).join('')}</ol>` : ''}
      ${!this.query && g.id === 'mejores' && favs.length ? `<h2>Tus favoritas</h2><ol class="list">${favs.map(s => this.row(s)).join('')}</ol>` : ''}
      ${(() => {
        if (this.query || g.id !== 'mejores') return '';
        const favIds = new Set(favs.map(f => f.id));
        const recent = JSON.parse(localStorage.getItem('xmu:recent') || '[]').filter(r => !favIds.has(r.id)).slice(1, 4);
        return recent.length ? `<h2>Escuchadas hace poco</h2><ol class="list">${recent.map(r => this.row(r)).join('')}</ol>` : '';
      })()}
      ${picks.some(p => p.noAds) ? `<h2>Sin anuncios</h2><ol class="list">${picks.filter(p => p.noAds).map(s => this.row(s)).join('')}</ol>` : ''}
      ${picks.some(p => !p.noAds) ? `<h2>Destacadas</h2><ol class="list">${picks.filter(p => !p.noAds).map(s => this.row(s)).join('')}</ol>` : ''}
      ${g.id === 'mejores' && !this.query ? '' : `<h2>${moreTitle}</h2>
      ${loading ? UI.loading() : this.more.length ? `<ol class="list">${this.more.map(s => this.row(s)).join('')}</ol>` : '<p class="lead">No encontré radios.</p>'}`}`;
  },

  find(id) {
    return this.genre().picks.find(s => s.id === id) || this.more.find(s => s.id === id) || Favs.all().find(s => s.id === id)
      || JSON.parse(localStorage.getItem('xmu:recent') || '[]').find(s => s.id === id);
  },

  onClick(e) {
    const fav = e.target.closest('[data-fav]');
    if (fav) { Favs.toggle(this.find(fav.dataset.fav)); return this.render(false); }
    const un = e.target.closest('[data-unsave]');
    if (un) { Saved.remove(Number(un.dataset.unsave)); return this.render(false); }
    if (e.target.closest('[data-last]')) return this.play(JSON.parse(localStorage.getItem('xmu:last')));
    const row = e.target.closest('[data-st]');
    if (!row) return;
    const s = this.find(row.dataset.st);
    if (!s) return;
    this.play(s);
  },

  // Lista actual para pasar de emisora con ⏮ ⏭
  playlist() {
    const g = this.genre();
    const list = [...(this.query ? [] : g.picks), ...this.more];
    return list.length ? list : Favs.all();
  },

  play(s) {
    this.playing = s;
    localStorage.setItem('xmu:last', JSON.stringify(s));
    const recent = JSON.parse(localStorage.getItem('xmu:recent') || '[]').filter(x => x.id !== s.id);
    recent.unshift(s);
    localStorage.setItem('xmu:recent', JSON.stringify(recent.slice(0, 6)));
    const step = d => {
      const list = this.playlist();
      const i = list.findIndex(x => x.id === this.playing.id);
      const next = list[(i + d + list.length) % list.length];
      if (next) this.play(next);
    };
    Player.play({
      src: s.url, title: s.name, subtitle: s.desc || 'Radio en vivo', artwork: s.logo, live: true,
      onPrev: () => step(-1), onNext: () => step(1)
    });
    NowPlaying.start(s);
    this.render(false);
    if (!s.noAds) fetch(`${RADIO_SERVERS[0]}/json/url/${s.id}`).catch(() => {});
  }
};
