/* KAZE · inicio, páginas internas y configuración completa */
(function () {
  const Kaze = window.Kaze;
  const SIDEBAR_ORDER = ['soundscapes', 'bookmarks', 'history', 'downloads', 'usage', 'pinned', 'extensions', 'micro', 'import', 'pinboards', 'flow', 'ai', 'settings'];
  Kaze.SIDEBAR_ORDER = SIDEBAR_ORDER;
  const SIDEBAR_LABELS = { soundscapes: 'Sonidos de fondo', bookmarks: 'Marcadores', history: 'Historial', downloads: 'Descargas', usage: 'Uso de KAZE', pinned: 'Sitios anclados', extensions: 'Extensiones', micro: 'Micro-funciones', import: 'Importar datos', pinboards: 'Tableros', flow: 'My Flow', ai: 'KAZE AI', settings: 'Configuración' };

  const QUOTES = [
    ['El viento no empuja al bonsái: le enseña a inclinarse.', 'Viento sereno'],
    ['No hay que correr. Solo dejar que el aire pase.', 'KAZE'],
    ['Lo que se dobla con gracia, vuelve a su centro.', 'Proverbio del jardín'],
    ['La pantalla puede ser un lugar tranquilo.', 'KAZE'],
  ];

  function routeOf(tab) {
    if (!tab || !tab.internal) return null;
    return String(tab.url || 'kaze://start').replace('kaze://', '').split(/[\/?#]/)[0] || 'start';
  }

  function greeting() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Buenos días';
    if (h >= 12 && h < 20) return 'Buenas tardes';
    return 'Buenas noches';
  }

  function dateLabel() {
    const d = new Date();
    try {
      return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function windLabel(level) {
    return ['En calma', 'Brisa', 'Ventisca', 'Ventarrón'][Math.max(0, Math.min(3, Number(level) || 0))];
  }

  // ------------------------------------------------------------------ START
  function startPageHtml() {
    const s = Kaze.state.settings;
    const dials = Kaze.state.speed_dials || [];
    const name = (s.greeting_name || '').trim();
    const greet = greeting() + (name ? `, <span class="greet-accent">${Kaze.esc(name)}</span>.` : '.');
    const quote = QUOTES[new Date().getDate() % QUOTES.length];
    const mem = Kaze.state.memory || {};
    return `
      <section class="start-page" data-route="start">
        <div class="start-copy">
          <div class="start-kicker"><span class="kicker-rule"></span> KAZE <span class="kanji">風</span> <span style="opacity:.65">· viento sereno</span></div>
          <h1 class="start-greeting">${greet}</h1>
          <div class="start-date" id="start-date">${Kaze.esc(dateLabel())}</div>
          <form class="hero-search glass-strong" id="hero-search-form" autocomplete="off">
            <span class="search-icon">${Kaze.icon('search', 19)}</span>
            <input id="hero-search-input" placeholder="Busca o escribe una dirección…" spellcheck="false" aria-label="Buscar o escribir dirección">
            <button class="search-go" type="submit" aria-label="Ir">${Kaze.icon('arrowUpRight', 18)}</button>
          </form>
          <div class="quick-chips">
            <button class="quick-chip" data-open-panel="soundscapes">${Kaze.icon('soundscapes', 15)} Sonidos de fondo</button>
            <button class="quick-chip" data-start-action="pin-current">${Kaze.icon('pin', 15)} Anclar web actual</button>
            <button class="quick-chip" data-open-panel="usage">${Kaze.icon('activity', 15)} Mi uso</button>
          </div>
          <div class="dials-head">
            <h2>Accesos rápidos</h2>
            <button class="dials-add" id="add-dial-toggle">${Kaze.icon('plus', 12)} Añadir</button>
          </div>
          <div class="dial-grid" id="dial-grid">
            ${dials.map((d) => `
              <div class="dial" data-dial-url="${Kaze.esc(d.url)}" data-dial-id="${d.id}" role="button" tabindex="0" title="${Kaze.esc(d.title)} · ${Kaze.esc(d.url)}">
                <span class="dial-icon tone-${Kaze.esc(d.tone || 'kaze')}">${Kaze.esc(Kaze.monogram(d.title, d.url))}</span>
                <span class="dial-text"><span class="dial-title">${Kaze.esc(d.title)}</span><span class="dial-host">${Kaze.esc(Kaze.hostOf(d.url))}</span></span>
                <button class="dial-del" data-dial-del="${d.id}" title="Quitar acceso rápido" aria-label="Quitar ${Kaze.esc(d.title)}">${Kaze.icon('x', 11)}</button>
              </div>`).join('')}
          </div>
          <div class="add-dial-form hidden" id="add-dial-form">
            <input class="field dial-name" id="add-dial-title" placeholder="Nombre" maxlength="24">
            <input class="field" id="add-dial-url" placeholder="https://ejemplo.com">
            <button class="btn btn-accent btn-sm" id="add-dial-save">${Kaze.icon('check', 13)} Añadir</button>
          </div>
          <blockquote class="start-quote">${Kaze.icon('wind', 16)}<span>“${Kaze.esc(quote[0])}”<cite>${Kaze.esc(quote[1])}</cite></span></blockquote>
        </div>
        <div class="start-float">
          <span class="stat-pill">${Kaze.icon('cpu', 13)} <b>${mem.working_set_mb || 0} MB</b> RAM KAZE</span>
          <span class="wind-pill">${Kaze.icon('wind', 14)} ${windLabel(s.wind_level)} <button id="gust-btn" title="Enviar una ráfaga" aria-label="Enviar una ráfaga">${Kaze.icon('boosts', 14)}</button></span>
        </div>
      </section>`;
  }

  function bindStartPage() {
    const form = document.getElementById('hero-search-form');
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('hero-search-input');
      const value = input ? input.value.trim() : '';
      if (!value) { if (input) input.focus(); return; }
      Kaze.navigate(value);
    });
    const heroInput = document.getElementById('hero-search-input');
    if (heroInput) heroInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') heroInput.blur(); });
    document.querySelectorAll('.start-page [data-open-panel]').forEach((b) => b.addEventListener('click', () => Kaze.openSidebar(b.getAttribute('data-open-panel'))));
    document.querySelectorAll('.start-page [data-start-action]').forEach((b) => b.addEventListener('click', () => {
      const act = b.getAttribute('data-start-action');
      if (act === 'pin-current' && Kaze.pinCurrentSite) Kaze.pinCurrentSite();
    }));
    document.querySelectorAll('#dial-grid .dial').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-dial-del]')) return;
        const u = el.getAttribute('data-dial-url');
        if (u) Kaze.navigate(u);
      });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    });
    document.querySelectorAll('[data-dial-del]').forEach((b) => b.addEventListener('click', async (e) => {
      e.stopPropagation();
      await Kaze.send('dial_remove', { id: Number(b.getAttribute('data-dial-del')) });
      Kaze.toast('Acceso rápido eliminado', 'info');
    }));
    const toggle = document.getElementById('add-dial-toggle');
    const addForm = document.getElementById('add-dial-form');
    if (toggle && addForm) toggle.addEventListener('click', () => {
      addForm.classList.toggle('hidden');
      if (!addForm.classList.contains('hidden')) { const i = document.getElementById('add-dial-title'); if (i) i.focus(); }
    });
    const saveDial = document.getElementById('add-dial-save');
    if (saveDial) saveDial.addEventListener('click', async () => {
      const title = document.getElementById('add-dial-title');
      const urlI = document.getElementById('add-dial-url');
      const u = urlI.value.trim();
      if (!u) { Kaze.toast('Escribe una dirección web.', 'error'); urlI.focus(); return; }
      try {
        await Kaze.send('dial_add', { title: title.value.trim(), url: u });
        title.value = ''; urlI.value = '';
        Kaze.toast('Acceso rápido añadido', 'success');
      } catch (e) { Kaze.toast(e.message, 'error'); }
    });
    const gust = document.getElementById('gust-btn');
    if (gust) gust.addEventListener('click', () => { if (window.KazeBonsai) window.KazeBonsai.gust(); });
  }

  // ------------------------------------------------------------------ ABOUT / PERFORMANCE
  function aboutHtml(compact) {
    return `
      <div class="about-hero">
        <div class="about-logo">${window.KAZE_LOGO_SVG}</div>
        <div>
          <div class="about-name">KAZE <span class="k-kanji">風</span></div>
          <div class="about-tag">Aire · corriente de viento · navegador sereno</div>
        </div>
      </div>
      <div class="card">
        <div class="engine-list">
          <div class="engine-row"><span class="engine-key">Versión de KAZE</span><span class="engine-val">${Kaze.esc(Kaze.state.version)}</span></div>
          <div class="engine-row"><span class="engine-key">Motor de páginas</span><span class="engine-val">Microsoft Edge WebView2 · ${Kaze.esc(Kaze.state.engine_version || 'no detectado')}</span></div>
          <div class="engine-row"><span class="engine-key">Núcleo e interfaz</span><span class="engine-val">Rust · Tao · WebView2 COM · HTML/CSS/JS sin dependencias</span></div>
          <div class="engine-row"><span class="engine-key">Datos del usuario</span><span class="engine-val">${Kaze.esc(Kaze.state.paths.data_file || '')}</span></div>
          <div class="engine-row"><span class="engine-key">Licencia</span><span class="engine-val">MIT · código abierto</span></div>
        </div>
        <p class="card-desc" style="margin-top:12px">KAZE es un navegador propio para Windows, pensado para equipos modestos: interfaz y núcleo en Rust, bonsái y monte Fuji pixel art, filtro nativo de anuncios y rastreadores, y datos que no salen de tu equipo. No usa servidores de terceros, no incluye VPN propia ni servicios de suscripción.</p>
        <div class="row wrap">
          <button class="btn btn-accent btn-sm" data-open-external="https://github.com/pureform132/kaze">${Kaze.icon('external', 14)} Repositorio en GitHub</button>
          <button class="btn btn-ghost btn-sm" data-open-folder="data">${Kaze.icon('folder', 14)} Carpeta de datos</button>
        </div>
      </div>
      ${compact ? '' : `<div class="card"><div class="card-title">${Kaze.icon('leaf', 16)} Créditos y licencias</div><p class="card-desc">Tipografías Sora, Manrope y JetBrains Mono bajo SIL Open Font License 1.1. WebView2Loader.dll (Microsoft) se incluye embebido para que KAZE funcione en un solo ejecutable. Rust, Tao y windows-rs bajo sus licencias abiertas.</p></div>`}`;
  }

  function bindAbout() {
    document.querySelectorAll('[data-open-external]').forEach((b) => b.addEventListener('click', () => Kaze.send('open_external', { target: b.getAttribute('data-open-external') })));
    document.querySelectorAll('[data-open-folder]').forEach((b) => b.addEventListener('click', () => Kaze.send('open_folder', { kind: b.getAttribute('data-open-folder') })));
  }

  function memoryCards(includeActions) {
    const mem = Kaze.state.memory || {};
    const modeLabel = ({ ultra: 'Ultra ligero', balanced: 'Equilibrado', full: 'Completo' })[Kaze.state.settings.memory_mode] || 'Ultra ligero';
    return `
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-label">RAM de KAZE</div><div class="stat-value">${mem.working_set_mb || 0}<span class="stat-unit">MB</span></div><div class="stat-sub">Working set del proceso principal</div></div>
        <div class="stat-card"><div class="stat-label">Memoria privada</div><div class="stat-value">${mem.private_mb || 0}<span class="stat-unit">MB</span></div><div class="stat-sub">Asignada al proceso Rust</div></div>
        <div class="stat-card"><div class="stat-label">Vistas WebView2</div><div class="stat-value">${Kaze.state.views || 0}</div><div class="stat-sub">Páginas vivas en memoria</div></div>
        <div class="stat-card"><div class="stat-label">Modo de memoria</div><div class="stat-value" style="font-size:21px">${modeLabel}</div><div class="stat-sub">${Kaze.state.tabs.length} pestaña(s) abiertas</div></div>
      </div>
      ${includeActions ? `<div class="row wrap"><button class="btn btn-accent btn-sm" id="perf-refresh">${Kaze.icon('refresh', 14)} Actualizar métricas</button><button class="btn btn-ghost btn-sm" id="perf-trim">${Kaze.icon('leaf', 14)} Liberar memoria</button></div>` : ''}`;
  }

  function bindPerformance() {
    const refresh = document.getElementById('perf-refresh');
    if (refresh) refresh.addEventListener('click', async () => {
      try { const r = await Kaze.send('memory'); if (r) { Kaze.state.memory = r.memory; Kaze.state.views = r.views; } Kaze.renderInternal(); Kaze.toast('Métricas actualizadas', 'info'); } catch (e) { Kaze.toast(e.message, 'error'); }
    });
    const trim = document.getElementById('perf-trim');
    if (trim) trim.addEventListener('click', async () => {
      try { const r = await Kaze.send('trim_memory'); if (r) { Kaze.state.memory = r.memory; Kaze.state.views = r.views; } Kaze.renderInternal(); Kaze.toast('Memoria liberada: pestañas en segundo plano descargadas.', 'success'); } catch (e) { Kaze.toast(e.message, 'error'); }
    });
  }

  function performanceHtml() {
    return `
      <div class="page-head"><div class="page-head-badge">${Kaze.icon('cpu', 22)}</div><div class="page-head-text"><h1 class="page-title">Rendimiento</h1><p class="page-sub">KAZE está pensado para vivir en segundo plano sin pesar. Aquí ves cuánta memoria usa y cómo se comportan las vistas.</p></div></div>
      <div id="perf-cards">${memoryCards(true)}</div>
      <div class="card">
        <div class="card-title">${Kaze.icon('layers', 16)} Cómo cuida KAZE tu memoria</div>
        <p class="card-desc">Las páginas web se dibujan con Microsoft Edge WebView2 (Chromium), el mismo motor que ya trae Windows. KAZE añade su propia capa nativa en Rust y mantiene vivas solo las vistas que necesitas.</p>
        <div class="engine-list">
          <div class="engine-row"><span class="engine-key">Modo Ultra ligero</span><span class="engine-val">1 vista activa · las demás se recargan al pulsar</span></div>
          <div class="engine-row"><span class="engine-key">Modo Equilibrado</span><span class="engine-val">hasta 2 vistas vivas en memoria</span></div>
          <div class="engine-row"><span class="engine-key">Modo Completo</span><span class="engine-val">todas las pestañas permanecen vivas</span></div>
          <div class="engine-row"><span class="engine-key">Páginas internas</span><span class="engine-val">KAZE UI nativa, cero procesos de página</span></div>
        </div>
        <p class="card-desc" style="margin-top:10px">Cambia el modo en <button class="dials-add" id="perf-go-settings">Configuración → Rendimiento</button>.</p>
      </div>`;
  }

  // ------------------------------------------------------------------ SETTINGS
  function controlToggle(key, title, desc, val) {
    return `<div class="setting-row"><div class="setting-info"><div class="setting-title">${title}</div><div class="setting-desc">${desc}</div></div><div class="setting-control"><button class="switch ${val ? 'on' : ''}" data-toggle="${key}" aria-label="${Kaze.esc(title)}"></button></div></div>`;
  }
  function controlSegmented(key, title, desc, options, val) {
    return `<div class="setting-row"><div class="setting-info"><div class="setting-title">${title}</div><div class="setting-desc">${desc}</div></div><div class="setting-control"><div class="segmented" data-segment-group="${key}">${options.map(([v, label]) => `<button class="${String(v) === String(val) ? 'is-active' : ''}" data-segment="${key}" data-value="${v}">${label}</button>`).join('')}</div></div></div>`;
  }
  function controlSelect(key, title, desc, options, val, type) {
    return `<div class="setting-row"><div class="setting-info"><div class="setting-title">${title}</div><div class="setting-desc">${desc}</div></div><div class="setting-control"><select class="field short" data-setting="${key}" data-type="${type || 'string'}">${options.map(([v, label]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${label}</option>`).join('')}</select></div></div>`;
  }
  function controlRange(key, title, desc, min, max, step, val, unit) {
    const pct = Math.round((Number(val) - min) / (max - min) * 100);
    return `<div class="setting-row"><div class="setting-info"><div class="setting-title">${title}</div><div class="setting-desc">${desc}</div></div><div class="setting-control"><div class="setting-range-wrap"><input type="range" class="range" data-setting="${key}" data-type="number" min="${min}" max="${max}" step="${step}" value="${val}" style="--pct:${pct}%"><span class="setting-range-value" data-range-label="${key}">${val}${unit || ''}</span></div></div></div>`;
  }
  function controlInput(key, title, desc, val, placeholder, type, cls) {
    return `<div class="setting-row"><div class="setting-info"><div class="setting-title">${title}</div><div class="setting-desc">${desc}</div></div><div class="setting-control"><input class="field ${cls || ''}" data-setting="${key}" data-type="string" type="${type || 'text'}" value="${Kaze.esc(val || '')}" placeholder="${Kaze.esc(placeholder || '')}" spellcheck="false"></div></div>`;
  }
  function controlTextarea(key, title, desc, val, placeholder, isArray) {
    const value = isArray ? (Array.isArray(val) ? val.join('\n') : '') : (val || '');
    return `<div class="setting-row column"><div class="setting-info"><div class="setting-title">${title}</div><div class="setting-desc">${desc}</div></div><div class="setting-control wide"><textarea class="field" data-setting="${key}" data-type="${isArray ? 'array' : 'string'}" rows="3" placeholder="${Kaze.esc(placeholder || '')}" spellcheck="false">${Kaze.esc(value)}</textarea></div></div>`;
  }

  function settingsSectionHtml(section) {
    const s = Kaze.state.settings;
    if (section === 'look') {
      const swatches = [['kaze', 'Kaze'], ['moss', 'Musgo'], ['glacier', 'Glaciar'], ['sakura', 'Sakura'], ['sand', 'Arena']];
      return `
        <div class="card">
          <div class="setting-group-title">Tema y color</div>
          ${controlSegmented('theme', 'Tema', 'Claro (niebla fría), oscuro (noche de niebla) o automático según Windows.', [['light', 'Claro'], ['dark', 'Oscuro'], ['auto', 'Automático']], s.theme)}
          <div class="setting-row"><div class="setting-info"><div class="setting-title">Acento</div><div class="setting-desc">Color que guía botones, focos y detalles de KAZE.</div></div><div class="setting-control"><div class="swatch-row">${swatches.map(([id, label]) => `<button class="swatch ${s.accent === id ? 'is-active' : ''}" data-accent="${id}" title="${label}" aria-label="Acento ${label}"></button>`).join('')}</div></div></div>
          ${controlRange('glass', 'Intensidad del cristal', 'Opacidad del efecto glassmorphism en barras y paneles.', 25, 90, 1, s.glass, '%')}
        </div>
        <div class="card">
          <div class="setting-group-title">Movimiento y fondo</div>
          ${controlToggle('show_bookmarks_bar', 'Barra de marcadores', 'Muestra tus marcadores debajo de la barra de direcciones, siempre a un clic.', s.show_bookmarks_bar)}
          ${controlSegmented('wind_level', 'Ventisca del bonsái', 'Intensidad del viento que mece el árbol y las partículas.', [[0, 'En calma'], [1, 'Brisa'], [2, 'Ventisca'], [3, 'Ventarrón']], s.wind_level)}
          ${controlToggle('bonsai', 'Bonsái de fondo', 'Escena pixel art animada como fondo del navegador.', s.bonsai !== false)}
          ${controlToggle('fuji', 'Monte Fuji en la barra de pestañas', 'Animación pixel art con pinos meciéndose y nieve suave en el hueco libre de la barra superior. Se oculta sola cuando no hay espacio.', s.fuji !== false)}
          ${controlToggle('animations', 'Animaciones de la interfaz', 'Transiciones suaves en botones, paneles y fondos.', s.animations !== false)}
          ${controlToggle('tab_animations', 'Animaciones de pestañas', 'Las pestañas nuevas se deslizan, la activa late al cambiar y las cerradas se pliegan antes de desaparecer.', s.tab_animations !== false)}
          ${controlToggle('reduce_motion', 'Reducir movimiento', 'Desactiva todas las animaciones aunque el resto siga activado.', s.reduce_motion)}
          ${controlTextarea('custom_css', 'CSS propio en páginas', 'Para usuarios avanzados: se inyecta al cargar cada página web. Déjalo vacío si no lo necesitas.', s.custom_css, 'body { letter-spacing: 0.01em; }', false)}
        </div>`;
    }
    if (section === 'search') {
      return `
        <div class="card">
          <div class="setting-group-title">Inicio</div>
          ${controlInput('greeting_name', 'Nombre para el saludo', 'Aparece en la portada de KAZE. Déjalo vacío si prefieres un saludo sin nombre.', s.greeting_name, 'Tu nombre (opcional)')}
          ${controlSelect('startup', 'Al iniciar KAZE', 'Qué quieres ver cuando abres el navegador.', [['start', 'Página de inicio de KAZE'], ['restore', 'Restaurar pestañas anteriores'], ['homepage', 'Mi página de inicio']], s.startup)}
          ${controlInput('homepage', 'Página de inicio', 'Se usa con el botón Inicio y con la opción "Mi página de inicio".', s.homepage, 'kaze://start o https://…')}
        </div>
        <div class="card">
          <div class="setting-group-title">Búsqueda</div>
          ${controlSelect('search_engine', 'Motor de búsqueda', 'Se usa cuando escribes texto en la barra de direcciones.', [['duckduckgo', 'DuckDuckGo'], ['google', 'Google'], ['bing', 'Bing'], ['brave', 'Brave Search'], ['ecosia', 'Ecosia'], ['startpage', 'Startpage'], ['custom', 'Personalizado']], s.search_engine)}
          ${controlInput('search_custom', 'Plantilla personalizada', 'Solo se usa si eliges "Personalizado". Incluye %s donde va la consulta.', s.search_custom, 'https://ejemplo.com/buscar?q=%s')}
        </div>`;
    }
    if (section === 'privacy') {
      const lastCleared = Kaze.state.last_cleared_at ? 'Última limpieza: ' + Kaze.formatRelative(Kaze.state.last_cleared_at) + '.' : 'Aún no has limpiado los datos desde KAZE.';
      return `
        <div class="card">
          <div class="setting-group-title">Privacidad avanzada</div>
          ${controlToggle('dnt', 'Do Not Track (DNT)', 'Añade la cabecera DNT: 1 a todas las peticiones web. Los sitios pueden ignorarla, pero muchos la respetan.', s.dnt !== false)}
          ${controlToggle('gpc', 'Global Privacy Control (GPC)', 'Añade Sec-GPC: 1 para comunicar formalmente tu elección de no ser rastreado. Es obligatorio en varias jurisdicciones.', s.gpc !== false)}
          ${controlToggle('https_only', 'Solo HTTPS', 'Actualiza las navegaciones http:// a https:// y bloquea recursos http:// (salvo localhost y redes locales) para evitar conexiones en claro.', s.https_only)}
          ${controlToggle('clear_on_exit', 'Limpiar datos al cerrar', 'Al salir de KAZE borra caché, cookies y almacenamiento web del perfil. Conserva marcadores, sitios anclados, extensiones y contraseñas guardadas por ti.', s.clear_on_exit)}
          ${controlToggle('usage_tracking', 'Estadísticas de uso locales', 'Mide tu tiempo en KAZE y por web (solo con la ventana en primer plano) para el panel «Uso de KAZE». Nunca registra pestañas privadas y no sale de tu equipo.', s.usage_tracking !== false)}
          <div class="setting-row"><div class="setting-info"><div class="setting-title">Borrar caché, cookies e historial ahora</div><div class="setting-desc">Borra el almacenamiento del perfil WebView2, el historial y las estadísticas de uso de KAZE sin esperar a cerrar. No toca marcadores, extensiones ni contraseñas. ${Kaze.esc(lastCleared)}</div></div><div class="setting-control"><button class="btn btn-ghost btn-sm" id="privacy-clear-now">${Kaze.icon('eraser', 14)} Borrar datos ahora</button></div></div>
        </div>
        <div class="card">
          <div class="setting-group-title">Bloqueo nativo</div>
          ${controlToggle('ad_block', 'Bloquear anuncios', 'Filtro de peticiones en Rust: evita dominios publicitarios conocidos antes de que se dibujen.', s.ad_block)}
          ${controlToggle('tracker_block', 'Bloquear rastreadores', 'Bloquea analítica y seguimiento de terceros (Google Analytics, Meta, Hotjar, etc.).', s.tracker_block)}
          ${controlTextarea('blocklist_extra', 'Bloquear también estos dominios', 'Uno por línea o separados por comas. Se bloquean el dominio y sus subdominios.', s.blocklist_extra, 'ads.ejemplo.com', true)}
          ${controlTextarea('site_exceptions', 'Excepciones', 'Dominios de la página donde no quieres bloquear anuncios ni rastreadores. Se guardan como excepción de ese sitio.', s.site_exceptions, 'ejemplo.com', true)}
        </div>
        <div class="card">
          <div class="setting-group-title">Red</div>
          ${controlToggle('proxy_enabled', 'Usar proxy / VPN propia', 'KAZE no incluye servidores VPN. Puedes indicar un proxy HTTP, HTTPS o SOCKS al que conectarte; se aplica al reiniciar.', s.proxy_enabled)}
          <div class="setting-row"><div class="setting-info"><div class="setting-title">Servidor proxy</div><div class="setting-desc">Ejemplo: 127.0.0.1:1080 o socks5://127.0.0.1:9050. Deja vacío si no usas proxy.</div></div><div class="setting-control"><input class="field short" data-setting="proxy_host" data-type="string" value="${Kaze.esc(s.proxy_host || '')}" placeholder="127.0.0.1"><input class="field tiny" data-setting="proxy_port" data-type="number" type="number" min="1" max="65535" value="${s.proxy_port || 8080}" placeholder="8080"></div></div>
          <div class="row wrap" style="margin-top:8px"><button class="btn btn-ghost btn-sm" data-open-external="ms-settings:network-proxy">${Kaze.icon('external', 14)} Abrir proxy de Windows</button><button class="btn btn-ghost btn-sm" data-open-external="ms-settings:defaultapps">${Kaze.icon('compass', 14)} Apps predeterminadas</button></div>
        </div>
        <div class="card">
          <div class="setting-group-title">KAZE AI</div>
          ${controlInput('ai_base_url', 'URL base compatible con OpenAI', 'Se llama desde Rust, sin abrir conexiones desde la interfaz. Ejemplo: https://api.openai.com/v1', s.ai_base_url, 'https://api.openai.com/v1')}
          ${controlInput('ai_model', 'Modelo', 'Nombre del modelo que acepta tu proveedor.', s.ai_model, 'gpt-4o-mini')}
          ${controlInput('ai_api_key', 'Clave API', 'Se guarda solo en tu equipo, en %APPDATA%\\KAZE. Nunca se sube a ningún servidor de KAZE.', s.ai_api_key, 'sk-…', 'password')}
        </div>`;
    }
    if (section === 'performance') {
      return `
        ${memoryCards(true)}
        <div class="card">
          <div class="setting-group-title">Memoria</div>
          ${controlSegmented('memory_mode', 'Modo de memoria', 'Cuántas páginas web permanecen vivas a la vez. Las pestañas descargadas conservan su URL y se recargan al pulsarlas.', [['ultra', 'Ultra ligero'], ['balanced', 'Equilibrado'], ['full', 'Completo']], s.memory_mode)}
          ${controlSelect('default_zoom', 'Zoom por defecto', 'Se aplica a cada página nueva.', [[0.8, '80 %'], [0.9, '90 %'], [1, '100 %'], [1.1, '110 %'], [1.25, '125 %'], [1.5, '150 %']], s.default_zoom, 'number')}
          <div class="setting-hint">Objetivo de diseño: KAZE en reposo con una página abierta debe rondar los 250 MB sumando el proceso Rust y el runtime WebView2. El consumo real depende de la página y de las extensiones/medios que use.</div>
        </div>
        <div class="card">
          <div class="setting-group-title">Carga rápida</div>
          ${controlToggle('fast_loads', 'Carga rápida de páginas', 'Pasa argumentos al motor WebView2 para desactivar redes en segundo plano, actualizaciones de componentes, informes de dominio y pings. Reduce trabajo invisible y deja más recursos para la página.', s.fast_loads !== false)}
          <div class="setting-hint">Se aplica al reiniciar KAZE. El bloqueo de anuncios y rastreadores ya actúa antes de descargar el recurso; las páginas internas no crean procesos de página.</div>
        </div>
        <div class="card">
          <div class="card-title">${Kaze.icon('info', 16)} Motor</div>
          <div class="engine-list">
            <div class="engine-row"><span class="engine-key">Runtime de páginas</span><span class="engine-val">Microsoft Edge WebView2 ${Kaze.esc(Kaze.state.engine_version || '')}</span></div>
            <div class="engine-row"><span class="engine-key">Núcleo de KAZE</span><span class="engine-val">Rust ${Kaze.esc(Kaze.state.version)} · ventana Tao · COM nativa</span></div>
          </div>
        </div>`;
    }
    if (section === 'sidebar') {
      const activeItems = new Set(Kaze.railItems());
      return `
        <div class="card">
          <div class="setting-group-title">Herramientas visibles en la barra lateral</div>
          <p class="card-desc">Elige qué botones aparecen en el riel. El menú (⋯) siempre está disponible al final.</p>
          <div class="checklist-grid">${SIDEBAR_ORDER.map((id) => `<button class="check-item" data-sidebar-item="${id}"><span>${Kaze.esc(SIDEBAR_LABELS[id])}</span><span class="switch ${activeItems.has(id) ? 'on' : ''}" style="width:34px;height:20px;pointer-events:none"></span></button>`).join('')}</div>
        </div>
        <div class="card">
          <div class="setting-group-title">Espacios de trabajo</div>
          <p class="card-desc">Cada espacio agrupa sus propias pestañas. Cambia entre ellos con el botón de la esquina superior derecha.</p>
          <div class="chip-row" id="workspace-list">${(Kaze.state.workspaces || []).map((w) => `<button class="chip ${w === Kaze.state.active_workspace ? 'active' : ''}" data-workspace-set="${Kaze.esc(w)}">${Kaze.esc(w)}</button>`).join('')}</div>
          <div class="row" style="margin-top:12px"><input class="field" id="new-workspace-name" placeholder="Nuevo espacio de trabajo" style="max-width:240px;min-height:36px"><button class="btn btn-accent btn-sm" id="new-workspace-add">${Kaze.icon('plus', 14)} Añadir</button></div>
        </div>`;
    }
    if (section === 'shortcuts') {
      const rows = [['Nueva pestaña', ['Ctrl', 'T']], ['Cerrar pestaña', ['Ctrl', 'W']], ['Reabrir pestaña', ['Ctrl', 'Shift', 'T']], ['Nueva ventana privada', ['Ctrl', 'Shift', 'N']], ['Enfocar barra de direcciones', ['Ctrl', 'L']], ['Paleta de comandos y pestañas', ['Ctrl', 'Shift', 'P']], ['Recargar', ['Ctrl', 'R']], ['Recarga forzada', ['Ctrl', 'Shift', 'R']], ['Atrás / Adelante', ['Alt', '← / →']], ['Añadir a marcadores', ['Ctrl', 'D']], ['Historial', ['Ctrl', 'H']], ['Descargas', ['Ctrl', 'J']], ['Buscar en la página', ['Ctrl', 'F']], ['Imprimir', ['Ctrl', 'P']], ['Zoom + / − / 100%', ['Ctrl', '+ / − / 0']], ['Siguiente / anterior pestaña', ['Ctrl', 'Tab']], ['Pantalla completa', ['F11']], ['Configuración', ['Ctrl', ',']]];
      return `<div class="card"><div class="setting-group-title">Atajos de KAZE</div>${rows.map(([label, keys]) => `<div class="kbd-row"><span>${label}</span><span class="kbd-keys">${keys.map((k) => `<kbd>${k}</kbd>`).join('')}</span></div>`).join('')}</div>`;
    }
    return '';
  }

  function settingsPageHtml() {
    const section = Kaze.ui.settingsSection || 'look';
    const sections = [['look', 'Apariencia', 'palette'], ['search', 'Inicio y búsqueda', 'compass'], ['privacy', 'Privacidad y datos', 'shield'], ['performance', 'Rendimiento', 'cpu'], ['sidebar', 'Barra lateral', 'layers'], ['shortcuts', 'Atajos', 'keyboard'], ['about', 'Acerca de', 'wind']];
    return `
      <div class="page">
        <div class="page-head">
          <div class="page-head-badge">${Kaze.icon('settings', 22)}</div>
          <div class="page-head-text"><h1 class="page-title">Configuración</h1><p class="page-sub">Afina KAZE a tu manera. Los cambios se guardan al instante en tu equipo, sin cuentas ni servidores.</p></div>
          <div class="page-actions"><button class="btn btn-ghost btn-sm" id="settings-export">${Kaze.icon('downloads', 14)} Exportar datos</button><button class="btn btn-ghost btn-sm" id="settings-reset">${Kaze.icon('refresh', 14)} Restablecer</button></div>
        </div>
        <div class="settings-layout">
          <nav class="settings-nav" aria-label="Secciones de configuración">
            ${sections.map(([id, label, ic]) => `<button class="settings-nav-btn ${section === id ? 'is-active' : ''}" data-settings-section="${id}">${Kaze.icon(ic, 16)} ${label}</button>`).join('')}
          </nav>
          <div class="settings-content" id="settings-content">
            ${section === 'about' ? aboutHtml(false) : settingsSectionHtml(section)}
          </div>
        </div>
      </div>`;
  }

  function parseList(text) {
    return String(text || '').split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  }

  function bindSettings() {
    document.querySelectorAll('[data-settings-section]').forEach((b) => b.addEventListener('click', () => { Kaze.ui.settingsSection = b.getAttribute('data-settings-section'); Kaze.renderInternal(); }));
    document.querySelectorAll('.settings-content [data-toggle]').forEach((sw) => sw.addEventListener('click', () => {
      const key = sw.getAttribute('data-toggle'); const next = !sw.classList.contains('on');
      sw.classList.toggle('on', next);
      Kaze.send('setting_set', { key: key, value: next }).catch((e) => Kaze.toast(e.message, 'error'));
    }));
    document.querySelectorAll('.settings-content [data-segment]').forEach((b) => b.addEventListener('click', () => {
      const key = b.getAttribute('data-segment'); let value = b.getAttribute('data-value');
      if (key === 'wind_level') value = Number(value);
      Kaze.send('setting_set', { key: key, value: value }).catch((e) => Kaze.toast(e.message, 'error'));
    }));
    document.querySelectorAll('.settings-content [data-accent]').forEach((b) => b.addEventListener('click', () => {
      Kaze.send('setting_set', { key: 'accent', value: b.getAttribute('data-accent') }).catch((e) => Kaze.toast(e.message, 'error'));
    }));
    document.querySelectorAll('.settings-content [data-setting]').forEach((el) => {
      const key = el.getAttribute('data-setting'); const type = el.getAttribute('data-type') || 'string';
      if (el.tagName === 'SELECT') {
        el.addEventListener('change', () => {
          let value = el.value;
          if (type === 'number') value = Number(value);
          Kaze.send('setting_set', { key: key, value: value }).catch((e) => Kaze.toast(e.message, 'error'));
        });
      } else if (el.type === 'range') {
        el.addEventListener('input', () => {
          const label = document.querySelector(`[data-range-label="${key}"]`);
          if (label) label.textContent = el.value + (key === 'glass' ? '%' : '');
          el.style.setProperty('--pct', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
        });
        el.addEventListener('change', () => { Kaze.send('setting_set', { key: key, value: Number(el.value) }).catch((e) => Kaze.toast(e.message, 'error')); });
      } else {
        el.addEventListener('change', () => {
          let value = el.value;
          if (type === 'number') value = Number(value);
          else if (type === 'array') value = parseList(value);
          Kaze.send('setting_set', { key: key, value: value }).catch((e) => Kaze.toast(e.message, 'error'));
        });
        if (el.tagName === 'INPUT' && el.type !== 'password') el.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.blur(); });
      }
    });
    document.querySelectorAll('.settings-content [data-open-external]').forEach((b) => b.addEventListener('click', () => Kaze.send('open_external', { target: b.getAttribute('data-open-external') })));
    document.querySelectorAll('.settings-content [data-sidebar-item]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-sidebar-item');
      const current = new Set(Kaze.railItems());
      if (current.has(id)) current.delete(id); else current.add(id);
      const ordered = SIDEBAR_ORDER.filter((x) => current.has(x));
      Kaze.send('setting_set', { key: 'sidebar_items', value: ordered }).then(() => renderSidebarIfNeeded()).catch((e) => Kaze.toast(e.message, 'error'));
    }));
    document.querySelectorAll('.settings-content [data-workspace-set]').forEach((b) => b.addEventListener('click', () => {
      Kaze.send('workspace_set', { name: b.getAttribute('data-workspace-set') }).catch((e) => Kaze.toast(e.message, 'error'));
    }));
    const wsAdd = document.getElementById('new-workspace-add');
    if (wsAdd) wsAdd.addEventListener('click', async () => {
      const input = document.getElementById('new-workspace-name');
      const name = input ? input.value.trim() : '';
      if (!name) return;
      try { await Kaze.send('workspace_add', { name: name }); input.value = ''; Kaze.toast('Espacio de trabajo añadido', 'success'); } catch (e) { Kaze.toast(e.message, 'error'); }
    });
    const exp = document.getElementById('settings-export');
    if (exp) exp.addEventListener('click', async () => {
      try { const r = await Kaze.send('data_export'); Kaze.toast('Respaldo guardado en ' + r.path, 'success'); } catch (e) { Kaze.toast(e.message, 'error'); }
    });
    const clearNow = document.getElementById('privacy-clear-now');
    if (clearNow) clearNow.addEventListener('click', () => {
      Kaze.confirm('¿Borrar caché, cookies e historial?', 'Se borran la caché, las cookies, el almacenamiento web, el historial y las estadísticas de uso de KAZE. Tus marcadores, sitios anclados, extensiones y contraseñas guardadas se conservan. Esta acción no se puede deshacer.', 'Borrar ahora', async () => {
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
    });
    const reset = document.getElementById('settings-reset');
    if (reset) reset.addEventListener('click', () => {
      Kaze.confirm('¿Restablecer la configuración?', 'Se restauran todos los ajustes a sus valores originales. Tus marcadores, sitios anclados, extensiones, historial y descargas no se borran.', 'Restablecer ajustes', async () => {
        await Kaze.send('settings_reset');
        Kaze.ui.settingsSection = 'look';
        Kaze.toast('Configuración restablecida', 'success');
        if (Kaze.queryAllSettings) Kaze.queryAllSettings();
      }, true);
    });
    // About section buttons (reuses about bindings)
    bindAbout();
    bindPerformance();
    const go = document.getElementById('perf-go-settings');
    if (go) go.addEventListener('click', () => { Kaze.ui.settingsSection = 'performance'; Kaze.renderInternal(); });
  }

  function renderSidebarIfNeeded() {
    if (Kaze.ui.sidebar) Kaze.renderSidebar();
  }

  // ------------------------------------------------------------------ INTERNAL ROUTER
  Kaze.renderInternal = function () {
    const view = document.getElementById('internal-view');
    if (!view) return;
    const tab = Kaze.activeTab();
    if (!tab || !tab.internal) {
      document.body.classList.add('external-active');
      if (tab && tab.sleeping) {
        const resume = tab.resume || {};
        const facts = [
          `<span class="sleep-fact">${Kaze.icon('cpu', 12)} <b>0 MB</b> en uso</span>`,
          Number(resume.scroll_y) > 20 ? `<span class="sleep-fact">${Kaze.icon('layers', 12)} Scroll guardado</span>` : '',
          Number(resume.media_time) > 0.5 ? `<span class="sleep-fact">${Kaze.icon('play', 12)} Vídeo en <b>${Kaze.formatDuration(resume.media_time)}</b></span>` : '',
        ].filter(Boolean).join('');
        view.innerHTML = `<div class="sleep-screen"><div class="sleep-card">
          <div class="sleep-orb">${Kaze.icon('moon', 26)}</div>
          <h2 class="sleep-title">Pestaña en reposo</h2>
          <div class="sleep-tabname">${Kaze.esc(Kaze.tabTitle(tab))}</div>
          <div class="sleep-url">${Kaze.esc(tab.url || '')}</div>
          <div class="sleep-facts">${facts}</div>
          <div class="sleep-actions">
            <button class="btn btn-accent btn-sm" id="sleep-wake">${Kaze.icon('play', 14)} Reanudar pestaña</button>
            <button class="btn btn-ghost btn-sm" id="sleep-go-start">${Kaze.icon('home', 14)} Ir al inicio</button>
          </div>
          <p class="sleep-hint">Se liberó su vista WebView2 sin cerrar la pestaña. Al reanudar se restaura el scroll, los campos y la posición del vídeo.</p>
        </div></div>`;
        const wake = document.getElementById('sleep-wake');
        if (wake) wake.addEventListener('click', async () => {
          wake.disabled = true;
          try { await Kaze.wakeTab(tab.id); Kaze.toast('Reanudando pestaña…', 'info'); }
          catch (e) { wake.disabled = false; Kaze.toast(e.message, 'error'); }
        });
        const goStart = document.getElementById('sleep-go-start');
        if (goStart) goStart.addEventListener('click', () => Kaze.navigate('kaze://start'));
        return;
      }
      // Solo se anima el spinner mientras la página carga de verdad: un spinner en
      // bucle detrás del WebView2 de contenido mantiene ocupada a la GPU sin verse.
      const loading = !!(tab && tab.loading);
      const badge = loading
        ? `<span class="spinner" style="color:var(--accent-strong)"></span>`
        : Kaze.icon(tab && tab.error ? 'alert' : 'globe', 22);
      const title = loading ? 'Cargando la página…' : (tab && tab.error ? 'No se pudo cargar la página' : (tab ? Kaze.tabTitle(tab) : 'Página web'));
      view.innerHTML = `<div class="external-placeholder"><div class="ep-card glass"><div style="display:grid;place-items:center;height:30px">${badge}</div><div class="ep-title">${Kaze.esc(title)}</div><div class="ep-url">${Kaze.esc(tab ? tab.url : '')}</div><div class="ep-actions"><button class="btn btn-ghost btn-sm" id="ep-reload">${Kaze.icon('reload', 14)} Recargar</button><button class="btn btn-ghost btn-sm" id="ep-stop">${Kaze.icon('x', 14)} Volver al inicio</button></div></div></div>`;
      const r = document.getElementById('ep-reload');
      if (r) r.addEventListener('click', () => Kaze.send('nav', { action: 'reload' }));
      const s = document.getElementById('ep-stop');
      if (s) s.addEventListener('click', () => Kaze.navigate('kaze://start'));
      return;
    }
    document.body.classList.remove('external-active');
    let route = routeOf(tab);
    const oldRoute = Kaze.ui.lastInternalRoute;
    const oldScroll = view.scrollTop;
    if (route !== 'start' && route !== 'settings' && route !== 'about' && route !== 'performance' && Kaze.sidebarMeta[route]) {
      if (Kaze.ui.sidebar !== route) {
        Kaze.ui.sidebar = route;
        document.body.classList.add('sidebar-open');
        document.body.setAttribute('data-sidebar', route);
        Kaze.renderSidebar();
      }
      route = 'start';
    }
    Kaze.ui.lastInternalRoute = route;
    if (route === 'settings') {
      view.innerHTML = settingsPageHtml();
      bindSettings();
    } else if (route === 'about') {
      view.innerHTML = `<div class="page"><div class="page-head"><div class="page-head-badge">${Kaze.icon('wind', 22)}</div><div class="page-head-text"><h1 class="page-title">Acerca de KAZE</h1><p class="page-sub">Un navegador ligero, sereno y de código abierto para Windows.</p></div></div>${aboutHtml(false)}</div>`;
      bindAbout();
    } else if (route === 'performance') {
      view.innerHTML = `<div class="page">${performanceHtml()}</div>`;
      bindPerformance();
    } else {
      view.innerHTML = `<div class="page" style="padding:0;max-width:none">${startPageHtml()}</div>`;
      bindStartPage();
    }
    if (oldRoute === route) view.scrollTop = oldScroll;
    else view.scrollTop = 0;
    if (Kaze.ui.clockTimer) clearInterval(Kaze.ui.clockTimer);
    Kaze.ui.clockTimer = setInterval(() => {
      const el = document.getElementById('start-date');
      if (el) el.textContent = dateLabel();
    }, 30000);
  };

  Kaze.routeOf = routeOf;
  Kaze.performanceRefresh = function () { Kaze.renderInternal(); };
})();
