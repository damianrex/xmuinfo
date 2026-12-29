// Noticias: titulares recientes por tema (data/news.json, se actualiza cada hora).
// "Escuchar titulares" los lee en voz alta, para usar manejando.

// X no deja leer publicaciones sin pagar su API, así que esto abre X directo en lo que importa.
const X_LINKS = {
  searches: [
    { q: 'inteligencia artificial', name: 'IA en español, en vivo' },
    { q: 'AI OR OpenAI OR Anthropic OR Gemini min_faves:500', name: 'Lo más compartido de IA (inglés)' },
    { q: 'Argentina min_faves:1000', name: 'Lo más compartido de Argentina' }
  ],
  accounts: [
    ['DotCSV', 'Carlos Santana · IA en español'],
    ['bilinkis', 'Santiago Bilinkis · tecnología'],
    ['xataka', 'Xataka · tecnología'],
    ['OpenAI', 'OpenAI'],
    ['AnthropicAI', 'Anthropic'],
    ['GoogleDeepMind', 'Google DeepMind'],
    ['xai', 'xAI']
  ]
};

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
      const data = await r.json();
      this.topics = data.topics;
      this.updated = data.updated;
      this.topics.push({ id: 'x', name: 'X', items: [] });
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
    if (id === 'x') return this.renderX();
    // Solo noticias de los últimos 2 días, lo más nuevo arriba.
    const items = (this.topics.find(t => t.id === id)?.items || [])
      .filter(n => Date.now() - new Date(n.date) < 48 * 3600e3)
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    this.el.innerHTML = `
      ${'speechSynthesis' in window ? '<button class="cta" data-read><span>▶</span> Escuchar titulares</button>' : ''}
      <p class="updated">Actualizado ${this.ago(this.updated)}</p>
      <ol class="list news">${items.map(n => `
        <li><a class="row link-row" href="${UI.esc(n.link)}" target="_blank" rel="noopener">
          <div class="meta"><strong>${UI.esc(n.title)}</strong><span>${UI.esc(n.source)} · ${this.ago(n.date)}</span></div>
        </a></li>`).join('')}</ol>`;
  },

  renderX() {
    const live = q => `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
    this.el.innerHTML = `
      <p class="lead">Se abre en la app de X.</p>
      <h2>Búsquedas</h2>
      <ol class="list">${X_LINKS.searches.map(s => `
        <li><a class="row link-row" href="${UI.esc(live(s.q))}" target="_blank" rel="noopener"><span class="xlogo">𝕏</span>
          <div class="meta"><strong>${UI.esc(s.name)}</strong><span>${UI.esc(s.q)}</span></div></a></li>`).join('')}</ol>
      <h2>Cuentas</h2>
      <ol class="list">${X_LINKS.accounts.map(([u, d]) => `
        <li><a class="row link-row" href="https://x.com/${u}" target="_blank" rel="noopener"><span class="xlogo">@</span>
          <div class="meta"><strong>@${u}</strong><span>${UI.esc(d)}</span></div></a></li>`).join('')}</ol>`;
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
    // Baja la música mientras lee y la vuelve a poner al terminar.
    const a = document.getElementById('audio');
    this.resume = a && !a.paused;
    if (this.resume) Player.toggle();
    const voice = speechSynthesis.getVoices().find(v => v.lang === 'es-AR') ||
      speechSynthesis.getVoices().find(v => v.lang.startsWith('es'));
    items.forEach((n, i) => {
      const u = new SpeechSynthesisUtterance(`${n.title}. ${n.source}.`);
      u.lang = 'es-AR';
      if (voice) u.voice = voice;
      if (i === items.length - 1) u.onend = () => this.stop(true);
      speechSynthesis.speak(u);
    });
    if (btn) btn.innerHTML = '<span>■</span> Parar';
  },

  stop(done) {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (this.resume) { this.resume = false; if (done || document.getElementById('audio').paused) Player.toggle(); }
    const btn = this.el.querySelector('[data-read]');
    if (btn) btn.innerHTML = '<span>▶</span> Escuchar titulares';
  },

  onClick(e) {
    if (e.target.closest('[data-read]')) return this.read();
  }
};
