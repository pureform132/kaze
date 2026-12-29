/* KAZE · paneles laterales: Sonidos de fondo, bibliotecas, Uso, Sitios anclados, Extensiones y Menú */
(function () {
  const Kaze = window.Kaze;

  const SOUNDS = [
    { id: 'rain', name: 'Lluvia', sub: 'Cristales en la ventana', icon: 'soundscapes' },
    { id: 'wind', name: 'Viento', sub: 'Brisa entre pinos', icon: 'wind' },
    { id: 'waves', name: 'Olas', sub: 'Marea lenta', icon: 'waver' },
    { id: 'forest', name: 'Bosque', sub: 'Hojas y pájaros', icon: 'leaf' },
    { id: 'fire', name: 'Chimenea', sub: 'Leña y chispas', icon: 'zap' },
    { id: 'snow', name: 'Nieve', sub: 'Ventisca lejana', icon: 'air' },
    { id: 'brown', name: 'Ruido marrón', sub: 'Grave y envolvente', icon: 'layers' },
    { id: 'pink', name: 'Ruido rosa', sub: 'Suave y uniforme', icon: 'soundscapes' },
    { id: 'cafe', name: 'Café', sub: 'Murmullo de fondo', icon: 'clock' },
  ];
  Kaze.SOUNDS = SOUNDS;

  function ensureUi() {
    const ui = Kaze.ui;
    if (!ui.soundscape) ui.soundscape = { id: null, volume: 55, timerMinutes: 0, endAt: 0 };
    if (!ui.ai) ui.ai = { messages: [], busy: false };
    if (ui.historyQuery == null) ui.historyQuery = '';
    return ui;
  }

  function audioAvailable() {
    if (!window.KazeAudio || (window.KazeAudio.isReady && !window.KazeAudio.isReady())) {
      Kaze.toast('El audio no está disponible en este entorno.', 'error');
      return false;
    }
    return true;
  }

  // ------------------------------------------------------------------ SOUNDSCAPES
  function soundscapeRemaining() {
    const sc = ensureUi().soundscape;
    if (!sc.endAt) return 0;
    return Math.max(0, Math.ceil((sc.endAt - Date.now()) / 1000));
  }

  function fmtSecs(secs) {
    if (!secs) return '∞';
    const m = Math.floor(secs / 60); const s = secs % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  Kaze.startSoundscape = function (id) {
    const ui = ensureUi(); const sc = ui.soundscape;
    if (!window.KazeAudio) { Kaze.toast('El módulo de audio no está disponible.', 'error'); return; }
    if (sc.id === id) { Kaze.stopSoundscape(); return; }
    const endAt = sc.timerMinutes > 0 ? Date.now() + sc.timerMinutes * 60000 : 0;
    sc.id = id; sc.endAt = endAt;
    window.KazeAudio.startSoundscape(id, {
      volume: sc.volume / 100,
      timerMinutes: sc.timerMinutes || 0,
      onTimerEnd: () => {
        sc.id = null; sc.endAt = 0;
        Kaze.toast('El paisaje sonoro terminó. Silencio.', 'info');
        if (Kaze.ui.sidebar === 'soundscapes') renderSoundscapesPanel(document.getElementById('panel-body'));
      },
    });
    Kaze.send('air_used');
    if (Kaze.ui.sidebar === 'soundscapes') renderSoundscapesPanel(document.getElementById('panel-body'));
  };

  Kaze.stopSoundscape = function () {
    const ui = ensureUi();
    if (window.KazeAudio) window.KazeAudio.stopSoundscape();
    ui.soundscape.id = null; ui.soundscape.endAt = 0;
    if (Kaze.ui.sidebar === 'soundscapes') renderSoundscapesPanel(document.getElementById('panel-body'));
  };

  function renderSoundscapesPanel(body) {
    const ui = ensureUi(); const sc = ui.soundscape;
    const active = SOUNDS.find((s) => s.id === sc.id);
    body.innerHTML = `
      <div class="soundscape-grid">
        ${SOUNDS.map((s) => `
          <button class="sound-card ${sc.id === s.id ? 'is-active' : ''}" data-sound="${s.id}">
            <span class="sound-card-icon">${Kaze.icon(s.icon, 16)}</span>
            <span class="sound-card-text"><span class="sound-card-name">${Kaze.esc(s.name)}</span><span class="sound-card-sub">${sc.id === s.id ? 'Sonando ahora' : Kaze.esc(s.sub)}</span></span>
            ${sc.id === s.id ? '<span class="sound-eq"><i></i><i></i><i></i></span>' : ''}
          </button>`).join('')}
      </div>
      <div class="air-player-bar">
        <span class="air-player-name">${active ? Kaze.esc(active.name) : 'En calma'}</span>
        <input type="range" class="range" id="sound-volume" min="0" max="100" step="1" value="${sc.volume}" style="--pct:${sc.volume}%">
        <span class="air-player-time" id="soundscape-time">${sc.id && sc.timerMinutes ? fmtSecs(soundscapeRemaining()) : '∞'}</span>
      </div>
      <div class="panel-section-label">Temporizador</div>
      <div class="chip-row" id="sound-timers">
        ${[0, 15, 30, 60].map((m) => `<button class="chip ${sc.timerMinutes === m ? 'active' : ''}" data-timer="${m}">${m === 0 ? 'Sin límite' : m + ' min'}</button>`).join('')}
      </div>
      <div class="panel-card-actions" style="margin-top:12px">
        <button class="btn ${sc.id ? 'btn-ghost' : 'btn-accent'} btn-sm" id="sound-stop" ${sc.id ? '' : 'disabled'}>${Kaze.icon('stop', 14)} Detener sonido</button>
      </div>
      <p class="boost-tip">Sonido sintetizado en tiempo real con Web Audio: no se descarga nada y funciona sin conexión.</p>`;

    body.querySelectorAll('.sound-card').forEach((el) => el.addEventListener('click', () => Kaze.startSoundscape(el.getAttribute('data-sound'))));
    const vol = body.querySelector('#sound-volume');
    if (vol) vol.addEventListener('input', () => {
      sc.volume = Number(vol.value);
      vol.style.setProperty('--pct', sc.volume + '%');
      if (window.KazeAudio) window.KazeAudio.setSoundscapeVolume(sc.volume / 100);
    });
    body.querySelectorAll('#sound-timers [data-timer]').forEach((el) => el.addEventListener('click', () => {
      sc.timerMinutes = Number(el.getAttribute('data-timer'));
      // If playing, restart the timer cleanly on next start; if active, update endAt
      if (sc.id) {
        sc.endAt = sc.timerMinutes > 0 ? Date.now() + sc.timerMinutes * 60000 : 0;
        if (window.KazeAudio) {
          const audio = window.KazeAudio;
          if (audio.setSoundscapeTimer) audio.setSoundscapeTimer(sc.timerMinutes);
          else { audio.startSoundscape(sc.id, { volume: sc.volume / 100, timerMinutes: sc.timerMinutes, onTimerEnd: () => { sc.id = null; sc.endAt = 0; } }); }
        }
      }
      renderSoundscapesPanel(body);
    }));
    const stop = body.querySelector('#sound-stop');
    if (stop) stop.addEventListener('click', Kaze.stopSoundscape);
  }

  // ------------------------------------------------------------------ BOOKMARKS
  function renderBookmarksPanel(body) {
    const list = Kaze.state.bookmarks;
    const tab = Kaze.activeTab();
    body.innerHTML = `
      <div class="row" style="margin-bottom:10px">
        <button class="btn btn-accent btn-sm" id="panel-add-bookmark" ${!tab || tab.internal ? 'disabled' : ''}>${Kaze.icon('plus', 14)} Añadir pestaña actual</button>
        <span class="pill" style="margin-left:auto">${list.length} ${list.length === 1 ? 'marcador' : 'marcadores'}</span>
      </div>
      ${list.length ? `<div class="list">${list.map((b) => `
        <div class="list-item">
          <div class="list-icon tone-${Kaze.toneFor(b.url)}">${Kaze.esc(Kaze.monogram(b.title, b.url))}</div>
          <div class="list-main" data-bookmark-open="${Kaze.esc(b.url)}"><div class="list-title">${Kaze.esc(b.title || Kaze.hostOf(b.url))}</div><div class="list-sub">${Kaze.esc(Kaze.hostOf(b.url))}</div></div>
          <button class="list-action danger" data-bookmark-del="${b.id}" title="Eliminar marcador">${Kaze.icon('trash', 14)}</button>
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('bookmarks', 26)}<div class="empty-state-title">Sin marcadores todavía</div><div class="empty-state-text">Guarda la página que estás viendo con el botón de estrella o desde aquí.</div></div>`}`;
    const add = body.querySelector('#panel-add-bookmark');
    if (add) add.addEventListener('click', () => { if (tab && !tab.internal) Kaze.toggleBookmark(); });
    body.querySelectorAll('[data-bookmark-open]').forEach((el) => el.addEventListener('click', () => { Kaze.navigate(el.getAttribute('data-bookmark-open')); Kaze.closeSidebar(); }));
    body.querySelectorAll('[data-bookmark-del]').forEach((el) => el.addEventListener('click', async () => { await Kaze.send('bookmark_remove', { id: Number(el.getAttribute('data-bookmark-del')) }); Kaze.toast('Marcador eliminado', 'info'); }));
  }

  // ------------------------------------------------------------------ HISTORY
  function renderHistoryPanel(body) {
    const ui = ensureUi();
    const list = Kaze.state.history;
    const q = (ui.historyQuery || '').toLowerCase();
    body.innerHTML = `
      <div class="search-box">${Kaze.icon('search', 15)}<input class="field" id="history-filter" placeholder="Buscar en el historial…" value="${Kaze.esc(ui.historyQuery)}"></div>
      <div class="row" style="margin-bottom:10px"><span class="pill">${list.length} visitas</span><button class="btn btn-ghost btn-sm" id="history-clear" style="margin-left:auto">${Kaze.icon('trash', 13)} Borrar historial</button></div>
      ${list.length ? `<div class="list" id="history-list">${list.map((h) => `
        <div class="list-item history-item" data-search="${Kaze.esc(((h.title || '') + ' ' + (h.url || '')).toLowerCase())}">
          <div class="list-icon tone-${Kaze.toneFor(h.url)}">${Kaze.esc(Kaze.monogram(h.title, h.url))}</div>
          <div class="list-main" data-history-open="${Kaze.esc(h.url)}"><div class="list-title">${Kaze.esc(h.title || Kaze.hostOf(h.url))}</div><div class="list-sub">${Kaze.esc(Kaze.hostOf(h.url))} · ${Kaze.formatTime(h.visited_at)}</div></div>
          <button class="list-action danger" data-history-del="${h.id}" title="Quitar del historial">${Kaze.icon('x', 14)}</button>
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('history', 26)}<div class="empty-state-title">Tu historial está vacío</div><div class="empty-state-text">Las páginas que visites aparecerán aquí, en tu equipo.</div></div>`}`;
    const filter = body.querySelector('#history-filter');
    if (filter) filter.addEventListener('input', () => {
      ui.historyQuery = filter.value; const qq = filter.value.trim().toLowerCase();
      body.querySelectorAll('.history-item').forEach((el) => el.classList.toggle('hidden', !!qq && el.getAttribute('data-search').indexOf(qq) === -1));
    });
    const clear = body.querySelector('#history-clear');
    if (clear) clear.addEventListener('click', () => {
      if (!list.length) return;
      Kaze.confirm('¿Borrar todo el historial?', 'Esta acción elimina todas las visitas guardadas en KAZE y no se puede deshacer.', 'Borrar historial', async () => {
        await Kaze.send('history_clear'); Kaze.toast('Historial borrado', 'info');
      }, true);
    });
    body.querySelectorAll('[data-history-open]').forEach((el) => el.addEventListener('click', () => { Kaze.navigate(el.getAttribute('data-history-open')); Kaze.closeSidebar(); }));
    body.querySelectorAll('[data-history-del]').forEach((el) => el.addEventListener('click', async () => { await Kaze.send('history_remove', { id: Number(el.getAttribute('data-history-del')) }); }));
  }

  // ------------------------------------------------------------------ DOWNLOADS
  function renderDownloadsPanel(body) {
    const list = Kaze.state.downloads || [];
    const stateLabel = (s) => ({ completed: 'Completada', interrupted: 'Interrumpida', downloading: 'Descargando', paused: 'En pausa' })[s] || s || '—';
    const canPause = (d) => d.state === 'downloading';
    const canResume = (d) => d.state === 'paused' || (d.state === 'interrupted' && d.can_resume);
    body.innerHTML = `
      <div class="row" style="margin-bottom:10px">
        <button class="btn btn-accent btn-sm" id="dl-folder">${Kaze.icon('folder', 14)} Abrir carpeta</button>
        <button class="btn btn-ghost btn-sm" id="dl-clear">Limpiar completadas</button>
      </div>
      ${list.length ? `<div class="list">${list.map((d) => `
        <div class="list-item">
          <div class="list-icon tone-${d.state === 'completed' ? 'moss' : d.state === 'interrupted' ? 'sakura' : 'glacier'}">${Kaze.icon('downloads', 15)}</div>
          <div class="list-main" ${d.state === 'completed' ? `data-download-open="${Kaze.esc(d.path)}"` : ''}><div class="list-title">${Kaze.esc(d.file_name)}</div><div class="list-sub">${Kaze.esc(stateLabel(d.state))}${d.total_bytes ? ' · ' + Kaze.formatBytes(d.received_bytes) + ' / ' + Kaze.formatBytes(d.total_bytes) : ''} · ${Kaze.formatRelative(d.started_at)}</div></div>
          ${d.state === 'completed' ? `<button class="list-action" data-download-reveal="1" title="Abrir archivo">${Kaze.icon('external', 14)}</button>` : `
            ${canPause(d) ? `<button class="list-action" data-download-action="pause" data-download-id="${d.id}" title="Pausar descarga">${Kaze.icon('pause', 14)}</button>` : ''}
            ${canResume(d) ? `<button class="list-action" data-download-action="resume" data-download-id="${d.id}" title="Reanudar descarga">${Kaze.icon('play', 14)}</button>` : ''}
            <button class="list-action danger" data-download-action="cancel" data-download-id="${d.id}" title="Cancelar descarga">${Kaze.icon('x', 14)}</button>`}
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('downloads', 26)}<div class="empty-state-title">Sin descargas</div><div class="empty-state-text">Los archivos que descargues desde KAZE se guardarán en tu carpeta de Descargas.</div></div>`}`;
    const folder = body.querySelector('#dl-folder');
    if (folder) folder.addEventListener('click', () => Kaze.send('open_folder', { kind: 'downloads' }));
    const clear = body.querySelector('#dl-clear');
    if (clear) clear.addEventListener('click', async () => { await Kaze.send('downloads_clear'); Kaze.toast('Lista de descargas limpia', 'info'); });
    body.querySelectorAll('[data-download-open]').forEach((el) => el.addEventListener('click', () => { const p = el.getAttribute('data-download-open'); if (p) Kaze.send('open_external', { target: p }).catch((e) => Kaze.toast(e.message, 'error')); }));
    body.querySelectorAll('[data-download-action]').forEach((el) => el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = Number(el.getAttribute('data-download-id'));
      const action = el.getAttribute('data-download-action');
      try {
        await Kaze.send('download_action', { id: id, action: action });
        if (action === 'cancel') Kaze.toast('Descarga cancelada', 'info');
      } catch (err) { Kaze.toast(err.message, 'error'); }
    }));
  }

  // ------------------------------------------------------------------ PINBOARDS
  function renderPinboardsPanel(body) {
    const tab = Kaze.activeTab();
    const list = Kaze.state.pins || [];
    body.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('pin', 16)}</div><h3 class="panel-card-title">Nuevo tablero</h3></div>
        ${tab && !tab.internal ? `<button class="btn btn-ghost btn-sm" id="pin-current" style="margin-bottom:8px">${Kaze.icon('pin', 13)} Usar pestaña actual</button>` : ''}
        <div class="inline-form">
          <input class="field" id="pin-title" placeholder="Título">
          <input class="field" id="pin-url" placeholder="https://…">
          <textarea class="field" id="pin-note" placeholder="Una nota breve (opcional)" rows="2"></textarea>
        </div>
        <div class="form-actions"><button class="btn btn-accent btn-sm" id="pin-save">${Kaze.icon('check', 14)} Guardar pin</button></div>
      </div>
      <div class="panel-section-label">${list.length ? list.length + ' pin(s)' : 'Tus tableros'}</div>
      ${list.length ? `<div class="list">${list.map((p) => `
        <div class="list-item">
          <div class="list-icon tone-${Kaze.toneFor(p.url || p.title)}">${Kaze.esc(Kaze.monogram(p.title, p.url))}</div>
          <div class="list-main" ${p.url ? `data-pin-open="${Kaze.esc(p.url)}"` : ''}><div class="list-title">${Kaze.esc(p.title)}</div><div class="list-sub">${Kaze.esc(p.note ? p.note.slice(0, 50) + (p.note.length > 50 ? '…' : '') : (p.url ? Kaze.hostOf(p.url) : Kaze.formatRelative(p.created_at)))}</div></div>
          <button class="list-action danger" data-pin-del="${p.id}" title="Eliminar pin">${Kaze.icon('trash', 14)}</button>
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('pinboards', 26)}<div class="empty-state-title">Sin pines</div><div class="empty-state-text">Guarda enlaces, frases o recuerdos para tenerlos a la vista.</div></div>`}`;
    const current = body.querySelector('#pin-current');
    if (current) current.addEventListener('click', () => {
      body.querySelector('#pin-title').value = Kaze.tabTitle(tab);
      body.querySelector('#pin-url').value = tab.url;
      body.querySelector('#pin-note').focus();
    });
    const save = body.querySelector('#pin-save');
    if (save) save.addEventListener('click', async () => {
      const title = body.querySelector('#pin-title').value.trim();
      const url = body.querySelector('#pin-url').value.trim();
      const note = body.querySelector('#pin-note').value.trim();
      if (!title && !url && !note) { Kaze.toast('Escribe al menos un título, un enlace o una nota.', 'error'); return; }
      await Kaze.send('pin_add', { title: title || Kaze.hostOf(url) || 'Pin', url: url, note: note });
      Kaze.toast('Pin guardado', 'success');
    });
    body.querySelectorAll('[data-pin-open]').forEach((el) => el.addEventListener('click', () => { const u = el.getAttribute('data-pin-open'); if (u) { Kaze.navigate(u); Kaze.closeSidebar(); } }));
    body.querySelectorAll('[data-pin-del]').forEach((el) => el.addEventListener('click', async () => { await Kaze.send('pin_delete', { id: Number(el.getAttribute('data-pin-del')) }); }));
  }

  // ------------------------------------------------------------------ FLOW
  function renderFlowPanel(body) {
    const list = Kaze.state.flow || [];
    const tab = Kaze.activeTab();
    body.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('flow', 16)}</div><h3 class="panel-card-title">Soltar algo en Flow</h3></div>
        <textarea class="field" id="flow-text" placeholder="Un enlace, una idea, un texto…" rows="3"></textarea>
        <div class="panel-card-actions">
          ${tab && !tab.internal ? `<button class="btn btn-ghost btn-sm" id="flow-current">${Kaze.icon('link', 13)} Adjuntar página actual</button>` : ''}
          <button class="btn btn-accent btn-sm" id="flow-save" style="margin-left:auto">${Kaze.icon('send', 14)} Enviar</button>
        </div>
      </div>
      <div class="panel-section-label">${list.length ? list.length + ' elemento(s)' : 'Tu Flow'}</div>
      ${list.length ? `<div class="list">${list.map((f) => `
        <div class="list-item">
          <div class="list-icon tone-${f.kind === 'link' ? 'glacier' : 'moss'}">${Kaze.icon(f.kind === 'link' ? 'link' : 'notes', 15)}</div>
          <div class="list-main" ${f.url ? `data-flow-open="${Kaze.esc(f.url)}"` : ''}><div class="list-title" style="white-space:normal;line-height:1.4">${Kaze.esc((f.text || f.url || '').slice(0, 140))}</div><div class="list-sub">${f.url ? Kaze.esc(Kaze.hostOf(f.url)) + ' · ' : ''}${Kaze.formatRelative(f.created_at)}</div></div>
          <button class="list-action danger" data-flow-del="${f.id}" title="Eliminar">${Kaze.icon('trash', 14)}</button>
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('flow', 26)}<div class="empty-state-title">Flow está en calma</div><div class="empty-state-text">Un lugar para enlaces, frases o ideas que no quieres perder.</div></div>`}`;
    const text = body.querySelector('#flow-text');
    const current = body.querySelector('#flow-current');
    if (current) current.addEventListener('click', () => { text.value = Kaze.tabTitle(tab) + '\n' + tab.url; text.focus(); });
    const save = body.querySelector('#flow-save');
    if (save) save.addEventListener('click', async () => {
      const value = text.value.trim();
      if (!value) { Kaze.toast('Escribe algo para enviar a Flow.', 'error'); return; }
      const isUrl = /^https?:\/\//i.test(value);
      await Kaze.send('flow_add', { kind: isUrl ? 'link' : 'text', text: value, url: isUrl ? value : '' });
      Kaze.toast('Guardado en My Flow', 'success');
    });
    body.querySelectorAll('[data-flow-open]').forEach((el) => el.addEventListener('click', () => { Kaze.navigate(el.getAttribute('data-flow-open')); Kaze.closeSidebar(); }));
    body.querySelectorAll('[data-flow-del]').forEach((el) => el.addEventListener('click', async () => { await Kaze.send('flow_delete', { id: Number(el.getAttribute('data-flow-del')) }); }));
  }

  // ------------------------------------------------------------------ AI
  function renderAiPanel(body) {
    const ui = ensureUi(); const hasKey = !!(Kaze.state.settings.ai_api_key || '').trim();
    body.innerHTML = `
      <div class="ai-log" id="ai-log">
        ${ui.ai.messages.length ? ui.ai.messages.map((m) => `<div class="ai-msg ${m.role}">${Kaze.esc(m.content)}</div>`).join('') : `<div class="ai-msg system">KAZE AI usa tu propia clave de un proveedor compatible con OpenAI. Se guarda solo en tu equipo.${hasKey ? '' : ' Configura la URL, el modelo y la clave en Ajustes → Privacidad y datos.'}</div>`}
      </div>
      <div class="ai-prompts">
        <button class="chip" data-ai-prompt="Resume la página actual en 5 puntos.">Resumir página</button>
        <button class="chip" data-ai-prompt="Explícame esto de forma sencilla.">Explicar</button>
        <button class="chip" data-ai-prompt="Dame 3 ideas relacionadas con lo que estoy viendo.">3 ideas</button>
      </div>
      <div class="ai-form">
        <textarea class="field" id="ai-input" placeholder="Pregunta algo a KAZE AI…" rows="2"></textarea>
        <button class="btn btn-accent btn-icon-only" id="ai-send" style="height:42px;min-height:42px" title="Enviar">${Kaze.icon('send', 16)}</button>
      </div>
      <p class="boost-tip" style="margin-top:9px">${hasKey ? 'Listo para consultar tu modelo configurado.' : 'Aún no hay clave configurada. Puedes añadirla en Configuración → Privacidad y datos.'}</p>`;
    const input = body.querySelector('#ai-input');
    const doSend = async (text) => {
      const prompt = (text || input.value || '').trim();
      if (!prompt) return;
      const tab = Kaze.activeTab();
      ui.ai.messages.push({ role: 'user', content: prompt });
      ui.ai.messages.push({ role: 'assistant', content: 'Pensando con calma…' });
      renderAiPanel(body);
      const idx = ui.ai.messages.length - 1;
      try {
        const res = await Kaze.send('ai_ask', { prompt: prompt, page_title: tab ? Kaze.tabTitle(tab) : '', page_url: tab ? tab.url : '' });
        ui.ai.messages[idx].content = (res && res.message) || 'Sin respuesta del modelo.';
      } catch (e) {
        ui.ai.messages[idx].content = 'No se pudo consultar: ' + e.message;
      }
      renderAiPanel(body);
      const log = document.getElementById('ai-log'); if (log) log.scrollTop = log.scrollHeight;
    };
    body.querySelectorAll('[data-ai-prompt]').forEach((b) => b.addEventListener('click', () => doSend(b.getAttribute('data-ai-prompt'))));
    const send = body.querySelector('#ai-send');
    if (send) send.addEventListener('click', () => doSend());
    if (input) input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); } });
  }
  // ------------------------------------------------------------------ MENU
  function renderMenuPanel(body) {
    const items = [
      ['new_tab', 'plus', 'Nueva pestaña'], ['new_window', 'layers', 'Nueva ventana'],
      ['new_private', 'eye', 'Pestaña privada'], ['reopen', 'reload', 'Reabrir cerrada'],
      ['pin_tab', 'pin', 'Fijar pestaña'], ['mute_tab', 'volumeOff', 'Silenciar pestaña'],
      ['duplicate_tab', 'copy', 'Duplicar pestaña'], ['sleep_tab', 'moon', 'Dormir pestaña'], ['bookmark', 'star', 'Marcar página'],
      ['pinned', 'pin', 'Sitios anclados'], ['history', 'history', 'Historial'], ['bookmarks', 'bookmarks', 'Marcadores'],
      ['downloads', 'downloads', 'Descargas'], ['usage', 'activity', 'Uso de KAZE'],
      ['pinboards', 'pinboards', 'Tableros'], ['flow', 'flow', 'My Flow'],
      ['soundscapes', 'soundscapes', 'Sonidos de fondo'],
      ['micro', 'sparkles', 'Micro-funciones'], ['extensions', 'puzzle', 'Extensiones'],
      ['import', 'import', 'Importar datos'], ['command_palette', 'command', 'Paleta de comandos'],
      ['snapshot', 'camera', 'Captura de pantalla'], ['print', 'printer', 'Imprimir'],
      ['find', 'search', 'Buscar en la página'], ['devtools', 'code', 'DevTools'],
      ['settings', 'settings', 'Configuración'], ['about', 'wind', 'Acerca de KAZE'],
      ['performance', 'cpu', 'Rendimiento'], ['shortcuts', 'keyboard', 'Atajos'],
    ];
    const services = [
      ['https://web.whatsapp.com', 'WhatsApp'], ['https://web.telegram.org', 'Telegram'],
      ['https://discord.com/app', 'Discord'], ['https://mail.google.com', 'Gmail'],
      ['https://calendar.google.com', 'Calendar'], ['https://www.youtube.com', 'YouTube'],
      ['https://chatgpt.com', 'ChatGPT'], ['https://gemini.google.com', 'Gemini'],
    ];
    body.innerHTML = `
      <div class="menu-grid">
        ${items.map(([act, ic, label]) => `<button class="menu-item" data-menu-action="${act}">${Kaze.icon(ic, 16)}<span>${label}</span></button>`).join('')}
      </div>
      <div class="panel-section-label">Servicios en pestaña</div>
      <div class="menu-grid">
        ${services.map(([url, label]) => `<button class="menu-item" data-menu-action="site:${url}">${Kaze.icon('external', 16)}<span>${label}</span></button>`).join('')}
      </div>
      <div class="menu-divider"></div>
      <div class="menu-grid">
        <button class="menu-item" data-menu-action="downloads_folder">${Kaze.icon('folder', 16)}<span>Carpeta de descargas</span></button>
        <button class="menu-item" data-menu-action="default_apps">${Kaze.icon('compass', 16)}<span>Apps predeterminadas</span></button>
        <button class="menu-item" data-menu-action="panic">${Kaze.icon('eye', 16)}<span>Modo discreto</span></button>
        <button class="menu-item" data-menu-action="close">${Kaze.icon('logout', 16)}<span>Cerrar KAZE</span></button>
      </div>
      <div class="menu-note">KAZE ${Kaze.esc(Kaze.state.version)} · motor WebView2 ${Kaze.esc(Kaze.state.engine_version || '—')} · interfaz y núcleo Rust originales.</div>`;
    body.querySelectorAll('[data-menu-action]').forEach((b) => b.addEventListener('click', () => Kaze.runMenuAction(b.getAttribute('data-menu-action'))));
  }

  Kaze.runMenuAction = async function (action) {
    const tab = Kaze.activeTab();
    const panelActions = ['history', 'bookmarks', 'downloads', 'pinboards', 'flow', 'soundscapes', 'micro', 'extensions', 'import', 'usage', 'pinned'];
    if (panelActions.includes(action)) { Kaze.openSidebar(action); return; }
    if (action === 'command_palette') { Kaze.openCommandPalette(); return; }
    if (action.indexOf('site:') === 0) { Kaze.send('tab_new', { url: action.slice(5), activate: true }); return; }
    switch (action) {
      case 'new_tab': Kaze.send('tab_new', { url: 'kaze://start' }); break;
      case 'new_window': Kaze.send('new_window', {}); break;
      case 'new_private': Kaze.send('tab_new', { url: 'kaze://start', private: true }); break;
      case 'reopen': Kaze.send('tab_reopen'); break;
      case 'pin_tab': if (tab) Kaze.send('tab_toggle_pin', { id: tab.id }); break;
      case 'mute_tab': if (tab) Kaze.send('tab_toggle_mute', { id: tab.id }); break;
      case 'duplicate_tab': if (tab) Kaze.send('tab_duplicate', { id: tab.id }); break;
      case 'sleep_tab':
        if (!tab || tab.internal) { Kaze.toast('Abre una página web para poder dormirla.', 'info'); break; }
        if (tab.private) { Kaze.toast('Las pestañas privadas no se duermen: ciérralas para descartar sus datos.', 'info'); break; }
        if (tab.sleeping) { Kaze.wakeTab(tab.id).catch((e) => Kaze.toast(e.message, 'error')); break; }
        Kaze.sleepTab(tab.id).then(() => Kaze.toast('Pestaña dormida: RAM liberada, posición y vídeo recordados.', 'success')).catch((e) => Kaze.toast(e.message, 'error'));
        break;
      case 'bookmark': Kaze.toggleBookmark(); break;
      case 'snapshot': try { const r = await Kaze.send('snapshot'); if (r && r.path) Kaze.toast('Captura guardada: ' + r.path, 'success'); } catch (e) { Kaze.toast(e.message, 'error'); } break;
      case 'print': Kaze.send('nav', { action: 'print' }); break;
      case 'find': if (Kaze.toggleFind) Kaze.toggleFind(true); break;
      case 'devtools': Kaze.send('nav', { action: 'devtools' }); break;
      case 'settings': Kaze.closeSidebar(); Kaze.goInternal('settings'); break;
      case 'about': Kaze.goInternal('about'); Kaze.closeSidebar(); break;
      case 'performance': Kaze.goInternal('performance'); Kaze.closeSidebar(); break;
      case 'shortcuts': Kaze.goInternal('settings'); Kaze.ui.settingsSection = 'shortcuts'; Kaze.closeSidebar(); if (Kaze.renderInternal) Kaze.renderInternal(); break;
      case 'downloads_folder': Kaze.send('open_folder', { kind: 'downloads' }); break;
      case 'default_apps': Kaze.send('set_default_browser'); break;
      case 'panic':
        Kaze.closeSidebar();
        await Kaze.send('navigate', { input: 'kaze://start' });
        await Kaze.send('content_visible', { visible: false });
        Kaze.toast('Modo discreto activado: tu página actual quedó oculta.', 'info');
        break;
      case 'close': Kaze.windowAction('close'); break;
    }
  };

  // ------------------------------------------------------------------ DISPATCH
  Kaze.renderPanel = function () {
    const body = document.getElementById('panel-body');
    if (!body || !Kaze.ui.sidebar) return;
    ensureUi();
    switch (Kaze.ui.sidebar) {
      case 'soundscapes': renderSoundscapesPanel(body); break;
      case 'bookmarks': renderBookmarksPanel(body); break;
      case 'history': renderHistoryPanel(body); break;
      case 'downloads': renderDownloadsPanel(body); break;
      case 'pinboards': renderPinboardsPanel(body); break;
      case 'flow': renderFlowPanel(body); break;
      case 'ai': renderAiPanel(body); break;
      case 'usage': if (Kaze.renderUsagePanel) Kaze.renderUsagePanel(body); break;
      case 'pinned': if (Kaze.renderPinnedPanel) Kaze.renderPinnedPanel(body); break;
      case 'micro': if (Kaze.renderMicroPanel) Kaze.renderMicroPanel(body); break;
      case 'extensions': if (Kaze.renderExtensionsPanel) Kaze.renderExtensionsPanel(body); break;
      case 'import': if (Kaze.renderImportPanel) Kaze.renderImportPanel(body); break;
      case 'settings': renderQuickSettings(body); break;
      case 'menu': renderMenuPanel(body); break;
      default: renderBookmarksPanel(body);
    }
  };

  function renderQuickSettings(body) {
    const s = Kaze.state.settings;
    body.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('palette', 16)}</div><h3 class="panel-card-title">Vistazo rápido</h3></div>
        <div class="toggle-row"><div><div class="toggle-label">Tema oscuro</div><div class="toggle-desc">Cambia entre niebla clara y noche fría.</div></div><button class="switch ${s.theme === 'dark' ? 'on' : ''}" data-quick-setting="theme" data-on-value="dark" data-off-value="light"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Animaciones</div><div class="toggle-desc">Movimiento suave de paneles y viento.</div></div><button class="switch ${s.animations !== false ? 'on' : ''}" data-quick-setting="animations" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Bonsái de fondo</div><div class="toggle-desc">Escena pixel art animada.</div></div><button class="switch ${s.bonsai !== false ? 'on' : ''}" data-quick-setting="bonsai" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Monte Fuji en la barra</div><div class="toggle-desc">Animación pixel art en el espacio libre de pestañas.</div></div><button class="switch ${s.fuji !== false ? 'on' : ''}" data-quick-setting="fuji" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Bloquear anuncios</div><div class="toggle-desc">Filtro nativo en Rust.</div></div><button class="switch ${s.ad_block ? 'on' : ''}" data-quick-setting="ad_block" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Bloquear rastreadores</div><div class="toggle-desc">Dominios de analítica y seguimiento.</div></div><button class="switch ${s.tracker_block ? 'on' : ''}" data-quick-setting="tracker_block" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Solo HTTPS</div><div class="toggle-desc">Actualiza http:// a https:// y bloquea recursos inseguros.</div></div><button class="switch ${s.https_only ? 'on' : ''}" data-quick-setting="https_only" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Estadísticas de uso</div><div class="toggle-desc">Mide tu tiempo en KAZE y por web, solo en tu equipo.</div></div><button class="switch ${s.usage_tracking !== false ? 'on' : ''}" data-quick-setting="usage_tracking" data-on-value="true" data-off-value="false"></button></div>
      </div>
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('sparkles', 16)}</div><h3 class="panel-card-title">Novedades 0.4.0</h3></div>
        <p class="panel-card-desc">Más ligero y más útil: sitios anclados y extensiones en el riel, uso del navegador, instalar desde Chrome Web Store y Monte Fuji en la barra de pestañas.</p>
        <div class="row wrap">
          <button class="btn btn-ghost btn-sm" data-quick-open="pinned">${Kaze.icon('pin', 14)} Sitios anclados</button>
          <button class="btn btn-ghost btn-sm" data-quick-open="usage">${Kaze.icon('activity', 14)} Uso de KAZE</button>
          <button class="btn btn-ghost btn-sm" data-quick-open="extensions">${Kaze.icon('puzzle', 14)} Extensiones</button>
          <button class="btn btn-ghost btn-sm" data-quick-open="soundscapes">${Kaze.icon('soundscapes', 14)} Sonidos</button>
        </div>
      </div>
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('settings', 16)}</div><h3 class="panel-card-title">Configuración completa</h3></div>
        <p class="panel-card-desc">Apariencia, búsqueda, privacidad, rendimiento, barra lateral, respaldo de datos y más.</p>
        <button class="btn btn-accent btn-sm" id="quick-open-settings">${Kaze.icon('settings', 14)} Abrir configuración</button>
      </div>`;
    body.querySelectorAll('[data-quick-setting]').forEach((sw) => sw.addEventListener('click', async () => {
      const key = sw.getAttribute('data-quick-setting');
      const on = sw.classList.contains('on');
      const raw = on ? sw.getAttribute('data-off-value') : sw.getAttribute('data-on-value');
      const value = raw === 'true' ? true : raw === 'false' ? false : raw;
      sw.classList.toggle('on', !on);
      await Kaze.send('setting_set', { key: key, value: value });
    }));
    body.querySelectorAll('[data-quick-open]').forEach((b) => b.addEventListener('click', () => Kaze.openSidebar(b.getAttribute('data-quick-open'))));
    const open = body.querySelector('#quick-open-settings');
    if (open) open.addEventListener('click', () => { Kaze.closeSidebar(); Kaze.goInternal('settings'); });
  }
})();
