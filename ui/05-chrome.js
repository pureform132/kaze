/* KAZE · pestañas, barra de herramientas y estructura del panel lateral */
(function () {
  const Kaze = window.Kaze;

  Kaze.sidebarMeta = {
    air: { title: 'Air', subtitle: 'Un poco de aire antes de seguir.', icon: 'air' },
    boosts: { title: 'Boosts', subtitle: 'Ajustes suaves para tu atención.', icon: 'boosts' },
    break: { title: 'Tomar un respiro', subtitle: 'Respira, suelta y vuelve con calma.', icon: 'break' },
    soundscapes: { title: 'Paisajes sonoros', subtitle: 'Sonido sintetizado, sin descargas.', icon: 'soundscapes' },
    notes: { title: 'Notas', subtitle: 'Ideas ligeras, siempre a mano.', icon: 'notes' },
    bookmarks: { title: 'Marcadores', subtitle: 'Los lugares a los que quieres volver.', icon: 'bookmarks' },
    history: { title: 'Historial', subtitle: 'Tu recorrido reciente por la web.', icon: 'history' },
    downloads: { title: 'Descargas', subtitle: 'Archivos guardados en tu equipo.', icon: 'downloads' },
    pinboards: { title: 'Tableros', subtitle: 'Recortes, enlaces y notas visuales.', icon: 'pinboards' },
    flow: { title: 'My Flow', subtitle: 'Un espacio para soltar enlaces y texto.', icon: 'flow' },
    ai: { title: 'KAZE AI', subtitle: 'Un asistente sereno, con tu propia clave.', icon: 'sparkles' },
    menu: { title: 'Menú', subtitle: 'Todo KAZE, a un clic.', icon: 'menu' },
    settings: { title: 'Configuración', subtitle: 'Ajustes, privacidad y rendimiento.', icon: 'settings' },
  };

  Kaze.routeIcon = function (route) {
    return ({ start: 'home', settings: 'settings', about: 'wind', performance: 'cpu', history: 'history', bookmarks: 'bookmarks', downloads: 'downloads', notes: 'notes', pinboards: 'pinboards', flow: 'flow', air: 'air', boosts: 'boosts', break: 'break', soundscapes: 'soundscapes' })[route] || 'globe';
  };

  Kaze.tabTitle = function (t) {
    if (!t) return 'KAZE';
    if (t.title && t.title.trim()) return t.title;
    if (t.internal) {
      const route = String(t.url || '').replace('kaze://', '').split(/[\/?#]/)[0] || 'start';
      return ({ start: 'Inicio', settings: 'Configuración', about: 'Acerca de KAZE', performance: 'Rendimiento' })[route] || 'Inicio';
    }
    return Kaze.hostOf(t.url) || 'Nueva pestaña';
  };

  Kaze.renderTabs = function () {
    const wrap = document.getElementById('tabs');
    if (!wrap) return;
    const ws = Kaze.state.active_workspace || 'Personal';
    const tabs = Kaze.state.tabs.filter((t) => t.workspace === ws);
    wrap.innerHTML = tabs.map((t) => {
      const active = t.id === Kaze.state.active_tab;
      const title = Kaze.tabTitle(t);
      let iconHtml;
      if (t.internal) {
        const route = String(t.url || '').replace('kaze://', '').split(/[\/?#]/)[0] || 'start';
        iconHtml = `<span class="tab-icon tone-ink">${Kaze.icon(Kaze.routeIcon(route), 12)}</span>`;
      } else {
        iconHtml = `<span class="tab-icon tone-${Kaze.toneFor(t.url || title)}">${Kaze.esc(Kaze.monogram(title, t.url))}</span>`;
      }
      const badges = [];
      if (t.private) badges.push('<span class="tab-badge">Priv</span>');
      if (t.sleeping) badges.push(`<span class="tab-badge tab-badge-sleep" title="Pestaña dormida">${Kaze.icon('moon', 10)}</span>`);
      if (t.pinned) badges.push(`<span class="tab-badge" title="Fijada">${Kaze.icon('pin', 10)}</span>`);
      if (t.muted) badges.push(`<span class="tab-badge" title="Silenciada">${Kaze.icon('volumeOff', 10)}</span>`);
      const tail = t.loading
        ? '<span class="tab-spinner" aria-label="Cargando"></span>'
        : `<button class="tab-close" data-tab-close="${t.id}" aria-label="Cerrar pestaña">${Kaze.icon('x', 12)}</button>`;
      return `<div class="tab ${active ? 'active' : ''} ${t.private ? 'private' : ''} ${t.sleeping ? 'sleeping' : ''}" data-tab-id="${t.id}" role="tab" aria-selected="${active}" aria-label="${Kaze.esc(title)}" draggable="true">
        ${iconHtml}
        <span class="tab-title">${Kaze.esc(title)}</span>
        ${badges.join('')}
        ${tail}
      </div>`;
    }).join('');
    // Update tab strip overflow hint / empty state
    if (!tabs.length) {
      wrap.innerHTML = '<span class="tab-empty-hint">Nueva pestaña</span>';
    }
    // Mantener visible la pestaña activa cuando hay muchas pestañas
    const activeEl = wrap.querySelector('.tab.active');
    if (activeEl && activeEl.scrollIntoView) {
      try { activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (e) {}
    }
  };

  Kaze.renderToolbar = function () {
    const tab = Kaze.activeTab();
    const input = document.getElementById('address-input');
    const back = document.getElementById('btn-back');
    const fwd = document.getElementById('btn-forward');
    const reload = document.getElementById('btn-reload');
    const wrap = document.getElementById('address-wrap');
    const scheme = document.getElementById('address-scheme');
    const star = document.getElementById('btn-bookmark');
    const zoomChip = document.getElementById('zoom-chip');
    const blocked = document.getElementById('blocked-chip');
    if (!input) return;
    if (!Kaze.ui.addressOpen) {
      input.value = tab ? (tab.url || '') : '';
      if (tab && tab.internal) input.value = tab.url || 'kaze://start';
    }
    const isInternal = !tab || tab.internal;
    const isHttps = !!(tab && /^https:/i.test(tab.url || ''));
    const isHttp = !!(tab && /^http:/i.test(tab.url || ''));
    const isPrivate = !!(tab && tab.private);
    const url = tab ? tab.url || '' : '';
    const bookmarked = Kaze.state.bookmarks.some((b) => b.url === url);

    if (back) back.disabled = isInternal || !tab.can_go_back;
    if (fwd) fwd.disabled = isInternal || !tab.can_go_forward;
    if (reload) {
      if (tab && tab.sleeping) {
        reload.innerHTML = Kaze.icon('moon', 17);
        reload.title = 'Reanudar pestaña dormida';
      } else {
        reload.innerHTML = tab && tab.loading ? Kaze.icon('stop', 17) : Kaze.icon('reload', 17);
        reload.title = tab && tab.loading ? 'Detener carga' : 'Recargar (Ctrl+R)';
      }
      reload.classList.toggle('is-loading', false);
    }
    if (wrap) {
      wrap.classList.toggle('private-mode', isPrivate);
      wrap.classList.toggle('secure', isHttps);
      wrap.classList.toggle('insecure', isHttp);
      wrap.classList.toggle('is-focused', Kaze.ui.addressOpen);
    }
    if (scheme) {
      if (tab && tab.internal) scheme.innerHTML = Kaze.icon('wind', 17);
      else if (isPrivate) scheme.innerHTML = Kaze.icon('eye', 17);
      else if (isHttps) scheme.innerHTML = Kaze.icon('lock', 16);
      else if (isHttp) scheme.innerHTML = Kaze.icon('globe', 17);
      else scheme.innerHTML = Kaze.icon('globe', 17);
    }
    if (star) {
      star.innerHTML = bookmarked ? Kaze.icon('starFill', 17) : Kaze.icon('star', 17);
      star.classList.toggle('is-active', bookmarked);
      star.title = bookmarked ? 'Quitar de marcadores (Ctrl+D)' : 'Añadir a marcadores (Ctrl+D)';
    }
    if (zoomChip) {
      const z = tab ? Number(tab.zoom || 1) : 1;
      zoomChip.classList.toggle('hidden', Math.abs(z - 1) < 0.01);
      zoomChip.textContent = Math.round(z * 100) + '%';
    }
    if (blocked) {
      const n = tab ? Number(tab.blocked || 0) : 0;
      blocked.classList.toggle('hidden', n === 0);
      blocked.classList.toggle('is-on', n > 0);
      blocked.innerHTML = `${Kaze.icon('shield', 12)} ${n}`;
      blocked.title = `${n} recurso(s) bloqueados en esta pestaña`;
    }
    const airBtn = document.getElementById('air-quick-btn');
    if (airBtn) airBtn.classList.toggle('is-active', Kaze.ui.sidebar === 'air');
    const menuBtn = document.getElementById('main-menu-btn');
    if (menuBtn) menuBtn.classList.toggle('is-active', Kaze.ui.sidebar === 'menu');
    document.body.classList.toggle('is-private', isPrivate);
    const maxBtn = document.getElementById('win-maximize');
    if (maxBtn) maxBtn.innerHTML = Kaze.icon(Kaze.state.maximized ? 'restore' : 'maximize', 15);
  };

  Kaze.railItems = function () {
    const allowed = ['air', 'boosts', 'break', 'soundscapes', 'notes', 'bookmarks', 'history', 'downloads', 'pinboards', 'flow', 'ai', 'settings'];
    let items = Array.isArray(Kaze.state.settings.sidebar_items) ? Kaze.state.settings.sidebar_items.filter((x) => allowed.includes(x)) : allowed;
    if (!items.length) items = ['air', 'notes', 'bookmarks', 'history', 'settings'];
    return items;
  };

  Kaze.renderSidebar = function () {
    const rail = document.getElementById('rail-scroll');
    const panel = document.getElementById('sidebar-panel');
    const body = document.getElementById('panel-body');
    if (!rail) return;
    const items = Kaze.railItems();
    rail.innerHTML = items.map((name) => {
      const meta = Kaze.sidebarMeta[name];
      const active = Kaze.ui.sidebar === name;
      return `<button class="rail-btn ${active ? 'is-active' : ''}" data-panel="${name}" data-tip="${Kaze.esc(meta ? meta.title : name)}" title="${Kaze.esc(meta ? meta.title : name)}" aria-label="${Kaze.esc(meta ? meta.title : name)}">${Kaze.icon(meta ? meta.icon : 'info', 18)}</button>`;
    }).join('') + `<span class="rail-sep"></span><button class="rail-btn ${Kaze.ui.sidebar === 'menu' ? 'is-active' : ''}" data-panel="menu" data-tip="Menú" title="Menú" aria-label="Menú">${Kaze.icon('more', 18)}</button>`;

    if (!panel || !body) return;
    if (!Kaze.ui.sidebar) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');
    const meta = Kaze.sidebarMeta[Kaze.ui.sidebar] || Kaze.sidebarMeta.menu;
    const head = panel.querySelector('.panel-head');
    if (head) {
      head.innerHTML = `<div class="panel-badge">${Kaze.icon(meta.icon, 19)}</div>
        <div class="panel-titles"><h2 class="panel-title">${Kaze.esc(meta.title)}</h2><div class="panel-subtitle">${Kaze.esc(meta.subtitle)}</div></div>
        <button class="panel-close" id="panel-close" aria-label="Cerrar panel">${Kaze.icon('x', 16)}</button>`;
    }
    if (Kaze.renderPanel) Kaze.renderPanel();
  };

  Kaze.renderBookmarksBar = function () {
    const bar = document.getElementById('bookmarks-bar');
    if (!bar) return;
    const show = !!Kaze.state.settings.show_bookmarks_bar;
    document.body.classList.toggle('has-bookmarks-bar', show);
    bar.classList.toggle('hidden', !show);
    if (!show) { bar.innerHTML = ''; return; }
    const list = Kaze.state.bookmarks || [];
    bar.innerHTML = list.length
      ? list.map((b) => `<button class="bm-chip" type="button" data-bm-url="${Kaze.esc(b.url)}" title="${Kaze.esc((b.title || Kaze.hostOf(b.url)) + ' · ' + b.url)}"><span class="bm-dot tone-${Kaze.toneFor(b.url)}">${Kaze.esc(Kaze.monogram(b.title, b.url))}</span><span class="bm-title">${Kaze.esc(b.title || Kaze.hostOf(b.url))}</span></button>`).join('')
        + `<span class="bm-sep"></span><button class="bm-manage" type="button" id="bm-manage" title="Gestionar marcadores" aria-label="Gestionar marcadores">${Kaze.icon('bookmarks', 13)}</button>`
      : `<span class="bm-empty">Sin marcadores todavía · guarda la página actual con la estrella (Ctrl+D)</span>`;
    bar.querySelectorAll('[data-bm-url]').forEach((el) => {
      const url = el.getAttribute('data-bm-url');
      el.addEventListener('click', () => { Kaze.navigate(url); });
      el.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); Kaze.send('tab_new', { url: url, activate: false }); } });
    });
    const manage = bar.querySelector('#bm-manage');
    if (manage) manage.addEventListener('click', () => Kaze.openSidebar('bookmarks'));
  };

  Kaze.renderChrome = function () {
    Kaze.renderTabs();
    Kaze.renderToolbar();
    Kaze.renderBookmarksBar();
    Kaze.renderSidebar();
  };

  Kaze.cycleWorkspace = function () {
    const list = Kaze.state.workspaces && Kaze.state.workspaces.length ? Kaze.state.workspaces : ['Personal'];
    const idx = list.indexOf(Kaze.state.active_workspace);
    const next = list[(idx + 1 + list.length) % list.length];
    Kaze.send('workspace_set', { name: next }).then(() => Kaze.toast('Espacio de trabajo: ' + next, 'info')).catch((e) => Kaze.toast(e.message, 'error'));
  };

  Kaze.toggleBookmark = function () {
    const tab = Kaze.activeTab();
    if (!tab || tab.internal) { Kaze.toast('Abre una página web para guardarla en marcadores.', 'info'); return; }
    Kaze.send('bookmark_toggle', { url: tab.url, title: Kaze.tabTitle(tab) })
      .then((res) => Kaze.toast(res && res.added ? 'Añadido a marcadores' : 'Quitado de marcadores', 'success'))
      .catch((e) => Kaze.toast(e.message, 'error'));
  };

  Kaze.navAction = function (action) {
    const tab = Kaze.activeTab();
    if (action === 'reload' && tab && tab.sleeping) {
      Kaze.send('tab_wake', { id: tab.id }).catch((e) => Kaze.toast(e.message, 'error'));
    } else if (action === 'reload' && tab && tab.loading) {
      Kaze.send('nav', { action: 'stop' });
    } else {
      Kaze.send('nav', { action: action });
    }
  };

  Kaze.windowAction = async function (action) {
    if (action === 'drag') { Kaze.notify('window', { action: 'drag' }); return; }
    try {
      const res = await Kaze.send('window', { action: action });
      if (res && typeof res.maximized === 'boolean') {
        Kaze.state.maximized = res.maximized;
        const maxBtn = document.getElementById('win-maximize');
        if (maxBtn) maxBtn.innerHTML = Kaze.icon(res.maximized ? 'restore' : 'maximize', 15);
      }
    } catch (e) { Kaze.toast(e.message, 'error'); }
  };

  Kaze.goInternal = function (route) {
    Kaze.send('navigate', { input: 'kaze://' + route });
  };
})();
