// Noticias: titulares recientes por tema (data/news.json, se actualiza cada hora).
// "Escuchar titulares" los lee en voz alta, para usar manejando.

const News = {
  el: document.getElementById('news-list'),
  chips: document.getElementById('news-topics'),
  current: localStorage.getItem('xmu:news') || 'ia',
  topics: [],

  async init() {
    this.el.addEventListener('click', e => this.onClick(e));
    this.chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (b) this.select(b.dataset.id);
    });
    this.el.innerHTML = UI.loading();
    try {
      const r = await fetch('data/news.json', { cache: 'no-cache' });
      this.topics = (await r.json()).topics;
      this.chips.innerHTML = this.topics.map(t => `<button class="chip" data-id="${t.id}">${UI.esc(t.name)}</button>`).join('');
      this.select(this.topics.some(t => t.id === this.current) ? this.current : this.topics[0].id);
    } catch {
      this.el.innerHTML = UI.error('Las noticias todavía no están listas.', () => this.init());
    }
  },

  select(id) {
    this.stop();
    this.current = id;
    localStorage.setItem('xmu:news', id);
    this.chips.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.id === id));
    const items = this.topics.find(t => t.id === id)?.items || [];
    this.el.innerHTML = `
      ${'speechSynthesis' in window ? '<button class="cta" data-read><span>▶</span> Escuchar titulares</button>' : ''}
      <ol class="list news">${items.map(n => `
        <li class="row" data-link="${UI.esc(n.link)}">
          <div class="meta"><strong>${UI.esc(n.title)}</strong><span>${UI.esc(n.source)} · ${this.ago(n.date)}</span></div>
        </li>`).join('')}</ol>`;
  },

  ago(d) {
    const m = Math.round((Date.now() - new Date(d)) / 60000);
    if (m < 60) return `hace ${Math.max(1, m)} min`;
    if (m < 1440) return `hace ${Math.round(m / 60)} h`;
    return `hace ${Math.round(m / 1440)} d`;
  },

  read() {
    const btn = this.el.querySelector('[data-read]');
    if (speechSynthesis.speaking) return this.stop();
    const items = (this.topics.find(t => t.id === this.current)?.items || []).slice(0, 10);
    const voice = speechSynthesis.getVoices().find(v => v.lang === 'es-AR') ||
      speechSynthesis.getVoices().find(v => v.lang.startsWith('es'));
    items.forEach((n, i) => {
      const u = new SpeechSynthesisUtterance(`${n.title}. ${n.source}.`);
      u.lang = 'es-AR';
      if (voice) u.voice = voice;
      if (i === items.length - 1) u.onend = () => this.stop();
      speechSynthesis.speak(u);
    });
    if (btn) btn.innerHTML = '<span>■</span> Parar';
  },

  stop() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    const btn = this.el.querySelector('[data-read]');
    if (btn) btn.innerHTML = '<span>▶</span> Escuchar titulares';
  },

  onClick(e) {
    if (e.target.closest('[data-read]')) return this.read();
    const row = e.target.closest('[data-link]');
    if (row) window.open(row.dataset.link, '_blank');
  }
};
