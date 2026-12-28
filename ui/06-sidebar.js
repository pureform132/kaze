/* KAZE · paneles laterales: Air, Boosts, Respiro, Sonidos, Notas, Bibliotecas y Menú */
(function () {
  const Kaze = window.Kaze;

  const PATTERNS = {
    box: { name: 'Caja 4·4·4·4', phases: [['Inhala', 4, 'Llena el pecho como el viento entra por la ventana.', 1.12], ['Retén', 4, 'Sostén el aire, sin tensión.', 1.12], ['Exhala', 4, 'Suelta despacio, como una hoja al caer.', 0.82], ['Pausa', 4, 'Quédate en el vacío un instante.', 0.86]], desc: 'Cuatro tiempos iguales para volver al centro.' },
    relax: { name: '4·7·8', phases: [['Inhala', 4, 'Toma aire por la nariz, en cuatro tiempos.', 1.12], ['Retén', 7, 'Sostén el aire con suavidad.', 1.12], ['Exhala', 8, 'Exhala en ocho tiempos, más larga que la entrada.', 0.8]], desc: 'Exhalación larga para soltar la tensión.' },
    coherent: { name: 'Coherente 5·5', phases: [['Inhala', 5, 'Cinco tiempos al entrar.', 1.12], ['Exhala', 5, 'Cinco tiempos al salir, como una marea.', 0.82]], desc: 'Ritmo suave y constante, como una marea.' },
    calm: { name: 'Calma 4·2·6', phases: [['Inhala', 4, 'Entra el aire en cuatro tiempos.', 1.12], ['Retén', 2, 'Una pausa breve y ligera.', 1.12], ['Exhala', 6, 'Seis tiempos para soltar.', 0.82]], desc: 'Una pausa breve antes de soltar el aire.' },
  };

  const SOUNDS = [
    { id: 'rain', name: 'Lluvia', sub: 'Cristales en la ventana', icon: 'soundscapes' },
    { id: 'wind', name: 'Viento', sub: 'Brisa entre pinos', icon: 'wind' },
    { id: 'waves', name: 'Olas', sub: 'Marea lenta', icon: 'waver' },
    { id: 'forest', name: 'Bosque', sub: 'Hojas y pájaros', icon: 'leaf' },
    { id: 'fire', name: 'Chimenea', sub: 'Leña y chispas', icon: 'zap' },
    { id: 'snow', name: 'Nieve', sub: 'Ventisca lejana', icon: 'air' },
    { id: 'brown', name: 'Ruido marrón', sub: 'Grave y envolvente', icon: 'layers' },
    { id: 'pink', name: 'Ruido rosa', sub: 'Suave y uniforme', icon: 'soundscapes' },
    { id: 'cafe', name: 'Café', sub: 'Murmullo de fondo', icon: 'break' },
  ];
  Kaze.SOUNDS = SOUNDS;

  function ensureUi() {
    const ui = Kaze.ui;
    if (!ui.break) ui.break = { mode: 'breath', pattern: 'box', duration: 1, running: false, remain: 0, phaseIdx: 0, phaseLeft: 0, timer: null, groundingStep: 0, scanStep: 0 };
    if (!ui.cleanse) ui.cleanse = { running: false, remaining: 60, timer: null };
    if (!ui.binaural) ui.binaural = { active: false, hz: 6, volume: 12 };
    if (!ui.soundscape) ui.soundscape = { id: null, volume: 55, timerMinutes: 0, endAt: 0 };
    if (!ui.noteDraft) ui.noteDraft = { id: null, title: '', body: '' };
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

  function stopBreakTimer() {
    const b = Kaze.ui.break;
    if (b && b.timer) { clearInterval(b.timer); b.timer = null; }
    if (b) b.running = false;
  }

  // ------------------------------------------------------------------ AIR
  function renderAirPanel(body) {
    const stats = Kaze.state.stats || {};
    const activeSound = ensureUi().soundscape.id;
    body.innerHTML = `
      <div class="air-hero-card">
        <div class="air-hero-kicker">KAZE Air · <span class="k-kanji">風</span></div>
        <div class="air-hero-title">Respira con el viento.</div>
        <p class="air-hero-text">Pausas cortas, sonido suave y boosts para volver a tu centro sin salir del navegador.</p>
        <div class="row wrap">
          <button class="btn btn-accent btn-sm" data-open-panel="break">${Kaze.icon('break', 15)} Empezar a respirar</button>
          <button class="btn btn-ghost btn-sm" data-open-panel="soundscapes">${Kaze.icon('soundscapes', 15)} Sonidos</button>
          <button class="btn btn-ghost btn-sm" data-open-panel="micro">${Kaze.icon('sparkles', 15)} 30 micro-funciones</button>
        </div>
      </div>
      <div class="air-quick-grid">
        <button class="air-quick" data-open-panel="break">${Kaze.icon('break', 19)}<strong>Tomar un respiro</strong><span>Respiración guiada de 1 a 5 min</span></button>
        <button class="air-quick" data-open-panel="boosts">${Kaze.icon('boosts', 19)}<strong>Boosts</strong><span>Binaurales, luz y ruido</span></button>
        <button class="air-quick" data-open-panel="soundscapes">${Kaze.icon('soundscapes', 19)}<strong>Paisajes sonoros</strong><span>Lluvia, viento, bosque…</span></button>
        <button class="air-quick" data-open-panel="notes">${Kaze.icon('notes', 19)}<strong>Notas</strong><span>Una idea antes de que vuele</span></button>
      </div>
      <div class="air-status-strip">
        <span class="pill">${Kaze.icon('break', 12)} Pausas y boosts: ${stats.boosts_used || 0}</span>
        <span class="pill">${Kaze.icon('soundscapes', 12)} ${activeSound ? 'Sonando: ' + SOUNDS.find((s) => s.id === activeSound).name : 'Sonido en calma'}</span>
      </div>
      <div class="panel-section-label">Una idea</div>
      <div class="panel-card">
        <p class="panel-card-desc" style="margin:0;font-family:var(--font-display);font-size:13px;color:var(--ink-0);line-height:1.6">“El bambú se dobla con el viento y vuelve a levantarse. La calma también se practica.”</p>
      </div>`;
    body.querySelectorAll('[data-open-panel]').forEach((b) => b.addEventListener('click', () => Kaze.openSidebar(b.getAttribute('data-open-panel'))));
  }

  // ------------------------------------------------------------------ BOOSTS
  function renderBoostsPanel(body) {
    const ui = ensureUi();
    const noiseOn = !!Kaze.state.noise_mute;
    const lightOn = !!Kaze.state.light_mute;
    const eyeB = Math.max(50, Math.min(130, Number(Kaze.state.settings.eye_brightness ?? 100)));
    const eyeC = Math.max(80, Math.min(130, Number(Kaze.state.settings.eye_contrast ?? 100)));
    const eyeTint = Kaze.state.settings.eye_tint || 'none';
    const eyeActive = eyeB !== 100 || eyeC !== 100 || eyeTint !== 'none';
    const bC = ui.cleanse;
    const binaural = ui.binaural;
    body.innerHTML = `
      <div class="panel-card boost-card ${bC.running ? 'is-on' : ''}" id="cleanse-card">
        <div class="panel-card-head">
          <div class="panel-card-icon">${Kaze.icon('sparkles', 16)}</div>
          <h3 class="panel-card-title">Head Cleanse</h3>
          <span class="boost-state ${bC.running ? 'on' : ''}"><span class="dot"></span>${bC.running ? 'Activo' : 'Listo'}</span>
        </div>
        <p class="panel-card-desc">Una limpieza sonora de 60 segundos: un pad muy suave, tres campanas y un acorde final para soltar la cabeza.</p>
        ${bC.running ? `<div class="cleanse-progress"><div class="progress-line"><i id="cleanse-bar" style="width:${Math.round((60 - bC.remaining) / 60 * 100)}%"></i></div><div class="cleanse-caption"><span>Respira mientras suena…</span><span id="cleanse-time">${bC.remaining} s</span></div></div>` : ''}
        <div class="panel-card-actions">
          ${bC.running
            ? `<button class="btn btn-ghost btn-sm" id="cleanse-stop">${Kaze.icon('stop', 14)} Detener</button>`
            : `<button class="btn btn-accent btn-sm" id="cleanse-start">${Kaze.icon('play', 14)} Iniciar limpieza (60 s)</button>`}
        </div>
      </div>

      <div class="panel-card boost-card ${binaural.active ? 'is-on' : ''}">
        <div class="panel-card-head">
          <div class="panel-card-icon">${Kaze.icon('soundscapes', 16)}</div>
          <h3 class="panel-card-title">Binaural Beats</h3>
          <span class="boost-state ${binaural.active ? 'on' : ''}"><span class="dot"></span>${binaural.active ? 'Sonando' : 'Apagado'}</span>
        </div>
        <p class="panel-card-desc">Dos tonos muy suaves, uno en cada oído. La diferencia entre ellos es la frecuencia que ves abajo.</p>
        <div class="binaural-row">
          <span class="k-mono" style="font-size:10px;color:var(--ink-2);flex:none">Frecuencia</span>
          <input type="range" class="range" id="binaural-hz" min="1" max="40" step="1" value="${binaural.hz}" style="--pct:${((Number(binaural.hz || 6) - 1) / 39 * 100).toFixed(0)}%">
          <span class="binaural-value" id="binaural-hz-val">${binaural.hz} Hz</span>
        </div>
        <div class="binaural-row" style="margin-top:6px">
          <span class="k-mono" style="font-size:10px;color:var(--ink-2);flex:none">Volumen</span>
          <input type="range" class="range" id="binaural-vol" min="1" max="30" step="1" value="${binaural.volume}">
          <span class="binaural-value" id="binaural-vol-val">${binaural.volume}%</span>
        </div>
        <p class="boost-tip">Usa auriculares. Empieza con poco volumen.</p>
        <div class="panel-card-actions">
          <button class="btn ${binaural.active ? 'btn-ghost' : 'btn-accent'} btn-sm" id="binaural-toggle">${Kaze.icon(binaural.active ? 'pause' : 'play', 14)} ${binaural.active ? 'Detener' : 'Activar binaurales'}</button>
        </div>
      </div>

      <div class="panel-card boost-card ${noiseOn ? 'is-on' : ''}">
        <div class="panel-card-head">
          <div class="panel-card-icon">${Kaze.icon('volumeOff', 16)}</div>
          <h3 class="panel-card-title">Noise Mute</h3>
          <span class="boost-state ${noiseOn ? 'on' : ''}"><span class="dot"></span>${noiseOn ? 'Activo' : 'Inactivo'}</span>
        </div>
        <p class="panel-card-desc">Silencia el audio de las páginas abiertas y pausa sus vídeos o música para recuperar el silencio.</p>
        <div class="panel-card-actions"><button class="btn ${noiseOn ? 'btn-accent' : 'btn-ghost'} btn-sm" id="noise-toggle">${Kaze.icon(noiseOn ? 'volume' : 'volumeOff', 14)} ${noiseOn ? 'Restaurar sonido' : 'Silenciar pestañas'}</button></div>
      </div>

      <div class="panel-card boost-card ${lightOn ? 'is-on' : ''}">
        <div class="panel-card-head">
          <div class="panel-card-icon">${Kaze.icon('eye', 16)}</div>
          <h3 class="panel-card-title">Light Mute</h3>
          <span class="boost-state ${lightOn ? 'on' : ''}"><span class="dot"></span>${lightOn ? 'Activo' : 'Inactivo'}</span>
        </div>
        <p class="panel-card-desc">Baja el brillo y la saturación de la página activa. Un filtro suave para leer sin que la pantalla grite.</p>
        <div class="panel-card-actions"><button class="btn ${lightOn ? 'btn-accent' : 'btn-ghost'} btn-sm" id="light-toggle">${Kaze.icon('eye', 14)} ${lightOn ? 'Quitar filtro' : 'Atenuar página'}</button></div>
      </div>

      <div class="panel-card boost-card" id="eye-card">
        <div class="panel-card-head">
          <div class="panel-card-icon">${Kaze.icon('sun', 16)}</div>
          <h3 class="panel-card-title">Eye Support</h3>
          <span class="boost-state ${eyeActive ? 'on' : ''}"><span class="dot"></span>${eyeActive ? 'Ajustado' : 'Normal'}</span>
        </div>
        <p class="panel-card-desc">Brillo, contraste y temperatura de la página. Se guarda y se aplica a cada web que abras.</p>
        <div class="binaural-row">
          <span class="k-mono" style="font-size:10px;color:var(--ink-2);flex:none;width:58px">Brillo</span>
          <input type="range" class="range" id="eye-brightness" min="50" max="130" step="1" value="${eyeB}" style="--pct:${((eyeB - 50) / 80 * 100).toFixed(0)}%">
          <span class="binaural-value" id="eye-brightness-val">${eyeB}%</span>
        </div>
        <div class="binaural-row" style="margin-top:6px">
          <span class="k-mono" style="font-size:10px;color:var(--ink-2);flex:none;width:58px">Contraste</span>
          <input type="range" class="range" id="eye-contrast" min="80" max="130" step="1" value="${eyeC}" style="--pct:${((eyeC - 80) / 50 * 100).toFixed(0)}%">
          <span class="binaural-value" id="eye-contrast-val">${eyeC}%</span>
        </div>
        <div class="chip-row" style="margin-top:9px">
          ${[['none', 'Normal'], ['warm', 'Cálido'], ['gray', 'Blanco y negro'], ['night', 'Nocturno']].map(([id, label]) => `<button class="chip ${eyeTint === id ? 'active' : ''}" data-eye-tint="${id}">${label}</button>`).join('')}
        </div>
        <div class="panel-card-actions">
          <button class="btn btn-ghost btn-sm" id="eye-reset">${Kaze.icon('reload', 13)} Restablecer vista</button>
        </div>
      </div>`;

    const start = body.querySelector('#cleanse-start');
    if (start) start.addEventListener('click', () => {
      if (!audioAvailable()) return;
      bC.running = true; bC.remaining = 60;
      window.KazeAudio.startCleanse({
        onTick: (remaining) => {
          bC.remaining = remaining;
          const bar = document.getElementById('cleanse-bar');
          const time = document.getElementById('cleanse-time');
          if (bar) bar.style.width = Math.round((60 - remaining) / 60 * 100) + '%';
          if (time) time.textContent = remaining + ' s';
        },
        onDone: () => {
          bC.running = false; bC.remaining = 60;
          Kaze.send('air_used');
          Kaze.toast('Limpieza sonora completada. Vuelve cuando quieras.', 'success');
          if (Kaze.ui.sidebar === 'boosts') renderBoostsPanel(body);
        },
      });
      Kaze.send('air_used');
      renderBoostsPanel(body);
    });
    const stop = body.querySelector('#cleanse-stop');
    if (stop) stop.addEventListener('click', () => {
      if (window.KazeAudio) window.KazeAudio.stopCleanse();
      bC.running = false; bC.remaining = 60;
      renderBoostsPanel(body);
    });

    const hz = body.querySelector('#binaural-hz');
    const hzVal = body.querySelector('#binaural-hz-val');
    if (hz) hz.addEventListener('input', () => {
      binaural.hz = Number(hz.value); hzVal.textContent = binaural.hz + ' Hz';
      hz.style.setProperty('--pct', ((binaural.hz - 1) / 39 * 100) + '%');
      if (binaural.active && window.KazeAudio) window.KazeAudio.startBinaural({ hz: binaural.hz, base: 200, volume: binaural.volume / 100, enabled: true });
    });
    if (hz) hz.style.setProperty('--pct', ((binaural.hz - 1) / 39 * 100) + '%');
    const vol = body.querySelector('#binaural-vol');
    const volVal = body.querySelector('#binaural-vol-val');
    if (vol) vol.addEventListener('input', () => {
      binaural.volume = Number(vol.value); volVal.textContent = binaural.volume + '%';
      vol.style.setProperty('--pct', ((binaural.volume - 1) / 29 * 100) + '%');
    });
    if (vol) vol.style.setProperty('--pct', ((binaural.volume - 1) / 29 * 100) + '%');
    const bToggle = body.querySelector('#binaural-toggle');
    if (bToggle) bToggle.addEventListener('click', () => {
      if (!audioAvailable()) return;
      if (binaural.active) {
        window.KazeAudio.stopBinaural(); binaural.active = false;
      } else {
        const ok = window.KazeAudio.startBinaural({ hz: binaural.hz, base: 200, volume: binaural.volume / 100, enabled: true });
        binaural.active = ok !== false;
        if (binaural.active) Kaze.send('air_used');
      }
      renderBoostsPanel(body);
    });

    const noiseToggle = body.querySelector('#noise-toggle');
    if (noiseToggle) noiseToggle.addEventListener('click', async () => {
      const next = !Kaze.state.noise_mute;
      await Kaze.send('noise_mute', { enabled: next });
      Kaze.state.noise_mute = next;
      Kaze.toast(next ? 'Pestañas silenciadas' : 'Sonido restaurado', 'info');
      renderBoostsPanel(body);
    });
    const lightToggle = body.querySelector('#light-toggle');
    if (lightToggle) lightToggle.addEventListener('click', async () => {
      const next = !Kaze.state.light_mute;
      await Kaze.send('light_mute', { enabled: next });
      Kaze.state.light_mute = next;
      Kaze.toast(next ? 'Luz atenuada en la página' : 'Brillo original restaurado', 'info');
      renderBoostsPanel(body);
    });
    const bindEyeRange = (id, valId, key, min, max) => {
      const el = body.querySelector(id);
      const lab = body.querySelector(valId);
      if (!el) return;
      el.addEventListener('input', () => {
        if (lab) lab.textContent = el.value + '%';
        el.style.setProperty('--pct', ((Number(el.value) - min) / (max - min) * 100) + '%');
      });
      el.addEventListener('change', () => {
        Kaze.send('setting_set', { key: key, value: Number(el.value) }).catch((e) => Kaze.toast(e.message, 'error'));
      });
    };
    bindEyeRange('#eye-brightness', '#eye-brightness-val', 'eye_brightness', 50, 130);
    bindEyeRange('#eye-contrast', '#eye-contrast-val', 'eye_contrast', 80, 130);
    body.querySelectorAll('[data-eye-tint]').forEach((b) => b.addEventListener('click', () => {
      Kaze.send('setting_set', { key: 'eye_tint', value: b.getAttribute('data-eye-tint') }).catch((e) => Kaze.toast(e.message, 'error'));
    }));
    const eyeReset = body.querySelector('#eye-reset');
    if (eyeReset) eyeReset.addEventListener('click', async () => {
      try {
        await Kaze.send('setting_set', { key: 'eye_brightness', value: 100 });
        await Kaze.send('setting_set', { key: 'eye_contrast', value: 100 });
        await Kaze.send('setting_set', { key: 'eye_tint', value: 'none' });
        Kaze.toast('Vista restablecida', 'success');
      } catch (e) { Kaze.toast(e.message, 'error'); }
    });
  }

  // ------------------------------------------------------------------ BREAK
  function breakPattern() { return PATTERNS[ensureUi().break.pattern] || PATTERNS.box; }

  function updateBreakStage() {
    const ui = ensureUi(); const b = ui.break; const p = breakPattern();
    const phase = p.phases[b.phaseIdx % p.phases.length];
    const orb = document.getElementById('breath-orb');
    const phaseEl = document.getElementById('breath-phase');
    const countEl = document.getElementById('breath-count');
    const caption = document.getElementById('breath-caption');
    const timer = document.getElementById('breath-timer');
    if (orb) orb.style.setProperty('--orb-scale', String(phase[3]));
    if (phaseEl) phaseEl.textContent = phase[0];
    if (countEl) countEl.textContent = b.running ? String(b.phaseLeft) : '—';
    if (caption) caption.textContent = phase[2];
    if (timer) {
      const mm = String(Math.floor(b.remain / 60)).padStart(2, '0');
      const ss = String(b.remain % 60).padStart(2, '0');
      timer.textContent = mm + ':' + ss;
    }
    const btn = document.getElementById('break-toggle');
    if (btn) btn.innerHTML = b.running ? `${Kaze.icon('stop', 14)} Detener` : `${Kaze.icon('play', 14)} Comenzar`;
  }

  function startBreak() {
    const ui = ensureUi(); const b = ui.break;
    stopBreakTimer();
    b.running = true; b.remain = b.duration * 60; b.phaseIdx = 0; b.phaseLeft = breakPattern().phases[0][1];
    updateBreakStage();
    if (window.KazeAudio) window.KazeAudio.chime('inhale');
    b.timer = setInterval(() => {
      if (!b.running) return;
      b.remain -= 1; b.phaseLeft -= 1;
      if (b.phaseLeft <= 0) {
        const phases = breakPattern().phases;
        b.phaseIdx = (b.phaseIdx + 1) % phases.length;
        b.phaseLeft = phases[b.phaseIdx][1];
        if (window.KazeAudio) window.KazeAudio.chime(b.phaseIdx === 0 ? 'inhale' : phases[b.phaseIdx][0] === 'Exhala' ? 'exhale' : 'hold');
      }
      if (b.remain <= 0) {
        stopBreakTimer();
        if (window.KazeAudio) window.KazeAudio.chime('done');
        Kaze.send('air_used');
        Kaze.toast('Pausa completada. Vuelve cuando quieras.', 'success');
        b.remain = 0;
      }
      updateBreakStage();
      if (Kaze.ui.sidebar === 'break') {
        const bar = document.getElementById('break-progress');
        if (bar) bar.style.width = Math.round((1 - b.remain / (b.duration * 60)) * 100) + '%';
      }
    }, 1000);
  }

  function stopBreak() {
    stopBreakTimer();
    updateBreakStage();
  }

  function renderBreakPanel(body) {
    const ui = ensureUi(); const b = ui.break; const p = breakPattern();
    // Mode chips
    let stageHtml = '';
    if (b.mode === 'breath') {
      stageHtml = `
        <div class="breath-stage">
          <span class="breath-ring r3"></span><span class="breath-ring r2"></span><span class="breath-ring r1"></span>
          <div class="breath-orb" id="breath-orb"><div class="breath-orb-inner"><div class="breath-phase" id="breath-phase">${Kaze.esc(p.phases[b.phaseIdx % p.phases.length][0])}</div><div class="breath-count" id="breath-count">${b.running ? b.phaseLeft : '—'}</div></div></div>
        </div>
        <p class="breath-caption" id="breath-caption">${Kaze.esc(p.phases[b.phaseIdx % p.phases.length][2])}</p>
        <div class="panel-section-label">Patrón</div>
        <div class="chip-row" id="break-patterns">
          ${Object.keys(PATTERNS).map((k) => `<button class="chip ${b.pattern === k ? 'active' : ''}" data-pattern="${k}">${PATTERNS[k].name}</button>`).join('')}
        </div>
        <div class="panel-section-label">Duración</div>
        <div class="chip-row" id="break-durations">
          ${[1, 3, 5].map((m) => `<button class="chip ${b.duration === m ? 'active' : ''}" data-duration="${m}">${m} min</button>`).join('')}
        </div>
        <div class="breath-controls" style="margin-top:16px">
          <button class="btn ${b.running ? 'btn-ghost' : 'btn-accent'} btn-sm" id="break-toggle">${b.running ? Kaze.icon('stop', 14) + ' Detener' : Kaze.icon('play', 14) + ' Comenzar'}</button>
          <span class="breath-timer" id="breath-timer">${String(Math.floor(b.remain / 60)).padStart(2, '0')}:${String(b.remain % 60).padStart(2, '0')}</span>
        </div>
        <div class="progress-line" style="margin-top:12px"><i id="break-progress" style="width:${b.remain && b.duration ? Math.round((1 - b.remain / (b.duration * 60)) * 100) : 0}%"></i></div>
        <p class="panel-card-desc" style="margin-top:10px">${Kaze.esc(p.desc)}</p>`;
    } else if (b.mode === 'scan') {
      const steps = [
        ['Cabeza y hombros', 'Cierra los ojos. Lleva la atención a la mandíbula, la frente y los hombros. Suelta lo que esté apretado.'],
        ['Pecho y abdomen', 'Siente el aire entrar y salir. No cambies nada; solo observa el movimiento.'],
        ['Manos y espalda', 'Nota el peso de los brazos y el apoyo de la espalda. Si hay prisa, déjala pasar.'],
        ['Piernas y pies', 'Siente los pies en el suelo. Estás aquí, y eso basta por ahora.'],
      ];
      const s = steps[b.scanStep % steps.length];
      stageHtml = `
        <div class="air-grounding-step">
          <div class="air-grounding-num">${String((b.scanStep % steps.length) + 1).padStart(2, '0')}<span style="font-size:14px;color:var(--ink-3)"> / 04</span></div>
          <div class="air-grounding-title">${Kaze.esc(s[0])}</div>
          <p class="air-grounding-text">${Kaze.esc(s[1])}</p>
        </div>
        <div class="panel-card-actions" style="margin-top:14px">
          <button class="btn btn-accent btn-sm" id="scan-next">${Kaze.icon('chevronRight', 14)} Siguiente zona</button>
          <button class="btn btn-ghost btn-sm" id="scan-reset">Reiniciar</button>
        </div>
        <p class="panel-card-desc" style="margin-top:12px">Escaneo corporal en cuatro zonas. Tómate el tiempo que necesites en cada una.</p>`;
    } else {
      const steps = [
        ['5', 'Cosas que puedes ver', 'Mira a tu alrededor y nombra cinco cosas. Un color, una sombra, un objeto pequeño.'],
        ['4', 'Cosas que puedes sentir', 'El aire en la piel, la ropa, el suelo bajo los pies, la silla. Cuatro sensaciones.'],
        ['3', 'Cosas que puedes oír', 'Escucha tres sonidos, aunque sean muy suaves o lejanos.'],
        ['2', 'Cosas que puedes oler', 'Dos olores o dos recuerdos de olores que te gusten.'],
        ['1', 'Algo que puedes saborear', 'Un sorbo de agua, o simplemente el sabor de este momento.'],
      ];
      const s = steps[b.groundingStep % steps.length];
      stageHtml = `
        <div class="air-grounding-step">
          <div class="air-grounding-num">${s[0]}</div>
          <div class="air-grounding-title">${Kaze.esc(s[1])}</div>
          <p class="air-grounding-text">${Kaze.esc(s[2])}</p>
        </div>
        <div class="panel-card-actions" style="margin-top:14px">
          <button class="btn btn-accent btn-sm" id="ground-next">${b.groundingStep >= 4 ? 'Volver a empezar' : Kaze.icon('chevronRight', 14) + ' Siguiente'}</button>
          <button class="btn btn-ghost btn-sm" id="ground-reset">Reiniciar</button>
        </div>
        <p class="panel-card-desc" style="margin-top:12px">Grounding 5·4·3·2·1: vuelve al presente a través de los sentidos.</p>`;
    }

    body.innerHTML = `
      <div class="panel-card" style="padding:10px 12px">
        <div class="chip-row" id="break-modes">
          <button class="chip ${b.mode === 'breath' ? 'active' : ''}" data-mode="breath">${Kaze.icon('wind', 13)} Respirar</button>
          <button class="chip ${b.mode === 'scan' ? 'active' : ''}" data-mode="scan">${Kaze.icon('leaf', 13)} Escaneo corporal</button>
          <button class="chip ${b.mode === 'ground' ? 'active' : ''}" data-mode="ground">${Kaze.icon('eye', 13)} Grounding 5·4·3·2·1</button>
        </div>
      </div>
      ${stageHtml}`;

    body.querySelectorAll('#break-modes [data-mode]').forEach((el) => el.addEventListener('click', () => {
      stopBreak();
      b.mode = el.getAttribute('data-mode');
      renderBreakPanel(body);
    }));
    body.querySelectorAll('#break-patterns [data-pattern]').forEach((el) => el.addEventListener('click', () => {
      stopBreak(); b.pattern = el.getAttribute('data-pattern'); b.phaseIdx = 0; b.phaseLeft = breakPattern().phases[0][1]; b.remain = b.duration * 60;
      renderBreakPanel(body);
    }));
    body.querySelectorAll('#break-durations [data-duration]').forEach((el) => el.addEventListener('click', () => {
      stopBreak(); b.duration = Number(el.getAttribute('data-duration')); b.remain = b.duration * 60;
      renderBreakPanel(body);
    }));
    const toggle = body.querySelector('#break-toggle');
    if (toggle) toggle.addEventListener('click', () => {
      if (b.running) { stopBreak(); } else { startBreak(); }
    });
    const scanNext = body.querySelector('#scan-next');
    if (scanNext) scanNext.addEventListener('click', () => { b.scanStep = (b.scanStep + 1) % 4; renderBreakPanel(body); });
    const scanReset = body.querySelector('#scan-reset');
    if (scanReset) scanReset.addEventListener('click', () => { b.scanStep = 0; renderBreakPanel(body); });
    const groundNext = body.querySelector('#ground-next');
    if (groundNext) groundNext.addEventListener('click', () => { b.groundingStep = (b.groundingStep + 1) % 5; renderBreakPanel(body); });
    const groundReset = body.querySelector('#ground-reset');
    if (groundReset) groundReset.addEventListener('click', () => { b.groundingStep = 0; renderBreakPanel(body); });
    if (b.mode === 'breath') updateBreakStage();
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

  // ------------------------------------------------------------------ NOTES
  function renderNotesPanel(body) {
    const ui = ensureUi(); const d = ui.noteDraft;
    const editing = d.id != null;
    body.innerHTML = `
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon(editing ? 'edit' : 'notes', 16)}</div><h3 class="panel-card-title">${editing ? 'Editar nota' : 'Nueva nota'}</h3></div>
        <div class="inline-form">
          <input class="field" id="note-title" placeholder="Título" value="${Kaze.esc(d.title)}" maxlength="120">
          <textarea class="field" id="note-body" placeholder="Escribe algo que quieras recordar…" rows="4">${Kaze.esc(d.body)}</textarea>
        </div>
        <div class="form-actions">
          ${editing ? '<button class="btn btn-ghost btn-sm" id="note-cancel">Cancelar</button>' : ''}
          <button class="btn btn-accent btn-sm" id="note-save">${Kaze.icon('check', 14)} ${editing ? 'Guardar cambios' : 'Guardar nota'}</button>
        </div>
      </div>
      <div class="panel-section-label">${Kaze.state.notes.length ? Kaze.state.notes.length + ' nota(s)' : 'Tus notas'}</div>
      ${Kaze.state.notes.length ? `<div class="list">${Kaze.state.notes.map((n) => `
        <div class="list-item" data-note-open="${n.id}">
          <div class="list-icon tone-moss">${Kaze.icon('notes', 15)}</div>
          <div class="list-main"><div class="list-title">${Kaze.esc(n.title || 'Nota')}</div><div class="list-sub">${Kaze.esc((n.body || '').replace(/\s+/g, ' ').slice(0, 56) || 'Sin contenido')} · ${Kaze.formatRelative(n.updated_at)}</div></div>
          <button class="list-action danger" data-note-del="${n.id}" title="Eliminar nota">${Kaze.icon('trash', 14)}</button>
        </div>`).join('')}</div>` : `<div class="empty-state">${Kaze.icon('notes', 26)}<div class="empty-state-title">Aún no hay notas</div><div class="empty-state-text">Anota una idea, una dirección o algo que no quieras dejar volar.</div></div>`}`;

    const title = body.querySelector('#note-title');
    const noteBody = body.querySelector('#note-body');
    if (title) title.addEventListener('input', () => { d.title = title.value; });
    if (noteBody) noteBody.addEventListener('input', () => { d.body = noteBody.value; });
    const save = body.querySelector('#note-save');
    if (save) save.addEventListener('click', async () => {
      if (!d.title.trim() && !d.body.trim()) { Kaze.toast('Escribe un título o algo de texto.', 'error'); return; }
      if (d.id != null) await Kaze.send('note_update', { id: d.id, title: d.title.trim() || 'Nota', body: d.body });
      else await Kaze.send('note_add', { title: d.title.trim() || 'Nota', body: d.body });
      Kaze.ui.noteDraft = { id: null, title: '', body: '' };
      Kaze.toast('Nota guardada', 'success');
      renderNotesPanel(body);
    });
    const cancel = body.querySelector('#note-cancel');
    if (cancel) cancel.addEventListener('click', () => { Kaze.ui.noteDraft = { id: null, title: '', body: '' }; renderNotesPanel(body); });
    body.querySelectorAll('[data-note-open]').forEach((el) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-note-del]')) return;
      const n = Kaze.state.notes.find((x) => x.id === Number(el.getAttribute('data-note-open')));
      if (n) { Kaze.ui.noteDraft = { id: n.id, title: n.title, body: n.body }; renderNotesPanel(body); }
    }));
    body.querySelectorAll('[data-note-del]').forEach((el) => el.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = Number(el.getAttribute('data-note-del'));
      await Kaze.send('note_delete', { id: id });
      if (Kaze.ui.noteDraft.id === id) Kaze.ui.noteDraft = { id: null, title: '', body: '' };
      Kaze.toast('Nota eliminada', 'info');
    }));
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
      ['new_private', 'eye', 'Ventana privada'], ['reopen', 'reload', 'Reabrir cerrada'],
      ['pin_tab', 'pin', 'Fijar pestaña'], ['mute_tab', 'volumeOff', 'Silenciar pestaña'],
      ['duplicate_tab', 'copy', 'Duplicar pestaña'], ['sleep_tab', 'moon', 'Dormir pestaña'], ['bookmark', 'star', 'Marcar página'],
      ['history', 'history', 'Historial'], ['bookmarks', 'bookmarks', 'Marcadores'],
      ['downloads', 'downloads', 'Descargas'], ['notes', 'notes', 'Notas'],
      ['pinboards', 'pinboards', 'Tableros'], ['flow', 'flow', 'My Flow'],
      ['air', 'air', 'Air'], ['boosts', 'boosts', 'Boosts'],
      ['break', 'break', 'Tomar un respiro'], ['soundscapes', 'soundscapes', 'Sonidos'],
      ['micro', 'sparkles', 'Micro-funciones (30)'], ['extensions', 'puzzle', 'Extensiones'],
      ['import', 'import', 'Importar datos'], ['focus_mode', 'target', 'Modo enfoque'],
      ['command_palette', 'command', 'Paleta de comandos'],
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
    const panelActions = ['history', 'bookmarks', 'downloads', 'notes', 'pinboards', 'flow', 'air', 'boosts', 'break', 'soundscapes', 'micro', 'extensions', 'import'];
    if (panelActions.includes(action)) { Kaze.openSidebar(action); return; }
    if (action === 'command_palette') { Kaze.openCommandPalette(); return; }
    if (action === 'focus_mode') { if (Kaze.toggleFocusMode) Kaze.toggleFocusMode(); return; }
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
      case 'air': renderAirPanel(body); break;
      case 'boosts': renderBoostsPanel(body); break;
      case 'break': renderBreakPanel(body); break;
      case 'soundscapes': renderSoundscapesPanel(body); break;
      case 'notes': renderNotesPanel(body); break;
      case 'bookmarks': renderBookmarksPanel(body); break;
      case 'history': renderHistoryPanel(body); break;
      case 'downloads': renderDownloadsPanel(body); break;
      case 'pinboards': renderPinboardsPanel(body); break;
      case 'flow': renderFlowPanel(body); break;
      case 'ai': renderAiPanel(body); break;
      case 'micro': if (Kaze.renderMicroPanel) Kaze.renderMicroPanel(body); break;
      case 'extensions': if (Kaze.renderExtensionsPanel) Kaze.renderExtensionsPanel(body); break;
      case 'import': if (Kaze.renderImportPanel) Kaze.renderImportPanel(body); break;
      case 'settings': renderQuickSettings(body); break;
      case 'menu': renderMenuPanel(body); break;
      default: renderAirPanel(body);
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
        <div class="toggle-row"><div><div class="toggle-label">Bloquear anuncios</div><div class="toggle-desc">Filtro nativo en Rust.</div></div><button class="switch ${s.ad_block ? 'on' : ''}" data-quick-setting="ad_block" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Bloquear rastreadores</div><div class="toggle-desc">Dominios de analítica y seguimiento.</div></div><button class="switch ${s.tracker_block ? 'on' : ''}" data-quick-setting="tracker_block" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Modo enfoque</div><div class="toggle-desc">Oculta el riel, silencia el audio y deja solo lo esencial.</div></div><button class="switch ${s.focus_mode ? 'on' : ''}" data-quick-setting="focus_mode" data-on-value="true" data-off-value="false"></button></div>
        <div class="toggle-row"><div><div class="toggle-label">Solo HTTPS</div><div class="toggle-desc">Actualiza http:// a https:// y bloquea recursos inseguros.</div></div><button class="switch ${s.https_only ? 'on' : ''}" data-quick-setting="https_only" data-on-value="true" data-off-value="false"></button></div>
      </div>
      <div class="panel-card">
        <div class="panel-card-head"><div class="panel-card-icon">${Kaze.icon('sparkles', 16)}</div><h3 class="panel-card-title">Novedades 0.3.0</h3></div>
        <p class="panel-card-desc">30 micro-funciones, extensiones ligeras, mudanza desde otros navegadores, privacidad reforzada y paleta de comandos.</p>
        <div class="row wrap">
          <button class="btn btn-ghost btn-sm" data-quick-open="micro">${Kaze.icon('sparkles', 14)} Micro-funciones</button>
          <button class="btn btn-ghost btn-sm" data-quick-open="extensions">${Kaze.icon('puzzle', 14)} Extensiones</button>
          <button class="btn btn-ghost btn-sm" data-quick-open="import">${Kaze.icon('import', 14)} Importar datos</button>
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

  Kaze.hasActiveBreakTimer = function () { return !!(Kaze.ui.break && Kaze.ui.break.running); };
})();
