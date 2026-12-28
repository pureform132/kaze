/* ============================================================================
 * KAZE · ui/04-audio.js
 * Motor de audio 100 % sintetizado con Web Audio API (sin archivos externos).
 * Da soporte a las funciones «Air»:
 *   - Paisajes sonoros (ruido blanco/rosa/marrón filtrado + eventos suaves).
 *   - Tonos binaurales (dos osciladores, uno por oído).
 *   - Campanas de respiración (`chime`) y «Head Cleanse» (60 s).
 *
 * API pública: window.KazeAudio
 * ----------------------------------------------------------------------------
 * Notas de diseño:
 *  - El AudioContext se crea de forma perezosa en la primera llamada y se
 *    reanuda con resume() si el navegador lo dejó suspendido.
 *  - Si AudioContext no existe, ninguna función lanza excepciones: las que
 *    devuelven estado devuelven valores neutros y las de arranque devuelven
 *    false / null.
 *  - Los buffers de ruido se generan una sola vez (4 s) y se reproducen en
 *    bucle; el cierre del bucle está cruzado para evitar discontinuidades.
 *  - Todos los nodos, fuentes, timeouts e intervalos se registran en una
 *    «voz» (`voice`) y se liberan al detener, evitando fugas de audio.
 * ========================================================================== */
(function () {
  'use strict';

  // ==========================================================================
  // 1. Constantes
  // ==========================================================================
  const SOUNDSCAPE_IDS = ['rain', 'wind', 'waves', 'forest', 'fire', 'brown', 'pink', 'snow', 'cafe'];
  const DEFAULT_VOLUME = 0.7;         // volumen inicial de un paisaje (0..1)
  const MAX_TIMER_MINUTES = 10080;   // 7 días: evita desbordar setTimeout
  const NOISE_SECONDS = 4;           // duración de los buffers de ruido (2–5 s)
  const NOISE_FADE_SECONDS = 0.08;   // fundido para cerrar el bucle sin saltos
  const CLEANSE_DURATION = 60;       // duración de «Head Cleanse» en segundos
  const CLEANSE_CHIME_AT = [0, 20, 40];           // campanas de Head Cleanse
  const CLEANSE_CHIME_KINDS = ['inhale', 'hold', 'exhale'];
  const CLEANSE_CHORD_AT = 58;       // acorde final de Head Cleanse

  // Campanas: parciales inarmónicos suaves (ratio, amplitud relativa, escala de caída)
  const CHIME_PARTIALS = [
    { ratio: 1.00, amp: 1.00, decay: 1.00 },
    { ratio: 2.00, amp: 0.28, decay: 0.70 },
    { ratio: 2.76, amp: 0.12, decay: 0.50 },
    { ratio: 4.07, amp: 0.05, decay: 0.35 }
  ];

  // Definición de cada campana: notas (Hz), ganancia base, caída (s) y separación entre notas
  const CHIME_DEFS = {
    inhale: { notes: [659.25], gain: 0.100, decay: 1.40, stagger: 0.00 },                     // E5, luminosa
    hold:   { notes: [523.25], gain: 0.095, decay: 1.25, stagger: 0.00 },                     // C5, estable
    exhale: { notes: [392.00], gain: 0.105, decay: 1.80, stagger: 0.00 },                     // G4, grave y larga
    done:   { notes: [523.25, 659.25, 783.99], gain: 0.075, decay: 2.20, stagger: 0.09 }     // C5-E5-G5
  };

  // ==========================================================================
  // 2. Estado interno
  // ==========================================================================
  let audioCtx = null;
  let noiseCache = null;
  const activeChimes = new Set();

  const soundscape = {
    id: null,
    playing: false,
    volume: DEFAULT_VOLUME,
    timerMinutes: 0,
    endTime: 0,        // marca de tiempo (ms) de fin; 0 = infinito
    onTimerEnd: null,
    timerId: null,
    voice: null,
    volumeGain: null,
    generation: 0     // token para invalidar temporizadores antiguos
  };

  const binauralState = { active: false, hz: 6, base: 200, volume: 0.12 };
  let binauralNodes = null;

  const cleanseState = {
    active: false,
    startedAt: 0,
    intervalId: null,
    voice: null,
    onTick: null,
    onDone: null,
    lastTick: -1
  };

  // ==========================================================================
  // 3. Utilidades
  // ==========================================================================
  function clampNum(value, min, max, fallback) {
    const n = Number(value);
    if (!isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function makeFilter(c, type, freq, q) {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    return f;
  }

  function makeGain(c, value) {
    const g = c.createGain();
    g.gain.value = value;
    return g;
  }

  // Crea un panner estéreo si el navegador lo soporta; si no, devuelve null.
  function makePanner(c, pan, when) {
    if (typeof c.createStereoPanner !== 'function') return null;
    const p = c.createStereoPanner();
    if (when != null) p.pan.setValueAtTime(pan, when);
    else p.pan.value = pan;
    return p;
  }

  // ==========================================================================
  // 4. AudioContext y buffers de ruido (generados una sola vez)
  // ==========================================================================
  function getAudioCtor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function resumeContext(c) {
    if (!c) return;
    try {
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        const p = c.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) { /* sin audio disponible: se ignora */ }
  }

  function ensureContext() {
    try {
      if (audioCtx && audioCtx.state === 'closed') {
        audioCtx = null;
        noiseCache = null;
        activeChimes.clear();
      }
      if (!audioCtx) {
        const Ctor = getAudioCtor();
        if (!Ctor) return null;
        audioCtx = new Ctor();
      }
      resumeContext(audioCtx);
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  // Rellena un AudioBuffer en bucle continuo: cruza el inicio del buffer con su
  // cola (fundido de NOISE_FADE_SECONDS) y normaliza el pico resultante.
  // El cruce es lineal (pesos t y 1-t) para que la mezcla nunca supere el pico
  // de las muestras originales y la normalización no atenúe el resto del buffer.
  function buildLoopBuffer(c, raw, loopLen, fadeLen, peak) {
    const data = new Float32Array(loopLen);
    let max = 0;
    for (let i = 0; i < loopLen; i++) {
      let v = raw[i];
      if (i < fadeLen) {
        const t = i / fadeLen;
        v = raw[i] * t + raw[loopLen + i] * (1 - t);
      }
      data[i] = v;
      const a = Math.abs(v);
      if (a > max) max = a;
    }
    if (max > 0) {
      const k = peak / max;
      for (let i = 0; i < loopLen; i++) data[i] *= k;
    }
    const buf = c.createBuffer(1, loopLen, c.sampleRate || 44100);
    if (typeof buf.copyToChannel === 'function') {
      buf.copyToChannel(data, 0);
    } else {
      buf.getChannelData(0).set(data);
    }
    return buf;
  }

  // Genera (una única vez) los buffers de ruido blanco, rosa y marrón.
  function makeNoiseBuffers(c) {
    const sr = c.sampleRate || 44100;
    const loopLen = Math.max(1, Math.floor(sr * NOISE_SECONDS));
    const fadeLen = Math.max(1, Math.floor(sr * NOISE_FADE_SECONDS));
    const total = loopLen + fadeLen;

    // --- Ruido blanco: distribución uniforme [-1, 1] ---
    const whiteRaw = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      whiteRaw[i] = Math.random() * 2 - 1;
    }

    // --- Ruido rosa: algoritmo refinado de Paul Kellet ---
    const pinkRaw = new Float32Array(total);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < total; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pinkRaw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }

    // --- Ruido marrón: integrador con fuga (energía concentrada en graves) ---
    const brownRaw = new Float32Array(total);
    let last = 0;
    for (let i = 0; i < total; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      brownRaw[i] = last;
    }

    return {
      ctx: c,
      seconds: NOISE_SECONDS,
      white: buildLoopBuffer(c, whiteRaw, loopLen, fadeLen, 0.95),
      pink: buildLoopBuffer(c, pinkRaw, loopLen, fadeLen, 0.90),
      brown: buildLoopBuffer(c, brownRaw, loopLen, fadeLen, 0.90)
    };
  }

  function getNoise(c) {
    if (noiseCache && noiseCache.ctx === c) return noiseCache;
    noiseCache = makeNoiseBuffers(c);
    return noiseCache;
  }

  // Fuente de ruido en bucle con desplazamiento aleatorio para que dos capas
  // que comparten buffer no suenen correlacionadas.
  function startLoop(c, voice, buffer) {
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const dur = buffer.duration || 1;
    const offset = Math.random() * Math.max(0.01, dur - 0.05);
    try {
      src.start(0, offset);
    } catch (e) {
      try { src.start(); } catch (e2) {}
    }
    voice.addSource(src);
    return src;
  }

  // LFO senoidal conectado a un AudioParam (frecuencia de filtro, ganancia…).
  // `baseValue` fija el valor intrínseco del parámetro; el LFO suma ±depth.
  function addLfo(c, voice, targetParam, rate, depth, baseValue, delay) {
    try {
      if (baseValue != null) targetParam.value = baseValue;
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = rate;
      const depthGain = c.createGain();
      depthGain.gain.value = depth;
      osc.connect(depthGain);
      depthGain.connect(targetParam);
      const t = c.currentTime + (delay || 0) + 0.001;
      osc.start(t);
      voice.addSource(osc);
      voice.addNode(depthGain);
      return { osc: osc, depthGain: depthGain };
    } catch (e) {
      return null;
    }
  }

  // ==========================================================================
  // 5. «Voz»: grupo de nodos/fuentes/timers con parada y limpieza seguras
  // ==========================================================================
  function createVoice(c, destination, fadeInSeconds) {
    const out = c.createGain();
    const now = c.currentTime;
    const fade = Math.max(0.02, fadeInSeconds == null ? 0.9 : fadeInSeconds);
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(1, now + fade);
    out.connect(destination);

    const voice = {
      ctx: c,
      out: out,
      stopped: false,
      sources: new Set(),
      nodes: new Set(),
      timeouts: new Set(),
      intervals: new Set()
    };
    voice.nodes.add(out);

    voice.addNode = function (node) {
      if (node) voice.nodes.add(node);
      return node;
    };

    voice.addSource = function (src) {
      if (src) {
        voice.sources.add(src);
        voice.nodes.add(src);
      }
      return src;
    };

    // Fuente efímera (gota, chasquido, canto…): al terminar se desconecta sola.
    voice.trackTransient = function (src, extraNodes) {
      if (src) voice.sources.add(src);
      if (extraNodes) {
        for (let i = 0; i < extraNodes.length; i++) {
          if (extraNodes[i]) voice.nodes.add(extraNodes[i]);
        }
      }
      src.addEventListener('ended', function () {
        voice.sources.delete(src);
        try { src.disconnect(); } catch (e) {}
        if (extraNodes) {
          for (let i = 0; i < extraNodes.length; i++) {
            const n = extraNodes[i];
            if (n) {
              try { n.disconnect(); } catch (e) {}
              voice.nodes.delete(n);
            }
          }
        }
      });
      return src;
    };

    voice.setTimeout = function (fn, ms) {
      if (voice.stopped) return null;
      const id = setTimeout(function () {
        voice.timeouts.delete(id);
        if (voice.stopped) return;
        try { fn(); } catch (e) {}
      }, Math.max(0, ms));
      voice.timeouts.add(id);
      return id;
    };

    voice.setInterval = function (fn, ms) {
      if (voice.stopped) return null;
      const id = setInterval(function () {
        if (voice.stopped) return;
        try { fn(); } catch (e) {}
      }, Math.max(1, ms));
      voice.intervals.add(id);
      return id;
    };

    voice.dispose = function () {
      voice.timeouts.forEach(function (id) { clearTimeout(id); });
      voice.timeouts.clear();
      voice.intervals.forEach(function (id) { clearInterval(id); });
      voice.intervals.clear();
      voice.sources.forEach(function (src) {
        try { src.stop(); } catch (e) {}
        try { src.disconnect(); } catch (e) {}
      });
      voice.sources.clear();
      voice.nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} });
      voice.nodes.clear();
    };

    // Fundido de salida y liberación de recursos.
    voice.stop = function (fadeSeconds) {
      if (voice.stopped) return;
      voice.stopped = true;

      // 1) Cortar ya todos los temporizadores y planificadores.
      voice.timeouts.forEach(function (id) { clearTimeout(id); });
      voice.timeouts.clear();
      voice.intervals.forEach(function (id) { clearInterval(id); });
      voice.intervals.clear();

      // 2) Fundido de ganancia (evita clics).
      const t = c.currentTime;
      const f = Math.max(0.02, fadeSeconds == null ? 0.35 : fadeSeconds);
      try {
        const g = out.gain;
        if (typeof g.cancelAndHoldAtTime === 'function') {
          g.cancelAndHoldAtTime(t);
        } else {
          const cur = Math.max(0.0001, g.value);
          g.cancelScheduledValues(t);
          g.setValueAtTime(cur, t);
        }
        g.exponentialRampToValueAtTime(0.0001, t + f);
      } catch (e) {}

      // 3) Detener las fuentes en el reloj de audio (no depende de setTimeout).
      const stopAt = t + f + 0.03;
      voice.sources.forEach(function (src) {
        try { src.stop(stopAt); } catch (e) {}
      });

      // 4) Desconectar todo cuando haya terminado el fundido.
      setTimeout(function () { voice.dispose(); }, Math.ceil((f + 0.12) * 1000));
    };

    return voice;
  }

  // Detiene una voz de forma segura.
  function stopVoice(voice, fadeSeconds) {
    if (voice && typeof voice.stop === 'function') {
      try { voice.stop(fadeSeconds); } catch (e) {}
    }
  }

  // ==========================================================================
  // 6. Paisajes sonoros
  // ==========================================================================
  function chirp(c, voice, opts) {
    try {
      if (voice.stopped) return;
      const t0 = c.currentTime + (opts.delay || 0) + 0.01;
      const dur = Math.max(0.02, opts.dur || 0.08);
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.max(60, opts.freq), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(60, opts.endFreq || opts.freq), t0 + dur);
      const g = c.createGain();
      const peak = Math.max(0.0002, opts.gain || 0.02);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.012, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      let tail = g;
      const p = makePanner(c, opts.pan || 0, t0);
      if (p) {
        g.connect(p);
        tail = p;
      }
      tail.connect(voice.out);
      const extras = [g];
      if (tail !== g) extras.push(tail);
      voice.trackTransient(osc, extras);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) {}
  }

  const BUILDERS = {

    // ------------------------------------------------------------------------
    // rain: ruido blanco filtrado (siseo) + gotas suaves dispersas
    // ------------------------------------------------------------------------
    rain: function (c, voice, noise) {
      const hissSrc = startLoop(c, voice, noise.white);
      const hp = makeFilter(c, 'highpass', 700, 0.5);
      const lp = makeFilter(c, 'lowpass', 5200, 0.5);
      const hissGain = makeGain(c, 0.24);
      hissSrc.connect(hp); hp.connect(lp); lp.connect(hissGain); hissGain.connect(voice.out);
      voice.addNode(hp); voice.addNode(lp); voice.addNode(hissGain);
      addLfo(c, voice, hissGain.gain, 0.06, 0.035, null);   // leve vaivén de intensidad
      addLfo(c, voice, lp.frequency, 0.04, 900, null);

      // Cuerpo grave: ruido marrón muy filtrado
      const bodySrc = startLoop(c, voice, noise.brown);
      const bodyLp = makeFilter(c, 'lowpass', 420, 0.5);
      const bodyGain = makeGain(c, 0.11);
      bodySrc.connect(bodyLp); bodyLp.connect(bodyGain); bodyGain.connect(voice.out);
      voice.addNode(bodyLp); voice.addNode(bodyGain);

      // Gotas suaves y dispersas
      function drop() {
        if (voice.stopped) return;
        if (c.state !== 'suspended') {
          const now = c.currentTime;
          const dur = 0.035 + Math.random() * 0.075;         // 35–110 ms
          const freq = 1400 + Math.random() * 2800;          // 1,4–4,2 kHz
          const q = 1.5 + Math.random() * 3.5;
          const peak = 0.016 + Math.random() * 0.032;
          const pan = (Math.random() * 2 - 1) * 0.8;
          const src = c.createBufferSource();
          src.buffer = noise.white;
          const bp = makeFilter(c, 'bandpass', freq, q);
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), now + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          src.connect(bp); bp.connect(g);
          let tail = g;
          const p = makePanner(c, pan, now);
          if (p) {
            g.connect(p);
            tail = p;
          }
          tail.connect(voice.out);
          const extras = [bp, g];
          if (tail !== g) extras.push(tail);
          voice.trackTransient(src, extras);
          const maxOffset = Math.max(0.01, noise.white.duration - dur - 0.02);
          try {
            src.start(now, Math.random() * maxOffset, dur + 0.01);
          } catch (e) {}
        }
        voice.setTimeout(drop, 90 + Math.random() * 330);
      }
      voice.setTimeout(drop, 150);
    },

    // ------------------------------------------------------------------------
    // wind: ruido rosa en banda con LFO de frecuencia y de ganancia
    // ------------------------------------------------------------------------
    wind: function (c, voice, noise) {
      // Capa principal: cuerpo del viento
      const src = startLoop(c, voice, noise.pink);
      const bp = makeFilter(c, 'bandpass', 420, 1.0);
      const lp = makeFilter(c, 'lowpass', 2200, 0.5);
      const gain = makeGain(c, 0.8);
      src.connect(bp); bp.connect(lp); lp.connect(gain); gain.connect(voice.out);
      voice.addNode(bp); voice.addNode(lp); voice.addNode(gain);
      addLfo(c, voice, bp.frequency, 0.07, 200, 420);        // 220–620 Hz
      addLfo(c, voice, gain.gain, 0.11, 0.22, 0.8);         // 0,58–1,02

      // Capa aguda: silbido tenue
      const src2 = startLoop(c, voice, noise.white);
      const bp2 = makeFilter(c, 'bandpass', 950, 2.2);
      const gain2 = makeGain(c, 0.16);
      src2.connect(bp2); bp2.connect(gain2); gain2.connect(voice.out);
      voice.addNode(bp2); voice.addNode(gain2);
      addLfo(c, voice, bp2.frequency, 0.05, 260, 950);       // 690–1210 Hz
      addLfo(c, voice, gain2.gain, 0.09, 0.08, 0.16);       // 0,08–0,24
    },

    // ------------------------------------------------------------------------
    // waves: ruido marrón con oleadas lentas (≈ 8,3 s) y algo de espuma
    // ------------------------------------------------------------------------
    waves: function (c, voice, noise) {
      const src = startLoop(c, voice, noise.brown);
      const lp = makeFilter(c, 'lowpass', 1050, 0.6);
      const gain = makeGain(c, 0.55);
      src.connect(lp); lp.connect(gain); gain.connect(voice.out);
      voice.addNode(lp); voice.addNode(gain);
      addLfo(c, voice, gain.gain, 0.12, 0.32, 0.55);        // 0,23–0,87 → oleada
      addLfo(c, voice, lp.frequency, 0.12, 380, 1050);      // el filtro se abre en la cresta

      // Espuma: ruido blanco agudo que asoma ligeramente después de la cresta
      const foamSrc = startLoop(c, voice, noise.white);
      const hp = makeFilter(c, 'highpass', 2000, 0.5);
      const lp2 = makeFilter(c, 'lowpass', 6500, 0.5);
      const foamGain = makeGain(c, 0.028);
      foamSrc.connect(hp); hp.connect(lp2); lp2.connect(foamGain); foamGain.connect(voice.out);
      voice.addNode(hp); voice.addNode(lp2); voice.addNode(foamGain);
      addLfo(c, voice, foamGain.gain, 0.12, 0.024, 0.028, 0.8);
    },

    // ------------------------------------------------------------------------
    // forest: ruido rosa suave (hojas) + cantos de pájaro ocasionales
    // ------------------------------------------------------------------------
    forest: function (c, voice, noise) {
      const leaves = startLoop(c, voice, noise.pink);
      const hp = makeFilter(c, 'highpass', 250, 0.5);
      const lp = makeFilter(c, 'lowpass', 3200, 0.5);
      const leavesGain = makeGain(c, 0.2);
      leaves.connect(hp); hp.connect(lp); lp.connect(leavesGain); leavesGain.connect(voice.out);
      voice.addNode(hp); voice.addNode(lp); voice.addNode(leavesGain);
      addLfo(c, voice, leavesGain.gain, 0.07, 0.05, 0.2);    // brisa entre las hojas
      addLfo(c, voice, lp.frequency, 0.05, 550, 3200);

      // Suelo grave muy tenue
      const ground = startLoop(c, voice, noise.brown);
      const groundLp = makeFilter(c, 'lowpass', 300, 0.5);
      const groundGain = makeGain(c, 0.08);
      ground.connect(groundLp); groundLp.connect(groundGain); groundGain.connect(voice.out);
      voice.addNode(groundLp); voice.addNode(groundGain);

      // Cantos de pájaro ocasionales (tres patrones)
      function birdSong() {
        if (voice.stopped) return;
        if (c.state !== 'suspended') {
          const kind = Math.floor(Math.random() * 3);
          const pan = (Math.random() * 2 - 1) * 0.8;
          if (kind === 0) {
            // «tweet» ascendente de 2 a 4 notas
            const n = 2 + Math.floor(Math.random() * 3);
            const f0 = 2400 + Math.random() * 700;
            for (let i = 0; i < n; i++) {
              const f = f0 + i * 180;
              chirp(c, voice, {
                delay: i * (0.07 + Math.random() * 0.02),
                freq: f, endFreq: f + 520,
                dur: 0.075 + Math.random() * 0.035,
                gain: 0.022 + Math.random() * 0.012,
                pan: pan
              });
            }
          } else if (kind === 1) {
            // «peep» descendente y suave
            const f0 = 3300 + Math.random() * 600;
            for (let i = 0; i < 2; i++) {
              const f = f0 - i * 220;
              chirp(c, voice, {
                delay: i * (0.18 + Math.random() * 0.05),
                freq: f, endFreq: f - 420,
                dur: 0.13 + Math.random() * 0.05,
                gain: 0.02 + Math.random() * 0.012,
                pan: pan
              });
            }
          } else {
            // Trino corto
            const count = 4 + Math.floor(Math.random() * 4);
            const f = 3100 + Math.random() * 500;
            for (let i = 0; i < count; i++) {
              const up = i % 2 === 0;
              chirp(c, voice, {
                delay: i * 0.055,
                freq: up ? f : f + 260,
                endFreq: up ? f + 240 : f + 420,
                dur: 0.04,
                gain: 0.018 + Math.random() * 0.008,
                pan: pan
              });
            }
          }
        }
        voice.setTimeout(birdSong, 2800 + Math.random() * 4600);
      }
      voice.setTimeout(birdSong, 1800 + Math.random() * 2500);
    },

    // ------------------------------------------------------------------------
    // fire: ruido marrón grave (brasas) + chasquidos
    // ------------------------------------------------------------------------
    fire: function (c, voice, noise) {
      const src = startLoop(c, voice, noise.brown);
      const lp = makeFilter(c, 'lowpass', 480, 0.6);
      const hp = makeFilter(c, 'highpass', 35, 0.5);
      const gain = makeGain(c, 0.6);
      src.connect(lp); lp.connect(hp); hp.connect(gain); gain.connect(voice.out);
      voice.addNode(lp); voice.addNode(hp); voice.addNode(gain);
      addLfo(c, voice, gain.gain, 0.13, 0.12, 0.6);
      addLfo(c, voice, lp.frequency, 0.09, 90, 480);

      // Siseo muy tenue
      const hiss = startLoop(c, voice, noise.white);
      const hissBp = makeFilter(c, 'bandpass', 2200, 0.7);
      const hissGain = makeGain(c, 0.035);
      hiss.connect(hissBp); hissBp.connect(hissGain); hissGain.connect(voice.out);
      voice.addNode(hissBp); voice.addNode(hissGain);

      // Chasquidos: ráfagas cortísimas de ruido blanco filtrado
      function crackle() {
        if (voice.stopped) return;
        if (c.state !== 'suspended') {
          const now = c.currentTime;
          const big = Math.random() < 0.08;                  // «pop» ocasional
          const dur = big ? 0.03 + Math.random() * 0.035 : 0.008 + Math.random() * 0.028;
          const freq = big ? 800 + Math.random() * 1200 : 1000 + Math.random() * 2800;
          const q = 0.8 + Math.random() * 1.8;
          const peak = big ? 0.10 + Math.random() * 0.07 : 0.025 + Math.random() * 0.075;
          const pan = (Math.random() * 2 - 1) * 0.65;
          const src2 = c.createBufferSource();
          src2.buffer = noise.white;
          const bp = makeFilter(c, 'bandpass', freq, q);
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(peak, now + 0.0015);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          src2.connect(bp); bp.connect(g);
          let tail = g;
          const p = makePanner(c, pan, now);
          if (p) {
            g.connect(p);
            tail = p;
          }
          tail.connect(voice.out);
          const extras = [bp, g];
          if (tail !== g) extras.push(tail);
          voice.trackTransient(src2, extras);
          const maxOffset = Math.max(0.01, noise.white.duration - dur - 0.02);
          try {
            src2.start(now, Math.random() * maxOffset, dur + 0.01);
          } catch (e) {}
        }
        // A veces encadena chasquidos en ráfaga
        const next = Math.random() < 0.22 ? 30 + Math.random() * 60 : 80 + Math.random() * 240;
        voice.setTimeout(crackle, next);
      }
      voice.setTimeout(crackle, 120);
    },

    // ------------------------------------------------------------------------
    // brown: ruido marrón puro
    // ------------------------------------------------------------------------
    brown: function (c, voice, noise) {
      const src = startLoop(c, voice, noise.brown);
      const lp = makeFilter(c, 'lowpass', 2400, 0.5);
      const gain = makeGain(c, 0.55);
      src.connect(lp); lp.connect(gain); gain.connect(voice.out);
      voice.addNode(lp); voice.addNode(gain);
    },

    // ------------------------------------------------------------------------
    // pink: ruido rosa puro
    // ------------------------------------------------------------------------
    pink: function (c, voice, noise) {
      const src = startLoop(c, voice, noise.pink);
      const hp = makeFilter(c, 'highpass', 30, 0.5);
      const gain = makeGain(c, 0.5);
      src.connect(hp); hp.connect(gain); gain.connect(voice.out);
      voice.addNode(hp); voice.addNode(gain);
    },

    // ------------------------------------------------------------------------
    // snow: viento agudo + lluvia muy suave
    // ------------------------------------------------------------------------
    snow: function (c, voice, noise) {
      // Viento agudo
      const wind = startLoop(c, voice, noise.pink);
      const bp = makeFilter(c, 'bandpass', 1400, 2.2);
      const lp = makeFilter(c, 'lowpass', 5200, 0.5);
      const windGain = makeGain(c, 0.8);
      wind.connect(bp); bp.connect(lp); lp.connect(windGain); windGain.connect(voice.out);
      voice.addNode(bp); voice.addNode(lp); voice.addNode(windGain);
      addLfo(c, voice, bp.frequency, 0.06, 450, 1400);      // 950–1850 Hz
      addLfo(c, voice, windGain.gain, 0.1, 0.25, 0.8);

      // Aire frío
      const air = startLoop(c, voice, noise.white);
      const airHp = makeFilter(c, 'highpass', 2200, 0.5);
      const airLp = makeFilter(c, 'lowpass', 7000, 0.5);
      const airGain = makeGain(c, 0.05);
      air.connect(airHp); airHp.connect(airLp); airLp.connect(airGain); airGain.connect(voice.out);
      voice.addNode(airHp); voice.addNode(airLp); voice.addNode(airGain);
      addLfo(c, voice, airGain.gain, 0.08, 0.02, 0.05);

      // Lluvia muy suave
      const rain = startLoop(c, voice, noise.white);
      const rainHp = makeFilter(c, 'highpass', 3500, 0.5);
      const rainLp = makeFilter(c, 'lowpass', 9000, 0.5);
      const rainGain = makeGain(c, 0.025);
      rain.connect(rainHp); rainHp.connect(rainLp); rainLp.connect(rainGain); rainGain.connect(voice.out);
      voice.addNode(rainHp); voice.addNode(rainLp); voice.addNode(rainGain);
      addLfo(c, voice, rainGain.gain, 0.07, 0.01, 0.025);
    },

    // ------------------------------------------------------------------------
    // cafe: ambiente de sala + murmullo filtrado (dos bandas moduladas) + tazas
    // ------------------------------------------------------------------------
    cafe: function (c, voice, noise) {
      // Tono ambiental de la sala
      const room = startLoop(c, voice, noise.pink);
      const roomHp = makeFilter(c, 'highpass', 90, 0.5);
      const roomLp = makeFilter(c, 'lowpass', 1100, 0.5);
      const roomGain = makeGain(c, 0.16);
      room.connect(roomHp); roomHp.connect(roomLp); roomLp.connect(roomGain); roomGain.connect(voice.out);
      voice.addNode(roomHp); voice.addNode(roomLp); voice.addNode(roomGain);

      // Murmullo A: voces graves
      const murA = startLoop(c, voice, noise.pink);
      const bpA = makeFilter(c, 'bandpass', 380, 1.4);
      const gA = makeGain(c, 0.45);
      murA.connect(bpA); bpA.connect(gA); gA.connect(voice.out);
      voice.addNode(bpA); voice.addNode(gA);
      addLfo(c, voice, gA.gain, 0.47, 0.22, 0.45);
      addLfo(c, voice, bpA.frequency, 0.31, 90, 380);

      // Murmullo B: voces medias
      const murB = startLoop(c, voice, noise.pink);
      const bpB = makeFilter(c, 'bandpass', 750, 1.8);
      const gB = makeGain(c, 0.3);
      murB.connect(bpB); bpB.connect(gB); gB.connect(voice.out);
      voice.addNode(bpB); voice.addNode(gB);
      addLfo(c, voice, gB.gain, 0.63, 0.16, 0.3);
      addLfo(c, voice, bpB.frequency, 0.41, 140, 750);

      // Calidez
      const warm = startLoop(c, voice, noise.brown);
      const warmLp = makeFilter(c, 'lowpass', 250, 0.5);
      const warmGain = makeGain(c, 0.1);
      warm.connect(warmLp); warmLp.connect(warmGain); warmGain.connect(voice.out);
      voice.addNode(warmLp); voice.addNode(warmGain);

      // Tintineo ocasional de tazas
      function clink() {
        if (voice.stopped) return;
        if (c.state !== 'suspended') {
          const now = c.currentTime;
          const f = 1700 + Math.random() * 1700;
          const peak = 0.008 + Math.random() * 0.009;
          const pan = (Math.random() * 2 - 1) * 0.55;
          const partials = [[1, 1], [2.32, 0.4]];
          for (let i = 0; i < partials.length; i++) {
            const osc = c.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f * partials[i][0], now);
            const g = c.createGain();
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(peak * partials[i][1], now + 0.005);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22 + Math.random() * 0.15);
            osc.connect(g);
            let tail = g;
            const p = makePanner(c, pan, now);
            if (p) {
              g.connect(p);
              tail = p;
            }
            tail.connect(voice.out);
            const extras = [g];
            if (tail !== g) extras.push(tail);
            voice.trackTransient(osc, extras);
            try {
              osc.start(now);
              osc.stop(now + 0.45);
            } catch (e) {}
          }
        }
        voice.setTimeout(clink, 3500 + Math.random() * 5000);
      }
      voice.setTimeout(clink, 2500 + Math.random() * 3000);
    }
  };

  // --- Control de paisajes --------------------------------------------------

  function stopSoundscapeInternal(fadeSeconds) {
    if (soundscape.timerId != null) {
      clearTimeout(soundscape.timerId);
      soundscape.timerId = null;
    }
    if (soundscape.voice) {
      const v = soundscape.voice;
      soundscape.voice = null;
      stopVoice(v, fadeSeconds);
    }
    soundscape.volumeGain = null;
    soundscape.onTimerEnd = null;
    soundscape.id = null;
    soundscape.playing = false;
    soundscape.endTime = 0;
    soundscape.timerMinutes = 0;
    soundscape.generation++;
  }

  function startSoundscape(id, opts) {
    let volumeGain = null;
    let voice = null;
    try {
      if (SOUNDSCAPE_IDS.indexOf(id) === -1) return null;
      opts = opts || {};

      const c = ensureContext();
      if (!c) return null;

      // Volumen: si llega en opts se aplica; si no, se conserva el último.
      if (opts.volume != null && isFinite(Number(opts.volume))) {
        soundscape.volume = clampNum(opts.volume, 0, 1, soundscape.volume);
      }
      const volume = soundscape.volume;

      // Detener el paisaje anterior con un fundido corto (cruce suave).
      stopSoundscapeInternal(0.35);

      // Nodo de volumen propio del paisaje (permite setSoundscapeVolume en vivo).
      volumeGain = c.createGain();
      volumeGain.gain.setValueAtTime(volume, c.currentTime);
      volumeGain.connect(c.destination);

      // Voz con fundido de entrada; el volumen se aplica después del fundido.
      voice = createVoice(c, volumeGain, 0.9);
      voice.addNode(volumeGain);

      // Construir el grafo del paisaje elegido.
      const noise = getNoise(c);
      BUILDERS[id](c, voice, noise);

      // Temporizador opcional (0 = infinito).
      const timerMinutes = clampNum(opts.timerMinutes, 0, MAX_TIMER_MINUTES, 0);
      const gen = ++soundscape.generation;
      soundscape.voice = voice;
      soundscape.volumeGain = volumeGain;
      soundscape.id = id;
      soundscape.playing = true;
      soundscape.timerMinutes = timerMinutes;
      soundscape.onTimerEnd = typeof opts.onTimerEnd === 'function' ? opts.onTimerEnd : null;
      soundscape.endTime = timerMinutes > 0 ? Date.now() + timerMinutes * 60000 : 0;
      soundscape.timerId = null;

      if (soundscape.endTime > 0) {
        const ms = Math.max(1, soundscape.endTime - Date.now());
        soundscape.timerId = setTimeout(function () {
          soundscape.timerId = null;
          if (gen !== soundscape.generation || !soundscape.playing) return;
          const cb = soundscape.onTimerEnd;
          stopSoundscapeInternal(0.5);
          if (cb) {
            try { cb(); } catch (e) {}
          }
        }, ms);
      }

      return getSoundscape();
    } catch (e) {
      // Ante cualquier fallo se deja el motor limpio y sin sonar.
      try { if (voice) voice.stop(0.05); } catch (e2) {}
      try { if (volumeGain) volumeGain.disconnect(); } catch (e2) {}
      try { stopSoundscapeInternal(0.1); } catch (e2) {}
      return null;
    }
  }

  function stopSoundscape() {
    try {
      stopSoundscapeInternal(0.4);
    } catch (e) {}
  }

  function setSoundscapeVolume(v) {
    try {
      const n = Number(v);
      if (!isFinite(n)) return soundscape.volume;
      soundscape.volume = clampNum(n, 0, 1, soundscape.volume);
      if (soundscape.volumeGain && audioCtx) {
        const g = soundscape.volumeGain.gain;
        const now = audioCtx.currentTime;
        try {
          if (typeof g.cancelAndHoldAtTime === 'function') {
            g.cancelAndHoldAtTime(now);
          } else {
            const cur = g.value;
            g.cancelScheduledValues(now);
            g.setValueAtTime(cur, now);
          }
          g.linearRampToValueAtTime(soundscape.volume, now + 0.08);
        } catch (e) {
          g.value = soundscape.volume;
        }
      }
      return soundscape.volume;
    } catch (e) {
      return soundscape.volume;
    }
  }

  function getSoundscape() {
    try {
      if (!soundscape.playing || !soundscape.id) return null;
      let remainingSeconds = 0;
      if (soundscape.endTime > 0) {
        remainingSeconds = Math.max(0, Math.ceil((soundscape.endTime - Date.now()) / 1000));
      }
      return {
        id: soundscape.id,
        playing: true,
        volume: soundscape.volume,
        remainingSeconds: remainingSeconds
      };
    } catch (e) {
      return null;
    }
  }

  // ==========================================================================
  // 7. Tonos binaurales
  // ==========================================================================
  function stopBinauralInternal(fadeSeconds) {
    const b = binauralNodes;
    binauralNodes = null;
    binauralState.active = false;
    if (!b) return;
    try {
      const c = b.ctx;
      const now = c ? c.currentTime : 0;
      const f = Math.max(0.02, fadeSeconds == null ? 0.35 : fadeSeconds);
      try {
        const g = b.mix.gain;
        if (typeof g.cancelAndHoldAtTime === 'function') {
          g.cancelAndHoldAtTime(now);
        } else {
          const cur = Math.max(0.0001, g.value);
          g.cancelScheduledValues(now);
          g.setValueAtTime(cur, now);
        }
        g.exponentialRampToValueAtTime(0.0001, now + f);
      } catch (e) {}
      try { b.left.stop(now + f + 0.03); } catch (e) {}
      try { b.right.stop(now + f + 0.03); } catch (e) {}
      setTimeout(function () {
        [b.left, b.right, b.leftPan, b.rightPan, b.merger, b.mix, b.volGain].forEach(function (n) {
          if (n) { try { n.disconnect(); } catch (e) {} }
        });
      }, Math.ceil((f + 0.12) * 1000));
    } catch (e) {}
  }

  function startBinaural(opts) {
    try {
      opts = opts || {};
      const hz = opts.hz == null ? 6 : clampNum(opts.hz, 1, 40, 6);
      const base = opts.base == null ? 200 : clampNum(opts.base, 100, 440, 200);
      const volume = opts.volume == null ? 0.12 : clampNum(opts.volume, 0, 0.5, 0.12);
      binauralState.hz = hz;
      binauralState.base = base;
      binauralState.volume = volume;

      // «enabled: false» equivale a desactivar los tonos binaurales.
      if (opts.enabled === false) {
        stopBinauralInternal(0.25);
        return false;
      }

      // Reinicio limpio si ya estaban sonando.
      stopBinauralInternal(0.2);

      const c = ensureContext();
      if (!c) return false;

      const now = c.currentTime;

      // Mezcla con fundido de entrada (evita clics).
      const mix = c.createGain();
      mix.gain.setValueAtTime(0.0001, now);
      mix.gain.exponentialRampToValueAtTime(1, now + 0.9);

      // Ganancia de volumen del usuario.
      const volGain = c.createGain();
      volGain.gain.setValueAtTime(volume, now);

      // Oscilador izquierdo: base Hz · Oscilador derecho: base + hz Hz
      const left = c.createOscillator();
      left.type = 'sine';
      left.frequency.setValueAtTime(base, now);

      const right = c.createOscillator();
      right.type = 'sine';
      right.frequency.setValueAtTime(base + hz, now);

      const nodes = {
        ctx: c, left: left, right: right, mix: mix, volGain: volGain,
        leftPan: null, rightPan: null, merger: null
      };

      if (typeof c.createStereoPanner === 'function') {
        // Paneo estéreo opuesto: izquierda al 100 % y derecha al 100 %.
        const lp = c.createStereoPanner();
        lp.pan.setValueAtTime(-1, now);
        const rp = c.createStereoPanner();
        rp.pan.setValueAtTime(1, now);
        left.connect(lp); right.connect(rp);
        lp.connect(mix); rp.connect(mix);
        nodes.leftPan = lp;
        nodes.rightPan = rp;
      } else {
        // Alternativa si no existe StereoPannerNode: mezclador de canales.
        const merger = c.createChannelMerger(2);
        left.connect(merger, 0, 0);
        right.connect(merger, 0, 1);
        merger.connect(mix);
        nodes.merger = merger;
      }

      mix.connect(volGain);
      volGain.connect(c.destination);

      left.start(now);
      right.start(now);

      binauralNodes = nodes;
      binauralState.active = true;
      return true;
    } catch (e) {
      try { stopBinauralInternal(0.05); } catch (e2) {}
      binauralState.active = false;
      return false;
    }
  }

  function stopBinaural() {
    try {
      stopBinauralInternal(0.35);
    } catch (e) {}
  }

  function getBinaural() {
    try {
      return {
        active: !!binauralState.active,
        hz: binauralState.hz,
        base: binauralState.base,
        volume: binauralState.volume
      };
    } catch (e) {
      return { active: false, hz: 6, base: 200, volume: 0.12 };
    }
  }

  // ==========================================================================
  // 8. Campanas y «Head Cleanse»
  // ==========================================================================
  // Crea una campana suave (sin retorno de audio propio: se conecta a `destination`).
  // Si se pasa `voice`, sus nodos se registran en ella para liberarlos juntos.
  function spawnChime(c, destination, kind, when, voice) {
    const def = CHIME_DEFS[kind] || CHIME_DEFS.inhale;
    const sources = [];
    const nodes = [];
    const base = when == null ? c.currentTime : when;
    const nyquist = (c.sampleRate || 44100) / 2;

    def.notes.forEach(function (freq, i) {
      const t0 = base + i * def.stagger + 0.01;
      CHIME_PARTIALS.forEach(function (p) {
        const f = freq * p.ratio;
        if (f >= nyquist) return;
        const amp = Math.max(0.0002, def.gain * p.amp);
        const decay = def.decay * p.decay;

        const osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);

        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(amp, t0 + 0.012);           // ataque suave
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);  // caída exponencial

        osc.connect(g);
        g.connect(destination);

        try {
          osc.start(t0);
          osc.stop(t0 + decay + 0.05);
        } catch (e) {}

        sources.push(osc);
        nodes.push(g);
        if (voice && !voice.stopped) {
          voice.addSource(osc);
          voice.addNode(g);
        }
      });
    });

    return {
      sources: sources,
      nodes: nodes,
      dispose: function () {
        sources.forEach(function (s) { try { s.disconnect(); } catch (e) {} });
        nodes.forEach(function (n) { try { n.disconnect(); } catch (e) {} });
      }
    };
  }

  // Acorde final de Head Cleanse (C5 · E5 · G5 · C6) con entrada y caída suaves.
  function spawnCleanseFinalChord(c, voice, when) {
    const notes = [523.25, 659.25, 783.99, 1046.50];
    const base = when == null ? c.currentTime : when;
    notes.forEach(function (freq, i) {
      const t0 = base + 0.01 + i * 0.05;
      const peak = 0.03;
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + 0.8);
      g.gain.setValueAtTime(peak, t0 + 1.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.2);

      osc.connect(g);
      g.connect(voice.out);

      if (voice && !voice.stopped) {
        voice.addSource(osc);
        voice.addNode(g);
      }
      try {
        osc.start(t0);
        osc.stop(t0 + 3.3);
      } catch (e) {}
    });
  }

  function stopActiveChimes() {
    activeChimes.forEach(function (ev) {
      try {
        const now = audioCtx ? audioCtx.currentTime : 0;
        ev.sources.forEach(function (s) {
          try { s.stop(now + 0.05); } catch (e) {}
        });
      } catch (e) {}
    });
    activeChimes.clear();
  }

  // Campana pública: independiente de paisajes y de Head Cleanse.
  function chime(kind) {
    try {
      const c = ensureContext();
      if (!c) return false;
      const ev = spawnChime(c, c.destination, kind || 'inhale', c.currentTime, null);
      if (!ev || ev.sources.length === 0) return false;

      activeChimes.add(ev);
      let pending = ev.sources.length;
      ev.sources.forEach(function (src) {
        src.addEventListener('ended', function () {
          pending--;
          if (pending <= 0) {
            activeChimes.delete(ev);
            try { ev.dispose(); } catch (e) {}
          }
        });
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  // --- Head Cleanse ---------------------------------------------------------

  function buildCleanseAudio(c, voice) {
    const now = c.currentTime;

    // --- Colchón ambiental (pad) ---
    const padFilter = makeFilter(c, 'lowpass', 680, 0.4);
    const padGain = makeGain(c, 1);
    padFilter.connect(padGain);
    padGain.connect(voice.out);
    voice.addNode(padFilter);
    voice.addNode(padGain);
    addLfo(c, voice, padFilter.frequency, 0.05, 240, 680);   // apertura/cierre muy lenta

    // Pad en Do mayor (C3 · G3 · C4 · E4) para que encaje con las campanas
    // (E5 · C5 · G4) y resuelva en el acorde final (C5 · E5 · G5 · C6).
    const padVoices = [
      { freq: 130.81, gain: 0.046, type: 'sine', pan: 0.00 },     // C3
      { freq: 196.00, gain: 0.036, type: 'sine', pan: -0.30 },    // G3
      { freq: 261.63, gain: 0.032, type: 'sine', pan: 0.30 },     // C4
      { freq: 329.63, gain: 0.016, type: 'triangle', pan: 0.00 }  // E4
    ];
    padVoices.forEach(function (v, i) {
      const osc = c.createOscillator();
      osc.type = v.type;
      osc.frequency.setValueAtTime(v.freq, now);
      const g = makeGain(c, v.gain);
      // Trémolo muy suave y distinto por voz para que el pad «respire».
      addLfo(c, voice, g.gain, 0.07 + i * 0.023, v.gain * 0.25, null);
      osc.connect(g);
      let tail = g;
      const p = v.pan !== 0 ? makePanner(c, v.pan, now) : null;
      if (p) {
        g.connect(p);
        tail = p;
        voice.addNode(p);
      }
      tail.connect(padFilter);
      try { osc.start(now); } catch (e) {}
      voice.addSource(osc);
      voice.addNode(g);
    });

    // --- Aire: ruido rosa muy filtrado que simula la respiración ---
    const noise = getNoise(c);
    const air = c.createBufferSource();
    air.buffer = noise.pink;
    air.loop = true;
    const airHp = makeFilter(c, 'highpass', 120, 0.4);
    const airLp = makeFilter(c, 'lowpass', 900, 0.4);
    const airGain = makeGain(c, 0.03);
    air.connect(airHp); airHp.connect(airLp); airLp.connect(airGain); airGain.connect(voice.out);
    addLfo(c, voice, airGain.gain, 0.11, 0.014, null);
    voice.addNode(airHp); voice.addNode(airLp); voice.addNode(airGain);
    try {
      air.start(now, Math.random() * Math.max(0.01, noise.pink.duration - 0.05));
    } catch (e) {
      try { air.start(); } catch (e2) {}
    }
    voice.addSource(air);

    // --- Tres campanas: inicio (0 s), 20 s y 40 s ---
    for (let i = 0; i < CLEANSE_CHIME_AT.length; i++) {
      spawnChime(c, voice.out, CLEANSE_CHIME_KINDS[i], now + CLEANSE_CHIME_AT[i], voice);
    }

    // --- Acorde final a los 58 s ---
    spawnCleanseFinalChord(c, voice, now + CLEANSE_CHORD_AT);
  }

  function finishCleanse() {
    if (!cleanseState.active) return;
    const onDone = cleanseState.onDone;
    const voice = cleanseState.voice;
    cleanseState.active = false;
    cleanseState.voice = null;
    cleanseState.onTick = null;
    cleanseState.onDone = null;
    if (cleanseState.intervalId != null) {
      clearInterval(cleanseState.intervalId);
      cleanseState.intervalId = null;
    }
    if (voice) stopVoice(voice, 1.8);
    if (onDone) {
      try { onDone(); } catch (e) {}
    }
  }

  function cleanseTick() {
    if (!cleanseState.active) return;
    const elapsed = (Date.now() - cleanseState.startedAt) / 1000;
    const remaining = Math.max(0, Math.ceil(CLEANSE_DURATION - elapsed));
    if (remaining !== cleanseState.lastTick) {
      cleanseState.lastTick = remaining;
      if (cleanseState.onTick) {
        try { cleanseState.onTick(remaining); } catch (e) {}
      }
    }
    if (elapsed >= CLEANSE_DURATION) {
      finishCleanse();
    }
  }

  function startCleanse(opts) {
    try {
      opts = opts || {};
      // Si ya había una limpieza en curso, se descarta sin disparar onDone.
      stopCleanse();

      cleanseState.active = true;
      cleanseState.startedAt = Date.now();
      cleanseState.onTick = typeof opts.onTick === 'function' ? opts.onTick : null;
      cleanseState.onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
      cleanseState.lastTick = -1;
      cleanseState.voice = null;

      // Audio (si el navegador lo permite; si no, la limpieza sigue en silencio).
      try {
        const c = ensureContext();
        if (c) {
          const voice = createVoice(c, c.destination, 1.2);
          try {
            buildCleanseAudio(c, voice);
            cleanseState.voice = voice;
          } catch (e3) {
            stopVoice(voice, 0.2);
          }
        }
      } catch (e) {}

      cleanseState.intervalId = setInterval(cleanseTick, 200);
      cleanseTick(); // primer aviso inmediato: onTick(60)
      return true;
    } catch (e) {
      return false;
    }
  }

  function stopCleanse() {
    try {
      const wasActive = cleanseState.active;
      cleanseState.active = false;
      if (cleanseState.intervalId != null) {
        clearInterval(cleanseState.intervalId);
        cleanseState.intervalId = null;
      }
      const voice = cleanseState.voice;
      cleanseState.voice = null;
      cleanseState.onTick = null;
      cleanseState.onDone = null;
      if (voice) stopVoice(voice, 0.8);
      return wasActive;
    } catch (e) {
      return false;
    }
  }

  function isCleanseActive() {
    try {
      return !!cleanseState.active;
    } catch (e) {
      return false;
    }
  }

  // ==========================================================================
  // 9. Parada global y disponibilidad
  // ==========================================================================
  function stopAll() {
    try { stopSoundscape(); } catch (e) {}
    try { stopBinaural(); } catch (e) {}
    try { stopCleanse(); } catch (e) {}
    try { stopActiveChimes(); } catch (e) {}
  }

  function isReady() {
    try {
      return !!getAudioCtor();
    } catch (e) {
      return false;
    }
  }

  // ==========================================================================
  // 10. API pública
  // ==========================================================================
  const KazeAudio = {
    startSoundscape: startSoundscape,
    stopSoundscape: stopSoundscape,
    setSoundscapeVolume: setSoundscapeVolume,
    getSoundscape: getSoundscape,
    startBinaural: startBinaural,
    stopBinaural: stopBinaural,
    getBinaural: getBinaural,
    startCleanse: startCleanse,
    stopCleanse: stopCleanse,
    isCleanseActive: isCleanseActive,
    chime: chime,
    stopAll: stopAll,
    isReady: isReady
  };

  if (typeof window !== 'undefined') {
    window.KazeAudio = KazeAudio;

    // Autoprueba básica y sin audio: solo se ejecuta si se activa expresamente
    // con window.KAZE_AUDIO_SELFTEST = true antes de cargar este script.
    if (window.KAZE_AUDIO_SELFTEST === true) {
      try {
        const results = {};
        results.isReady = typeof KazeAudio.isReady() === 'boolean';
        results.getSoundscapeIdle = KazeAudio.getSoundscape() === null;
        results.invalidSoundscape = KazeAudio.startSoundscape('__invalid__') === null;
        const b = KazeAudio.getBinaural();
        results.getBinauralShape = !!b && typeof b.active === 'boolean' &&
          typeof b.hz === 'number' && typeof b.base === 'number' && typeof b.volume === 'number';
        results.binauralDisabled = KazeAudio.startBinaural({ enabled: false }) === false;
        results.cleanseIdle = KazeAudio.isCleanseActive() === false;
        results.volumeClamp = KazeAudio.setSoundscapeVolume(2) === 1;
        KazeAudio.setSoundscapeVolume(DEFAULT_VOLUME);
        KazeAudio.stopAll();
        if (typeof console !== 'undefined' && console.log) {
          console.log('[KazeAudio] autoprueba básica:', results);
        }
      } catch (e) {}
    }
  }

})();
