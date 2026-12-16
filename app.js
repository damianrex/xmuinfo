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
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t, artist: subtitle,
        artwork: artwork ? [{ src: artwork, sizes: '400x400', type: 'image/jpeg' }] : []
      });
    }
  },

  setPlaying(on) { playerEl.classList.toggle('playing', on); },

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
    this.current = { src, title: t, subtitle, artwork };
    playerEl.classList.toggle('live', live);
    playerEl.classList.toggle('can-skip', !live || !!(onPrev || onNext));
    backBtn.textContent = live ? '⏮' : '-15';
    fwdBtn.textContent = live ? '⏭' : '+30';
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
