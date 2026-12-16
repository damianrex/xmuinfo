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

// Reproductor compartido: modo "audio" (podcasts y radio) o "music" (YouTube).
const audio = document.getElementById('audio');
const playerEl = document.getElementById('player');
const backBtn = document.getElementById('back-btn');
const fwdBtn = document.getElementById('fwd-btn');

const Player = {
  mode: 'audio',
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

  useMusic() {
    audio.pause();
    this.onTime = null;
    this.mode = 'music';
    playerEl.classList.add('music');
    playerEl.classList.remove('live');
    backBtn.textContent = '⏮'; fwdBtn.textContent = '⏭';
    this.show();
  },

  play({ src, title: t, subtitle = '', artwork, startAt = 0, onTime = null, live = false }) {
    if (this.mode === 'music') MusicPlayer.pause();
    this.mode = 'audio';
    playerEl.classList.remove('music');
    playerEl.classList.toggle('live', live);
    backBtn.textContent = '-15'; fwdBtn.textContent = '+30';
    this.onTime = onTime;
    audio.src = src;
    this.setNowPlaying(t, subtitle, artwork);
    this.show();
    if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
    audio.play().catch(() => {});
  },

  toggle() {
    if (this.mode === 'music') return MusicPlayer.toggle();
    audio.paused ? audio.play() : audio.pause();
  },
  back() { this.mode === 'music' ? MusicPlayer.prev() : (audio.currentTime = Math.max(0, audio.currentTime - 15)); },
  fwd() { this.mode === 'music' ? MusicPlayer.next() : (audio.currentTime += 30); }
};

document.getElementById('play-btn').addEventListener('click', () => Player.toggle());
backBtn.addEventListener('click', () => Player.back());
fwdBtn.addEventListener('click', () => Player.fwd());
audio.addEventListener('play', () => Player.setPlaying(true));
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

Music.init();
Search.init();
Podcasts.init();
Radio.init();
News.init();
show(location.hash.slice(1) || localStorage.getItem('xmu:tab') || 'musica');

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
