// xmuinfo: navegación entre pestañas y reproductor compartido.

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
show(localStorage.getItem('xmu:tab') || 'musica');

// Reproductor: las secciones de podcasts y radio lo usarán con Player.play(...)
const audio = document.getElementById('audio');
const playerEl = document.getElementById('player');
const playBtn = document.getElementById('play-btn');

const Player = {
  play({ src, title: t, subtitle = '', artwork }) {
    audio.src = src;
    document.getElementById('np-title').textContent = t;
    document.getElementById('np-sub').textContent = subtitle;
    playerEl.hidden = false;
    document.body.classList.add('has-player');
    audio.play();
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t, artist: subtitle,
        artwork: artwork ? [{ src: artwork, sizes: '512x512' }] : []
      });
    }
  },
  toggle() { audio.paused ? audio.play() : audio.pause(); }
};
window.Player = Player;

playBtn.addEventListener('click', () => Player.toggle());
audio.addEventListener('play', () => playerEl.classList.add('playing'));
audio.addEventListener('pause', () => playerEl.classList.remove('playing'));

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}
