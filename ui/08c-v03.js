/* KAZE 0.3.0 · micro-funciones, extensiones ligeras, importación de datos,
   paleta de comandos, animaciones de pestañas, aviso de pausa y arrastrar
   enlaces sobre la barra de pestañas */
(function () {
  const Kaze = window.Kaze;
  if (!Kaze) return;

  function ensureV03Ui() {
    const ui = Kaze.ui;
    if (ui.microFilter == null) ui.microFilter = 'all';
    if (!ui.importState) ui.importState = { loading: false, scanned: false, browsers: [], sqlite: true, selected: null, history: true, bookmarks: true, extensions: true, running: false, error: '' };
    if (!ui.breakReminder) ui.breakReminder = { timer: null, nextAt: 0, interval: 0, bannerTimer: null };
    if (ui.paletteOpen == null) ui.paletteOpen = false;
    if (ui.paletteIndex == null) ui.paletteIndex = 0;
    if (ui.paletteItems == null) ui.paletteItems = [];
    if (ui.extPopupOpen == null) ui.extPopupOpen = false;
    return ui;
  }

  function openPanel(name) {
    ensureV03Ui();
    if (Kaze.ui.sidebar === name) { if (Kaze.renderPanel) Kaze.renderPanel(); return; }
    Kaze.openSidebar(name);
  }

  // ------------------------------------------------------------------ MICRO-FUNCIONES
  function microCatalog() {
    const m = Kaze.state.micro_functions;
    return m && Array.isArray(m.items) ? m : { total: 0, implemented: 0, categories: {}, items: [] };
  }

  async function refreshMicroCatalog() {
    try {
      const res = await Kaze.send('micro_list');
      if (res && Array.isArray(res.items)) Kaze.state.micro_functions = res;
    } catch (e) {}
    return Kaze.state.micro_functions;
  }

  Kaze.renderMicroPanel = function (body) {
    const ui = ensureV03Ui();
    const cat = microCatalog();
    if (!cat.items.length) {
      body.innerHTML = `<div class="panel-card"><div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('sparkles', 16)}</div><h3 class="panel-card-title">Cargando catálogo…</h3></div><p class="panel-card-desc">Preparando las 30 micro-funciones de KAZE.</p></div>`;
      refreshMicroCatalog().then(() => { if (Kaze.ui.sidebar === 'micro') Kaze.renderPanel(); });
      return;
    }
    const filter = ui.microFilter || 'all';
    const cats = ['Bienestar', 'Pestañas', 'Privacidad'];
    const items = cat.items.filter((it) => filter === 'all' || it.category === filter);
    const settings = Kaze.state.settings || {};
    body.innerHTML = `
      <div class="micro-hero">
        <div class="micro-hero-kicker">KAZE · 30 micro-funciones</div>
        <div class="micro-hero-count"><b>${cat.implemented || 0}</b><span>/ ${cat.total || 30} implementadas</span></div>
        <p class="micro-hero-text">Inspiradas en las pausas y el bienestar de Opera Air, con extras de pestañas y privacidad. Las que tienen interruptor se guardan en tu equipo; las demás abren su herramienta o ejecutan la acción al instante.</p>
      </div>
      <div class="micro-filters">
        <button class="chip ${filter === 'all' ? 'active' : ''}" data-micro-filter="all">Todas · ${cat.total || 30}</button>
        ${cats.map((c) => `<button class="chip ${filter === c ? 'active' : ''}" data-micro-filter="${Kaze.esc(c)}">${Kaze.esc(c)} · ${(cat.categories && cat.categories[c]) || 0}</button>`).join('')}
      </div>
      <div class="micro-list">
        ${items.map((it) => {
          const on = !!it.enabled;
          const toggleHtml = it.toggle
            ? `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${Kaze.esc(it.name)}" data-micro-toggle="${Kaze.esc(it.id)}"></button>`
            : '';
          const actionHtml = it.action && it.action !== 'none'
            ? `<button class="btn btn-ghost btn-xs micro-action" data-micro-action="${Kaze.esc(it.action)}" data-micro-id="${Kaze.esc(it.id)}">${Kaze.esc(it.action_label || 'Abrir')}</button>`
            : '';
          const extra = it.id === 'break_reminder'
            ? `<div class="micro-interval"><label for="micro-break-interval">Cada</label><input class="field" id="micro-break-interval" type="number" min="5" max="120" step="5" value="${Math.max(5, Math.min(120, Number(settings.break_interval) || 30))}" data-micro-interval><span>min</span></div>`
            : '';
          return `<div class="micro-card ${on ? 'is-on' : ''}" data-micro-id="${Kaze.esc(it.id)}">
            <div class="micro-num">${String(it.n || 0).padStart(2, '0')}</div>
            <div class="micro-main">
              <div class="micro-head"><span class="micro-name">${Kaze.esc(it.name)}</span><span class="micro-cat">${Kaze.esc(it.category)}</span></div>
              <p class="micro-desc">${Kaze.esc(it.description)}</p>
              ${extra}
            </div>
            <div class="micro-side">${toggleHtml}${actionHtml}</div>
          </div>`;
        }).join('')}
      </div>`;
    body.querySelectorAll('[data-micro-filter]').forEach((b) => b.addEventListener('click', () => {
      ensureV03Ui().microFilter = b.getAttribute('data-micro-filter');
      Kaze.renderMicroPanel(body);
    }));
    body.querySelectorAll('[data-micro-toggle]').forEach((sw) => sw.addEventListener('click', async () => {
      const id = sw.getAttribute('data-micro-toggle');
      const next = !sw.classList.contains('on');
      sw.classList.toggle('on', next);
      sw.setAttribute('aria-checked', next ? 'true' : 'false');
      try {
        const res = await Kaze.send('micro_set', { id: id, enabled: next });
        if (res && Array.isArray(res.items)) Kaze.state.micro_functions = res;
        const cur = microCatalog().items.find((i) => i.id === id) || {};
        if (id === 'focus_mode') {
          Kaze.toast(next ? 'Modo enfoque activado: solo lo esencial.' : 'Modo enfoque desactivado.', 'info');
          if (next) { Kaze.closeSidebar(); return; }
        } else if (id === 'dnt_gpc') {
          Kaze.toast(next ? 'DNT y GPC activados en todas las peticiones.' : 'DNT y GPC desactivados.', 'info');
        } else if (id === 'break_reminder') {
          const iv = Math.max(5, Math.min(120, Number(Kaze.state.settings.break_interval) || 30));
          Kaze.toast(next ? `Aviso de pausa activado: cada ${iv} minutos.` : 'Aviso de pausa desactivado.', 'info');
        } else {
          Kaze.toast((cur.name || 'Micro-función') + (next ? ' activada.' : ' desactivada.'), 'info');
        }
      } catch (e) {
        sw.classList.toggle('on', !next);
        sw.setAttribute('aria-checked', next ? 'false' : 'true');
        Kaze.toast(e.message, 'error');
      }
      if (Kaze.ui.sidebar === 'micro') Kaze.renderPanel();
    }));
    body.querySelectorAll('[data-micro-action]').forEach((b) => b.addEventListener('click', () => Kaze.runMicroAction(b.getAttribute('data-micro-action'), b.getAttribute('data-micro-id'))));
    const interval = body.querySelector('[data-micro-interval]');
    if (interval) interval.addEventListener('change', async () => {
      let v = Math.round(Number(interval.value) || 30);
      v = Math.max(5, Math.min(120, v));
      interval.value = v;
      try {
        await Kaze.send('setting_set', { key: 'break_interval', value: v });
        Kaze.toast('Aviso de pausa cada ' + v + ' minutos.', 'success');
      } catch (e) { Kaze.toast(e.message, 'error'); }
    });
  };

  Kaze.toggleFocusMode = async function () {
    const cur = microCatalog().items.find((i) => i.id === 'focus_mode');
    const next = cur ? !cur.enabled : !(Kaze.state.settings || {}).focus_mode;
    try {
      const res = await Kaze.send('micro_set', { id: 'focus_mode', enabled: next });
      if (res && Array.isArray(res.items)) Kaze.state.micro_functions = res;
      Kaze.toast(next ? 'Modo enfoque activado: solo lo esencial.' : 'Modo enfoque desactivado.', 'info');
      if (next && Kaze.ui.sidebar) Kaze.closeSidebar();
    } catch (e) { Kaze.toast(e.message, 'error'); }
  };

  Kaze.clearBrowsingDataNow = function () {
    Kaze.confirm('¿Borrar caché, cookies e historial?', 'Se borran la caché, las cookies, el almacenamiento web y el historial de KAZE. Tus marcadores, notas, extensiones y contraseñas guardadas se conservan.', 'Borrar ahora', async () => {
      try {
        const r = await Kaze.send('clear_browsing_data', {}, 90000);
        if (r && r.cleared) {
          Kaze.state.last_cleared_at = r.at || Date.now();
          Kaze.toast('Caché, cookies e historial borrados.', 'success');
          const cur = Kaze.activeTab();
          if (cur && cur.internal && Kaze.routeOf && Kaze.routeOf(cur) === 'settings') Kaze.renderInternal();
        }
      } catch (e) { Kaze.toast(e.message, 'error'); }
    }, true);
  };

  Kaze.runMicroAction = async function (action, _id) {
    ensureV03Ui();
    const tab = Kaze.activeTab();
    const a = String(action || '');
    if (a.indexOf('panel:') === 0) { openPanel(a.slice(6)); return; }
    if (a.indexOf('settings:') === 0) {
      const section = a.slice(9) || 'look';
      Kaze.ui.settingsSection = section;
      Kaze.closeSidebar();
      try { await Kaze.send('navigate', { input: 'kaze://settings' }); } catch (e) { Kaze.toast(e.message, 'error'); }
      if (Kaze.activeTab && Kaze.activeTab() && Kaze.activeTab().internal) Kaze.ui.settingsSection = section;
      if (Kaze.renderInternal) Kaze.renderInternal();
      return;
    }
    if (a.indexOf('cmd:') !== 0) return;
    const cmd = a.slice(4);
    try {
      switch (cmd) {
        case 'light_mute': {
          const next = !Kaze.state.light_mute;
          await Kaze.send('light_mute', { enabled: next });
          Kaze.state.light_mute = next;
          Kaze.toast(next ? 'Light Mute activado: luz atenuada.' : 'Light Mute desactivado.', 'info');
          break;
        }
        case 'noise_mute': {
          const next = !Kaze.state.noise_mute;
          await Kaze.send('noise_mute', { enabled: next });
          Kaze.state.noise_mute = next;
          Kaze.toast(next ? 'Noise Mute activado: todo en silencio.' : 'Noise Mute desactivado.', 'info');
          break;
        }
        case 'focus_mode': await Kaze.toggleFocusMode(); break;
        case 'sleep_tab': await Kaze.runMenuAction('sleep_tab'); break;
        case 'reopen_tab': await Kaze.send('tab_reopen'); break;
        case 'duplicate_tab':
          if (tab) await Kaze.send('tab_duplicate', { id: tab.id });
          else Kaze.toast('No hay pestaña activa.', 'info');
          break;
        case 'pin_mute_tab':
          if (!tab) { Kaze.toast('No hay pestaña activa.', 'info'); break; }
          if (!tab.pinned) {
            await Kaze.send('tab_toggle_pin', { id: tab.id });
            Kaze.toast('Pestaña fijada.', 'success');
          } else {
            await Kaze.send('tab_toggle_mute', { id: tab.id });
            Kaze.toast(tab.muted ? 'Pestaña con sonido.' : 'Pestaña silenciada.', 'success');
          }
          break;
        case 'tab_cleanup': {
          const r = await Kaze.send('tab_close_duplicates');
          const n = (r && r.closed) || 0;
          Kaze.toast(n ? `${n} pestaña(s) duplicada(s) cerrada(s).` : 'No hay pestañas duplicadas.', n ? 'success' : 'info');
          break;
        }
        case 'cycle_workspace': Kaze.cycleWorkspace(); break;
        case 'command_palette': Kaze.openCommandPalette(); break;
        case 'clear_now': Kaze.clearBrowsingDataNow(); break;
        case 'private_tab': await Kaze.send('tab_new', { url: 'kaze://start', private: true }); break;
        default: break;
      }
    } catch (e) { Kaze.toast(e.message, 'error'); }
  };

  // ------------------------------------------------------------------ EXTENSIONES
  function extCardHtml(ext) {
    const perms = Array.isArray(ext.permissions) ? ext.permissions : [];
    const permsText = perms.length ? perms.slice(0, 8).join(', ') + (perms.length > 8 ? '…' : '') : 'ninguno';
    const src = ext.source_detail || ext.source || 'local';
    const note = String(ext.compatibility_note || (ext.compatible ? 'Compatible' : 'Compatibilidad limitada'));
    const noteClass = ext.compatible ? (note.indexOf('Parcial') === 0 ? 'is-partial' : 'is-ok') : 'is-limited';
    return `<div class="ext-card ${ext.enabled ? 'is-enabled' : 'is-disabled'}" data-ext-id="${Kaze.esc(ext.id)}">
      <div class="ext-head">
        <span class="ext-icon tone-${Kaze.esc(ext.icon_color || 'kaze')}">${Kaze.esc(ext.icon_letter || 'E')}</span>
        <div class="ext-titles">
          <div class="ext-name">${Kaze.esc(ext.name)} <span class="ext-ver">v${Kaze.esc(ext.version || '0')}</span></div>
          <div class="ext-meta">Manifest v${Kaze.esc(ext.manifest_version || '?')} · ${Kaze.esc(src)}</div>
        </div>
        <button class="switch ${ext.enabled ? 'on' : ''}" role="switch" aria-checked="${ext.enabled ? 'true' : 'false'}" aria-label="Activar ${Kaze.esc(ext.name)}" data-ext-toggle="${Kaze.esc(ext.id)}"></button>
      </div>
      ${ext.description ? `<p class="ext-desc">${Kaze.esc(ext.description)}</p>` : ''}
      <div class="ext-badges">
        <span class="ext-pill">${Kaze.icon('code', 11)} ${Number(ext.content_blocks) || 0} content script(s)</span>
        <span class="ext-pill">${Kaze.icon('layers', 11)} ${ext.has_popup ? 'Popup' : 'Sin popup'}</span>
        <span class="ext-pill">${Kaze.icon('shield', 11)} ${Kaze.esc(permsText)}</span>
      </div>
      <div class="ext-note ${noteClass}">${Kaze.icon(ext.compatible ? 'info' : 'alert', 12)}<span>${Kaze.esc(note)}</span></div>
      <div class="ext-actions">
        ${ext.has_popup ? `<button class="btn btn-accent btn-xs" data-ext-popup="${Kaze.esc(ext.id)}" ${ext.enabled ? '' : 'disabled'}>${Kaze.icon('external', 12)} Abrir popup</button>` : ''}
        <button class="btn btn-ghost btn-xs" data-ext-remove="${Kaze.esc(ext.id)}">${Kaze.icon('trash', 12)} Quitar</button>
      </div>
    </div>`;
  }

  Kaze.renderExtensionsPanel = function (body) {
    ensureV03Ui();
    const exts = Array.isArray(Kaze.state.extensions) ? Kaze.state.extensions : [];
    body.innerHTML = `
      <div class="panel-card ext-install-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('puzzle', 16)}</div><h3 class="panel-card-title">Instalar extensión</h3></div>
        <p class="panel-card-desc">Pega un <b>ID o enlace de Chrome Web Store</b>, una URL directa a <b>.crx</b> o <b>.zip</b>, o la ruta de una carpeta desempaquetada. KAZE descarga el paquete, lee su <code>manifest.json</code> y ejecuta sus content scripts y su popup.</p>
        <div class="ext-install-row">
          <input class="field" id="ext-install-input" placeholder="ID o URL de Chrome Web Store, URL .crx/.zip o carpeta local" spellcheck="false" autocomplete="off">
          <button class="btn btn-accent btn-sm" id="ext-install-btn">${Kaze.icon('downloads', 14)} Instalar</button>
        </div>
        <div class="ext-install-status" id="ext-install-status" role="status"></div>
        <div class="ext-install-hint">Ejemplos: <code>chromewebstore.google.com/detail/…/&lt;ID&gt;</code> · <code>https://ejemplo.com/extension.crx</code> · <code>C:\\ruta\\a\\mi-extension</code></div>
      </div>
      <div class="panel-card ext-limits">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('info', 16)}</div><h3 class="panel-card-title">Compatibilidad real</h3></div>
        <p class="panel-card-desc">El motor WebView2 (Chromium) no expone la API de extensiones de Chrome, así que KAZE implementa un subconjunto propio: <b>content scripts</b> (JS/CSS en páginas http/https), <b>popup</b> con un puente <code>chrome.*</code> básico (storage, runtime, tabs.create) y almacenamiento del popup aislado. <b>No</b> se ejecutan service workers/background, webRequest, declarativeNetRequest, nativeMessaging, alarms ni notifications; si una extensión depende de eso se indica en su tarjeta. Las pestañas privadas nunca ejecutan extensiones.</p>
      </div>
      <div class="panel-section-label">Instaladas · ${exts.length}</div>
      <div class="ext-list" id="ext-list">
        ${exts.length ? exts.map(extCardHtml).join('') : `<div class="empty-state">${Kaze.icon('puzzle', 26)}<div class="empty-state-title">Aún no hay extensiones</div><div class="empty-state-text">Instala una desde Chrome Web Store, un .crx/.zip o una carpeta local. También puedes importarlas desde otro navegador en «Importar datos».</div></div>`}
      </div>`;
    const input = body.querySelector('#ext-install-input');
    const btn = body.querySelector('#ext-install-btn');
    const status = body.querySelector('#ext-install-status');
    const doInstall = async () => {
      const value = (input.value || '').trim();
      if (!value) {
        if (status) { status.textContent = 'Escribe un ID, una URL o una ruta local.'; status.className = 'ext-install-status is-error'; }
        input.focus();
        return;
      }
      btn.disabled = true; input.disabled = true;
      if (status) { status.textContent = 'Descargando y preparando la extensión…'; status.className = 'ext-install-status is-busy'; }
      try {
        const res = await Kaze.send('extension_install', { input: value }, 120000);
        if (res && res.timeout) {
          if (status) { status.textContent = 'La instalación sigue en curso. Revisa la lista en unos segundos.'; status.className = 'ext-install-status'; }
        } else if (res && res.id) {
          const list = Array.isArray(Kaze.state.extensions) ? Kaze.state.extensions.slice() : [];
          const i = list.findIndex((e) => e.id === res.id);
          if (i >= 0) list[i] = res; else list.push(res);
          Kaze.state.extensions = list;
          Kaze.toast('Extensión instalada: ' + res.name + ' ' + (res.version || ''), 'success');
          input.value = '';
          if (status) { status.textContent = res.compatibility_note || ''; status.className = 'ext-install-status is-ok'; }
        }
      } catch (e) {
        if (status) { status.textContent = e.message; status.className = 'ext-install-status is-error'; }
        Kaze.toast(e.message, 'error');
      } finally {
        btn.disabled = false; input.disabled = false;
      }
    };
    if (btn) btn.addEventListener('click', doInstall);
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doInstall(); } });
    body.querySelectorAll('[data-ext-toggle]').forEach((sw) => sw.addEventListener('click', async () => {
      const id = sw.getAttribute('data-ext-toggle');
      const next = !sw.classList.contains('on');
      try {
        await Kaze.send('extension_toggle', { id: id, enabled: next });
        const ext = (Kaze.state.extensions || []).find((e) => e.id === id);
        if (ext) ext.enabled = next;
        Kaze.toast(next ? 'Extensión activada.' : 'Extensión desactivada: su CSS se retira; recarga la página para retirar su JS.', 'info');
      } catch (e) { Kaze.toast(e.message, 'error'); }
      if (Kaze.ui.sidebar === 'extensions') Kaze.renderPanel();
    }));
    body.querySelectorAll('[data-ext-popup]').forEach((b) => b.addEventListener('click', () => Kaze.openExtensionPopup(b.getAttribute('data-ext-popup'))));
    body.querySelectorAll('[data-ext-remove]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-ext-remove');
      const ext = (Kaze.state.extensions || []).find((e) => e.id === id);
      Kaze.confirm('¿Quitar ' + (ext ? ext.name : 'esta extensión') + '?', 'Se elimina de KAZE y deja de inyectarse en las páginas. Puedes volver a instalarla cuando quieras.', 'Quitar', async () => {
        try {
          await Kaze.send('extension_remove', { id: id });
          Kaze.state.extensions = (Kaze.state.extensions || []).filter((e) => e.id !== id);
          Kaze.toast('Extensión quitada.', 'success');
        } catch (e) { Kaze.toast(e.message, 'error'); }
        if (Kaze.ui.sidebar === 'extensions') Kaze.renderPanel();
      }, true);
    }));
  };

  function ensureExtPopupLayer() {
    let layer = document.getElementById('ext-popup-root');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'ext-popup-root';
      layer.className = 'ext-popup-layer hidden';
      document.body.appendChild(layer);
    }
    return layer;
  }

  Kaze.closeExtensionPopup = function () {
    ensureV03Ui();
    const layer = document.getElementById('ext-popup-root');
    if (layer) { layer.classList.add('hidden'); layer.innerHTML = ''; }
    Kaze.ui.extPopupOpen = false;
    Kaze.syncContentVisibility();
  };

  // Almacenamiento del popup: el iframe va con sandbox (origen opaco) para que no
  // pueda tocar la interfaz de KAZE; su localStorage se emula con un puente de
  // mensajes hacia el proceso de interfaz y se conserva durante la sesión.
  function extStoreRead(id) {
    ensureV03Ui();
    const stores = Kaze.ui.extStores || (Kaze.ui.extStores = {});
    if (stores[id] && typeof stores[id] === 'object') return stores[id];
    try {
      const raw = window.localStorage.getItem('kaze-ext-store:' + id);
      if (raw) { stores[id] = JSON.parse(raw) || {}; return stores[id]; }
    } catch (e) {}
    stores[id] = {};
    return stores[id];
  }

  function extStoreWrite(id, data) {
    ensureV03Ui();
    const stores = Kaze.ui.extStores || (Kaze.ui.extStores = {});
    stores[id] = data && typeof data === 'object' ? data : {};
    try { window.localStorage.setItem('kaze-ext-store:' + id, JSON.stringify(stores[id])); } catch (e) {}
  }

  function extPopupPrelude(id) {
    const dataJson = JSON.stringify(extStoreRead(id)).replace(/</g, '\\u003c');
    const idJson = JSON.stringify(String(id)).replace(/</g, '\\u003c');
    return `<script data-kaze-ext-prelude="1">(function(){
  var ID = ${idJson};
  var data = ${dataJson};
  function push() { try { window.parent.postMessage({ source: 'kaze-ext-popup', type: 'storage', id: ID, data: data }, '*'); } catch (e) {} }
  var fake = {
    getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[String(k)] = String(v); push(); },
    removeItem: function (k) { delete data[String(k)]; push(); },
    clear: function () { Object.keys(data).forEach(function (k) { delete data[k]; }); push(); },
    key: function (i) { var ks = Object.keys(data); return i >= 0 && i < ks.length ? ks[i] : null; }
  };
  try { Object.defineProperty(fake, 'length', { get: function () { return Object.keys(data).length; } }); } catch (e) {}
  try { Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return fake; } }); } catch (e) {}
})();<\/script>`;
  }

  Kaze.openExtensionPopup = async function (id) {
    ensureV03Ui();
    let res;
    try { res = await Kaze.send('extension_popup', { id: id }); } catch (e) { Kaze.toast(e.message, 'error'); return; }
    if (!res || !res.html) return;
    Kaze.ui.extPopupId = id;
    const srcdoc = extPopupPrelude(id) + String(res.html);
    const layer = ensureExtPopupLayer();
    layer.innerHTML = `<div class="ext-popup-scrim" id="ext-popup-scrim"><div class="ext-popup-card glass-strong" role="dialog" aria-modal="true" aria-label="${Kaze.esc(res.title || res.name || 'Popup de extensión')}">
      <div class="ext-popup-head">
        <div class="ext-popup-titles"><div class="ext-popup-kicker">Popup de extensión</div><div class="ext-popup-title">${Kaze.esc(res.title || res.name || 'Extensión')}</div></div>
        <button class="panel-close" id="ext-popup-close" aria-label="Cerrar popup">${Kaze.icon('x', 16)}</button>
      </div>
      <iframe class="ext-popup-frame" id="ext-popup-frame" title="${Kaze.esc(res.title || res.name || 'Popup')}" sandbox="allow-scripts allow-forms allow-modals" srcdoc="${Kaze.esc(srcdoc)}"></iframe>
    </div></div>`;
    layer.classList.remove('hidden');
    Kaze.ui.extPopupOpen = true;
    Kaze.syncContentVisibility();
    const closeBtn = layer.querySelector('#ext-popup-close');
    if (closeBtn) closeBtn.addEventListener('click', () => Kaze.closeExtensionPopup());
    const scrim = layer.querySelector('#ext-popup-scrim');
    if (scrim) scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) Kaze.closeExtensionPopup(); });
  };

  // Los popups se ejecutan en un iframe `srcdoc` con sandbox (origen opaco):
  // solo pueden pedir a KAZE que abra una URL http(s) en una pestaña nueva.
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || typeof d !== 'object' || d.source !== 'kaze-ext-popup') return;
    const frame = document.getElementById('ext-popup-frame');
    if (!frame || e.source !== frame.contentWindow) return;
    const currentId = Kaze.ui.extPopupId;
    if (d.type === 'storage') {
      if (currentId && d.id === currentId && d.data && typeof d.data === 'object') extStoreWrite(currentId, d.data);
      return;
    }
    if (d.type === 'open_url') {
      const url = String(d.url || '').trim();
      if (/^https?:\/\//i.test(url)) {
        Kaze.closeExtensionPopup();
        Kaze.send('tab_new', { url: url, activate: true }).catch((err) => Kaze.toast(err.message, 'error'));
      }
    }
  });

  // Indicador para salir del modo enfoque desde la propia barra superior.
  Kaze.syncFocusModeUi = function () {
    const on = !!(Kaze.state.settings && Kaze.state.settings.focus_mode);
    let chip = document.getElementById('focus-exit-chip');
    if (!on) {
      if (chip) chip.remove();
      return;
    }
    if (!chip) {
      chip = document.createElement('button');
      chip.id = 'focus-exit-chip';
      chip.className = 'focus-exit-btn';
      chip.type = 'button';
      chip.title = 'Salir del modo enfoque';
      chip.innerHTML = `${Kaze.icon('target', 13)}<span>Salir de enfoque</span>`;
      chip.addEventListener('click', () => Kaze.toggleFocusMode());
      const strip = document.getElementById('tabstrip');
      const anchor = document.getElementById('workspace-chip');
      if (strip && anchor && anchor.parentNode === strip) strip.insertBefore(chip, anchor);
      else if (strip) strip.appendChild(chip);
    }
  };

  // ------------------------------------------------------------------ IMPORTAR DATOS
  async function scanImportBrowsers() {
    const st = ensureV03Ui().importState;
    st.loading = true; st.error = '';
    try {
      const res = await Kaze.send('import_scan', {}, 30000);
      const list = res && Array.isArray(res.browsers) ? res.browsers : [];
      st.browsers = list;
      st.sqlite = !!(res && res.sqlite);
      if (!st.selected || !list.some((p) => p.id === st.selected)) st.selected = list.length ? list[0].id : null;
      st.scanned = true;
    } catch (e) {
      st.error = e.message;
      st.scanned = true;
    }
    st.loading = false;
    return st;
  }

  Kaze.renderImportPanel = function (body) {
    const st = ensureV03Ui().importState;
    if (!st.scanned) {
      body.innerHTML = `<div class="panel-card"><div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('import', 16)}</div><h3 class="panel-card-title">Analizando navegadores…</h3></div><p class="panel-card-desc">Buscando perfiles de Chrome, Edge, Brave, Opera, Vivaldi, Firefox y más en tu equipo. Solo lectura.</p></div>`;
      if (!st.loading) scanImportBrowsers().then(() => { if (Kaze.ui.sidebar === 'import') Kaze.renderPanel(); });
      return;
    }
    const browsers = st.browsers || [];
    const sel = browsers.find((p) => p.id === st.selected) || null;
    const records = Array.isArray(Kaze.state.imports) ? Kaze.state.imports : [];
    body.innerHTML = `
      <div class="panel-card import-intro">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('import', 16)}</div><h3 class="panel-card-title">Mudanza desde otro navegador</h3></div>
        <p class="panel-card-desc">KAZE lee los datos de otros navegadores instalados en tu equipo <b>en modo solo lectura</b> (nunca los modifica). Importa <b>historial</b>, <b>marcadores</b> y <b>extensiones</b> cuando su formato lo permite. No se importan contraseñas, cookies, tarjetas ni pestañas abiertas.</p>
        <div class="import-facts">
          <span class="pill">${Kaze.icon('layers', 12)} ${browsers.length} perfil(es)</span>
          <span class="pill">${Kaze.icon('shield', 12)} ${st.sqlite ? 'SQLite del sistema disponible' : 'SQLite no disponible: historial limitado'}</span>
          <button class="btn btn-ghost btn-xs" id="import-rescan">${Kaze.icon('refresh', 12)} Analizar de nuevo</button>
        </div>
      </div>
      ${st.error ? `<div class="panel-card import-error">${Kaze.icon('alert', 15)} ${Kaze.esc(st.error)}</div>` : ''}
      ${browsers.length === 0 ? `<div class="panel-card"><div class="empty-state">${Kaze.icon('compass', 26)}<div class="empty-state-title">No se encontraron perfiles</div><div class="empty-state-text">Abre Chrome, Edge, Brave, Vivaldi, Opera o Firefox al menos una vez en este equipo y vuelve a analizar. Si usas una instalación portable, KAZE no puede detectarla automáticamente.</div></div></div>` : `
      <div class="panel-section-label">Elige el navegador de origen</div>
      <div class="import-profiles" id="import-profiles">
        ${browsers.map((p) => {
          const active = sel && p.id === sel.id;
          return `<button class="import-profile ${active ? 'is-selected' : ''}" data-import-profile="${Kaze.esc(p.id)}" type="button">
            <span class="import-radio"></span>
            <span class="import-profile-main">
              <span class="import-profile-name">${Kaze.esc(p.label || p.browser)} <span class="import-profile-tag">${Kaze.esc(p.profile || 'Default')}</span></span>
              <span class="import-path" title="${Kaze.esc(p.path || '')}">${Kaze.esc(p.path || '')}</span>
              <span class="import-pills">
                <span class="ext-pill ${p.history ? 'is-ok' : ''}">${Kaze.icon('clock', 10)} ${p.history ? 'Historial' : 'Sin historial'}</span>
                <span class="ext-pill ${p.bookmarks ? 'is-ok' : ''}">${Kaze.icon('bookmarks', 10)} ${p.bookmarks ? 'Marcadores' : 'Sin marcadores'}</span>
                <span class="ext-pill ${p.extensions ? 'is-ok' : ''}">${Kaze.icon('puzzle', 10)} ${p.extensions ? p.extensions + ' ext.' : 'Sin extensiones'}</span>
              </span>
              ${p.note ? `<span class="import-note">${Kaze.esc(p.note)}</span>` : ''}
            </span>
          </button>`;
        }).join('')}
      </div>
      <div class="panel-card import-options">
        <div class="setting-group-title">Qué importar</div>
        <div class="toggle-row"><div><div class="toggle-label">Historial</div><div class="toggle-desc">Entradas recientes del navegador de origen (hasta 2500).</div></div><button class="switch ${st.history ? 'on' : ''}" data-import-opt="history" ${sel && sel.history ? '' : 'disabled'}></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Marcadores</div><div class="toggle-desc">Se añaden a tus marcadores sin duplicar los que ya tengas (hasta 3000).</div></div><button class="switch ${st.bookmarks ? 'on' : ''}" data-import-opt="bookmarks" ${sel && sel.bookmarks ? '' : 'disabled'}></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Extensiones</div><div class="toggle-desc">Carpetas locales y, si hay ID de Chrome Web Store, descarga desde la tienda. Su compatibilidad se indica luego en el panel Extensiones.</div></div><button class="switch ${st.extensions ? 'on' : ''}" data-import-opt="extensions" ${sel && sel.extensions ? '' : 'disabled'}></button></div>
        <div class="row wrap import-actions">
          <button class="btn btn-accent btn-sm" id="import-run-btn" ${sel && !st.running ? '' : 'disabled'}>${st.running ? '<span class="spinner" style="width:13px;height:13px"></span> Importando…' : Kaze.icon('import', 14) + ' Importar seleccionado'}</button>
          <span class="import-run-note">${sel ? 'Origen: ' + Kaze.esc(sel.label || sel.browser) + ' · ' + Kaze.esc(sel.profile || 'Default') : 'Selecciona un perfil'}</span>
        </div>
      </div>`}
      <div class="panel-section-label">Importaciones recientes</div>
      <div class="import-records">
        ${records.length ? records.slice(0, 8).map((r) => `<div class="import-record">
          <div class="import-record-head"><b>${Kaze.esc(r.browser || 'Navegador')}</b><span class="import-profile-tag">${Kaze.esc(r.profile || '')}</span><span class="import-record-date">${Kaze.esc(Kaze.formatRelative(r.imported_at))}</span></div>
          <div class="import-record-stats">
            <span class="ext-pill is-ok">${Kaze.icon('bookmarks', 10)} ${r.bookmarks || 0} marcadores</span>
            <span class="ext-pill is-ok">${Kaze.icon('clock', 10)} ${r.history || 0} historial</span>
            <span class="ext-pill ${r.extensions_ok ? 'is-ok' : ''}">${Kaze.icon('puzzle', 10)} ${r.extensions_ok || 0} ext. instaladas</span>
            ${r.extensions_queued ? `<span class="ext-pill">${r.extensions_queued} en cola</span>` : ''}
            ${r.extensions_failed ? `<span class="ext-pill is-bad">${r.extensions_failed} fallidas</span>` : ''}
          </div>
          ${(Array.isArray(r.notes) && r.notes.length) ? `<ul class="import-record-notes">${r.notes.slice(0, 6).map((n) => `<li>${Kaze.esc(n)}</li>`).join('')}</ul>` : ''}
        </div>`).join('') : `<div class="import-empty">Todavía no has importado datos de otro navegador.</div>`}
      </div>`;

    const rescan = body.querySelector('#import-rescan');
    if (rescan) rescan.addEventListener('click', () => { st.scanned = false; st.error = ''; Kaze.renderPanel(); });
    body.querySelectorAll('[data-import-profile]').forEach((b) => b.addEventListener('click', () => {
      st.selected = b.getAttribute('data-import-profile');
      Kaze.renderPanel();
    }));
    body.querySelectorAll('[data-import-opt]').forEach((sw) => sw.addEventListener('click', () => {
      if (sw.disabled) return;
      const opt = sw.getAttribute('data-import-opt');
      st[opt] = !sw.classList.contains('on');
      Kaze.renderPanel();
    }));
    const run = body.querySelector('#import-run-btn');
    if (run) run.addEventListener('click', async () => {
      if (!sel || st.running) return;
      st.running = true;
      Kaze.renderPanel();
      try {
        const res = await Kaze.send('import_run', {
          profile: sel.id,
          history: !!(st.history && sel.history),
          bookmarks: !!(st.bookmarks && sel.bookmarks),
          extensions: !!(st.extensions && sel.extensions),
        }, 120000);
        const rec = res && res.record;
        if (rec) {
          const queued = (res && typeof res.queued === 'number') ? res.queued : (rec.extensions_queued || 0);
          const msg = `Importado de ${rec.browser}: ${rec.bookmarks} marcadores, ${rec.history} de historial, ${rec.extensions_ok} extensión(es) instalada(s)` + (queued ? `, ${queued} en cola desde la tienda.` : '.');
          Kaze.toast(msg, 'success');
        }
      } catch (e) { Kaze.toast(e.message, 'error'); }
      st.running = false;
      if (Kaze.ui.sidebar === 'import') Kaze.renderPanel();
    });
  };

  // ------------------------------------------------------------------ PALETA DE COMANDOS
  function paletteCommands() {
    const s = Kaze.state.settings || {};
    const simple = (fn) => () => { try { const r = fn(); if (r && r.catch) r.catch((e) => Kaze.toast(e.message, 'error')); } catch (e) { Kaze.toast(e.message, 'error'); } };
    return [
      { title: 'Nueva pestaña', sub: 'Abrir kaze://start · Ctrl+T', icon: 'plus', run: simple(() => Kaze.send('tab_new', { url: 'kaze://start' })) },
      { title: 'Nueva pestaña privada', sub: 'InPrivate, sin historial ni sesión', icon: 'eye', run: simple(() => Kaze.send('tab_new', { url: 'kaze://start', private: true })) },
      { title: 'Reabrir pestaña cerrada', sub: 'Ctrl+Shift+T', icon: 'reload', run: simple(() => Kaze.send('tab_reopen')) },
      { title: 'Dormir pestaña activa', sub: 'Libera su RAM sin cerrarla', icon: 'moon', run: simple(() => Kaze.runMenuAction('sleep_tab')) },
      { title: 'Duplicar pestaña activa', sub: 'Copia en el mismo espacio de trabajo', icon: 'copy', run: simple(() => { const t = Kaze.activeTab(); if (t) return Kaze.send('tab_duplicate', { id: t.id }); }) },
      { title: 'Cerrar pestañas duplicadas', sub: 'Limpieza de pestañas', icon: 'eraser', run: simple(() => Kaze.runMicroAction('cmd:tab_cleanup')) },
      { title: 'Cambiar de espacio de trabajo', sub: 'Siguiente espacio disponible', icon: 'layers', run: simple(() => Kaze.cycleWorkspace()) },
      { title: 'Micro-funciones (30)', sub: 'Bienestar, pestañas y privacidad', icon: 'sparkles', run: simple(() => openPanel('micro')) },
      { title: 'Extensiones', sub: 'Instalar, activar y abrir popups', icon: 'puzzle', run: simple(() => openPanel('extensions')) },
      { title: 'Importar datos de otro navegador', sub: 'Historial, marcadores y extensiones', icon: 'import', run: simple(() => openPanel('import')) },
      { title: 'Tomar un respiro', sub: 'Respiración guiada', icon: 'break', run: simple(() => openPanel('break')) },
      { title: 'Paisajes sonoros', sub: 'Lluvia, viento, bosque, ruido marrón…', icon: 'soundscapes', run: simple(() => openPanel('soundscapes')) },
      { title: 'Boosts', sub: 'Head Cleanse, binaurales, luz y ruido', icon: 'boosts', run: simple(() => openPanel('boosts')) },
      { title: 'Notas', sub: 'Ideas ligeras, siempre a mano', icon: 'notes', run: simple(() => openPanel('notes')) },
      { title: 'Marcadores', sub: 'Los lugares a los que quieres volver', icon: 'bookmarks', run: simple(() => openPanel('bookmarks')) },
      { title: 'Historial', sub: 'Tu recorrido reciente', icon: 'history', run: simple(() => openPanel('history')) },
      { title: 'Descargas', sub: 'Archivos guardados en tu equipo', icon: 'downloads', run: simple(() => openPanel('downloads')) },
      { title: 'Modo enfoque', sub: s.focus_mode ? 'Activado · pulsa para salir' : 'Oculta el riel, silencia el audio, solo lo esencial', icon: 'target', run: simple(() => Kaze.toggleFocusMode()) },
      { title: 'Silenciar todo (Noise Mute)', sub: 'Silencia pestañas y pausa vídeos o música', icon: 'volumeOff', run: simple(() => Kaze.runMicroAction('cmd:noise_mute')) },
      { title: 'Atenuar luz (Light Mute)', sub: 'Baja brillo y saturación de la página', icon: 'sun', run: simple(() => Kaze.runMicroAction('cmd:light_mute')) },
      { title: 'Borrar caché, cookies e historial', sub: 'Limpieza inmediata del perfil', icon: 'eraser', run: simple(() => Kaze.clearBrowsingDataNow()) },
      { title: 'Configuración', sub: 'Apariencia, privacidad, rendimiento…', icon: 'settings', run: simple(() => { Kaze.closeSidebar(); return Kaze.goInternal('settings'); }) },
      { title: 'Configuración · Privacidad', sub: 'DNT, GPC, Solo HTTPS, limpieza…', icon: 'shield', run: simple(() => Kaze.runMicroAction('settings:privacy')) },
      { title: 'Configuración · Rendimiento', sub: 'Memoria y carga rápida', icon: 'cpu', run: simple(() => Kaze.runMicroAction('settings:performance')) },
      { title: 'Captura de pantalla', sub: 'Guarda la página actual', icon: 'camera', run: simple(() => Kaze.runMenuAction('snapshot')) },
      { title: 'Buscar en la página', sub: 'Ctrl+F', icon: 'search', run: simple(() => Kaze.toggleFind(true)) },
      { title: 'Imprimir', sub: 'Ctrl+P', icon: 'printer', run: simple(() => Kaze.send('nav', { action: 'print' })) },
      { title: 'Acerca de KAZE', sub: 'Versión ' + (Kaze.state.version || ''), icon: 'wind', run: simple(() => { Kaze.closeSidebar(); return Kaze.goInternal('about'); }) },
    ];
  }

  function paletteItems(query) {
    const q = String(query || '').trim().toLowerCase();
    const out = [];
    const ws = Kaze.state.active_workspace || 'Personal';
    const parts = q.split(/\s+/).filter(Boolean);
    (Kaze.state.tabs || []).filter((t) => t.workspace === ws).forEach((t) => {
      const title = Kaze.tabTitle(t);
      const hay = (title + ' ' + (t.url || '')).toLowerCase();
      if (parts.length && !parts.every((p) => hay.indexOf(p) !== -1)) return;
      const route = String(t.url || '').replace('kaze://', '').split(/[\/?#]/)[0] || 'start';
      out.push({
        kind: 'Pestaña',
        icon: t.internal ? Kaze.routeIcon(route) : 'globe',
        title: title,
        sub: t.url || '',
        run: () => Kaze.send('tab_activate', { id: t.id }),
      });
    });
    paletteCommands().forEach((c) => {
      const hay = (c.title + ' ' + (c.sub || '')).toLowerCase();
      if (parts.length && !parts.every((p) => hay.indexOf(p) !== -1)) return;
      out.push({ kind: 'Comando', icon: c.icon, title: c.title, sub: c.sub || '', run: c.run });
    });
    return out;
  }

  function runPaletteIndex(i) {
    const items = Kaze.ui.paletteItems || [];
    const it = items[i];
    if (!it) return;
    Kaze.closeCommandPalette();
    try {
      const r = it.run();
      if (r && r.catch) r.catch((e) => Kaze.toast(e.message, 'error'));
    } catch (e) { Kaze.toast(e.message, 'error'); }
  }

  function ensurePaletteLayer() {
    let layer = document.getElementById('command-palette');
    if (layer) return layer;
    layer = document.createElement('div');
    layer.id = 'command-palette';
    layer.className = 'palette-layer hidden';
    layer.innerHTML = `<div class="palette-scrim" id="palette-scrim"></div>
      <div class="palette-card glass-strong" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
        <div class="palette-input-row">
          <span class="palette-ic">${Kaze.icon('command', 17)}</span>
          <input class="palette-input" id="palette-input" placeholder="Salta a una pestaña o escribe un comando…" autocomplete="off" spellcheck="false" aria-label="Buscar pestañas o comandos">
          <kbd>Esc</kbd>
        </div>
        <div class="palette-list" id="palette-list"></div>
        <div class="palette-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> moverse</span><span><kbd>Enter</kbd> ejecutar</span><span id="palette-count"></span></div>
      </div>`;
    document.body.appendChild(layer);
    const input = layer.querySelector('#palette-input');
    input.addEventListener('input', () => { Kaze.ui.paletteIndex = 0; Kaze.renderCommandPalette(); });
    input.addEventListener('keydown', (e) => {
      const items = Kaze.ui.paletteItems || [];
      if (e.key === 'ArrowDown') {
        e.preventDefault(); e.stopPropagation();
        if (!items.length) return;
        Kaze.ui.paletteIndex = (Kaze.ui.paletteIndex + 1) % items.length;
        Kaze.renderCommandPalette();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        if (!items.length) return;
        Kaze.ui.paletteIndex = (Kaze.ui.paletteIndex - 1 + items.length) % items.length;
        Kaze.renderCommandPalette();
      } else if (e.key === 'Enter') {
        e.preventDefault(); e.stopPropagation();
        runPaletteIndex(Kaze.ui.paletteIndex);
      } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        Kaze.closeCommandPalette();
      } else if (e.key === 'Tab') { e.preventDefault(); }
    });
    const scrim = layer.querySelector('#palette-scrim');
    if (scrim) scrim.addEventListener('mousedown', () => Kaze.closeCommandPalette());
    return layer;
  }

  Kaze.renderCommandPalette = function () {
    ensureV03Ui();
    const layer = document.getElementById('command-palette');
    if (!layer) return;
    if (!Kaze.ui.paletteOpen) { layer.classList.add('hidden'); return; }
    const input = document.getElementById('palette-input');
    const list = document.getElementById('palette-list');
    const count = document.getElementById('palette-count');
    if (!input || !list) return;
    const items = paletteItems(input.value);
    Kaze.ui.paletteItems = items;
    if (Kaze.ui.paletteIndex >= items.length) Kaze.ui.paletteIndex = Math.max(0, items.length - 1);
    if (Kaze.ui.paletteIndex < 0) Kaze.ui.paletteIndex = 0;
    list.innerHTML = items.length
      ? items.map((it, i) => `<button class="palette-item ${i === Kaze.ui.paletteIndex ? 'is-selected' : ''}" data-palette-index="${i}" type="button">
          <span class="palette-item-icon">${Kaze.icon(it.icon || 'arrowUpRight', 16)}</span>
          <span class="palette-item-main"><span class="palette-item-title">${Kaze.esc(it.title)}</span><span class="palette-item-sub">${Kaze.esc(it.sub || '')}</span></span>
          <span class="palette-item-kind">${Kaze.esc(it.kind)}</span>
        </button>`).join('')
      : `<div class="palette-empty">${Kaze.icon('search', 22)}<div>Sin resultados para «${Kaze.esc(input.value.trim())}»</div><span>Prueba con el nombre de una pestaña o de un comando.</span></div>`;
    if (count) count.textContent = `${items.length} resultado(s)`;
    const sel = list.querySelector('.palette-item.is-selected');
    if (sel && sel.scrollIntoView) { try { sel.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    list.querySelectorAll('[data-palette-index]').forEach((el) => el.addEventListener('click', () => runPaletteIndex(Number(el.getAttribute('data-palette-index')))));
  };

  Kaze.openCommandPalette = function () {
    ensureV03Ui();
    if (Kaze.ui.paletteOpen) { Kaze.closeCommandPalette(); return; }
    const layer = ensurePaletteLayer();
    Kaze.ui.paletteOpen = true;
    Kaze.ui.paletteIndex = 0;
    layer.classList.remove('hidden');
    const input = document.getElementById('palette-input');
    if (input) input.value = '';
    Kaze.renderCommandPalette();
    Kaze.syncContentVisibility();
    setTimeout(() => { if (input) input.focus(); }, 20);
  };

  Kaze.closeCommandPalette = function () {
    ensureV03Ui();
    Kaze.ui.paletteOpen = false;
    const layer = document.getElementById('command-palette');
    if (layer) layer.classList.add('hidden');
    const input = document.getElementById('palette-input');
    if (input) input.blur();
    Kaze.syncContentVisibility();
  };

  // ------------------------------------------------------------------ AVISO DE PAUSA
  function hideBreakBanner() {
    const el = document.getElementById('break-banner');
    if (el) el.remove();
    document.body.classList.remove('break-banner-open');
    const br = ensureV03Ui().breakReminder;
    if (br.bannerTimer) { clearTimeout(br.bannerTimer); br.bannerTimer = null; }
  }

  Kaze.hideBreakReminder = hideBreakBanner;

  Kaze.showBreakReminder = function () {
    const ui = ensureV03Ui();
    const br = ui.breakReminder;
    hideBreakBanner();
    const el = document.createElement('div');
    el.id = 'break-banner';
    el.className = 'break-banner glass-strong';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span class="break-banner-icon">${Kaze.icon('break', 18)}</span>
      <div class="break-banner-text"><b>Es un buen momento para un respiro</b><span>Llevas un rato frente a la pantalla. Respira con KAZE durante un minuto.</span></div>
      <div class="break-banner-actions">
        <button class="btn btn-accent btn-xs" id="break-banner-go">${Kaze.icon('break', 12)} Respirar</button>
        <button class="btn btn-ghost btn-xs" id="break-banner-later">Luego</button>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('break-banner-open');
    const go = el.querySelector('#break-banner-go');
    if (go) go.addEventListener('click', () => { hideBreakBanner(); openPanel('break'); });
    const later = el.querySelector('#break-banner-later');
    if (later) later.addEventListener('click', () => hideBreakBanner());
    br.bannerTimer = setTimeout(() => hideBreakBanner(), 25000);
  };

  Kaze.syncBreakReminder = function () {
    const ui = ensureV03Ui();
    const s = Kaze.state.settings || {};
    const br = ui.breakReminder;
    if (!s.break_reminder) {
      if (br.timer) { clearInterval(br.timer); br.timer = null; }
      br.nextAt = 0; br.interval = 0;
      hideBreakBanner();
      return;
    }
    const interval = Math.max(5, Math.min(120, Number(s.break_interval) || 30));
    if (!br.timer) {
      br.interval = interval;
      br.nextAt = Date.now() + interval * 60000;
      br.timer = setInterval(() => {
        const cur = Kaze.state.settings || {};
        if (!cur.break_reminder) { Kaze.syncBreakReminder(); return; }
        if (Date.now() >= br.nextAt) {
          br.nextAt = Date.now() + Math.max(5, Math.min(120, Number(cur.break_interval) || 30)) * 60000;
          Kaze.showBreakReminder();
        }
      }, 15000);
    } else if (br.interval !== interval) {
      br.interval = interval;
      br.nextAt = Date.now() + interval * 60000;
    }
    if (!br.nextAt || br.nextAt - Date.now() > interval * 60000 + 5000) br.nextAt = Date.now() + interval * 60000;
  };

  // ------------------------------------------------------------------ ARRASTRAR ENLACES A LA BARRA DE PESTAÑAS
  function normalizeDroppedUrls(text) {
    const out = [];
    const seen = new Set();
    const push = (rawUrl) => {
      let u = String(rawUrl || '').trim().replace(/^[<"'(]+|[>"')>,.;]+$/g, '');
      if (!u || u.charAt(0) === '#') return;
      if (/^https?:\/\//i.test(u) || /^file:\/\//i.test(u)) {
        // ya es URL absoluta
      } else if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([\/?#].*)?$/i.test(u)) {
        u = 'https://' + u;
      } else {
        return;
      }
      try {
        const parsed = new URL(u);
        if (!/^(https?|file):$/.test(parsed.protocol)) return;
      } catch (e) { return; }
      if (u.length > 2048) u = u.slice(0, 2048);
      const key = u.replace(/\/+$/, '');
      if (seen.has(key)) return;
      seen.add(key);
      out.push(u);
    };
    String(text || '').split(/[\r\n]+/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const parts = trimmed.split(/\s+/).filter(Boolean);
      if (parts.length > 1 && parts.every((p) => /^https?:\/\//i.test(p))) parts.forEach(push);
      else push(trimmed);
    });
    return out.slice(0, 24);
  }

  Kaze.parseDroppedUrls = function (dt) {
    const chunks = [];
    const add = (s) => { if (s) chunks.push(String(s)); };
    try { add(dt.getData('text/uri-list')); } catch (e) {}
    try { add(dt.getData('text/x-moz-url')); } catch (e) {}
    try { add(dt.getData('text/plain')); } catch (e) {}
    try {
      const html = dt.getData('text/html');
      if (html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('a[href]').forEach((a) => add(a.getAttribute('href')));
      }
    } catch (e) {}
    return normalizeDroppedUrls(chunks.join('\n'));
  };

  Kaze.normalizeDroppedUrls = normalizeDroppedUrls;

  Kaze.bindTabStripDnD = function (tabs) {
    const strip = document.getElementById('tabstrip');
    if (!tabs || !strip) return;
    let draggingId = null;
    let dragDepth = 0;
    let hintEl = null;
    let lineEl = null;

    function hideDropHint() { if (hintEl) hintEl.classList.add('hidden'); }
    function showDropHint() {
      if (!hintEl) {
        hintEl = document.createElement('div');
        hintEl.id = 'tab-drop-hint';
        hintEl.className = 'tab-drop-hint';
        document.body.appendChild(hintEl);
      }
      hintEl.innerHTML = `${Kaze.icon('plus', 13)} Suelta aquí para abrir como pestaña nueva`;
      hintEl.classList.remove('hidden');
    }
    function ensureLine() {
      if (!lineEl) { lineEl = document.createElement('span'); lineEl.className = 'tab-drop-line'; }
      if (lineEl.parentNode !== tabs) tabs.appendChild(lineEl);
      return lineEl;
    }
    function hideLine() { if (lineEl && lineEl.parentNode) lineEl.parentNode.removeChild(lineEl); }
    function placeLine(clientX) {
      const els = Array.from(tabs.querySelectorAll('.tab:not(.closing)'));
      if (!els.length) return null;
      let target = null, after = false;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (clientX < r.left + r.width / 2) { target = el; after = false; break; }
        if (clientX <= r.right) { target = el; after = true; break; }
      }
      if (!target) { target = els[els.length - 1]; after = true; }
      const line = ensureLine();
      const tr = target.getBoundingClientRect();
      const wrapRect = tabs.getBoundingClientRect();
      line.style.left = Math.max(0, (after ? tr.right : tr.left) - wrapRect.left + tabs.scrollLeft - 1) + 'px';
      return { targetId: Number(target.getAttribute('data-tab-id')), after: after };
    }
    function hasExternal(e) {
      if (draggingId != null) return false;
      const dt = e.dataTransfer;
      if (!dt) return false;
      const types = dt.types ? Array.from(dt.types) : [];
      return types.indexOf('text/uri-list') !== -1 || types.indexOf('text/x-moz-url') !== -1 || types.indexOf('text/plain') !== -1 || types.indexOf('text/html') !== -1;
    }

    // --- Reordenar pestañas internas ---
    tabs.addEventListener('dragstart', (e) => {
      const tab = e.target.closest && e.target.closest('.tab');
      if (!tab) return;
      draggingId = Number(tab.getAttribute('data-tab-id'));
      tab.classList.add('dragging');
      try {
        e.dataTransfer.setData('text/plain', String(draggingId));
        e.dataTransfer.effectAllowed = 'move';
      } catch (err) {}
    });
    tabs.addEventListener('dragend', (e) => {
      const tab = e.target.closest && e.target.closest('.tab');
      if (tab) tab.classList.remove('dragging');
      draggingId = null;
      dragDepth = 0;
      hideLine();
      strip.classList.remove('is-drop-target', 'is-reordering');
      hideDropHint();
    });
    tabs.addEventListener('dragover', (e) => {
      if (draggingId == null) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
      strip.classList.add('is-reordering');
      placeLine(e.clientX);
    });
    tabs.addEventListener('drop', (e) => {
      if (draggingId == null) return;
      e.preventDefault();
      e.stopPropagation();
      const pos = placeLine(e.clientX);
      const id = draggingId;
      draggingId = null;
      hideLine();
      strip.classList.remove('is-reordering');
      if (!pos) return;
      const full = (Kaze.state.tabs || []).slice();
      const fromIdx = full.findIndex((t) => t.id === id);
      if (fromIdx < 0) return;
      const dragged = full.splice(fromIdx, 1)[0];
      const targetIdx = full.findIndex((t) => t.id === pos.targetId);
      if (targetIdx < 0) return;
      const to = targetIdx + (pos.after ? 1 : 0);
      if (to === fromIdx) return;
      const next = full.slice();
      next.splice(to, 0, dragged);
      Kaze.state.tabs = next;
      Kaze.renderTabs();
      Kaze.send('tab_reorder', { id: id, to: to }).catch((err) => Kaze.toast(err.message, 'error'));
    });

    // --- Soltar enlaces desde otra pestaña, navegador o aplicación ---
    strip.addEventListener('dragenter', (e) => {
      if (!hasExternal(e)) return;
      e.preventDefault();
      dragDepth++;
      strip.classList.add('is-drop-target');
      showDropHint();
    });
    strip.addEventListener('dragover', (e) => {
      if (draggingId != null) return;
      if (!hasExternal(e)) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
      strip.classList.add('is-drop-target');
      showDropHint();
    });
    strip.addEventListener('dragleave', (e) => {
      if (draggingId != null) return;
      // Ignora los cambios de hijo dentro de la barra; solo limpia al salir de ella.
      if (e.relatedTarget && strip.contains(e.relatedTarget)) return;
      dragDepth = 0;
      strip.classList.remove('is-drop-target');
      hideDropHint();
    });
    strip.addEventListener('drop', (e) => {
      if (draggingId != null) return;
      if (!hasExternal(e) && !(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length)) return;
      e.preventDefault();
      e.stopPropagation();
      dragDepth = 0;
      strip.classList.remove('is-drop-target');
      hideDropHint();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        Kaze.toast('Para abrir archivos locales usa Ctrl+O o escribe su ruta en la barra de direcciones.', 'info');
        return;
      }
      let urls = [];
      try { urls = Kaze.parseDroppedUrls(e.dataTransfer); } catch (err) { urls = []; }
      if (!urls.length) { Kaze.toast('Ese elemento no contiene un enlace que KAZE pueda abrir.', 'info'); return; }
      if (urls.length === 1) {
        Kaze.send('tab_new', { url: urls[0], activate: true })
          .then(() => Kaze.toast('Enlace abierto en una pestaña nueva: ' + Kaze.hostOf(urls[0]), 'success'))
          .catch((err) => Kaze.toast(err.message, 'error'));
      } else {
        Kaze.send('tab_new_many', { urls: urls, activate: true })
          .then((r) => Kaze.toast(((r && r.count) || urls.length) + ' enlaces abiertos como pestañas.', 'success'))
          .catch((err) => Kaze.toast(err.message, 'error'));
      }
    });
  };

  // Evita que la WebView2 de la interfaz navegue por accidente si se suelta un
  // enlace o un archivo fuera de la barra de pestañas, sin romper el pegar texto
  // arrastrado en campos editables (barra de direcciones, notas, install de extensiones).
  function isEditableTarget(t) {
    if (!t || !t.closest) return false;
    return !!t.closest('input, textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]');
  }
  document.addEventListener('dragover', (e) => {
    const strip = document.getElementById('tabstrip');
    if (strip && strip.contains(e.target)) return;
    if (isEditableTarget(e.target)) return;
    if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.length) {
      const types = Array.from(e.dataTransfer.types);
      if (types.indexOf('text/uri-list') !== -1 || types.indexOf('Files') !== -1 || types.indexOf('text/html') !== -1) {
        e.preventDefault();
        try { e.dataTransfer.dropEffect = 'none'; } catch (err) {}
      }
    }
  });
  document.addEventListener('drop', (e) => {
    const strip = document.getElementById('tabstrip');
    if (strip && strip.contains(e.target)) return;
    if (isEditableTarget(e.target)) return;
    e.preventDefault();
  });

  // Exponer utilidades para pruebas de interfaz.
  Kaze.v03 = {
    normalizeDroppedUrls: normalizeDroppedUrls,
    paletteCommands: paletteCommands,
    openPanel: openPanel,
  };
})();
