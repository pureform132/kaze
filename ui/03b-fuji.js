/* KAZE · Monte Fuji pixel art en el hueco libre de la barra de pestañas.
 * Escena ligera (canvas lógico de ~1 píxel por píxel CSS, 12 fps, pausable)
 * con montaña nevada, sol/luna, bruma, pinos meciéndose con el viento y
 * nieve suave. Nunca captura el ratón: el arrastre de la ventana y las
 * ventanas/paneles que se abren quedan por encima.
 *
 * API pública: window.KazeFuji
 *   mount(canvas), setEnabled(bool), setTheme('light'|'dark'),
 *   setMotion(bool), setWind(0..3), getInfo(), destroy()
 */
(function () {
  'use strict';

  // 8 fps: suficiente para una ventisca suave y muy barato en GPUs integradas.
  var FPS = 8;
  var FRAME_MS = 1000 / FPS;
  var state = {
    canvas: null, ctx: null, img: null, buf: null,
    mounted: false, enabled: true, motion: true, theme: 'light', wind: 2,
    raf: 0, lastTick: 0, time: 0, lw: 0, lh: 0, frames: 0,
    particles: [], ro: null, running: false, visible: true,
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgb(c) { return (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]; }
  function mixColor(a, b, t) {
    var u = clamp(t, 0, 1);
    return [
      Math.round(a[0] + (b[0] - a[0]) * u),
      Math.round(a[1] + (b[1] - a[1]) * u),
      Math.round(a[2] + (b[2] - a[2]) * u),
    ];
  }
  function mixPacked(under, color, t) {
    var ur = under & 255, ug = (under >> 8) & 255, ub = (under >> 16) & 255;
    var r = Math.round(ur + (color[0] - ur) * t);
    var g = Math.round(ug + (color[1] - ug) * t);
    var b = Math.round(ub + (color[2] - ub) * t);
    return (255 << 24) | (b << 16) | (g << 8) | r;
  }

  var PAL = {
    light: {
      skyTop: [184, 220, 234], skyMid: [216, 237, 240], skyBot: [244, 249, 245],
      sun: [255, 245, 216], sunGlow: [255, 250, 232],
      cloud: [255, 255, 255],
      mount: [110, 146, 168], mountShade: [86, 120, 144], mountRim: [140, 172, 190],
      snow: [255, 255, 255], snowShade: [222, 238, 247],
      hillFar: [132, 170, 174], hillNear: [92, 134, 130], ground: [84, 126, 120],
      tree: [40, 86, 78], treeHi: [72, 122, 104], trunk: [74, 62, 52],
      snowParticle: [255, 255, 255], wind: [255, 255, 255],
    },
    dark: {
      skyTop: [8, 22, 32], skyMid: [18, 40, 54], skyBot: [34, 66, 82],
      sun: [232, 243, 255], sunGlow: [170, 200, 222],
      cloud: [110, 140, 162],
      mount: [54, 84, 106], mountShade: [34, 58, 78], mountRim: [78, 112, 136],
      snow: [228, 243, 251], snowShade: [168, 198, 218],
      hillFar: [38, 70, 78], hillNear: [22, 46, 52], ground: [20, 42, 48],
      tree: [18, 44, 40], treeHi: [40, 78, 68], trunk: [44, 36, 30],
      snowParticle: [236, 247, 255], wind: [200, 225, 240],
    },
  };

  // Posiciones relativas de los pinos: [x (0..1), altura relativa]
  var TREES = [
    [0.035, 0.62], [0.085, 0.86], [0.145, 0.70], [0.205, 0.52],
    [0.62, 0.58], [0.685, 0.88], [0.745, 0.72], [0.815, 0.95], [0.875, 0.64], [0.935, 0.84], [0.98, 0.55],
  ];

  function initParticles() {
    var lw = state.lw, lh = state.lh;
    var count = clamp(Math.round(lw / 14), 10, 40);
    state.particles = [];
    for (var i = 0; i < count; i++) {
      state.particles.push({
        x: Math.random() * lw,
        y: Math.random() * lh,
        speed: 0.35 + Math.random() * 0.9,
        drift: 0.25 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function put(buf, x, y, color) {
    if (x < 0 || y < 0 || x >= state.lw || y >= state.lh) return;
    buf[y * state.lw + x] = color;
  }
  function putMix(buf, x, y, color, alpha) {
    if (x < 0 || y < 0 || x >= state.lw || y >= state.lh) return;
    var i = y * state.lw + x;
    buf[i] = mixPacked(buf[i], color, alpha);
  }

  function drawScene() {
    var lw = state.lw, lh = state.lh, buf = state.buf;
    if (!buf || lw < 8 || lh < 8) return;
    var pal = PAL[state.theme] || PAL.light;
    var t = state.time;
    var wind = clamp(state.wind, 0, 3);
    var horizon = Math.round(lh * 0.82);
    var peakX = Math.round(lw * 0.42);
    var peakY = Math.round(lh * 0.08);
    // Cono reconocible de Fuji: base proporcional a la altura visible y al ancho disponible.
    var halfBase = Math.max(14, Math.min(Math.round(lw * 0.22), Math.round(lh * 2.1)));
    var cMount = rgb(pal.mount), cMountShade = rgb(pal.mountShade), cMountRim = rgb(pal.mountRim);
    var cSnow = rgb(pal.snow), cSnowShade = rgb(pal.snowShade);
    var cHillFar = rgb(pal.hillFar), cHillNear = rgb(pal.hillNear), cGround = rgb(pal.ground);
    var cTree = rgb(pal.tree), cTreeHi = rgb(pal.treeHi), cTrunk = rgb(pal.trunk);
    var cSnowDot = rgb(pal.snowParticle);

    // 1. Cielo en bandas suaves
    for (var y = 0; y < lh; y++) {
      var c;
      if (y <= horizon * 0.55) c = rgb(mixColor(pal.skyTop, pal.skyMid, y / Math.max(1, horizon * 0.55)));
      else c = rgb(mixColor(pal.skyMid, pal.skyBot, (y - horizon * 0.55) / Math.max(1, horizon * 0.45)));
      for (var x = 0; x < lw; x++) buf[y * lw + x] = c;
    }

    // 2. Sol (o luna) con halo
    var sunX = Math.round(lw * 0.74);
    var sunY = Math.round(lh * 0.30);
    var sunR = Math.max(2, Math.round(lh * 0.11));
    for (var gy = -sunR * 3; gy <= sunR * 3; gy++) {
      for (var gx = -sunR * 3; gx <= sunR * 3; gx++) {
        var gd = Math.sqrt(gx * gx + gy * gy);
        if (gd <= sunR * 3 && gd > sunR) putMix(buf, sunX + gx, sunY + gy, pal.sunGlow, 0.22 * (1 - (gd - sunR) / (sunR * 2)));
      }
    }
    for (var sy = -sunR; sy <= sunR; sy++) {
      for (var sx = -sunR; sx <= sunR; sx++) {
        if (sx * sx + sy * sy <= sunR * sunR) put(buf, sunX + sx, sunY + sy, rgb(pal.sun));
      }
    }

    // 3. Nubes finas a la deriva
    var cloudColor = mixColor(pal.skyMid, pal.cloud, 0.62);
    for (var ci = 0; ci < 3; ci++) {
      var span = lw + 120;
      var cx = Math.round(((t * (2.2 + ci * 0.8) + ci * 97) % span) - 60);
      var cy = Math.round(lh * (0.18 + ci * 0.13));
      var cw = 16 + ci * 6;
      for (var k = 0; k < cw; k++) {
        var thick = (k > 3 && k < cw - 4) ? 2 : 1;
        for (var dy = 0; dy < thick; dy++) putMix(buf, cx + k, cy + dy, cloudColor, 0.55);
      }
      putMix(buf, cx + 5, cy - 1, cloudColor, 0.4);
      putMix(buf, cx + cw - 7, cy - 1, cloudColor, 0.4);
    }

    // 4. Monte Fuji (silueta cóncava con nieve en la cima)
    var snowLine = peakY + (horizon - peakY) * 0.38;
    var cLeft = peakX - halfBase;
    var cRight = peakX + halfBase;
    for (var mx = cLeft; mx <= cRight; mx++) {
      var d = mx - peakX;
      var ratio = Math.abs(d) / halfBase;
      if (ratio > 1) continue;
      var colTop = peakY + (horizon - peakY) * (1 - Math.pow(1 - ratio, 1.75));
      var topY = Math.round(colTop);
      for (var my = topY; my <= horizon; my++) {
        var snowEdge = snowLine + (((mx * 5) % 4) === 0 ? 2 : (((mx * 3) % 5) === 0 ? 1 : 0));
        // Dedos de nieve que bajan un poco más por algunas grietas
        if (Math.abs(d) < halfBase * 0.55 && ((mx + 1000) % 7 === 0)) snowEdge += 2;
        var color;
        if (my <= snowEdge) color = (d > halfBase * 0.18 && my > snowLine - 3) ? cSnowShade : cSnow;
        else if (d < -halfBase * 0.10) color = cMount;
        else color = cMountShade;
        // Borde iluminado en la ladera izquierda
        if (my === topY && d < 0) color = cMountRim;
        put(buf, mx, my, color);
      }
    }
    // Destello en la cima
    if (Math.floor(t * 1.5 + 0.5) % 4 === 0) put(buf, peakX, peakY - 1, cSnow);

    // 5. Colinas lejanas y cercanas
    for (var hx = 0; hx < lw; hx++) {
      var farY = horizon - 2 + Math.round(Math.sin(hx * 0.045 + 1.3) * 1.6 + Math.sin(hx * 0.021) * 1.2);
      for (var fy = farY; fy <= horizon; fy++) put(buf, hx, fy, cHillFar);
      var nearY = horizon - 1 + Math.round(Math.sin(hx * 0.06 + 4.1) * 1.2);
      for (var ny = nearY; ny <= horizon + 1; ny++) put(buf, hx, ny, cHillNear);
      for (var gy2 = horizon + 2; gy2 < lh; gy2++) put(buf, hx, gy2, cGround);
    }

    // 6. Bruma / ventisca suave entre la montaña y las colinas
    for (var mi = 0; mi < 2; mi++) {
      var mw = Math.round(lw * 0.28);
      var mx0 = Math.round(((t * (5 + wind * 2.2) + mi * lw * 0.55) % (lw + mw)) - mw);
      var my0 = horizon - 3 - mi * 2;
      for (var q = 0; q < mw; q++) {
        var a = 0.30 * (1 - Math.abs(q - mw / 2) / (mw / 2));
        if (a > 0) {
          putMix(buf, mx0 + q, my0, pal.cloud, a);
          putMix(buf, mx0 + q, my0 + 1, pal.cloud, a * 0.6);
        }
      }
    }

    // 7. Pinos meciéndose con el viento
    var maxTree = Math.max(5, Math.round(lh * 0.46));
    for (var ti = 0; ti < TREES.length; ti++) {
      var tx = Math.round(TREES[ti][0] * lw);
      var th = Math.max(4, Math.round(TREES[ti][1] * maxTree));
      var sway = Math.sin(t * (1.15 + wind * 0.42) + ti * 1.7) * (0.45 + wind * 0.5);
      var baseY = horizon + 1;
      // tronco
      put(buf, tx, baseY, cTrunk);
      put(buf, tx, baseY - 1, cTrunk);
      // copa triangular en capas
      for (var r = 0; r < th; r++) {
        var ty = baseY - 1 - r;
        var half = Math.max(0, Math.round((r + 1) * 0.42));
        var shift = Math.round(sway * (r + 1) / th);
        for (var dx = -half; dx <= half; dx++) {
          var px = tx + dx + shift;
          var isTip = r === th - 1;
          put(buf, px, ty, isTip ? cTreeHi : ((dx === -half && r % 2 === 0) ? cTreeHi : cTree));
        }
        // huecos para dar textura de pino
        if (r > 1 && r % 3 === 1) {
          put(buf, tx + shift, ty, cTree);
        }
      }
    }

    // 8. Líneas de viento ocasionales
    var streakCount = wind > 0 ? 2 : 1;
    for (var si = 0; si < streakCount; si++) {
      var sx0 = Math.round(((t * (26 + wind * 18) + si * lw * 0.5) % (lw + 40)) - 20);
      var sy0 = Math.round(lh * (0.26 + si * 0.22));
      var slen = 7 + wind * 2 + si * 3;
      for (var sl = 0; sl < slen; sl++) putMix(buf, sx0 + sl, sy0, pal.wind, 0.35 * (1 - sl / slen));
    }

    // 9. Nieve suave
    for (var pi = 0; pi < state.particles.length; pi++) {
      var p = state.particles[pi];
      put(buf, Math.round(p.x), Math.round(p.y), cSnowDot);
      if (pi % 4 === 0) putMix(buf, Math.round(p.x) - 1, Math.round(p.y), pal.snowParticle, 0.45);
    }

    state.ctx.putImageData(state.img, 0, 0);
    state.frames++;
  }

  function advance(dt) {
    var wind = clamp(state.wind, 0, 3);
    var vx = 0.6 + wind * 0.55;
    for (var i = 0; i < state.particles.length; i++) {
      var p = state.particles[i];
      p.x += (p.drift + vx) * dt;
      p.y += p.speed * dt;
      if (p.y > state.lh + 1) { p.y = -1; p.x = Math.random() * state.lw; }
      if (p.x > state.lw + 1) p.x -= (state.lw + 2);
    }
  }

  function tick(ts) {
    state.raf = 0;
    if (!state.mounted || !state.enabled || !state.motion || document.hidden) {
      state.running = false;
      return;
    }
    state.running = true;
    if (!state.lastTick) state.lastTick = ts;
    var elapsed = ts - state.lastTick;
    if (elapsed < FRAME_MS - 1) {
      state.raf = window.requestAnimationFrame(tick);
      return;
    }
    var dt = Math.min(elapsed, 250) / 1000;
    state.lastTick = ts;
    state.time += dt;
    advance(dt);
    drawScene();
    state.raf = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (state.raf || state.running) return;
    if (!state.mounted || !state.enabled || !state.motion || document.hidden) return;
    state.lastTick = 0;
    state.raf = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (state.raf) {
      window.cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
    state.running = false;
    state.lastTick = 0;
  }

  function resize() {
    var c = state.canvas;
    if (!c) return;
    var cssW = c.clientWidth || 0;
    var cssH = c.clientHeight || 0;
    state.visible = cssW >= 72 && cssH >= 12;
    if (!state.visible) return;
    var lw = clamp(Math.round(cssW), 48, 960);
    var lh = clamp(Math.round(cssH), 12, 64);
    if (lw !== state.lw || lh !== state.lh) {
      state.lw = lw;
      state.lh = lh;
      c.width = lw;
      c.height = lh;
      state.ctx = c.getContext('2d');
      state.img = state.ctx.createImageData(lw, lh);
      state.buf = new Uint32Array(state.img.data.buffer);
      initParticles();
    }
    drawScene();
  }

  function onWindowFocus() {
    if (state.mounted && state.enabled && state.motion && !document.hidden) startLoop();
  }
  function onWindowBlur() {
    stopLoop();
  }

  function mount(canvas) {
    if (!canvas || state.canvas === canvas) {
      resize();
      startLoop();
      return;
    }
    destroy();
    state.canvas = canvas;
    state.mounted = true;
    resize();
    if (window.ResizeObserver) {
      state.ro = new ResizeObserver(function () { resize(); });
      state.ro.observe(canvas);
    } else {
      window.addEventListener('resize', resize);
    }
    if (!state.focusBound) {
      state.focusBound = true;
      window.addEventListener('focus', onWindowFocus);
      window.addEventListener('blur', onWindowBlur);
    }
    startLoop();
  }

  function destroy() {
    stopLoop();
    if (state.ro) { try { state.ro.disconnect(); } catch (e) {} state.ro = null; }
    state.canvas = null;
    state.ctx = null;
    state.img = null;
    state.buf = null;
    state.mounted = false;
    state.lw = 0;
    state.lh = 0;
  }

  function setEnabled(flag) {
    state.enabled = !!flag;
    if (state.enabled) { resize(); startLoop(); }
    else { stopLoop(); }
  }
  function setMotion(flag) {
    state.motion = !!flag;
    if (state.motion) { startLoop(); }
    else { stopLoop(); resize(); }
  }
  function setTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    if (state.mounted) drawScene();
  }
  function setWind(level) {
    state.wind = clamp(Number(level) || 0, 0, 3);
  }
  function getInfo() {
    return {
      mounted: state.mounted, enabled: state.enabled, motion: state.motion, theme: state.theme, wind: state.wind,
      width: state.lw, height: state.lh, frames: state.frames, running: state.running,
      visible: state.visible, cssWidth: state.canvas ? state.canvas.clientWidth : 0,
    };
  }

  window.KazeFuji = {
    mount: mount,
    destroy: destroy,
    setEnabled: setEnabled,
    setMotion: setMotion,
    setTheme: setTheme,
    setWind: setWind,
    getInfo: getInfo,
  };
})();
