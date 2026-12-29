/* KAZE · núcleo de estado, puente con Rust y utilidades */
(function () {
  const Kaze = (window.Kaze = window.Kaze || {});
  Kaze.state = {
    settings: {},
    bookmarks: [],
    history: [],
    downloads: [],
    notes: [],
    pins: [],
    flow: [],
    speed_dials: [],
    workspaces: ['Personal'],
    active_workspace: 'Personal',
    stats: { blocked_ads: 0, blocked_trackers: 0, pages_visited: 0, boosts_used: 0 },
    tabs: [],
    active_tab: 0,
    memory: { working_set_mb: 0, private_mb: 0, peak_mb: 0 },
    tabMemory: {},
    views: 0,
    version: '0.4.0',
    engine_version: '',
    paths: {},
    noise_mute: false,
    light_mute: false,
    maximized: false,
    ready: false,
    extensions: [],
    imports: [],
    micro_functions: { total: 0, implemented: 0, categories: {}, items: [] },
    last_cleared_at: 0,
    pinned_sites: [],
    usage: { total_seconds: 0, today_key: '', today_seconds: 0, sites: [], days: [] },
  };
  Kaze.ui = {
    sidebar: null,
    addressOpen: false,
    suggestions: [],
    suggestionIndex: 0,
    modal: null,
    settingsSection: 'look',
    findOpen: false,
    panelNoteId: null,
    clockTimer: null,
    layoutRaf: 0,
  };
  Kaze.pending = new Map();
  Kaze.seq = 1;

  Kaze.notify = function (cmd, args) {
    try {
      window.chrome.webview.postMessage({ cmd: cmd, args: args || {} });
    } catch (e) {
      console.warn('KAZE bridge no disponible', e);
    }
  };

  Kaze.send = function (cmd, args, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = Kaze.seq++;
      const timer = setTimeout(() => {
        if (Kaze.pending.has(id)) {
          Kaze.pending.delete(id);
          resolve({ timeout: true });
        }
      }, Number(timeoutMs) > 0 ? Number(timeoutMs) : 12000);
      Kaze.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(new Error(e)); },
      });
      try {
        window.chrome.webview.postMessage({ cmd: cmd, args: args || {}, id: id });
      } catch (e) {
        Kaze.pending.delete(id);
        clearTimeout(timer);
        reject(e);
      }
    });
  };

  Kaze.esc = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  Kaze.icon = function (name, size, cls) { return window.icon(name, size, cls); };

  Kaze.activeTab = function () {
    return Kaze.state.tabs.find((t) => t.id === Kaze.state.active_tab) || null;
  };
  Kaze.tabById = function (id) {
    return Kaze.state.tabs.find((t) => t.id === id) || null;
  };
  Kaze.isPrivate = function () { const t = Kaze.activeTab(); return !!(t && t.private); };

  Kaze.hostOf = function (url) {
    if (!url) return '';
    if (url.indexOf('kaze://') === 0) return 'kaze';
    try {
      const u = new URL(url);
      return u.hostname.replace(/^www\./, '');
    } catch (e) {
      const m = String(url).match(/^[a-z]+:\/\/([^\/?#]+)/i);
      return m ? m[1] : String(url);
    }
  };

  Kaze.monogram = function (title, url) {
    const source = (title && title.trim()) || Kaze.hostOf(url) || 'K';
    const m = source.match(/[\p{L}\p{N}]/u);
    return (m ? m[0] : 'K').toUpperCase();
  };

  Kaze.toneFor = function (text) {
    const tones = ['kaze', 'moss', 'glacier', 'sakura', 'sand', 'ink'];
    let sum = 0;
    const s = String(text || 'k');
    for (let i = 0; i < s.length; i++) sum += s.charCodeAt(i);
    return tones[sum % tones.length];
  };

  Kaze.formatDuration = function (seconds) {
    let s = Math.max(0, Math.round(Number(seconds) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (x) => (x < 10 ? '0' + x : '' + x);
    if (h > 0) return h + ':' + pad(m) + ':' + pad(sec);
    return m + ':' + pad(sec);
  };

  Kaze.formatBytes = function (n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  };

  Kaze.formatTime = function (ts) {
    try {
      return new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  };

  Kaze.formatDate = function (ts) {
    try {
      return new Date(ts).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) { return ''; }
  };

  Kaze.formatRelative = function (ts) {
    const diff = Date.now() - Number(ts || 0);
    if (diff < 60000) return 'ahora';
    if (diff < 3600000) return 'hace ' + Math.floor(diff / 60000) + ' min';
    if (diff < 86400000) return 'hace ' + Math.floor(diff / 3600000) + ' h';
    return Kaze.formatDate(ts);
  };

  // Tiempo de uso legible: 45 s · 12 min · 2 h 5 min
  Kaze.formatUsage = function (seconds) {
    let s = Math.max(0, Math.round(Number(seconds) || 0));
    if (s < 60) return s + ' s';
    const m = Math.floor(s / 60);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest ? h + ' h ' + rest + ' min' : h + ' h';
  };

  Kaze.cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };

  Kaze.effectiveTheme = function () {
    const pref = Kaze.state.settings.theme || 'light';
    if (pref === 'auto') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return pref;
  };

  // El bonsái se dibuja en la portada, en páginas internas tipo inicio y detrás de la
  // barra lateral en páginas web. En Configuración/Acerca de/Rendimiento se pausa para
  // mantener la lectura limpia y ahorrar CPU.
  Kaze.shouldShowBonsai = function () {
    if (Kaze.state.settings.bonsai === false) return false;
    const tab = Kaze.activeTab();
    if (!tab) return true;
    if (tab.internal) {
      const route = Kaze.routeOf ? Kaze.routeOf(tab) : 'start';
      return !(route === 'settings' || route === 'about' || route === 'performance');
    }
    return !!Kaze.ui.sidebar;
  };

  Kaze.applySettings = function () {
    const s = Kaze.state.settings;
    const root = document.documentElement;
    const theme = Kaze.effectiveTheme();
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-accent', s.accent || 'kaze');
    const motionOff = s.animations === false || s.reduce_motion === true;
    root.setAttribute('data-motion', motionOff ? 'off' : 'on');
    root.setAttribute('data-tab-motion', (!motionOff && s.tab_animations !== false) ? 'on' : 'off');
    const glass = Math.max(20, Math.min(92, Number(s.glass) || 62));
    root.style.setProperty('--glass-alpha', (glass / 100).toFixed(2));
    root.style.setProperty('--glass-alpha-soft', (Math.max(18, glass - 22) / 100).toFixed(2));
    if (window.KazeBonsai) {
      window.KazeBonsai.setTheme(theme);
      window.KazeBonsai.setWind(Number(s.wind_level != null ? s.wind_level : 2));
      window.KazeBonsai.setMotion(!motionOff);
      if (window.KazeBonsai.setShift) window.KazeBonsai.setShift(Kaze.ui.sidebar ? 44 : 0);
      window.KazeBonsai.setEnabled(Kaze.shouldShowBonsai());
    }
    document.body.classList.toggle('no-bonsai', s.bonsai === false);
    document.body.classList.toggle('is-private', Kaze.isPrivate());
    document.body.classList.toggle('no-fuji', s.fuji === false);
    if (KazeFujiApi()) {
      KazeFujiApi().setTheme(theme);
      KazeFujiApi().setMotion(!motionOff);
      KazeFujiApi().setWind(Number(s.wind_level != null ? s.wind_level : 2));
      KazeFujiApi().setEnabled(s.fuji !== false && !motionOff);
    }
  };

  function KazeFujiApi() {
    return window.KazeFuji || null;
  }

  Kaze.reportLayout = function () {
    const slot = document.getElementById('content-slot');
    if (!slot) return;
    const r = slot.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    Kaze.notify('layout', { x: r.left, y: r.top, w: r.width, h: r.height });
  };

  Kaze.scheduleLayout = function () {
    if (Kaze.ui.layoutRaf) return;
    Kaze.ui.layoutRaf = requestAnimationFrame(() => {
      Kaze.ui.layoutRaf = 0;
      Kaze.reportLayout();
    });
  };

  Kaze.syncContentVisibility = function () {
    const tab = Kaze.activeTab();
    const overlayOpen = Kaze.ui.addressOpen || !!Kaze.ui.modal || !!Kaze.ui.extPopupOpen || !!Kaze.ui.paletteOpen;
    const visible = !!tab && !tab.internal && !overlayOpen;
    Kaze.reportLayout();
    Kaze.notify('content_visible', { visible: visible });
  };

  Kaze.openSidebar = function (name) {
    if (Kaze.ui.sidebar === name) {
      Kaze.closeSidebar();
      return;
    }
    Kaze.ui.sidebar = name;
    document.body.classList.add('sidebar-open');
    document.body.setAttribute('data-sidebar', name);
    if (Kaze.renderSidebar) Kaze.renderSidebar();
    Kaze.applySettings();
    requestAnimationFrame(() => { Kaze.reportLayout(); Kaze.scheduleLayout(); });
  };

  Kaze.closeSidebar = function () {
    Kaze.ui.sidebar = null;
    document.body.classList.remove('sidebar-open');
    document.body.removeAttribute('data-sidebar');
    if (Kaze.renderSidebar) Kaze.renderSidebar();
    Kaze.applySettings();
    requestAnimationFrame(() => { Kaze.reportLayout(); Kaze.scheduleLayout(); });
  };

  Kaze.toast = function (message, kind) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast toast-' + (kind || 'info');
    const iconName = kind === 'error' ? 'alert' : kind === 'success' ? 'check' : 'wind';
    el.innerHTML = `<span class="toast-icon">${Kaze.icon(iconName, 17)}</span><span class="toast-text">${Kaze.esc(message)}</span>`;
    stack.appendChild(el);
    setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 360); }, 3600);
  };

  Kaze.openModal = function (config) {
    Kaze.ui.modal = config || {};
    Kaze.syncContentVisibility();
    if (Kaze.renderModal) Kaze.renderModal();
  };

  Kaze.closeModal = function () {
    Kaze.ui.modal = null;
    Kaze.syncContentVisibility();
    if (Kaze.renderModal) Kaze.renderModal();
  };

  Kaze.confirm = function (title, text, confirmLabel, onConfirm, danger) {
    Kaze.openModal({
      title: title,
      text: text,
      confirmLabel: confirmLabel || 'Confirmar',
      cancelLabel: 'Cancelar',
      danger: !!danger,
      onConfirm: function () { Kaze.closeModal(); if (onConfirm) onConfirm(); },
    });
  };

  Kaze.navigate = function (input) { return Kaze.send('navigate', { input: input }); };

  Kaze.applyBootstrap = function (msg) {
    Object.keys(msg).forEach((k) => {
      if (k !== 'type') Kaze.state[k] = msg[k];
    });
    Kaze.state.ready = true;
    Kaze.state.settings = Kaze.state.settings || {};
    Kaze.applySettings();
    if (Kaze.onBootstrap) Kaze.onBootstrap();
  };

  Kaze.isUrlLike = function (value) {
    const v = String(value || '').trim();
    if (!v || /\s/.test(v)) return false;
    return /^(https?|file|kaze):\/\//i.test(v) || (/^[^\/]+\.[a-z]{2,}(\/.*)?$/i.test(v));
  };

  Kaze.copyText = async function (text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) {}
      ta.remove();
      return ok;
    }
  };
})();
