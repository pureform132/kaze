/* KAZE · arranque, puente de eventos y enlaces de la interfaz */
(function () {
  const Kaze = window.Kaze;

  function updateWorkspaceChip() {
    const label = document.getElementById('workspace-label');
    const dot = document.getElementById('workspace-dot');
    const ws = Kaze.state.active_workspace || 'Personal';
    if (label) label.textContent = ws;
    if (dot) dot.textContent = Kaze.monogram(ws, ws);
  }

  Kaze.updateWorkspaceChip = updateWorkspaceChip;

  Kaze.renderAll = function () {
    Kaze.applySettings();
    Kaze.renderChrome();
    Kaze.renderInternal();
    updateWorkspaceChip();
    Kaze.syncContentVisibility();
  };

  function applyBootstrap(msg) {
    Kaze.applyBootstrap(msg);
    Kaze.renderAll();
    document.body.classList.add('kaze-ready');
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'bootstrap': applyBootstrap(msg); break;
      case 'tabs': {
        const prevActive = Kaze.state.active_tab;
        const prevTab = Kaze.state.tabs.find((t) => t.id === prevActive) || null;
        Kaze.state.tabs = msg.tabs || [];
        Kaze.state.active_tab = msg.active_tab;
        if (msg.active_workspace) Kaze.state.active_workspace = msg.active_workspace;
        const newTab = Kaze.state.tabs.find((t) => t.id === msg.active_tab) || null;
        const viewKey = (t) => (t ? (t.internal ? 'internal:' + t.url : (t.sleeping ? 'sleep:' : 'web:') + t.url) : null);
        const prevView = viewKey(prevTab);
        const newView = viewKey(newTab);
        const tabChanged = prevActive !== msg.active_tab;
        if (tabChanged && Kaze.ui.addressOpen) Kaze.closeAddress();
        Kaze.applySettings();
        Kaze.renderTabs();
        Kaze.renderToolbar();
        // Solo repintamos la vista interna si cambia la vista activa o su ruta/estado.
        // Así una pestaña en segundo plano no interrumpe lo que escribes en Ajustes.
        if (tabChanged || prevView !== newView || (newTab && newTab.internal && Kaze.ui.addressOpen === false && prevView === null)) {
          Kaze.renderInternal();
        }
        updateWorkspaceChip();
        Kaze.syncContentVisibility();
        if (tabChanged && newTab && newTab.internal && newTab.url === 'kaze://start' && !Kaze.ui.addressOpen) {
          setTimeout(() => {
            const hero = document.getElementById('hero-search-input');
            if (hero && Kaze.state.tabs.some((t) => t.id === Kaze.state.active_tab && t.url === 'kaze://start')) hero.focus();
          }, 70);
        }
        if (Kaze.refreshTabHover) Kaze.refreshTabHover();
        if (Kaze.ui.tabHover && Kaze.ui.tabHover.id != null && Kaze.requestTabMemory) {
          setTimeout(() => Kaze.requestTabMemory(), 450);
        }
        if (Kaze.ui.addressOpen) Kaze.renderAddressOverlay();
        break;
      }
      case 'settings':
        Kaze.state.settings = msg.settings || {};
        Kaze.applySettings();
        Kaze.renderChrome();
        Kaze.renderInternal();
        if (Kaze.ui.addressOpen) Kaze.renderAddressOverlay();
        break;
      case 'settings_reset':
        Kaze.toast('Ajustes restablecidos', 'success');
        break;
      case 'bookmarks':
        Kaze.state.bookmarks = msg.bookmarks || [];
        Kaze.renderToolbar();
        Kaze.renderBookmarksBar();
        if (Kaze.ui.sidebar === 'bookmarks') Kaze.renderPanel();
        break;
      case 'history':
        Kaze.state.history = msg.history || [];
        if (Kaze.ui.sidebar === 'history') Kaze.renderPanel();
        break;
      case 'downloads':
        Kaze.state.downloads = msg.downloads || [];
        if (Kaze.ui.sidebar === 'downloads') Kaze.renderPanel();
        break;
      case 'notes':
        Kaze.state.notes = msg.notes || [];
        if (Kaze.ui.sidebar === 'notes') Kaze.renderPanel();
        break;
      case 'pins':
        Kaze.state.pins = msg.pins || [];
        if (Kaze.ui.sidebar === 'pinboards') Kaze.renderPanel();
        break;
      case 'flow':
        Kaze.state.flow = msg.flow || [];
        if (Kaze.ui.sidebar === 'flow') Kaze.renderPanel();
        break;
      case 'speed_dials':
        Kaze.state.speed_dials = msg.speed_dials || [];
        if (Kaze.activeTab() && Kaze.activeTab().internal) Kaze.renderInternal();
        break;
      case 'workspaces':
        Kaze.state.workspaces = msg.workspaces || [];
        if (Kaze.activeTab() && Kaze.activeTab().internal) Kaze.renderInternal();
        if (Kaze.ui.sidebar === 'settings') Kaze.renderPanel();
        break;
      case 'stats':
        Kaze.state.stats = msg.stats || {};
        if (Kaze.ui.sidebar === 'air') Kaze.renderPanel();
        break;
      case 'toast':
        Kaze.toast(msg.message || '', msg.kind || 'info');
        break;
      case 'reply': {
        const p = Kaze.pending.get(msg.id);
        if (p) {
          Kaze.pending.delete(msg.id);
          if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'Error'));
        }
        break;
      }
      case 'shortcut':
        if (msg.name) Kaze.handleShortcut(msg.name);
        break;
      default: break;
    }
  }

  function bindStaticUi() {
    document.getElementById('brand-mark').innerHTML = window.KAZE_LOGO_SVG;

    // Ventana
    document.getElementById('win-minimize').addEventListener('click', () => Kaze.windowAction('minimize'));
    document.getElementById('win-maximize').addEventListener('click', () => Kaze.windowAction('maximize'));
    document.getElementById('win-close').addEventListener('click', () => Kaze.windowAction('close'));
    const drag = document.getElementById('drag-region');
    if (drag) {
      drag.addEventListener('mousedown', (e) => { if (e.button === 0) Kaze.windowAction('drag'); });
      drag.addEventListener('dblclick', () => Kaze.windowAction('maximize'));
    }
    document.getElementById('tabstrip').addEventListener('dblclick', (e) => {
      if (e.target === document.getElementById('tabstrip')) Kaze.windowAction('maximize');
    });
    document.getElementById('workspace-chip').addEventListener('click', () => Kaze.cycleWorkspace());

    // Pestañas
    document.getElementById('tab-new').addEventListener('click', () => Kaze.send('tab_new', { url: 'kaze://start' }));
    const tabs = document.getElementById('tabs');
    tabs.addEventListener('click', (e) => {
      const close = e.target.closest('[data-tab-close]');
      if (close) { e.stopPropagation(); Kaze.send('tab_close', { id: Number(close.getAttribute('data-tab-close')) }); return; }
      const tab = e.target.closest('.tab');
      if (tab) Kaze.send('tab_activate', { id: Number(tab.getAttribute('data-tab-id')) });
    });
    tabs.addEventListener('auxclick', (e) => {
      if (e.button !== 1) return;
      const tab = e.target.closest('.tab');
      if (tab) { e.preventDefault(); Kaze.send('tab_close', { id: Number(tab.getAttribute('data-tab-id')) }); }
    });
    tabs.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        tabs.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    }, { passive: false });
    let draggingId = null;
    tabs.addEventListener('dragstart', (e) => {
      const tab = e.target.closest('.tab');
      if (!tab) return;
      draggingId = Number(tab.getAttribute('data-tab-id'));
      tab.classList.add('dragging');
      try { e.dataTransfer.setData('text/plain', String(draggingId)); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}
    });
    tabs.addEventListener('dragend', (e) => { const tab = e.target.closest('.tab'); if (tab) tab.classList.remove('dragging'); draggingId = null; });
    tabs.addEventListener('dragover', (e) => { if (draggingId != null) e.preventDefault(); });
    tabs.addEventListener('drop', (e) => {
      e.preventDefault();
      const target = e.target.closest('.tab');
      if (!target || draggingId == null) return;
      const targetId = Number(target.getAttribute('data-tab-id'));
      if (targetId === draggingId) return;
      const to = Kaze.state.tabs.findIndex((t) => t.id === targetId);
      if (to >= 0) Kaze.send('tab_reorder', { id: draggingId, to: to });
    });

    // Navegación
    document.getElementById('btn-back').addEventListener('click', () => Kaze.navAction('back'));
    document.getElementById('btn-forward').addEventListener('click', () => Kaze.navAction('forward'));
    document.getElementById('btn-reload').addEventListener('click', () => Kaze.navAction('reload'));
    document.getElementById('btn-home').addEventListener('click', () => Kaze.navAction('home'));
    document.getElementById('btn-bookmark').addEventListener('click', () => Kaze.toggleBookmark());
    document.getElementById('air-quick-btn').addEventListener('click', () => Kaze.openSidebar('air'));
    document.getElementById('main-menu-btn').addEventListener('click', () => Kaze.openSidebar('menu'));

    Kaze.bindAddressInput();
    Kaze.bindFindBar();
    Kaze.bindGlobalKeys();
    if (Kaze.bindTabHover) Kaze.bindTabHover();

    // Riel y panel
    document.getElementById('rail-scroll').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-panel]');
      if (btn) Kaze.openSidebar(btn.getAttribute('data-panel'));
    });
    document.getElementById('sidebar-panel').addEventListener('click', (e) => {
      if (e.target.closest('#panel-close')) Kaze.closeSidebar();
    });

    // Observadores de tamaño: mantiene la vista WebView2 alineada con el slot
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => Kaze.scheduleLayout());
      ro.observe(document.getElementById('content-slot'));
    }
    window.addEventListener('resize', () => Kaze.scheduleLayout());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) Kaze.scheduleLayout(); });
  }

  function mountBonsai() {
    if (window.KazeBonsai) {
      try { window.KazeBonsai.mount(document.getElementById('bonsai-canvas')); } catch (e) { console.warn('Bonsái no disponible', e); }
    }
  }

  function boot() {
    bindStaticUi();
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && mq.addEventListener) mq.addEventListener('change', () => Kaze.applySettings());
    } catch (e) {}
    Kaze.onBootstrap = function () {
      Kaze.renderAll();
    };
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.addEventListener('message', (event) => {
        let data = event.data;
        if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return; } }
        handleMessage(data);
      });
      // La interfaz pide el estado de inmediato; el bonsái se monta justo después para
      // que la primera ventana esté usable cuanto antes.
      Kaze.notify('ready', {});
      requestAnimationFrame(() => setTimeout(mountBonsai, 0));
    } else {
      // Vista previa fuera de KAZE: datos de muestra para inspección visual
      mountBonsai();
      Kaze.applySettings();
      Kaze.renderAll();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
