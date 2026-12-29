/* KAZE 0.4.0 · sitios anclados en el riel, estadísticas de uso e instalación
   de extensiones desde Chrome Web Store */
(function () {
  const Kaze = window.Kaze;
  if (!Kaze) return;

  // ------------------------------------------------------------------ CHROME WEB STORE
  // Detecta una ficha de extensión de Chrome Web Store y extrae su ID (32 letras a-p).
  Kaze.cwsInfo = function (tab) {
    if (!tab || tab.internal || tab.sleeping) return null;
    const raw = String(tab.url || '');
    if (!/^https?:\/\//i.test(raw)) return null;
    let u;
    try { u = new URL(raw); } catch (e) { return null; }
    const host = u.hostname.toLowerCase();
    const isCws = host === 'chromewebstore.google.com' || host === 'chrome.google.com' || host === 'chrome.google.es'
      || host.endsWith('.chromewebstore.google.com') || host.endsWith('.chrome.google.com');
    if (!isCws) return null;
    const clean = u.pathname.replace(/\/+$/, '');
    const last = clean.split('/').pop() || '';
    const id = /^[a-p]{32}$/.test(last) ? last : '';
    if (!id) return null;
    return { id: id, url: raw };
  };

  // Instala la extensión de la ficha de Chrome Web Store abierta en la pestaña activa.
  Kaze.installFromStorePage = async function () {
    const active = Kaze.activeTab();
    const info = Kaze.cwsInfo(active);
    if (!info) { Kaze.toast('Abre una extensión en Chrome Web Store para instalarla.', 'info'); return null; }
    if (Kaze.ui.cwsInstalling) return null;
    Kaze.ui.cwsInstalling = true;
    if (Kaze.renderToolbar) Kaze.renderToolbar();
    Kaze.toast('Descargando la extensión de Chrome Web Store…', 'info');
    try {
      const res = await Kaze.send('extension_install', { input: info.url }, 180000);
      if (res && res.id) {
        const list = Array.isArray(Kaze.state.extensions) ? Kaze.state.extensions.slice() : [];
        const i = list.findIndex((e) => e.id === res.id);
        if (i >= 0) list[i] = res; else list.push(res);
        Kaze.state.extensions = list;
        Kaze.toast('Extensión instalada: ' + res.name + ' ' + (res.version || '') + (res.compatibility_note ? ' · ' + res.compatibility_note : ''), 'success');
        if (Kaze.renderSidebar) Kaze.renderSidebar();
        return res;
      }
      Kaze.toast('La instalación sigue en curso. Revisa el panel Extensiones en unos segundos.', 'info');
      return null;
    } catch (e) {
      Kaze.toast(e.message, 'error');
      return null;
    } finally {
      Kaze.ui.cwsInstalling = false;
      if (Kaze.renderToolbar) Kaze.renderToolbar();
    }
  };

  // ------------------------------------------------------------------ SITIOS ANCLADOS
  Kaze.pinCurrentSite = async function () {
    const tab = Kaze.activeTab();
    if (!tab || tab.internal || !/^https?:\/\//i.test(tab.url || '')) {
      Kaze.toast('Abre una página web para anclarla en el riel.', 'info');
      return null;
    }
    const existing = (Kaze.state.pinned_sites || []).some((p) => p.url === tab.url);
    try {
      const site = await Kaze.send('pin_site_add', { url: tab.url, title: Kaze.tabTitle(tab) });
      Kaze.toast(existing ? 'Web actualizada en el riel.' : 'Web anclada en el riel lateral.', 'success');
      return site;
    } catch (e) { Kaze.toast(e.message, 'error'); return null; }
  };

  Kaze.renderPinnedPanel = function (body) {
    const list = Array.isArray(Kaze.state.pinned_sites) ? Kaze.state.pinned_sites : [];
    const tab = Kaze.activeTab();
    const canPin = !!(tab && !tab.internal && /^https?:\/\//i.test(tab.url || ''));
    body.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('pin', 16)}</div><h3 class="panel-card-title">Sitios anclados</h3></div>
        <p class="panel-card-desc">Las webs ancladas aparecen siempre en el riel lateral para abrirlas con un clic en una pestaña nueva. Se guardan en tu equipo y siguen ahí tras reiniciar.</p>
        <div class="row wrap">
          <button class="btn btn-accent btn-sm" id="pin-site-current" ${canPin ? '' : 'disabled'}>${Kaze.icon('pin', 14)} Anclar pestaña actual</button>
          <span class="pill">${list.length} ${list.length === 1 ? 'anclado' : 'anclados'}</span>
        </div>
        <div class="pin-current-url">${canPin ? Kaze.esc(tab.url) : 'Abre una página web para poder anclarla.'}</div>
      </div>
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('plus', 16)}</div><h3 class="panel-card-title">Añadir un sitio</h3></div>
        <div class="inline-form">
          <input class="field" id="pin-site-title" placeholder="Nombre (opcional)">
          <input class="field" id="pin-site-url" placeholder="https://ejemplo.com">
        </div>
        <div class="form-actions"><button class="btn btn-accent btn-sm" id="pin-site-add">${Kaze.icon('check', 14)} Anclar sitio</button></div>
      </div>
      <div class="panel-section-label">${list.length ? list.length + ' sitio(s) en el riel' : 'Sin sitios anclados'}</div>
      ${list.length ? `<div class="list" id="pinned-list">${list.map((p) => `
        <div class="list-item">
          <div class="list-icon tone-${Kaze.toneFor(p.url)}">${Kaze.esc(Kaze.monogram(p.title, p.url))}</div>
          <div class="list-main" data-pinned-open="${Kaze.esc(p.url)}"><div class="list-title">${Kaze.esc(p.title || Kaze.hostOf(p.url))}</div><div class="list-sub">${Kaze.esc(p.url)}</div></div>
          <button class="list-action" data-pinned-open-btn="${Kaze.esc(p.url)}" title="Abrir en pestaña nueva">${Kaze.icon('external', 14)}</button>
          <button class="list-action danger" data-pinned-del="${p.id}" title="Quitar de anclados">${Kaze.icon('trash', 14)}</button>
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('globe', 26)}<div class="empty-state-title">Aún no hay sitios anclados</div><div class="empty-state-text">Abre una web y pulsa «Anclar pestaña actual», o usa el botón + del riel lateral.</div></div>`}`;
    const current = body.querySelector('#pin-site-current');
    if (current) current.addEventListener('click', () => Kaze.pinCurrentSite());
    const add = body.querySelector('#pin-site-add');
    if (add) add.addEventListener('click', async () => {
      let u = (body.querySelector('#pin-site-url').value || '').trim();
      const t = (body.querySelector('#pin-site-title').value || '').trim();
      if (!u) { Kaze.toast('Escribe una dirección web.', 'error'); return; }
      if (!/^https?:\/\//i.test(u)) u = 'https://' + u.replace(/^\/+/, '');
      try {
        await Kaze.send('pin_site_add', { url: u, title: t });
        Kaze.toast('Sitio anclado en el riel lateral.', 'success');
      } catch (e) { Kaze.toast(e.message, 'error'); }
    });
    const openUrl = (u) => { if (u) Kaze.send('tab_new', { url: u, activate: true }).catch((e) => Kaze.toast(e.message, 'error')); };
    body.querySelectorAll('[data-pinned-open]').forEach((el) => el.addEventListener('click', () => openUrl(el.getAttribute('data-pinned-open'))));
    body.querySelectorAll('[data-pinned-open-btn]').forEach((el) => el.addEventListener('click', () => openUrl(el.getAttribute('data-pinned-open-btn'))));
    body.querySelectorAll('[data-pinned-del]').forEach((el) => el.addEventListener('click', async () => {
      try { await Kaze.send('pin_site_remove', { id: Number(el.getAttribute('data-pinned-del')) }); Kaze.toast('Sitio desanclado.', 'info'); }
      catch (e) { Kaze.toast(e.message, 'error'); }
    }));
  };

  // ------------------------------------------------------------------ USO
  function localDayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  Kaze.renderUsagePanel = function (body) {
    const u = Kaze.state.usage || {};
    const sites = Array.isArray(u.sites) ? u.sites.slice().sort((a, b) => (b.seconds || 0) - (a.seconds || 0)) : [];
    const days = Array.isArray(u.days) ? u.days : [];
    const total = Number(u.total_seconds) || 0;
    const today = Number(u.today_seconds) || 0;
    const maxSite = sites.length ? Math.max(1, Number(sites[0].seconds) || 1) : 1;
    const dayMap = {};
    days.forEach((d) => { dayMap[d.day] = Number(d.seconds) || 0; });
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = localDayKey(d);
      last7.push({ key: key, label: ['D', 'L', 'M', 'X', 'J', 'V', 'S'][d.getDay()], seconds: dayMap[key] || (i === 0 ? today : 0) });
    }
    const maxDay = Math.max(1, ...last7.map((d) => d.seconds));
    const tracking = (Kaze.state.settings || {}).usage_tracking !== false;
    body.innerHTML = `
      <div class="usage-hero">
        <div class="usage-kicker">Tiempo en KAZE</div>
        <div class="usage-total" id="usage-total">${Kaze.esc(Kaze.formatUsage(total))}</div>
        <div class="usage-sub">Total acumulado · Hoy: <b id="usage-today">${Kaze.esc(Kaze.formatUsage(today))}</b></div>
        <div class="usage-days" aria-label="Últimos 7 días">
          ${last7.map((d) => `<div class="usage-day ${d.seconds ? '' : 'is-empty'}" title="${Kaze.esc(d.key)}: ${Kaze.esc(Kaze.formatUsage(d.seconds))}"><i style="height:${Math.max(6, Math.round(d.seconds / maxDay * 100))}%"></i><span>${d.label}</span></div>`).join('')}
        </div>
        <div class="usage-days-legend">Últimos 7 días · el más alto: ${Kaze.esc(Kaze.formatUsage(maxDay))}</div>
      </div>
      ${!tracking ? `<div class="panel-card import-error">${Kaze.icon('alert', 15)} Las estadísticas de uso están desactivadas en Configuración → Privacidad.</div>` : ''}
      <div class="panel-section-label">Webs con más tiempo · ${sites.length}</div>
      ${sites.length ? `<div class="usage-sites" id="usage-sites">${sites.slice(0, 30).map((s) => {
        const secs = Number(s.seconds) || 0;
        const pct = Math.round(secs / maxSite * 100);
        const share = total ? Math.round(secs / total * 100) : 0;
        return `<div class="usage-site" data-usage-host="${Kaze.esc(s.host)}">
          <div class="usage-site-head">
            <span class="usage-host">${Kaze.icon('globe', 12)} ${Kaze.esc(s.host)}</span>
            <span class="usage-time">${Kaze.esc(Kaze.formatUsage(secs))}</span>
          </div>
          <div class="usage-bar"><i style="width:${Math.max(3, pct)}%"></i></div>
          <div class="usage-site-sub">${s.title ? Kaze.esc(s.title) + ' · ' : ''}${share}% del tiempo total</div>
        </div>`;
      }).join('')}</div>` : `<div class="panel-card"><div class="empty-state">${Kaze.icon('activity', 26)}<div class="empty-state-title">Todavía no hay tiempo medido</div><div class="empty-state-text">Navega unos instantes con KAZE en primer plano y vuelve aquí: verás tu tiempo total, el de hoy y las webs donde más estás.</div></div></div>`}
      <div class="panel-card usage-actions">
        <p class="panel-card-desc">Solo mide el tiempo con la ventana de KAZE en primer plano. Las pestañas privadas nunca se registran. Todo se guarda en tu equipo.</p>
        <div class="row wrap">
          <button class="btn btn-ghost btn-sm" id="usage-open-privacy">${Kaze.icon('shield', 14)} Privacidad</button>
          <button class="btn btn-danger btn-sm" id="usage-reset">${Kaze.icon('trash', 14)} Restablecer estadísticas</button>
        </div>
      </div>`;
    const privacy = body.querySelector('#usage-open-privacy');
    if (privacy) privacy.addEventListener('click', () => Kaze.runMicroAction('settings:privacy'));
    const reset = body.querySelector('#usage-reset');
    if (reset) reset.addEventListener('click', () => {
      Kaze.confirm('¿Restablecer las estadísticas de uso?', 'Se borran el tiempo acumulado, los días y el tiempo por web. No afecta a marcadores, historial ni extensiones.', 'Restablecer', async () => {
        try {
          await Kaze.send('usage_reset');
          Kaze.toast('Estadísticas de uso restablecidas.', 'success');
          if (Kaze.ui.sidebar === 'usage') Kaze.renderPanel();
        } catch (e) { Kaze.toast(e.message, 'error'); }
      }, true);
    });
  };

  // Monta el Monte Fuji de la barra de pestañas en cuanto exista el lienzo.
  Kaze.mountFuji = function () {
    const canvas = document.getElementById('fuji-canvas');
    if (canvas && window.KazeFuji) {
      try { window.KazeFuji.mount(canvas); } catch (e) { console.warn('Monte Fuji no disponible', e); }
    }
  };
})();
