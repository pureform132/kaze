/* KAZE · pestañas, barra de herramientas y estructura del panel lateral */
(function () {
  const Kaze = window.Kaze;

  Kaze.sidebarMeta = {
    soundscapes: { title: 'Sonidos de fondo', subtitle: 'Lluvia, viento, bosque… sintetizados en directo.', icon: 'soundscapes' },
    bookmarks: { title: 'Marcadores', subtitle: 'Los lugares a los que quieres volver.', icon: 'bookmarks' },
    history: { title: 'Historial', subtitle: 'Tu recorrido reciente por la web.', icon: 'history' },
    downloads: { title: 'Descargas', subtitle: 'Archivos guardados en tu equipo.', icon: 'downloads' },
    pinboards: { title: 'Tableros', subtitle: 'Recortes, enlaces y notas visuales.', icon: 'pinboards' },
    flow: { title: 'My Flow', subtitle: 'Un espacio para soltar enlaces y texto.', icon: 'flow' },
    ai: { title: 'KAZE AI', subtitle: 'Un asistente sereno, con tu propia clave.', icon: 'sparkles' },
    usage: { title: 'Uso de KAZE', subtitle: 'Tu tiempo en el navegador y las webs donde más estás.', icon: 'activity' },
    pinned: { title: 'Sitios anclados', subtitle: 'Accesos fijos en el riel lateral.', icon: 'pin' },
    micro: { title: 'Micro-funciones', subtitle: 'Gestos pequeños que hacen el día a día más cómodo.', icon: 'sparkles' },
    import: { title: 'Importar datos', subtitle: 'Historial, marcadores y extensiones de otros navegadores.', icon: 'import' },
    extensions: { title: 'Extensiones', subtitle: 'Instala y gestiona extensiones ligeras.', icon: 'puzzle' },
    menu: { title: 'Menú', subtitle: 'Todo KAZE, a un clic.', icon: 'menu' },
    settings: { title: 'Configuración', subtitle: 'Ajustes, privacidad y rendimiento.', icon: 'settings' },
  };

  Kaze.routeIcon = function (route) {
    return ({ start: 'home', settings: 'settings', about: 'wind', performance: 'cpu', history: 'history', bookmarks: 'bookmarks', downloads: 'downloads', pinboards: 'pinboards', flow: 'flow', soundscapes: 'soundscapes', usage: 'activity', pinned: 'pin', micro: 'sparkles', import: 'import', extensions: 'puzzle' })[route] || 'globe';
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

  // Anima o no las pestañas según «Animaciones de pestañas» y «Reducir movimiento».
  Kaze.tabMotionOn = function () {
    const root = document.documentElement;
    return root.getAttribute('data-tab-motion') !== 'off' && root.getAttribute('data-motion') !== 'off';
  };

  function scheduleTabClassClear(el, classes, ms) {
    if (el._kazeAnimTimer) clearTimeout(el._kazeAnimTimer);
    el._kazeAnimTimer = setTimeout(() => {
      el._kazeAnimTimer = 0;
      classes.forEach((c) => el.classList.remove(c));
      if (el._kazeEnterTimer) { clearTimeout(el._kazeEnterTimer); el._kazeEnterTimer = 0; }
    }, ms);
  }

  function tabInnerHtml(t) {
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
    return {
      title,
      html: `${iconHtml}<span class="tab-title">${Kaze.esc(title)}</span>${badges.join('')}${tail}`,
    };
  }

  // Render por diferencias: conserva los nodos existentes para poder animar la
  // entrada, el cambio de pestaña activa y el cierre (colapso suave) sin que
  // todas las pestañas parpadeen en cada actualización.
  Kaze.renderTabs = function () {
    const wrap = document.getElementById('tabs');
    if (!wrap) return;
    const ws = Kaze.state.active_workspace || 'Personal';
    const tabs = Kaze.state.tabs.filter((t) => t.workspace === ws);
    const motion = Kaze.tabMotionOn();
    if (!tabs.length) {
      wrap.innerHTML = '<span class="tab-empty-hint">Nueva pestaña</span>';
      wrap.setAttribute('data-empty', '1');
      wrap.removeAttribute('data-active-id');
      return;
    }
    wrap.setAttribute('data-empty', '0');
    const hint = wrap.querySelector('.tab-empty-hint');
    if (hint) hint.remove();
    const prevActive = Number(wrap.getAttribute('data-active-id') || 0);
    const existing = new Map();
    wrap.querySelectorAll('.tab').forEach((el) => existing.set(Number(el.getAttribute('data-tab-id')), el));
    const keep = new Set();
    let activeEl = null;
    tabs.forEach((t) => {
      keep.add(t.id);
      const active = t.id === Kaze.state.active_tab;
      const info = tabInnerHtml(t);
      const sig = [
        active ? 1 : 0, t.private ? 1 : 0, t.sleeping ? 1 : 0, t.loading ? 1 : 0,
        t.pinned ? 1 : 0, t.muted ? 1 : 0, info.html,
      ].join('|');
      let el = existing.get(t.id);
      const isNew = !el;
      if (isNew) {
        el = document.createElement('div');
        el.innerHTML = info.html;
      } else if (el.getAttribute('data-sig') !== sig) {
        if (el._kazeEnterTimer) { clearTimeout(el._kazeEnterTimer); el._kazeEnterTimer = 0; }
        el.innerHTML = info.html;
        el.setAttribute('data-sig', sig);
        if (el._kazeRemoving) { wrap.appendChild(el); return; }
      } else {
        wrap.appendChild(el);
        if (active) activeEl = el;
        return;
      }
      if (el._kazeRemoving) { el.classList.remove('closing'); el._kazeRemoving = false; }
      const switched = active && prevActive && prevActive !== t.id;
      el.className = 'tab' + (active ? ' active' : '') + (t.private ? ' private' : '') + (t.sleeping ? ' sleeping' : '');
      el.setAttribute('data-tab-id', String(t.id));
      el.setAttribute('role', 'tab');
      el.setAttribute('draggable', 'true');
      el.setAttribute('aria-selected', active ? 'true' : 'false');
      el.setAttribute('aria-label', info.title);
      el.setAttribute('data-sig', sig);
      if (motion) {
        if (isNew && !(active && prevActive)) {
          el.classList.add('tab-enter');
          scheduleTabClassClear(el, ['tab-enter'], 380);
        } else if (switched) {
          el.classList.add('just-activated');
          scheduleTabClassClear(el, ['just-activated'], 380);
        }
      }
      wrap.appendChild(el);
      if (active) activeEl = el;
    });
    // Pestañas que ya no están en el estado: se pliegan antes de desaparecer.
    existing.forEach((el, id) => {
      if (keep.has(id) || el._kazeRemoving) return;
      if (!motion) { el.remove(); return; }
      el._kazeRemoving = true;
      el.classList.add('closing');
      el.style.pointerEvents = 'none';
      setTimeout(() => { if (el.parentNode) el.remove(); }, 240);
    });
    wrap.setAttribute('data-active-id', String(Kaze.state.active_tab || 0));
    if (activeEl && activeEl.scrollIntoView && (!prevActive || prevActive !== Kaze.state.active_tab)) {
      try { activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (e) {}
    }
  };

  // Cierra una pestaña con animación de colapso; si el movimiento está desactivado,
  // el cierre es inmediato.
  Kaze.closeTabAnimated = function (id) {
    const el = document.querySelector(`.tab[data-tab-id="${id}"]`);
    if (!el || !Kaze.tabMotionOn() || el.classList.contains('closing')) {
      return Kaze.send('tab_close', { id: id });
    }
    el._kazeRemoving = true;
    el.classList.add('closing');
    if (el._kazeEnterTimer) { clearTimeout(el._kazeEnterTimer); el._kazeEnterTimer = 0; }
    setTimeout(() => {
      Kaze.send('tab_close', { id: id }).catch(() => {});
      setTimeout(() => { if (el.parentNode) el.remove(); }, 240);
    }, 185);
    return Promise.resolve({ animated: true });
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
    const soundBtn = document.getElementById('air-quick-btn');
    if (soundBtn) soundBtn.classList.toggle('is-active', Kaze.ui.sidebar === 'soundscapes');
    const cwsBtn = document.getElementById('cws-install-btn');
    if (cwsBtn) {
      const cws = Kaze.cwsInfo ? Kaze.cwsInfo(tab) : null;
      cwsBtn.classList.toggle('hidden', !cws);
      cwsBtn.disabled = !!(Kaze.ui.cwsInstalling);
      const cwsLabel = document.getElementById('cws-install-label');
      if (cwsLabel) cwsLabel.textContent = Kaze.ui.cwsInstalling ? 'Instalando…' : 'Añadir a KAZE';
      cwsBtn.title = cws ? 'Instalar esta extensión en KAZE (' + cws.id + ')' : 'Instalar en KAZE';
    }
    const menuBtn = document.getElementById('main-menu-btn');
    if (menuBtn) menuBtn.classList.toggle('is-active', Kaze.ui.sidebar === 'menu');
    document.body.classList.toggle('is-private', isPrivate);
    const maxBtn = document.getElementById('win-maximize');
    if (maxBtn) maxBtn.innerHTML = Kaze.icon(Kaze.state.maximized ? 'restore' : 'maximize', 15);
  };

  Kaze.railAllowed = ['soundscapes', 'bookmarks', 'history', 'downloads', 'pinboards', 'flow', 'ai', 'micro', 'import', 'extensions', 'usage', 'pinned', 'settings'];

  Kaze.railItems = function () {
    const allowed = Kaze.railAllowed;
    let items = Array.isArray(Kaze.state.settings.sidebar_items) ? Kaze.state.settings.sidebar_items.filter((x) => allowed.includes(x)) : allowed;
    if (!items.length) items = ['soundscapes', 'bookmarks', 'history', 'usage', 'settings'];
    return items;
  };

  function railToolHtml(name) {
    const meta = Kaze.sidebarMeta[name];
    const title = meta ? meta.title : name;
    const active = Kaze.ui.sidebar === name;
    return `<button class="rail-btn ${active ? 'is-active' : ''}" data-panel="${name}" data-tip="${Kaze.esc(title)}" title="${Kaze.esc(title)}" aria-label="${Kaze.esc(title)}">${Kaze.icon(meta ? meta.icon : 'info', 18)}</button>`;
  }

  Kaze.renderSidebar = function () {
    const rail = document.getElementById('rail-scroll');
    const panel = document.getElementById('sidebar-panel');
    const body = document.getElementById('panel-body');
    if (!rail) return;
    const items = Kaze.railItems();
    let railHtml = items.map(railToolHtml).join('');
    // Sitios anclados: accesos directos permanentes en el riel.
    const pinned = Array.isArray(Kaze.state.pinned_sites) ? Kaze.state.pinned_sites : [];
    railHtml += `<span class="rail-sep"></span>`;
    railHtml += pinned.slice(0, 40).map((p) => {
      const title = p.title || Kaze.hostOf(p.url);
      return `<button class="rail-btn rail-glyph-btn" data-rail-site="${Kaze.esc(p.url)}" data-tip="${Kaze.esc(title)}" title="${Kaze.esc(title)} · ${Kaze.esc(p.url)}" aria-label="${Kaze.esc(title)}"><span class="rail-glyph tone-${Kaze.toneFor(p.url)}">${Kaze.esc(Kaze.monogram(p.title, p.url))}</span></button>`;
    }).join('');
    railHtml += `<button class="rail-btn rail-add-btn ${Kaze.ui.sidebar === 'pinned' ? 'is-active' : ''}" data-panel="pinned" data-tip="Anclar una web" title="Anclar una web" aria-label="Anclar una web">${Kaze.icon('plus', 16)}</button>`;
    // Extensiones activas: un botón por extensión en el riel.
    const exts = (Array.isArray(Kaze.state.extensions) ? Kaze.state.extensions : []).filter((e) => e.enabled);
    if (exts.length) {
      railHtml += `<span class="rail-sep"></span>`;
      railHtml += exts.slice(0, 16).map((e) => {
        const title = e.name || 'Extensión';
        return `<button class="rail-btn rail-glyph-btn" data-rail-ext="${Kaze.esc(e.id)}" data-tip="${Kaze.esc(title)}" title="${Kaze.esc(title)}" aria-label="${Kaze.esc(title)}"><span class="rail-glyph ext tone-${Kaze.esc(e.icon_color || 'ink')}">${Kaze.esc(e.icon_letter || 'E')}</span></button>`;
      }).join('');
    }
    railHtml += `<span class="rail-sep"></span><button class="rail-btn ${Kaze.ui.sidebar === 'menu' ? 'is-active' : ''}" data-panel="menu" data-tip="Menú" title="Menú" aria-label="Menú">${Kaze.icon('more', 18)}</button>`;
    rail.innerHTML = railHtml;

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
