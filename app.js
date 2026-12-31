// xmuinfo: navegación, reproductor compartido y arranque.

const UI = {
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  loading: () => '<div class="loading"><span></span><span></span><span></span></div>',
  error(msg, retry) {
    const id = `retry${Date.now()}`;
    setTimeout(() => document.getElementById(id)?.addEventListener('click', retry));
    return `<div class="placeholder"><span class="dot"></span><p>${msg}</p><button class="cta small" id="${id}">Reintentar</button></div>`;
  }
};

// Pestañas
const tabs = document.querySelectorAll('.tab');
const views = document.querySelectorAll('.view');
const title = document.getElementById('title');

function show(name) {
  if (!document.getElementById(`view-${name}`)) name = 'radio';
  tabs.forEach(t => {
    const on = t.dataset.view === name;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', on);
  });
  views.forEach(v => {
    const on = v.id === `view-${name}`;
    v.classList.toggle('active', on);
    if (on) title.textContent = v.dataset.title;
  });
  localStorage.setItem('xmu:tab', name);
  window.scrollTo(0, 0);
}
tabs.forEach(t => t.addEventListener('click', () => show(t.dataset.view)));

// Reproductor compartido (música, podcasts y radio).
const audio = document.getElementById('audio');
// iPhone: que suene aunque el interruptor de silencio esté activado.
try { if ('audioSession' in navigator) navigator.audioSession.type = 'playback'; } catch {}
const playerEl = document.getElementById('player');
const backBtn = document.getElementById('back-btn');
const fwdBtn = document.getElementById('fwd-btn');

const Player = {
  onTime: null,

  show() {
    playerEl.hidden = false;
    document.body.classList.add('has-player');
  },

  setNowPlaying(t, subtitle = '', artwork = '') {
    document.getElementById('np-title').textContent = t;
    document.getElementById('np-sub').textContent = subtitle;
    document.getElementById('np-img').src = artwork || 'icons/icon-192.png';
    document.getElementById('car-title').textContent = t;
    document.getElementById('car-sub').textContent = subtitle;
    document.getElementById('car-img').src = artwork || 'icons/icon-512.png';
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t, artist: subtitle,
        // Sin carátula, la pantalla bloqueada y CarPlay muestran el ícono naranja de la app.
        artwork: artwork ? [{ src: artwork, sizes: '512x512' }] : [{ src: new URL('icons/icon-512.png', location.href).href, sizes: '512x512', type: 'image/png' }]
      });
    }
  },

  setPlaying(on) {
    playerEl.classList.toggle('playing', on);
    document.getElementById('car').classList.toggle('playing', on);
  },

  // Canción que suena en una radio (cuando la radio lo publica)
  setSong(song, station) {
    this.song = { title: song.title, artist: song.artist, station: station.name };
    document.getElementById('car-ytm').href = Saved.ytm(this.song);
    document.getElementById('car').classList.add('has-song');
    playerEl.classList.add('has-song');
    this.setNowPlaying(song.title, `${song.artist} · ${station.name}`, song.art || station.logo || '');
  },

  live: false,
  tracks: false,
  onPrev: null,
  onNext: null,
  retries: 0,

  // live: radio en vivo. onPrev/onNext: cambiar de emisora con ⏮ ⏭ (y desde el auto).
  // tracks: canciones propias, ⏮ ⏭ pasan de canción.
  play({ src, title: t, subtitle = '', artwork, startAt = 0, onTime = null, live = false, tracks = false, onPrev = null, onNext = null, onEnded = null }) {
    this.onEnded = onEnded;
    this.live = live;
    this.tracks = tracks;
    this.onPrev = onPrev;
    this.onNext = onNext;
    this.retries = 0;
    this.everPlayed = false;
    this.song = null;
    document.getElementById('car').classList.remove('has-song');
    playerEl.classList.remove('has-song');
    this.current = { src, title: t, subtitle, artwork };
    playerEl.classList.toggle('live', live);
    playerEl.classList.toggle('tracks', tracks);
    playerEl.classList.toggle('can-skip', !live || !!(onPrev || onNext));
    backBtn.innerHTML = live || tracks ? '<svg viewBox="0 0 24 24"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>' : '-15';
    fwdBtn.innerHTML = live || tracks ? '<svg viewBox="0 0 24 24"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>' : '+30';
    document.getElementById('car-back').innerHTML = backBtn.innerHTML;
    document.getElementById('car-fwd').innerHTML = fwdBtn.innerHTML;
    const car = document.getElementById('car');
    car.classList.toggle('live', live);
    car.classList.toggle('tracks', tracks);
    car.classList.toggle('can-skip', !live || !!(onPrev || onNext));
    audio.playbackRate = live || tracks ? 1 : Number(localStorage.getItem('xmu:speed') || 1);
    this.onTime = onTime;
    this.setLoading(true);
    audio.src = src;
    this.setNowPlaying(t, subtitle, artwork);
    this.show();
    this.lastTime = -1; this.lastMove = Date.now();
    if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
    audio.play().catch(() => {});
  },

  toggle() {
    if (!audio.paused) return audio.pause();
    // En vivo: al volver a darle play, saltamos al momento actual de la radio.
    if (this.live && this.current) { this.setLoading(true); audio.src = this.current.src; }
    audio.play().catch(() => {});
  },

  setLoading(on) {
    playerEl.classList.toggle('loading', on);
    document.getElementById('car').classList.toggle('loading', on);
    if (on) document.getElementById('np-sub').textContent = 'Conectando…';
    else if (this.current && !this.song) document.getElementById('np-sub').textContent = this.current.subtitle;
  },
  back() { this.live || this.tracks ? this.onPrev?.() : (audio.currentTime = Math.max(0, audio.currentTime - 15)); },
  fwd() { this.live || this.tracks ? this.onNext?.() : (audio.currentTime += 30); },

  // Reconecta sola si la radio se corta (túneles, zonas sin señal).
  reconnect() {
    if (!this.live || !this.current) return;
    // Si la radio no anda después de 3 intentos, pasamos a la siguiente.
    if (this.retries >= 3) {
      if (this.onNext && !this.everPlayed) { toast('Esa radio no anda, paso a la siguiente'); return this.onNext(); }
      if (this.retries >= 8) { document.getElementById('np-sub').textContent = 'Sin señal'; return; }
    }
    this.retries++;
    const src = this.current.src;
    document.getElementById('np-sub').textContent = 'Sin señal, reconectando…';
    setTimeout(() => {
      if (!this.live || this.current?.src !== src) return;
      audio.src = src;
      audio.play().catch(() => this.reconnect());
    }, Math.min(1500 * this.retries, 8000));
  }
};

document.getElementById('play-btn').addEventListener('click', () => Player.toggle());

// Modo auto: pantalla completa con botones enormes. Se abre tocando la barra.
const car = document.getElementById('car');
// Con el modo auto abierto, la pantalla no se apaga sola (útil con el teléfono en el soporte).
let wakeLock = null;
const keepAwake = async on => {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
};
// Reloj grande en modo auto
const carClock = document.getElementById('car-clock');
let clockTimer = null;
const tickClock = () => { carClock.textContent = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); };
const openCar = () => { car.hidden = false; keepAwake(true); tickClock(); clearInterval(clockTimer); clockTimer = setInterval(tickClock, 10000); };
const closeCar = () => { car.hidden = true; keepAwake(false); clearInterval(clockTimer); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && !car.hidden) keepAwake(true); });
document.querySelector('.player .now').addEventListener('click', openCar);
document.querySelector('.player .art').addEventListener('click', openCar);
document.getElementById('car-close').addEventListener('click', closeCar);
// Tocar la carátula grande también pausa/reanuda (blanco más fácil manejando)
document.getElementById('car-img').addEventListener('click', () => Player.toggle());
document.getElementById('car-play').addEventListener('click', () => Player.toggle());
document.getElementById('car-back').addEventListener('click', () => Player.back());
document.getElementById('car-fwd').addEventListener('click', () => Player.fwd());
const speedBtn = document.getElementById('car-speed');
const SPEEDS = [1, 1.25, 1.5, 2];
const showSpeed = () => { speedBtn.textContent = `${Number(localStorage.getItem('xmu:speed') || 1)}×`; };
speedBtn.addEventListener('click', () => {
  const cur = Number(localStorage.getItem('xmu:speed') || 1);
  const next = SPEEDS[(SPEEDS.indexOf(cur) + 1) % SPEEDS.length];
  localStorage.setItem('xmu:speed', next);
  if (!Player.live && !Player.tracks) audio.playbackRate = next;
  showSpeed();

});
showSpeed();

// Guardar la canción que suena para escucharla después en YouTube Music
const Saved = {
  all() { return JSON.parse(localStorage.getItem('xmu:songs') || '[]'); },
  add(song) {
    const list = this.all().filter(x => !(x.title === song.title && x.artist === song.artist));
    list.unshift({ ...song, at: Date.now() });
    localStorage.setItem('xmu:songs', JSON.stringify(list.slice(0, 100)));
  },
  remove(i) { const l = this.all(); l.splice(i, 1); localStorage.setItem('xmu:songs', JSON.stringify(l)); },
  ytm: song => `https://music.youtube.com/search?q=${encodeURIComponent(`${song.title} ${song.artist}`)}`
};
const toast = msg => {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 3000);
};
const saveSong = () => {
  if (!Player.song) return;
  Saved.add(Player.song);
  toast('♥ Guardada. La encontrás en Radio → Tus canciones');
  if (Radio.current === 'mejores') Radio.render(false);
};
document.getElementById('car-save').addEventListener('click', saveSong);
document.getElementById('save-btn').addEventListener('click', saveSong);
// Temporizador: apaga el audio solo después de X minutos
const sleepBtn = document.getElementById('car-sleep');
const SLEEPS = [0, 15, 30, 60, 90];
let sleepEnd = 0, sleepIdx = 0, sleepTimer;
const showSleep = () => {
  if (!sleepEnd) { sleepBtn.textContent = '⏾ Apagar: no'; return; }
  const m = Math.max(0, Math.ceil((sleepEnd - Date.now()) / 60000));
  sleepBtn.textContent = `⏾ Se apaga en ${m} min`;
};
sleepBtn.addEventListener('click', () => {
  sleepIdx = (sleepIdx + 1) % SLEEPS.length;
  clearInterval(sleepTimer);
  sleepEnd = SLEEPS[sleepIdx] ? Date.now() + SLEEPS[sleepIdx] * 60000 : 0;
  if (sleepEnd) sleepTimer = setInterval(() => {
    // Al terminar: pausa y suelta la pantalla para que el iPhone se pueda bloquear y no gaste batería.
    if (Date.now() >= sleepEnd) { audio.pause(); sleepEnd = 0; sleepIdx = 0; clearInterval(sleepTimer); if (!car.hidden) closeCar(); toast('⏾ Apagado por el temporizador'); }
    showSleep();
  }, 15000);
  showSleep();
});

// Deslizar hacia abajo para cerrar
let y0 = null;
car.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
car.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) closeCar(); y0 = null; });
backBtn.addEventListener('click', () => Player.back());
fwdBtn.addEventListener('click', () => Player.fwd());
// El botón muestra pausa recién cuando de verdad suena.
audio.addEventListener('play', () => Player.setLoading(true));
audio.addEventListener('playing', () => {
  Player.setLoading(false); Player.setPlaying(true);
  Player.retries = 0; Player.everPlayed = true;
});
audio.addEventListener('waiting', () => Player.setLoading(true));
audio.addEventListener('error', () => { if (audio.src && audio.src !== location.href) Player.reconnect(); });
// Vigía: si en vivo no avanza el audio por 15 segundos, reconecta.
setInterval(() => {
  if (!Player.live || audio.paused) return;
  if (audio.currentTime !== Player.lastTime) { Player.lastTime = audio.currentTime; Player.lastMove = Date.now(); return; }
  if (Date.now() - Player.lastMove > 15000) { Player.lastMove = Date.now(); Player.reconnect(); }
}, 3000);
// Algunas radios cortan la conexión de vez en cuando: si "termina", volvemos a conectar.
audio.addEventListener('ended', () => { if (Player.live) Player.reconnect(); else if (Player.tracks) Player.onNext?.(); else Player.onEnded?.(); });
audio.addEventListener('pause', () => { Player.setPlaying(false); Player.setLoading(false); });

let lastSave = 0;
audio.addEventListener('timeupdate', () => {
  if (!Player.onTime || !audio.duration || !isFinite(audio.duration)) return;
  const now = Date.now();
  if (now - lastSave > 4000) { lastSave = now; Player.onTime(audio.currentTime, audio.duration); }
});
audio.addEventListener('pause', () => {
  if (Player.onTime && isFinite(audio.duration)) Player.onTime(audio.currentTime, audio.duration);
});

// Controles de la pantalla bloqueada y del auto
if ('mediaSession' in navigator) {
  const set = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch {} };
  set('seekbackward', () => Player.back());
  set('seekforward', () => Player.fwd());
  set('previoustrack', () => Player.back());
  set('nexttrack', () => Player.fwd());
}

Podcasts.init();
Radio.init();
News.init();
Music.init();
show(location.hash.slice(1) || localStorage.getItem('xmu:tab') || 'radio');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    // Busca versiones nuevas cada 10 minutos y cada vez que volvés a la app.
    setInterval(() => reg.update(), 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
  });
  // Cuando llega una versión nueva, recarga sola (si no está sonando nada).
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloaded && audio.paused) { reloaded = true; location.reload(); }
  });
}

// Al volver a la app, refresca los titulares si pasaron más de 15 minutos.
let lastNews = Date.now();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) Music.cleanup();
  if (!document.hidden && Date.now() - lastNews > 15 * 60 * 1000) { lastNews = Date.now(); News.init(); }
});
