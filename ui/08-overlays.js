/* KAZE · overlay de direcciones, buscar en página, modales y atajos */
(function () {
  const Kaze = window.Kaze;

  // ------------------------------------------------------------------ ADDRESS OVERLAY
  function suggestionIcon(item) {
    if (item.kind === 'search' || item.kind === 'open') return `<span class="suggestion-icon is-search">${Kaze.icon(item.kind === 'search' ? 'search' : 'arrowUpRight', 17)}</span>`;
    if (item.kind === 'internal') return `<span class="suggestion-icon">${Kaze.icon(item.icon || 'wind', 17)}</span>`;
    return `<span class="suggestion-icon">${Kaze.esc(Kaze.monogram(item.title, item.url))}</span>`;
  }

  function buildSuggestions() {
    const input = document.getElementById('address-input');
    const raw = input ? input.value.trim() : '';
    const q = raw.toLowerCase();
    const out = [];
    if (raw) {
      if (Kaze.isUrlLike(raw)) out.push({ kind: 'open', title: 'Abrir ' + raw, url: raw, tag: 'Ir' });
      else out.push({ kind: 'search', title: `Buscar «${raw}»`, url: raw, tag: 'Buscar' });
    }
    const seen = new Set();
    const addMatches = (items, kind, limit) => {
      let count = 0;
      for (const item of items) {
        if (count >= limit) break;
        const title = item.title || Kaze.hostOf(item.url);
        const hay = (title + ' ' + item.url).toLowerCase();
        if (q && hay.indexOf(q) === -1) continue;
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        out.push({ kind: kind, title: title, url: item.url, tag: kind === 'history' ? 'Historial' : 'Marcador' });
        count++;
      }
    };
    addMatches(Kaze.state.history || [], 'history', raw ? 6 : 6);
    addMatches(Kaze.state.bookmarks || [], 'bookmark', raw ? 4 : 4);
    if (!raw && out.length === 0) {
      out.push({ kind: 'internal', title: 'Abrir Sonidos de fondo', url: 'kaze://soundscapes', icon: 'soundscapes', tag: 'KAZE' });
      out.push({ kind: 'internal', title: 'Abrir Sitios anclados', url: 'kaze://pinned', icon: 'pin', tag: 'KAZE' });
      out.push({ kind: 'internal', title: 'Abrir Uso de KAZE', url: 'kaze://usage', icon: 'activity', tag: 'KAZE' });
      out.push({ kind: 'internal', title: 'Abrir Extensiones', url: 'kaze://extensions', icon: 'puzzle', tag: 'KAZE' });
      out.push({ kind: 'internal', title: 'Abrir Configuración', url: 'kaze://settings', icon: 'settings', tag: 'KAZE' });
    }
    if (raw) {
      // Also match internal routes by name
      const internalMatches = [['soundscapes', 'Abrir Sonidos de fondo'], ['pinned', 'Abrir Sitios anclados'], ['usage', 'Abrir Uso de KAZE'], ['extensions', 'Abrir Extensiones'], ['micro', 'Abrir Micro-funciones'], ['import', 'Importar datos'], ['settings', 'Abrir Configuración'], ['about', 'Acerca de KAZE']].filter(([r]) => r.indexOf(q) !== -1 || q.indexOf(r) !== -1);
      internalMatches.slice(0, 2).forEach(([r, title]) => out.push({ kind: 'internal', title: title, url: 'kaze://' + r, icon: Kaze.routeIcon(r), tag: 'KAZE' }));
    }
    return out;
  }

  Kaze.renderAddressOverlay = function () {
    const layer = document.getElementById('address-overlay');
    if (!layer) return;
    if (!Kaze.ui.addressOpen) { layer.classList.add('hidden'); layer.innerHTML = ''; return; }
    const suggestions = buildSuggestions();
    Kaze.ui.suggestions = suggestions;
    if (Kaze.ui.suggestionIndex >= suggestions.length) Kaze.ui.suggestionIndex = 0;
    layer.classList.remove('hidden');
    const raw = (document.getElementById('address-input') || {}).value || '';
    layer.innerHTML = `
      <div class="address-overlay-head">
        <span class="address-overlay-title">${raw.trim() ? 'Sugerencias' : (Kaze.state.history.length ? 'Recientes' : 'Empieza por aquí')}</span>
        <span class="address-overlay-hint">Escribe una dirección o una búsqueda</span>
      </div>
      ${suggestions.map((s, i) => `
        <div class="suggestion ${i === Kaze.ui.suggestionIndex ? 'is-selected' : ''}" data-suggestion-index="${i}">
          ${suggestionIcon(s)}
          <div class="suggestion-main"><div class="suggestion-title">${Kaze.esc(s.title)}</div><div class="suggestion-url">${Kaze.esc(s.kind === 'search' ? 'Búsqueda web' : (s.kind === 'open' ? 'Ir a la dirección' : s.url))}</div></div>
          <span class="suggestion-tag">${Kaze.esc(s.tag || '')}</span>
        </div>`).join('')}
      ${suggestions.length === 0 ? `<div class="empty-state">${Kaze.icon('wind', 26)}<div class="empty-state-title">El viento está en calma</div><div class="empty-state-text">Aún no hay historial ni marcadores que coincidan. Escribe una dirección o una búsqueda.</div></div>` : ''}
      <div class="address-overlay-foot">
        <span><kbd>↑</kbd> <kbd>↓</kbd> moverse</span>
        <span><kbd>Enter</kbd> abrir</span>
        <span><kbd>Esc</kbd> cerrar</span>
        <span>${Kaze.icon('shield', 12)} Filtro y navegación en Rust</span>
      </div>`;
    layer.querySelectorAll('[data-suggestion-index]').forEach((el) => el.addEventListener('click', () => {
      const idx = Number(el.getAttribute('data-suggestion-index'));
      const s = Kaze.ui.suggestions[idx];
      if (s) finishAddress(s.url);
    }));
    layer.addEventListener('mousedown', (e) => {
      if (e.target === layer) Kaze.closeAddress();
    });
  };

  function finishAddress(target) {
    Kaze.ui.addressOpen = false;
    const layer = document.getElementById('address-overlay');
    if (layer) { layer.classList.add('hidden'); layer.innerHTML = ''; }
    const input = document.getElementById('address-input');
    if (input) { input.blur(); }
    Kaze.syncContentVisibility();
    if (target != null && target !== '') Kaze.navigate(target);
    Kaze.renderToolbar();
  }

  Kaze.openAddress = function () {
    const input = document.getElementById('address-input');
    if (!input) return;
    if (!Kaze.ui.addressOpen) {
      Kaze.ui.addressOpen = true;
      Kaze.ui.suggestionIndex = 0;
    }
    const tab = Kaze.activeTab();
    input.value = tab ? (tab.url || 'kaze://start') : '';
    Kaze.renderToolbar();
    Kaze.renderAddressOverlay();
    Kaze.syncContentVisibility();
    input.focus();
    input.select();
  };

  Kaze.closeAddress = function () {
    if (!Kaze.ui.addressOpen) return;
    Kaze.ui.addressOpen = false;
    const layer = document.getElementById('address-overlay');
    if (layer) { layer.classList.add('hidden'); layer.innerHTML = ''; }
    const input = document.getElementById('address-input');
    if (input) input.blur();
    Kaze.syncContentVisibility();
    Kaze.renderToolbar();
  };

  Kaze.bindAddressInput = function () {
    const input = document.getElementById('address-input');
    if (!input) return;
    input.addEventListener('focus', () => { if (!Kaze.ui.addressOpen) { Kaze.ui.addressOpen = true; Kaze.ui.suggestionIndex = 0; input.select(); Kaze.renderToolbar(); Kaze.renderAddressOverlay(); Kaze.syncContentVisibility(); } });
    input.addEventListener('input', () => { Kaze.ui.suggestionIndex = 0; Kaze.renderAddressOverlay(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        Kaze.ui.suggestionIndex = Math.min((Kaze.ui.suggestions.length - 1), Kaze.ui.suggestionIndex + 1);
        Kaze.renderAddressOverlay();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        Kaze.ui.suggestionIndex = Math.max(0, Kaze.ui.suggestionIndex - 1);
        Kaze.renderAddressOverlay();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const s = Kaze.ui.suggestions[Kaze.ui.suggestionIndex];
        const raw = input.value.trim();
        finishAddress(raw ? (s && (s.kind === 'search' || s.kind === 'open') ? raw : (s ? s.url : raw)) : '');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        Kaze.closeAddress();
      }
    });
  };

  // ------------------------------------------------------------------ FIND BAR
  Kaze.toggleFind = function (force) {
    const next = force == null ? !Kaze.ui.findOpen : !!force;
    Kaze.ui.findOpen = next;
    document.body.classList.toggle('find-open', next);
    const bar = document.getElementById('find-bar');
    if (bar) bar.classList.toggle('hidden', !next);
    if (next) {
      setTimeout(() => { const i = document.getElementById('find-input'); if (i) { i.focus(); i.select(); } Kaze.scheduleLayout(); }, 20);
    } else {
      const i = document.getElementById('find-input');
      if (i) { i.value = ''; i.blur(); }
      const c = document.getElementById('find-count');
      if (c) c.textContent = '';
      Kaze.scheduleLayout();
    }
  };

  Kaze.runFind = async function (backwards) {
    const input = document.getElementById('find-input');
    const count = document.getElementById('find-count');
    const text = input ? input.value : '';
    if (!text) { if (count) count.textContent = ''; return; }
    try {
      const res = await Kaze.send('find', { text: text, backwards: !!backwards });
      if (count) count.textContent = res && res.found ? 'Encontrado' : 'Sin coincidencias';
    } catch (e) { if (count) count.textContent = 'No disponible'; }
  };

  Kaze.bindFindBar = function () {
    const input = document.getElementById('find-input');
    if (!input) return;
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); Kaze.runFind(e.shiftKey); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); Kaze.toggleFind(false); }
      else if (e.key === 'Backspace' && !input.value) { e.stopPropagation(); Kaze.toggleFind(false); }
    });
    const next = document.getElementById('find-next');
    const prev = document.getElementById('find-prev');
    const close = document.getElementById('find-close');
    if (next) next.addEventListener('click', () => Kaze.runFind(false));
    if (prev) prev.addEventListener('click', () => Kaze.runFind(true));
    if (close) close.addEventListener('click', () => Kaze.toggleFind(false));
  };

  // ------------------------------------------------------------------ MODAL
  Kaze.renderModal = function () {
    const layer = document.getElementById('modal-root');
    if (!layer) return;
    const m = Kaze.ui.modal;
    if (!m) { layer.innerHTML = ''; layer.classList.add('hidden'); return; }
    layer.classList.remove('hidden');
    layer.innerHTML = `<div class="modal-scrim" id="modal-scrim"><div class="modal-card" role="dialog" aria-modal="true">
      <h2 class="modal-title">${Kaze.esc(m.title || '¿Continuar?')}</h2>
      <p class="modal-text">${Kaze.esc(m.text || '')}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost btn-sm" id="modal-cancel">${Kaze.esc(m.cancelLabel || 'Cancelar')}</button>
        <button class="btn ${m.danger ? 'btn-danger' : 'btn-accent'} btn-sm" id="modal-confirm">${Kaze.esc(m.confirmLabel || 'Confirmar')}</button>
      </div>
    </div></div>`;
    const scrim = document.getElementById('modal-scrim');
    if (scrim) scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) Kaze.closeModal(); });
    const cancel = document.getElementById('modal-cancel');
    if (cancel) cancel.addEventListener('click', () => Kaze.closeModal());
    const confirm = document.getElementById('modal-confirm');
    if (confirm) confirm.addEventListener('click', () => { const cb = Kaze.ui.modal && Kaze.ui.modal.onConfirm; Kaze.closeModal(); if (cb) cb(); });
  };

  // ------------------------------------------------------------------ SHORTCUTS
  Kaze.handleShortcut = function (name) {
    const visibleTabs = Kaze.state.tabs.filter((t) => t.workspace === (Kaze.state.active_workspace || 'Personal'));
    const idx = visibleTabs.findIndex((t) => t.id === Kaze.state.active_tab);
    switch (name) {
      case 'new_tab': Kaze.send('tab_new', { url: 'kaze://start' }); break;
      case 'new_private': Kaze.send('tab_new', { url: 'kaze://start', private: true }); break;
      case 'close_tab': Kaze.closeTabAnimated(Kaze.state.active_tab); break;
      case 'reopen_tab': Kaze.send('tab_reopen'); break;
      case 'command_palette': Kaze.openCommandPalette(); break;
      case 'focus_address': Kaze.openAddress(); break;
      case 'reload': case 'hard_reload': case 'back': case 'forward': case 'print': Kaze.send('nav', { action: name }); break;
      case 'bookmark': Kaze.toggleBookmark(); break;
      case 'history': Kaze.openSidebar('history'); break;
      case 'downloads': Kaze.openSidebar('downloads'); break;
      case 'settings': Kaze.closeSidebar(); Kaze.goInternal('settings'); break;
      case 'find': Kaze.toggleFind(true); break;
      case 'zoom_in': case 'zoom_out': case 'zoom_reset': {
        const action = name === 'zoom_reset' ? 'reset' : (name === 'zoom_in' ? 'in' : 'out');
        Kaze.send('zoom', { action: action }).then((r) => { if (r && r.zoom) Kaze.toast('Zoom ' + Math.round(r.zoom * 100) + '%', 'info'); }).catch((e) => Kaze.toast(e.message, 'error'));
        break;
      }
      case 'next_tab': if (visibleTabs.length > 1) Kaze.send('tab_activate', { id: visibleTabs[(idx + 1 + visibleTabs.length) % visibleTabs.length].id }); break;
      case 'prev_tab': if (visibleTabs.length > 1) Kaze.send('tab_activate', { id: visibleTabs[(idx - 1 + visibleTabs.length) % visibleTabs.length].id }); break;
      case 'fullscreen': Kaze.windowAction('fullscreen'); break;
      case 'escape':
        if (Kaze.ui.paletteOpen) Kaze.closeCommandPalette();
        else if (Kaze.ui.extPopupOpen) Kaze.closeExtensionPopup();
        else if (Kaze.ui.modal) Kaze.closeModal();
        else if (Kaze.ui.addressOpen) Kaze.closeAddress();
        else if (Kaze.ui.findOpen) Kaze.toggleFind(false);
        else if (Kaze.ui.sidebar) Kaze.closeSidebar();
        break;
    }
  };

  Kaze.bindGlobalKeys = function () {
    window.addEventListener('keydown', (e) => {
      const ctrl = e.ctrlKey || e.metaKey;
      let name = null;
      if (ctrl && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 't') name = e.shiftKey ? 'reopen_tab' : 'new_tab';
        else if (k === 'w') name = 'close_tab';
        else if (k === 'l') name = 'focus_address';
        else if (k === 'r') name = e.shiftKey ? 'hard_reload' : 'reload';
        else if (k === 'd') name = 'bookmark';
        else if (k === 'h') name = 'history';
        else if (k === 'j') name = 'downloads';
        else if (k === 'f') name = 'find';
        else if (k === 'p') name = e.shiftKey ? 'command_palette' : 'print';
        else if (k === 'n' && e.shiftKey) name = 'new_private';
        else if (k === 'tab') name = e.shiftKey ? 'prev_tab' : 'next_tab';
        else if (k === '=' || k === '+') name = 'zoom_in';
        else if (k === '-') name = 'zoom_out';
        else if (k === '0') name = 'zoom_reset';
        else if (k === ',') name = 'settings';
      } else if (e.altKey && !ctrl) {
        if (e.key === 'ArrowLeft') name = 'back';
        else if (e.key === 'ArrowRight') name = 'forward';
      } else if (!ctrl && !e.altKey) {
        if (e.key === 'F5') name = 'reload';
        else if (e.key === 'F11') name = 'fullscreen';
        else if (e.key === 'Escape') name = 'escape';
      }
      if (name) {
        e.preventDefault();
        if (name === 'escape' && !e.altKey) {
          // Let regular Escape close overlays via the same handler.
        }
        Kaze.handleShortcut(name);
      }
    });
  };
})();
