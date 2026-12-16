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
        artwork: artwork ? [{ src: artwork, sizes: '400x400', type: 'image/jpeg' }] : []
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
    document.getElementById('car').classList.add('has-song');
    playerEl.classList.add('has-song');
    this.setNowPlaying(song.title, `${song.artist} · ${station.name}`, song.art || station.logo || '');
  },

  live: false,
  onPrev: null,
  onNext: null,
  retries: 0,

  // live: radio en vivo. onPrev/onNext: cambiar de emisora con ⏮ ⏭ (y desde el auto).
  play({ src, title: t, subtitle = '', artwork, startAt = 0, onTime = null, live = false, onPrev = null, onNext = null }) {
    this.live = live;
    this.onPrev = onPrev;
    this.onNext = onNext;
    this.retries = 0;
    this.song = null;
    document.getElementById('car').classList.remove('has-song');
    playerEl.classList.remove('has-song');
    this.current = { src, title: t, subtitle, artwork };
    playerEl.classList.toggle('live', live);
    playerEl.classList.toggle('can-skip', !live || !!(onPrev || onNext));
    backBtn.textContent = live ? '⏮' : '-15';
    fwdBtn.textContent = live ? '⏭' : '+30';
    document.getElementById('car-back').textContent = backBtn.textContent;
    document.getElementById('car-fwd').textContent = fwdBtn.textContent;
    const car = document.getElementById('car');
    car.classList.toggle('live', live);
    car.classList.toggle('can-skip', !live || !!(onPrev || onNext));
    audio.playbackRate = live ? 1 : Number(localStorage.getItem('xmu:speed') || 1);
    this.onTime = onTime;
    audio.src = src;
    this.setNowPlaying(t, subtitle, artwork);
    this.show();
    if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
    audio.play().catch(() => {});
  },

  toggle() {
    audio.paused ? audio.play() : audio.pause();
  },
  back() { this.live ? this.onPrev?.() : (audio.currentTime = Math.max(0, audio.currentTime - 15)); },
  fwd() { this.live ? this.onNext?.() : (audio.currentTime += 30); },

  // Reconecta sola si la radio se corta (túneles, zonas sin señal).
  reconnect() {
    if (!this.live || !this.current || this.retries >= 8) return;
    this.retries++;
    document.getElementById('np-sub').textContent = 'Sin señal, reconectando…';
    setTimeout(() => {
      if (!this.live) return;
      audio.src = this.current.src;
      audio.play().then(() => {
        this.retries = 0;
        document.getElementById('np-sub').textContent = this.current.subtitle;
      }).catch(() => this.reconnect());
    }, Math.min(2000 * this.retries, 10000));
  }
};

document.getElementById('play-btn').addEventListener('click', () => Player.toggle());

// Modo auto: pantalla completa con botones enormes. Se abre tocando la barra.
const car = document.getElementById('car');
document.querySelector('.player .now').addEventListener('click', () => { car.hidden = false; });
document.querySelector('.player .art').addEventListener('click', () => { car.hidden = false; });
document.getElementById('car-close').addEventListener('click', () => { car.hidden = true; });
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
  if (!Player.live) audio.playbackRate = next;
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
document.getElementById('car-ytm').addEventListener('click', () => { if (Player.song) window.location.href = Saved.ytm(Player.song); });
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
    if (Date.now() >= sleepEnd) { audio.pause(); sleepEnd = 0; sleepIdx = 0; clearInterval(sleepTimer); }
    showSleep();
  }, 15000);
  showSleep();
});

// Deslizar hacia abajo para cerrar
let y0 = null;
car.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
car.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) car.hidden = true; y0 = null; });
backBtn.addEventListener('click', () => Player.back());
fwdBtn.addEventListener('click', () => Player.fwd());
audio.addEventListener('play', () => Player.setPlaying(true));
audio.addEventListener('error', () => Player.reconnect());
let stallTimer;
audio.addEventListener('stalled', () => { clearTimeout(stallTimer); stallTimer = setTimeout(() => { if (Player.live && audio.readyState < 3) Player.reconnect(); }, 6000); });
audio.addEventListener('playing', () => clearTimeout(stallTimer));
// Algunas radios cortan la conexión de vez en cuando: si "termina", volvemos a conectar.
audio.addEventListener('ended', () => { if (Player.live) Player.reconnect(); });
audio.addEventListener('pause', () => Player.setPlaying(false));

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
  if (!document.hidden && Date.now() - lastNews > 15 * 60 * 1000) { lastNews = Date.now(); News.init(); }
});
