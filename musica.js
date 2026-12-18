// Mi música: tus propias canciones, guardadas dentro de la app en el teléfono.
// Se pasan una sola vez (un archivo .zip con todo, o los .mp3 sueltos) y después
// suenan sin internet y sin abrir otras apps. Nada se sube a ningún lado.

const MusicDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('xmu-musica', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('files', mode);
      const out = fn(t.objectStore('files'));
      t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  },
  del(names) { return this.tx('readwrite', s => { names.forEach(n => s.delete(n)); }); },
  put(name, blob) { return this.tx('readwrite', s => { s.put(blob, name); }); },
  get(name) { return this.tx('readonly', s => s.get(name)); },
  clear() { return this.tx('readwrite', s => { s.clear(); }); }
};

// Lee un .zip sin descomprimir todo en memoria (las canciones van guardadas tal cual).
async function* readZip(file) {
  const u16 = (v, o) => v.getUint16(o, true), u32 = (v, o) => v.getUint32(o, true);
  const tailLen = Math.min(file.size, 65557);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tailLen - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  const count = u16(tail, eocd + 10), cdSize = u32(tail, eocd + 12), cdOff = u32(tail, eocd + 16);
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const dec = new TextDecoder();
  for (let p = 0, n = 0; n < count && u32(cd, p) === 0x02014b50; n++) {
    const method = u16(cd, p + 10), nameLen = u16(cd, p + 28), extraLen = u16(cd, p + 30), commentLen = u16(cd, p + 32);
    let size = u32(cd, p + 20), off = u32(cd, p + 42);
    const name = dec.decode(new Uint8Array(cd.buffer, p + 46, nameLen));
    if (size === 0xffffffff || off === 0xffffffff) {
      // Campo extra ZIP64
      for (let e = p + 46 + nameLen; e < p + 46 + nameLen + extraLen;) {
        const id = u16(cd, e), len = u16(cd, e + 2);
        if (id === 1) {
          let q = e + 4;
          if (u32(cd, p + 24) === 0xffffffff) q += 8;
          if (size === 0xffffffff) { size = Number(cd.getBigUint64(q, true)); q += 8; }
          if (off === 0xffffffff) off = Number(cd.getBigUint64(q, true));
        }
        e += 4 + len;
      }
    }
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    const lh = new DataView(await file.slice(off, off + 30).arrayBuffer());
    const start = off + 30 + u16(lh, 26) + u16(lh, 28);
    yield { name, method, blob: file.slice(start, start + size) };
  }
}

const KEEP_DAYS = 7;
const base = p => p.split(/[\\/]/).pop();
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mmss = s => s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '';
const isAudio = n => /\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(n);
const mime = n => ({ m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg' }[n.split('.').pop().toLowerCase()] || 'audio/mpeg');

// "0101 - Silvio Rodríguez - Ojalá.mp3" → artista y título
function fromName(f) {
  const parts = f.replace(/\.[^.]+$/, '').split(' - ').map(s => s.trim());
  if (/^\d+$/.test(parts[0])) parts.shift();
  return parts.length >= 2 ? { artist: parts[0], title: parts.slice(1).join(' - ') } : { artist: '', title: parts[0] };
}

const MyLists = {
  all() { return JSON.parse(localStorage.getItem('xmu:mislistas') || '[]'); },
  save(l) { localStorage.setItem('xmu:mislistas', JSON.stringify(l)); },
  create(nombre) {
    const l = this.all();
    const id = `m${Date.now()}`;
    l.push({ id, nombre, files: [] });
    this.save(l);
    return id;
  },
  add(id, f) {
    const l = this.all();
    const x = l.find(x => x.id === id);
    if (x && !x.files.includes(f)) x.files.push(f);
    this.save(l);
  },
  removeSong(id, f) {
    const l = this.all();
    const x = l.find(x => x.id === id);
    if (x) x.files = x.files.filter(p => p !== f);
    this.save(l);
  },
  remove(id) { this.save(this.all().filter(x => x.id !== id)); }
};

const Music = {
  el: document.getElementById('music-list'),
  chips: document.getElementById('music-lists'),
  input: document.getElementById('music-search'),
  picker: document.getElementById('music-files'),
  lib: { songs: [], lists: [] },   // songs: { f, title, artist, album, dur }
  byFile: new Map(),
  current: localStorage.getItem('xmu:musiclist') || 'todas',
  query: '',
  shuffle: localStorage.getItem('xmu:shuffle') === '1',
  queue: [],
  playing: null,
  url: null,
  adding: null,

  init() {
    this.el.addEventListener('click', e => this.onClick(e));
    this.chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (!b) return;
      if (b.dataset.id === 'nueva') return this.newList();
      this.select(b.dataset.id);
    });
    let t;
    this.input.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => { this.query = this.input.value.trim(); this.render(); }, 200);
    });
    this.picker.addEventListener('change', () => { const f = [...this.picker.files]; this.picker.value = ''; if (f.length) this.import(f); });
    document.getElementById('music-sheet').addEventListener('click', e => this.onSheet(e));
    this.load(JSON.parse(localStorage.getItem('xmu:lib') || 'null') || { songs: [], lists: [] });
    this.cleanup();
  },

  // Las canciones que no escuchaste en 7 días se borran solas del teléfono, para ahorrar espacio.
  async cleanup() {
    const limit = Date.now() - KEEP_DAYS * 86400000;
    const old = this.lib.songs.filter(s => Math.max(s.last || 0, s.added || 0) < limit && s.f !== this.playing?.f);
    if (!old.length) return;
    try { await MusicDB.del(old.map(s => s.f)); } catch { return; }
    const gone = new Set(old.map(s => s.f));
    this.load({ songs: this.lib.songs.filter(s => !gone.has(s.f)), lists: this.lib.lists });
    this.saveLib();
    toast(`Borré ${old.length} canciones que no escuchaste en ${KEEP_DAYS} días`);
  },

  load(lib) {
    this.lib = lib;
    lib.songs.forEach(s => { s.q = norm(`${s.title} ${s.artist} ${s.album || ''}`); });
    this.byFile = new Map(lib.songs.map(s => [s.f, s]));
    this.render();
  },

  saveLib() {
    localStorage.setItem('xmu:lib', JSON.stringify({ songs: this.lib.songs.map(({ q, ...s }) => s), lists: this.lib.lists }));
  },

  // Guarda en el teléfono las canciones del .zip (o los archivos sueltos) que elegiste.
  async import(files) {
    try { await navigator.storage?.persist?.(); } catch {}
    const songs = new Map(this.lib.songs.map(s => [s.f, s]));
    const lists = new Map(this.lib.lists.map(l => [l.nombre, l]));
    const meta = new Map();
    let done = 0, failed = 0;
    const progress = msg => { this.el.innerHTML = `<div class="placeholder"><span class="dot"></span><p>${msg}</p><small>No cierres la app</small></div>`; };
    const addSong = async (name, blob) => {
      const f = base(name);
      await MusicDB.put(f, new Blob([blob], { type: mime(f) }));
      songs.set(f, { f, ...fromName(f), ...(songs.get(f) || {}), f, added: Date.now() });
      progress(`Guardando canciones… ${++done}`);
    };
    const addList = (name, text) => {
      const nombre = base(name).replace(/\.m3u8?$/i, '');
      const fl = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(base);
      lists.set(nombre, { id: `s${nombre}`, nombre, files: fl });
    };
    progress('Leyendo…');
    try {
      for (const file of files) {
        if (/\.zip$/i.test(file.name)) {
          for await (const e of readZip(file)) {
            if (e.method !== 0 && !/\.(json|m3u8?)$/i.test(e.name)) { failed++; continue; }
            const blob = e.method === 0 ? e.blob
              : await new Response(e.blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
            if (isAudio(e.name)) await addSong(e.name, blob);
            else if (/\.m3u8?$/i.test(e.name)) addList(e.name, await blob.text());
            else if (base(e.name) === 'catalogo.json') JSON.parse(await blob.text()).forEach(m => meta.set(base(m.relative_path || m.file_name), m));
          }
        } else if (isAudio(file.name)) await addSong(file.name, file);
        else if (/\.m3u8?$/i.test(file.name)) addList(file.name, await file.text());
        else if (file.name === 'catalogo.json') JSON.parse(await file.text()).forEach(m => meta.set(base(m.relative_path || m.file_name), m));
      }
    } catch (err) {
      toast(err?.name === 'QuotaExceededError' ? 'No hay más espacio en el teléfono' : 'No pude leer ese archivo');
    }
    for (const [f, m] of meta) {
      const s = songs.get(f);
      if (s) Object.assign(s, { title: m.title || s.title, artist: m.artist || s.artist, album: m.album || '', dur: m.duration_seconds || s.dur });
    }
    this.load({ songs: [...songs.values()].sort((a, b) => a.f.localeCompare(b.f)), lists: [...lists.values()] });
    this.saveLib();
    toast(done ? `Listo: ${done} canciones guardadas en el teléfono` : failed ? 'Ese .zip está comprimido. Usá el que arma la compu.' : 'No encontré canciones ahí');
  },

  allLists() {
    return [...this.lib.lists, ...MyLists.all().map(l => ({ ...l, mine: true }))];
  },

  list() { return this.allLists().find(l => l.id === this.current); },

  select(id) {
    this.current = id;
    localStorage.setItem('xmu:musiclist', id);
    this.input.value = ''; this.query = '';
    this.render();
    window.scrollTo(0, 0);
  },

  newList(f) {
    const nombre = prompt('Nombre de la lista nueva')?.trim();
    if (!nombre) return;
    const id = MyLists.create(nombre);
    if (f) { MyLists.add(id, f); toast(`Agregada a ${nombre}`); this.render(); }
    else this.select(id);
  },

  row(s, list) {
    const on = this.playing?.f === s.f;
    return `<li class="row song ${on ? 'on' : ''}" data-f="${UI.esc(s.f)}">
      <span class="xlogo">${on ? '▶' : '♪'}</span>
      <div class="meta"><strong>${UI.esc(s.title)}</strong><span>${UI.esc([s.artist, s.album, mmss(s.dur)].filter(Boolean).join(' · '))}</span></div>
      ${list?.mine
        ? `<button class="fav" data-drop="${UI.esc(s.f)}" aria-label="Quitar de la lista">✕</button>`
        : `<button class="fav" data-add="${UI.esc(s.f)}" aria-label="Agregar a una lista">＋</button>`}
    </li>`;
  },

  visible() {
    const list = this.list();
    let songs = list ? list.files.map(f => this.byFile.get(f)).filter(Boolean) : this.lib.songs;
    const words = norm(this.query).split(/\s+/).filter(Boolean);
    if (words.length) songs = songs.filter(s => words.every(w => s.q.includes(w)));
    return songs;
  },

  render() {
    if (this.current !== 'todas' && !this.list()) this.current = 'todas';
    const empty = !this.lib.songs.length;
    this.input.hidden = empty;
    this.chips.hidden = empty;
    if (empty) {
      this.el.innerHTML = `<div class="placeholder music-empty"><span class="dot"></span>
        <p>Todavía no hay canciones en este teléfono.</p>
        <button class="cta" data-import><span>＋</span> Agregar mi música</button>
        <small>Elegí el archivo MiMusica.zip (o tus .mp3). Se guardan acá y suenan sin internet. Las que no escuches en ${KEEP_DAYS} días se borran solas.</small></div>`;
      return;
    }
    const list = this.list();
    this.chips.innerHTML = [{ id: 'todas', nombre: 'Todas' }, ...this.allLists()].map(l =>
      `<button class="chip ${l.id === this.current ? 'active' : ''}" data-id="${UI.esc(l.id)}">${l.mine ? '♥ ' : ''}${UI.esc(l.nombre)}</button>`).join('')
      + '<button class="chip" data-id="nueva">＋ Nueva lista</button>';
    const songs = this.visible();
    const mins = Math.round(songs.reduce((a, s) => a + (Number(s.dur) || 0), 0) / 60);
    const time = mins ? ` · ${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`}` : '';
    this.el.innerHTML = `
      <p class="lead music-head">${songs.length} canciones${time}${list?.mine ? ` · <button class="link" data-dellist>Borrar lista</button>` : ''}</p>
      ${songs.length ? `<div class="actions"><button class="cta" data-playall><span>▶</span> ${this.shuffle ? 'Reproducir mezclado' : 'Reproducir en orden'}</button>
        <button class="cta small mode" data-mode aria-label="Cambiar orden">${this.shuffle ? '🔀' : '🔁'}</button></div>
        <ol class="list">${songs.map(s => this.row(s, list)).join('')}</ol>`
        : `<p class="lead">${list?.mine && !list.files.length ? 'Lista vacía. Tocá ＋ en cualquier canción para agregarla.' : 'No encontré canciones.'}</p>`}
      ${list || this.query ? '' : `<p class="music-foot"><button class="link" data-import>＋ Agregar más canciones</button> · <button class="link" data-wipe>Borrar todo del teléfono</button><br><small>Las que no escuches en ${KEEP_DAYS} días se borran solas.</small></p>`}`;
  },

  // Reproduce una canción guardada; ⏮ ⏭ y el final de la canción pasan por la cola.
  async play(s, queue) {
    if (queue) this.queue = queue;
    const blob = await MusicDB.get(s.f).catch(() => null);
    if (!blob) { toast('Esa canción no está guardada en el teléfono'); return; }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = URL.createObjectURL(blob);
    this.playing = s;
    s.last = Date.now();
    this.saveLib();
    if (typeof NowPlaying !== 'undefined') NowPlaying.stop();
    const step = d => {
      const q = this.queue;
      if (!q.length) return;
      const i = q.findIndex(x => x.f === this.playing.f);
      this.play(q[(i + d + q.length) % q.length]);
    };
    Player.play({
      src: this.url, title: s.title, subtitle: [s.artist, s.album].filter(Boolean).join(' · '),
      tracks: true, onPrev: () => step(-1), onNext: () => step(1)
    });
    this.el.querySelectorAll('.song').forEach(r => {
      const on = r.dataset.f === s.f;
      r.classList.toggle('on', on);
      r.querySelector('.xlogo').textContent = on ? '▶' : '♪';
    });
  },

  order(songs) {
    if (!this.shuffle) return [...songs];
    const a = [...songs];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },

  async onClick(e) {
    if (e.target.closest('[data-import]')) return this.picker.click();
    if (e.target.closest('[data-mode]')) {
      this.shuffle = !this.shuffle;
      localStorage.setItem('xmu:shuffle', this.shuffle ? '1' : '0');
      return this.render();
    }
    if (e.target.closest('[data-playall]')) {
      const q = this.order(this.visible());
      if (q.length) this.play(q[0], q);
      return;
    }
    if (e.target.closest('[data-wipe]')) {
      if (!confirm('¿Borrar todas las canciones de este teléfono? Las podés volver a agregar después.')) return;
      await MusicDB.clear();
      localStorage.removeItem('xmu:lib');
      return this.load({ songs: [], lists: [] });
    }
    if (e.target.closest('[data-dellist]')) {
      const l = this.list();
      if (l?.mine && confirm(`¿Borrar la lista "${l.nombre}"?`)) { MyLists.remove(l.id); this.select('todas'); }
      return;
    }
    const drop = e.target.closest('[data-drop]');
    if (drop) { MyLists.removeSong(this.current, drop.dataset.drop); return this.render(); }
    const add = e.target.closest('[data-add]');
    if (add) return this.openSheet(add.dataset.add);
    const row = e.target.closest('[data-f]');
    const s = row && this.byFile.get(row.dataset.f);
    if (!s) return;
    // Al tocar una canción sigue con las de abajo (o mezcladas si está en modo mezcla).
    const v = this.visible();
    const i = v.findIndex(x => x.f === s.f);
    const rest = this.shuffle ? [s, ...this.order(v.filter(x => x.f !== s.f))] : [...v.slice(i), ...v.slice(0, i)];
    this.play(s, rest);
  },

  openSheet(f) {
    this.adding = f;
    const s = this.byFile.get(f);
    const sheet = document.getElementById('music-sheet');
    sheet.querySelector('.sheet-body').innerHTML = `
      <h2>Agregar a una lista</h2>
      <p class="lead">${UI.esc(s?.title || '')}</p>
      <ol class="list">${MyLists.all().map(l => `<li class="row" data-to="${l.id}"><span class="xlogo">♥</span>
        <div class="meta"><strong>${UI.esc(l.nombre)}</strong><span>${l.files.length} canciones</span></div></li>`).join('')}
        <li class="row" data-to="nueva"><span class="xlogo">＋</span><div class="meta"><strong>Lista nueva</strong></div></li></ol>
      <button class="link" data-close>Cancelar</button>`;
    sheet.hidden = false;
  },

  onSheet(e) {
    const sheet = document.getElementById('music-sheet');
    if (e.target === sheet || e.target.closest('[data-close]')) { sheet.hidden = true; return; }
    const to = e.target.closest('[data-to]');
    if (!to) return;
    sheet.hidden = true;
    if (to.dataset.to === 'nueva') return this.newList(this.adding);
    MyLists.add(to.dataset.to, this.adding);
    toast(`Agregada a ${MyLists.all().find(l => l.id === to.dataset.to)?.nombre}`);
    this.render();
  }
};
