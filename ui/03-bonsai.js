/* KAZE · 03-bonsai.js
 * Fondo animado de un bonsái solitario en pixel art (sin dependencias).
 * API pública: window.KazeBonsai
 *   mount(canvas), setEnabled(bool), setTheme('light'|'dark'),
 *   setWind(0..3), setMotion(bool), gust(), destroy()
 *
 * El lienzo visible se dibuja siempre desde un buffer lógico de ~340–420 px
 * de ancho, escalado con vecino más cercano (imageSmoothingEnabled = false)
 * para que cada píxel sea deliberado.
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var TAU = Math.PI * 2;
  // 15 fps bastan para un vaivén suave y consumen mucho menos GPU que 30 en equipos modestos.
  var FPS = 15;
  var FRAME_MS = 1000 / FPS;
  var MAX_LEAVES = 110;
  var MAX_STREAKS = 64;
  var FIREFLY_COUNT = 20;
  var STAR_COUNT = 68;

  /* ------------------------------------------------------------------ *
   *  Utilidades matemáticas / color
   * ------------------------------------------------------------------ */

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function gauss(x, c, s) { var d = (x - c) / s; return Math.exp(-d * d); }

  function hash2(x, y, seed) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function bayer(x, y) {
    return (BAYER4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
  }

  var _rgbCache = {};
  function rgb(hex) {
    var c = _rgbCache[hex];
    if (c) return c;
    var h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    _rgbCache[hex] = c;
    return c;
  }

  function rgbList(list) {
    var out = new Array(list.length);
    for (var i = 0; i < list.length; i++) out[i] = rgb(list[i]);
    return out;
  }

  function mixRgb(a, b, t) {
    return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function ctx2d(canvas) {
    var c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    return c;
  }

  function putPx(data, W, H, x, y, xyz, a) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    var i = (y * W + x) * 4;
    data[i] = xyz[0];
    data[i + 1] = xyz[1];
    data[i + 2] = xyz[2];
    data[i + 3] = a === undefined ? 255 : a;
  }

  /* Elige un tono de una rampa con dithering ordenado Bayer 4x4. */
  function pickRamp(ramp, value, x, y) {
    var n = ramp.length;
    var v = clamp(value, 0, 1) * (n - 1) + (bayer(x, y) - 0.5) * 0.85;
    var i = Math.round(clamp(v, 0, n - 1));
    return ramp[i];
  }

  /* ------------------------------------------------------------------ *
   *  Paletas (semifrías y claras; versión nocturna fría)
   * ------------------------------------------------------------------ */

  var PALETTES = {
    light: {
      sky: ['#c8dde5', '#d1e3e7', '#d9e8e9', '#e1edec', '#e8f1ef', '#edf4f1', '#f1f6f2'],
      sun: '#f4f8f3',
      glowColor: '#ffffff',
      glowDensity: 0.60,
      farMountain: '#c7d9dc',
      farRim: '#d8e6e6',
      midMountain: '#b3c9cd',
      midRim: '#c6d9da',
      nearMountain: '#9eb8be',
      nearRim: '#b2c9ce',
      mist: '#edf4f2',
      ground: ['#dde6e1', '#d3dfdb', '#c8d6d2', '#bccdca', '#b1c4c2'],
      groundEdge: '#e8eee8',
      mineralLight: '#e9efea',
      mineralDark: '#9aafb0',
      pebble: ['#8fa6a9', '#a8bcbb', '#7c9498', '#c1d0cc', '#b3c4c2'],
      rock: {
        outline: '#4f6a71',
        hi: '#d6e0d9',
        light: '#bacbc6',
        mid: '#a0b5b4',
        dark: '#879fa1',
        deep: '#738c91',
        crack: '#627c82',
        moss: ['#84a18d', '#6b8a79', '#a2baa3']
      },
      trunk: {
        outline: '#1a2c34',
        ramp: ['#22363e', '#2d454d', '#39555a', '#4a686a', '#62817c', '#87a196'],
        moss: ['#6d8f7c', '#8aa893', '#a9c0a6']
      },
      foliage: {
        outline: '#102a29',
        ramp: ['#163431', '#1f453f', '#2a564e', '#3b6b5f', '#548372', '#769e88', '#9cbba1', '#bdd4b7']
      },
      windA: '#ffffff',
      windB: '#9ebbc0',
      leaves: ['#5c8875', '#7ea38d', '#a4bfa6', '#c6d7be', '#e8ece2'],
      shadow: '#2c464e',
      fireflyCenter: '#f4f6bd',
      fireflyMid: '#c5d47e',
      fireflyDim: '#7f9652',
      star: '#ffffff'
    },
    dark: {
      sky: ['#07121c', '#0a1823', '#0e1f2c', '#122634', '#172d3b', '#1b3443', '#1e3846'],
      sun: '#e4f0ec',
      glowColor: '#9dc4ce',
      glowDensity: 0.58,
      farMountain: '#244253',
      farRim: '#345668',
      midMountain: '#1c3647',
      midRim: '#2a4a5c',
      nearMountain: '#152b3a',
      nearRim: '#203d4e',
      mist: '#2a4758',
      ground: ['#1e3441', '#192d39', '#142631', '#101f29', '#0c1922'],
      groundEdge: '#3b5a67',
      mineralLight: '#345260',
      mineralDark: '#08131b',
      pebble: ['#213a46', '#2d4854', '#172c38', '#3d5a65', '#294450'],
      rock: {
        outline: '#08121a',
        hi: '#52727a',
        light: '#3a5963',
        mid: '#2a444f',
        dark: '#1b313d',
        deep: '#132530',
        crack: '#0a161f',
        moss: ['#3e655c', '#31554f', '#5b8672']
      },
      trunk: {
        outline: '#050d13',
        ramp: ['#0b1820', '#10222b', '#173039', '#22414a', '#30575b', '#4e7978'],
        moss: ['#31574f', '#447266', '#618c78']
      },
      foliage: {
        outline: '#051516',
        ramp: ['#0a2021', '#0f2d2c', '#163a37', '#204b44', '#2d5f53', '#3e7562', '#568a72', '#76a189']
      },
      windA: '#d6e8ec',
      windB: '#8fb3bf',
      leaves: ['#3f6e60', '#578673', '#75a086', '#9bbba0', '#d3e0cb'],
      shadow: '#030b12',
      fireflyCenter: '#f4f6bd',
      fireflyMid: '#c5d47e',
      fireflyDim: '#7f9652',
      star: '#dcebed'
    }
  };
  PALETTES.light.rockRamp = rgbList([PALETTES.light.rock.deep, PALETTES.light.rock.dark, PALETTES.light.rock.mid, PALETTES.light.rock.light, PALETTES.light.rock.hi]);
  PALETTES.dark.rockRamp = rgbList([PALETTES.dark.rock.deep, PALETTES.dark.rock.dark, PALETTES.dark.rock.mid, PALETTES.dark.rock.light, PALETTES.dark.rock.hi]);
  ['light', 'dark'].forEach(function (k) {
    var p = PALETTES[k];
    p.rockRamp = rgbList([p.rock.deep, p.rock.dark, p.rock.mid, p.rock.light, p.rock.hi]);
    p.trunkRamp = rgbList(p.trunk.ramp);
    p.trunkMoss = rgbList(p.trunk.moss);
    p.foliageRamp = rgbList(p.foliage.ramp);
    p.foliageOutline = rgb(p.foliage.outline);
    p.trunkOutline = rgb(p.trunk.outline);
    p.rockOutline = rgb(p.rock.outline);
    p.rockMoss = rgbList(p.rock.moss);
    p.leafRamp = rgbList(p.leaves);
    p.skyRamp = rgbList(p.sky);
    p.groundRamp = rgbList(p.ground);
    p.pebbleRamp = rgbList(p.pebble);
    p.mistRgb = rgb(p.mist);
    p.rockCrack = rgb(p.rock.crack);
    p.mineralLightRgb = rgb(p.mineralLight);
    p.mineralDarkRgb = rgb(p.mineralDark);
    p.groundEdgeRgb = rgb(p.groundEdge);
    p.glowRgb = rgb(p.glowColor);
    p.sunRgb = rgb(p.sun);
    p.farRgb = rgb(p.farMountain);
    p.farRimRgb = rgb(p.farRim);
    p.midRgb = rgb(p.midMountain);
    p.midRimRgb = rgb(p.midRim);
    p.nearRgb = rgb(p.nearMountain);
    p.nearRimRgb = rgb(p.nearRim);
    p.windARgb = rgb(p.windA);
    p.windBRgb = rgb(p.windB);
    p.hazeMidRgb = mixRgb(p.midRgb, p.mistRgb, 0.55);
    p.hazeFarRgb = mixRgb(p.farRgb, p.mistRgb, 0.55);
  });

  /* ------------------------------------------------------------------ *
   *  Geometría del árbol (coordenadas relativas a TX / B)
   * ------------------------------------------------------------------ */

  var TRUNK_PTS = [
    [-1, 2, 6.4], [-2, -3, 6.2], [-5, -9, 5.8], [-11, -17, 5.2], [-15, -26, 4.7],
    [-12, -35, 4.4], [-5, -41, 4.2], [2, -48, 3.9], [2, -57, 3.6], [-4, -65, 3.4],
    [-9, -74, 3.1], [-6, -84, 2.8], [1, -92, 2.55], [4, -102, 2.3], [6, -112, 2.1],
    [8, -121, 1.8]
  ];

  var BRANCHES = [
    { pts: [[-2, -94], [-8, -98], [-14, -101]], r0: 2.4, r1: 1.5 },
    { pts: [[4, -100], [12, -99], [19, -95]], r0: 2.4, r1: 1.5 },
    { pts: [[-6, -75], [-12, -80], [-18, -79], [-22, -78]], r0: 2.5, r1: 1.4 },
    { pts: [[-7, -59], [-14, -63], [-21, -60]], r0: 2.6, r1: 1.5 },
    { pts: [[-2, -70], [8, -73], [18, -71], [24, -69]], r0: 2.6, r1: 1.5 },
    { pts: [[2, -49], [10, -51], [17, -48]], r0: 2.4, r1: 1.4 }
  ];

  var ROOTS = [
    { pts: [[-2, -1], [-10, -4], [-18, -3], [-24, 1]], r0: 2.4, r1: 0.9 },
    { pts: [[0, 0], [7, -3], [15, -2], [22, 1]], r0: 2.3, r1: 0.9 },
    { pts: [[-1, 1], [1, 4], [-2, 7], [-6, 8]], r0: 2.2, r1: 0.8 },
    { pts: [[-4, -1], [-11, 3], [-15, 7]], r0: 2.0, r1: 0.8 }
  ];

  var PAD_SPECS = [
    { dx: 8, dy: -124, rx: 14.5, ry: 7.2, phase: 0.4, amp: 1.00, bias: 0.10, seed: 1101 },
    { dx: -15, dy: -104, rx: 15.5, ry: 7.3, phase: 1.9, amp: 0.95, bias: 0.05, seed: 2203 },
    { dx: 22, dy: -94, rx: 14.5, ry: 7.3, phase: 3.2, amp: 1.05, bias: 0.02, seed: 3307 },
    { dx: -24, dy: -77, rx: 13.0, ry: 6.4, phase: 4.4, amp: 0.85, bias: -0.02, seed: 4409 },
    { dx: -20, dy: -58, rx: 12.5, ry: 6.0, phase: 5.4, amp: 0.90, bias: -0.06, seed: 5501 },
    { dx: 25, dy: -68, rx: 14.0, ry: 6.9, phase: 2.5, amp: 1.00, bias: 0.0, seed: 6607 },
    { dx: 17, dy: -47, rx: 11.0, ry: 5.2, phase: 6.1, amp: 0.95, bias: -0.04, seed: 7703 }
  ];

  var PAD_DRAW_ORDER = [4, 5, 3, 6, 1, 2, 0];

  function groundTopAt(x, B) {
    return B - 3 + Math.round(1.1 * Math.sin(x * 0.045 + 0.4) + 0.7 * Math.sin(x * 0.12 + 1.7));
  }

  function orbYFor(H) {
    return Math.max(46, Math.round(H * 0.19));
  }

  function buildTrunkPixels(W, H, TX, B) {
    // Muestrea tronco, ramas y raíces con Catmull-Rom en pasos de 0.75 px.
    var samples = [];
    function addPolyline(pts, r0, r1, useOwnRadius) {
      var abs = [];
      for (var j = 0; j < pts.length; j++) abs.push({ x: TX + pts[j][0], y: B + pts[j][1], r: pts[j][2] || 0 });
      var n = abs.length;
      for (var s = 0; s < n - 1; s++) {
        var p0 = abs[s === 0 ? 0 : s - 1];
        var p1 = abs[s];
        var p2 = abs[s + 1];
        var p3 = abs[s + 2 < n ? s + 2 : n - 1];
        var segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        var steps = Math.max(2, Math.ceil(segLen / 0.75));
        for (var k = 0; k < steps; k++) {
          var u = k / steps, u2 = u * u, u3 = u2 * u;
          var x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);
          var y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);
          var tt = (s + u) / (n - 1);
          var r = useOwnRadius ? lerp(p1.r, p2.r, u) : lerp(r0, r1, tt);
          samples.push({ x: x, y: y, r: r, t: tt });
        }
      }
    }
    addPolyline(TRUNK_PTS, 0, 0, true);
    for (var b = 0; b < BRANCHES.length; b++) addPolyline(BRANCHES[b].pts, BRANCHES[b].r0, BRANCHES[b].r1, false);
    for (var q = 0; q < ROOTS.length; q++) addPolyline(ROOTS[q].pts, ROOTS[q].r0, ROOTS[q].r1, false);

    var pixels = [];
    var minX = Math.max(0, Math.floor(TX - 36));
    var maxX = Math.min(W - 1, Math.ceil(TX + 36));
    var minY = Math.max(0, Math.floor(B - 130));
    var maxY = Math.min(H - 1, Math.ceil(B + 12));
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var px = x + 0.5, py = y + 0.5;
        var bestRel = 1e9, best = null;
        for (var si = 0; si < samples.length; si++) {
          var sp = samples[si];
          var dx = px - sp.x, dy = py - sp.y;
          var dist2 = dx * dx + dy * dy;
          if (dist2 > (sp.r + 1.2) * (sp.r + 1.2)) continue;
          var dist = Math.sqrt(dist2);
          var rel = dist / sp.r;
          if (rel < bestRel) {
            bestRel = rel;
            best = { dist: dist, rel: rel, sp: sp, dx: dx, dy: dy };
          }
        }
        if (best && best.rel <= 1.0) {
          var inv = best.dist > 0.0001 ? 1 / best.dist : 0;
          var nnx = best.dx * inv;
          var nny = best.dy * inv;
          pixels.push({
            x: x, y: y,
            rel: best.rel,
            r: best.sp.r,
            t: best.sp.t,
            nx: nnx,
            ny: nny,
            lit: nnx * -0.55 + nny * -0.75
          });
        }
      }
    }
    return pixels;
  }

  /* ------------------------------------------------------------------ *
   *  Capas estáticas: cielo, montañas, suelo, roca
   * ------------------------------------------------------------------ */

  function buildBackground(theme, W, H, TX, B) {
    var pal = PALETTES[theme];
    var canvas = makeCanvas(W, H);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(W, H);
    var data = img.data;
    var x, y, i;

    // 1) Cielo en bandas suaves con dithering ordenado.
    var sky = pal.skyRamp;
    var skyN = sky.length;
    var skyBottom = Math.max(40, B - 20);
    for (y = 0; y < H; y++) {
      var sy = clamp(y / skyBottom, 0, 1) * (skyN - 1);
      for (x = 0; x < W; x++) {
        var sv = sy + (bayer(x, y) - 0.5) * 0.9;
        var idx = Math.round(clamp(sv, 0, skyN - 1));
        putPx(data, W, H, x, y, sky[idx], 255);
      }
    }

    // 2) Sol / luna.
    var orbX = TX + 40;
    var orbY = orbYFor(H);
    var orbR = 8;
    for (y = orbY - orbR - 2; y <= orbY + orbR + 2; y++) {
      for (x = orbX - orbR - 2; x <= orbX + orbR + 2; x++) {
        var od = Math.hypot(x - orbX, y - orbY);
        if (od <= orbR) {
          if (theme === 'dark') {
            // cráteres muy sutiles
            var cr = hash2(x, y, 301);
            if ((Math.hypot(x - (orbX - 2.5), y - (orbY - 1.5)) < 2.1) || (Math.hypot(x - (orbX + 2.5), y - (orbY + 2.5)) < 1.5) || (Math.hypot(x - (orbX - 0.5), y - (orbY + 3.8)) < 1.2)) {
              putPx(data, W, H, x, y, rgb('#c6dadb'), 255);
            } else if (cr > 0.82) {
              putPx(data, W, H, x, y, rgb('#d3e3e2'), 255);
            } else {
              putPx(data, W, H, x, y, pal.sunRgb, 255);
            }
          } else {
            putPx(data, W, H, x, y, pal.sunRgb, 255);
          }
        } else if (od <= orbR + 1.2 && bayer(x, y) < 0.55) {
          putPx(data, W, H, x, y, pal.sunRgb, 255);
        }
      }
    }

    // 3) Montañas lejanas (3 capas) y bruma de horizonte en bandas limpias.
    var farBase = B - 13;
    var midBase = B - 11;
    var nearBase = B - 2;
    var xnScale = 400 / W;
    for (x = 0; x < W; x++) {
      var xn = x * xnScale;
      var jagF = Math.round(Math.sin(x * 0.41 + 1.3) * 0.8 + Math.sin(x * 0.17) * 1.1);
      var rf = Math.round(B - 24 - (33 * gauss(xn, 66, 48) + 16 * gauss(xn, 146, 30) + 25 * gauss(xn, 224, 42) + 13 * gauss(xn, 318, 38))) + jagF;
      for (y = clamp(rf, 0, H - 1); y <= farBase; y++) {
        var colF = y === rf ? pal.farRimRgb : pal.farRgb;
        putPx(data, W, H, x, y, colF, 255);
      }
    }
    for (x = 0; x < W; x++) {
      var xn2 = x * xnScale;
      var jagM = Math.round(Math.sin(x * 0.37 + 0.4) * 0.8 + Math.cos(x * 0.15 + 1) * 1.0);
      var rm = Math.round(B - 16 - (22 * gauss(xn2, 20, 46) + 27 * gauss(xn2, 108, 36) + 14 * gauss(xn2, 182, 28) + 19 * gauss(xn2, 356, 44))) + jagM;
      for (y = clamp(rm, 0, H - 1); y <= midBase; y++) {
        var colM = y === rm ? pal.midRimRgb : pal.midRgb;
        putPx(data, W, H, x, y, colM, 255);
      }
    }
    // Bruma de horizonte: dos bandas planas muy suaves (sin ruido de dithering).
    var hazeTop = B - 12;
    var hazeMid = B - 8;
    for (y = hazeTop; y < B - 2; y++) {
      var hzCol = y < hazeMid ? pal.hazeMidRgb : pal.mistRgb;
      for (x = 0; x < W; x++) putPx(data, W, H, x, y, hzCol, 255);
    }
    // Colinas cercanas, bajas y apenas insinuadas sobre la bruma.
    for (x = 0; x < W; x++) {
      var xn3 = x * xnScale;
      var jagN = Math.round(Math.sin(x * 0.33 + 2.1) * 0.6 + Math.sin(x * 0.12) * 0.7);
      var rn = Math.round(B - 7 - (7 * gauss(xn3, 46, 42) + 5 * gauss(xn3, 138, 32) + 6 * gauss(xn3, 350, 38))) + jagN;
      for (y = clamp(rn, 0, H - 1); y <= nearBase; y++) {
        var colN = y === rn ? pal.nearRimRgb : pal.nearRgb;
        putPx(data, W, H, x, y, colN, 255);
      }
    }

    // 4) Suelo mineral.
    var groundRamp = pal.groundRamp;
    var groundN = groundRamp.length;
    for (x = 0; x < W; x++) {
      var gt = groundTopAt(x, B);
      for (y = Math.max(0, gt); y < H; y++) {
        var depth = y - gt;
        var gv = depth / 44;
        var gcol;
        if (depth === 0) {
          gcol = pal.groundEdgeRgb;
        } else {
          gcol = pickRamp(groundRamp, gv, x, y);
          // vetas minerales muy suaves
          var vein = Math.sin(x * 0.028 + y * 0.17 + Math.sin(x * 0.012) * 2.2);
          if (depth > 7 && Math.abs(vein) < 0.045 && bayer(x, y) < 0.62) gcol = pal.mineralLightRgb;
          if (depth > 15 && Math.abs(vein + 0.075) < 0.028 && bayer(x, y) < 0.55) gcol = pal.mineralDarkRgb;
          // borde superior iluminado
          if (depth === 1) gcol = pal.groundEdgeRgb;
        }
        putPx(data, W, H, x, y, gcol, 255);
      }
    }

    // 5) Guijarros y motas minerales.
    var rng = makeRng(90210);
    for (i = 0; i < 46; i++) {
      var px = Math.floor(rng() * W);
      var depthFrac = Math.pow(rng(), 1.35);
      var py = Math.floor((B - 3) + 5 + depthFrac * (H - (B - 3) - 8));
      if (py >= H - 1) py = H - 2;
      var sizeW = 1 + Math.floor(rng() * (2 + depthFrac * 5));
      var sizeH = sizeW > 4 ? 2 : (rng() > 0.72 ? 2 : 1);
      var pc = pal.pebbleRamp[Math.floor(rng() * pal.pebbleRamp.length)];
      var pcHi = pal.mineralLightRgb;
      for (var yy = 0; yy < sizeH; yy++) {
        for (var xx = 0; xx < sizeW - (yy > 0 ? 1 : 0); xx++) {
          var c2 = yy === 0 && xx < Math.max(1, sizeW - 2) ? pcHi : pc;
          putPx(data, W, H, px + xx, py + yy, c2, 255);
        }
      }
      if (sizeW > 2) putPx(data, W, H, px + 1, py + sizeH, pal.mineralDarkRgb, 255);
    }
    // motas finas
    for (i = 0; i < 90; i++) {
      var mx = Math.floor(rng() * W);
      var my = Math.floor((B - 2) + rng() * (H - (B - 2)));
      putPx(data, W, H, mx, my, rng() > 0.5 ? pal.mineralLightRgb : pal.mineralDarkRgb, 255);
    }

    // 6) Roca monolítica vertical.
    drawRock(data, W, H, TX, B, pal);

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function drawRock(data, W, H, TX, B, pal) {
    var top = B - 40;
    var bot = B + 16;
    var y, x;
    // Pequeñas piedras satélite que anclan el monolito al suelo mineral.
    drawBoulder(data, W, H, TX + 23, B + 10, 7, 4, pal, 131);
    drawBoulder(data, W, H, TX - 33, B + 9, 6, 3, pal, 137);
    drawBoulder(data, W, H, TX + 35, B + 12, 4, 2, pal, 139);

    for (y = Math.max(0, top); y <= Math.min(H - 1, bot); y++) {
      var ty = (y - top) / (bot - top);
      var lx = TX - 9 - 22 * smooth(clamp(ty * 1.15, 0, 1));
      var rx = TX - 4 + 23 * smooth(clamp((ty - 0.02) * 1.08, 0, 1));
      lx += Math.sin(y * 0.55) * 0.9 + Math.sin(y * 0.23 + 1) * 0.9;
      rx += Math.sin(y * 0.5 + 1.3) * 1.0 + Math.cos(y * 0.19) * 0.8;
      lx = Math.round(lx);
      rx = Math.round(rx);
      if (y === top) { lx += 3; rx -= 3; }
      else if (y === top + 1) { lx += 2; rx -= 2; }
      else if (y === top + 2) { lx += 1; rx -= 1; }
      for (x = lx; x <= rx; x++) {
        var col;
        if (x === lx || x === rx || y === top || y === bot) {
          col = pal.rockOutline;
        } else {
          var split = lx + (rx - lx) * 0.52 + Math.sin(y * 0.31) * 1.4;
          var hnoise = hash2(x, y, 91) - 0.5;
          var v;
          if (x < split) {
            var u = (x - lx) / Math.max(1, split - lx);
            v = 0.90 - 0.38 * u + hnoise * 0.12 - 0.10 * ty;
          } else {
            var u2 = (x - split) / Math.max(1, rx - split);
            v = 0.48 - 0.34 * u2 + hnoise * 0.12 - 0.06 * ty;
          }
          if (y - top < 3) v += 0.14;
          // facetas: arista vertical suave en el lado iluminado
          var ridgeX = lx + (split - lx) * (0.38 + 0.12 * Math.sin(y * 0.22));
          if (Math.abs(x - ridgeX) < 0.6 && y > top + 4) v += 0.12;
          // estratos / grietas
          var strata1 = top + 14 + Math.sin(x * 0.26 + TX) * 1.3;
          var strata2 = top + 31 + Math.sin(x * 0.21 + 2 + TX) * 1.6;
          if (Math.abs(y - strata1) < 0.55 || Math.abs(y - strata2) < 0.55) v -= 0.34;
          var cxk = TX - 22 + Math.sin(y * 0.5) * 1.2;
          if (y > top + 9 && y < bot - 5 && Math.abs(x - cxk) < 0.55 && ty > 0.2) v -= 0.30;
          // motas minerales
          var fh = hash2(x, y, 93);
          if (fh > 0.9 && y > top + 3) v += 0.20;
          if (fh < 0.055 && y > top + 3) v -= 0.18;
          // musgo en la base y pequeñas manchas arriba a la izquierda
          var mossH = hash2(x, y, 95);
          var baseMoss = clamp((y - (bot - 9)) / 9, 0, 1);
          if (mossH < baseMoss * 0.62 || (y < top + 5 && x < TX - 6 && mossH > 0.84)) {
            col = mossH > 0.3 ? pal.rockMoss[1] : pal.rockMoss[0];
          } else {
            col = pickRamp(pal.rockRamp, v, x, y);
          }
        }
        putPx(data, W, H, x, y, col, 255);
      }
    }
  }

  function drawBoulder(data, W, H, cx, cy, rw, rh, pal, seed) {
    var y, x;
    for (y = -rh - 1; y <= rh + 1; y++) {
      for (x = -rw - 1; x <= rw + 1; x++) {
        var q = (x * x) / (rw * rw) + (y * y) / (rh * rh);
        if (q > 1.05) continue;
        var px = cx + x, py = cy + y;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        var edge = q > 0.72;
        var col;
        if (edge) col = pal.rockOutline;
        else {
          var v = 0.72 - 0.32 * (x / rw) - 0.34 * (y / rh) + (hash2(px, py, seed) - 0.5) * 0.12;
          col = pickRamp(pal.rockRamp, v, px, py);
        }
        putPx(data, W, H, px, py, col, 255);
      }
    }
  }

  /* ------------------------------------------------------------------ *
   *  Tronco, ramas, raíces
   * ------------------------------------------------------------------ */

  function buildTrunkLayer(theme, W, H, TX, B, trunkPixels) {
    var pal = PALETTES[theme];
    var canvas = makeCanvas(W, H);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(W, H);
    var data = img.data;
    var ramp = pal.trunkRamp;
    var moss = pal.trunkMoss;
    var rampN = ramp.length;
    for (var i = 0; i < trunkPixels.length; i++) {
      var p = trunkPixels[i];
      var x = p.x, y = p.y;
      var col;
      var outlineLimit = p.r >= 3.2 ? 0.82 : (p.r >= 2.1 ? 0.89 : 1.5);
      if (p.rel > outlineLimit + p.lit * 0.03) {
        col = pal.trunkOutline;
      } else {
        var s = 0.5 + 0.5 * p.lit;
        s = s * 0.92 + 0.04;
        // surcos de corteza
        var ridge = Math.sin(p.t * 0.19 + Math.atan2(p.ny, p.nx) * 2.4 + Math.sin(p.t * 0.07) * 1.8);
        if (p.r > 2.5 && ridge > 0.55 && p.rel < 0.82) s -= 0.17;
        if (p.r > 2.5 && ridge < -0.78 && p.rel < 0.86) s += 0.08;
        // musgo / liquen
        var mossP = 0;
        if (p.ny < -0.2) mossP += 0.13;
        if (p.ny < -0.55) mossP += 0.12;
        if (y > B - 15 && y < B + 5) mossP += 0.24 * (1 - Math.abs(y - (B - 2)) / 15);
        if (p.rel > 0.86) mossP *= 0.35;
        var mh = hash2(x, y, 71);
        if (mh < mossP) {
          col = hash2(x, y, 72) > 0.5 ? moss[1] : moss[0];
        } else {
          var vv = clamp(s, 0, 1) * (rampN - 1) + (bayer(x, y) - 0.5) * 0.9;
          col = ramp[Math.round(clamp(vv, 0, rampN - 1))];
        }
      }
      putPx(data, W, H, x, y, col, 255);
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /* ------------------------------------------------------------------ *
   *  Follaje: placas de copa densas + mechones colgantes
   * ------------------------------------------------------------------ */

  function buildPadSprite(spec, theme) {
    var pal = PALETTES[theme];
    var ramp = pal.foliageRamp;
    var rampN = ramp.length;
    var rx = spec.rx, ry = spec.ry;
    var margin = 6;
    var w = Math.ceil(rx + margin) * 2 + 1;
    var h = Math.ceil(ry + margin) * 2 + 1;
    var cx = Math.floor(w / 2);
    var cy = Math.floor(h / 2);
    var canvas = makeCanvas(w, h);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(w, h);
    var data = img.data;
    var rng = makeRng(spec.seed);
    var jitter = function (v) { return (rng() - 0.5) * v; };

    // Cinco masas superpuestas: tres bultos superiores, dos laterales y una
    // base ancha y algo plana, para que cada copa parezca un bonsái frondoso.
    var lobes = [
      { cx: -0.60 * rx + jitter(rx * 0.10), cy: 0.13 * ry + jitter(ry * 0.16), rx: (0.44 + rng() * 0.08) * rx, ry: (0.68 + rng() * 0.10) * ry },
      { cx: -0.24 * rx + jitter(rx * 0.10), cy: -0.15 * ry + jitter(ry * 0.12), rx: (0.52 + rng() * 0.08) * rx, ry: (0.84 + rng() * 0.10) * ry },
      { cx: 0.18 * rx + jitter(rx * 0.10), cy: -0.17 * ry + jitter(ry * 0.12), rx: (0.54 + rng() * 0.08) * rx, ry: (0.86 + rng() * 0.10) * ry },
      { cx: 0.58 * rx + jitter(rx * 0.10), cy: 0.12 * ry + jitter(ry * 0.16), rx: (0.44 + rng() * 0.08) * rx, ry: (0.70 + rng() * 0.10) * ry },
      { cx: 0.02 * rx + jitter(rx * 0.08), cy: 0.24 * ry + jitter(ry * 0.06), rx: (0.92 + rng() * 0.06) * rx, ry: (0.56 + rng() * 0.08) * ry }
    ];
    var lobeTone = [0.02, 0.07, 0.10, -0.01, -0.06];

    var mask = new Uint8Array(w * h);
    var x, y, i;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var dx = x - cx, dy = y - cy;
        var bestQ = 1e9, bestLobe = 0;
        for (i = 0; i < lobes.length; i++) {
          var L = lobes[i];
          var ex = (dx - L.cx) / L.rx;
          var ey = (dy - L.cy) / L.ry;
          var q = ex * ex + ey * ey;
          if (q < bestQ) { bestQ = q; bestLobe = i; }
        }
        // Borde superior más irregular (agujas que sobresalen); base más limpia.
        var edge = 1 + (hash2(x, y, spec.seed + 5) - 0.5) * (dy < 0 ? 0.32 : 0.22);
        if (bestQ <= edge) {
          mask[y * w + x] = 1;
          var qq = Math.sqrt(Math.min(bestQ, 1.3));
          // luz desde arriba-izquierda, cada lóbulo con su propio relieve
          var v = 0.50 + spec.bias + lobeTone[bestLobe]
            - 0.34 * (dy / ry)
            - 0.16 * (dx / rx)
            - 0.10 * (qq - 0.55)
            + (hash2(x, y, spec.seed + 17) - 0.5) * 0.16;
          if (dy / ry < -0.5 && dx / rx < 0.25) v += 0.09;
          if (dy / ry > 0.5) v -= 0.08;
          // pequeñas hendiduras entre matas
          var crease = hash2(x, y, spec.seed + 29);
          if (crease > 0.92) v -= 0.13;
          else if (crease < 0.055) v += 0.08;
          var c = pickRamp(ramp, v, x, y);
          putPx(data, w, h, x, y, c, 255);
        }
      }
    }
    // Contorno inferior/derecho y perfil oscuro deliberado.
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        if (mask[y * w + x]) {
          var bottom = (y + 1 >= h) || !mask[(y + 1) * w + x];
          var right = (x + 1 >= w) || !mask[y * w + x + 1];
          var topEdge = (y - 1 < 0) || !mask[(y - 1) * w + x];
          if (bottom || right) {
            var cur = data[(y * w + x) * 4];
            // solo oscurece si no es ya un tono muy oscuro
            if (cur > ramp[0][0] || hash2(x, y, spec.seed + 41) > 0.25) {
              putPx(data, w, h, x, y, ramp[hash2(x, y, spec.seed + 43) > 0.35 ? 0 : 1], 255);
            }
          } else if (topEdge) {
            var cur2 = data[(y * w + x) * 4];
            if (hash2(x, y, spec.seed + 47) > 0.55 && cur2 < ramp[rampN - 2][0]) {
              putPx(data, w, h, x, y, ramp[rampN - 2], 255);
            }
          }
        } else {
          var nearMask = (x > 0 && mask[y * w + x - 1]) || (y > 0 && mask[(y - 1) * w + x]) ||
            (x + 1 < w && mask[y * w + x + 1]) || (y + 1 < h && mask[(y + 1) * w + x]);
          if (nearMask) putPx(data, w, h, x, y, pal.foliageOutline, 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // Mechones colgantes (pequeños grupos de hojas que siguen el viento con retraso).
    var tufts = [];
    var tuftCount = rx > 13 ? 3 : 2;
    for (i = 0; i < tuftCount; i++) {
      var tw = 5, th = 4;
      var tc = makeCanvas(tw, th);
      var tctx = ctx2d(tc);
      var timg = tctx.createImageData(tw, th);
      var tdata = timg.data;
      var ox = Math.round(lerp(-0.45, 0.45, (i + 0.5) / tuftCount) * rx + (rng() - 0.5) * 2);
      var oy = Math.round(ry * (0.55 + rng() * 0.32));
      // patrón de hojitas 3x2 / 4x2
      var baseIdx = 3 + Math.floor(rng() * 3);
      putPx(tdata, tw, th, 2, 0, ramp[Math.min(rampN - 1, baseIdx + 1)], 255);
      putPx(tdata, tw, th, 1, 1, ramp[Math.min(rampN - 1, baseIdx + 1)], 255);
      putPx(tdata, tw, th, 2, 1, ramp[Math.min(rampN - 1, baseIdx + 2)], 255);
      putPx(tdata, tw, th, 3, 1, ramp[baseIdx], 255);
      putPx(tdata, tw, th, 2, 2, ramp[Math.max(0, baseIdx - 1)], 255);
      putPx(tdata, tw, th, 1, 2, ramp[baseIdx], 255);
      putPx(tdata, tw, th, 2, 3, pal.foliageOutline, 255);
      putPx(tdata, tw, th, 3, 2, pal.foliageOutline, 255);
      tctx.putImageData(timg, 0, 0);
      tufts.push({ canvas: tc, ox: ox, oy: oy, phase: rng() * TAU, amp: 0.45 + rng() * 0.35 });
    }

    return { canvas: canvas, w: w, h: h, cx: cx, cy: cy, tufts: tufts, spec: spec };
  }

  /* ------------------------------------------------------------------ *
   *  Sombra, halo y hierba
   * ------------------------------------------------------------------ */

  function buildShadow(theme) {
    var w = 124, h = 34;
    var cx = w / 2, cy = h / 2;
    var canvas = makeCanvas(w, h);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(w, h);
    var data = img.data;
    var col = rgb(PALETTES[theme].shadow);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var ex = (x - cx) / 52, ey = (y - cy) / 9.5;
        var q = ex * ex + ey * ey;
        if (q < 1) {
          var dens = Math.pow(1 - q, 0.75);
          if (bayer(x, y) < dens * 0.92) putPx(data, w, h, x, y, col, 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: canvas, w: w, h: h };
  }

  function buildGlow(theme) {
    var r = theme === 'dark' ? 44 : 40;
    var size = r * 2 + 1;
    var pal = PALETTES[theme];
    var canvas = makeCanvas(size, size);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(size, size);
    var data = img.data;
    var col = pal.glowRgb;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var d = Math.hypot(x - r, y - r) / r;
        if (d < 1) {
          // Halo en anillos suaves cuantizados (aspecto pixel art, sin ruido).
          var a = Math.pow(1 - d, 2.1) * pal.glowDensity;
          a = Math.round(a * 8) / 8;
          if (a > 0.04) putPx(data, size, size, x, y, col, Math.round(a * 255));
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: canvas, r: r };
  }

  function buildGrassTuft(theme, seed) {
    var w = 9, h = 8;
    var pal = PALETTES[theme];
    var ramp = pal.foliageRamp;
    var canvas = makeCanvas(w, h);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(w, h);
    var data = img.data;
    var rng = makeRng(seed);
    // Cinco briznas que se abren en abanico; las puntas son más claras.
    for (var b = 0; b < 5; b++) {
      var bx = 2 + b + (rng() > 0.5 ? 1 : 0);
      var bh = 4 + Math.floor(rng() * 4);
      var spread = b - 2;
      for (var k = 0; k < bh; k++) {
        var x = clamp(bx + Math.round(spread * (k / bh) * 0.9), 0, w - 1);
        var y = h - 1 - k;
        var shade = clamp(2 + Math.floor(k * 0.65) + (spread < 0 ? 1 : 0), 0, ramp.length - 1);
        putPx(data, w, h, x, y, ramp[shade], 255);
      }
    }
    putPx(data, w, h, 4, h - 1, pal.foliageOutline, 255);
    putPx(data, w, h, 3, h - 1, pal.foliageOutline, 255);
    putPx(data, w, h, 5, h - 1, pal.foliageOutline, 255);
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  /* ------------------------------------------------------------------ *
   *  Niebla animada (azulejos sin costuras)
   * ------------------------------------------------------------------ */

  function buildFogTile(theme, W, height, strength, seed) {
    var col = theme === 'dark' ? rgb('#a3c4cf') : rgb('#f7faf8');
    var canvas = makeCanvas(W, height);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(W, height);
    var data = img.data;
    for (var y = 0; y < height; y++) {
      var env = Math.cos(((y + 0.5) / height - 0.5) * Math.PI);
      env = Math.pow(clamp(env, 0, 1), 1.55);
      for (var x = 0; x < W; x++) {
        var a = TAU * x / W;
        var v1 = 0.5 + 0.5 * Math.sin(a * 2 + seed * 0.7 + 0.95 * Math.sin(y * 0.25 + seed));
        var v2 = 0.5 + 0.5 * Math.sin(a * 3 + 2.1 + seed * 1.3 + 0.70 * Math.sin(y * 0.33 + 1.0));
        var v3 = 0.5 + 0.5 * Math.sin(a * 5 + 4.0 + y * 0.11 - seed);
        var wisp = v1 * 0.55 + v2 * 0.30 + v3 * 0.15;
        wisp = smooth(clamp((wisp - 0.30) / 0.62, 0, 1));
        var alpha = wisp * env * strength;
        if (alpha > 0.012) putPx(data, W, height, x, y, col, Math.round(clamp(alpha, 0, 1) * 255));
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: canvas, w: W, h: height };
  }

  /* ------------------------------------------------------------------ *
   *  Construcción de la escena (por tema y tamaño lógico)
   * ------------------------------------------------------------------ */

  function buildScene(theme, W, H) {
    var B = H - 38;
    var TX = Math.round(W * 0.705);
    var pal = PALETTES[theme];

    var bg = buildBackground(theme, W, H, TX, B);
    var trunkPixels = buildTrunkPixels(W, H, TX, B);
    var trunk = buildTrunkLayer(theme, W, H, TX, B, trunkPixels);

    var pads = [];
    for (var i = 0; i < PAD_SPECS.length; i++) {
      var sp = PAD_SPECS[i];
      var sprite = buildPadSprite(sp, theme);
      pads.push({
        sprite: sprite,
        ax: TX + sp.dx,
        ay: B + sp.dy,
        spec: sp
      });
    }

    var shadow = buildShadow(theme);
    var glow = buildGlow(theme);
    var orbX = TX + 40;
    var orbY = orbYFor(H);

    var fogK = theme === 'dark' ? 0.80 : 1.0;
    var fogHigh = buildFogTile(theme, W, 28, 0.48 * fogK, 1.7);
    var fogMid = buildFogTile(theme, W, 34, 0.60 * fogK, 3.1);
    var fogLow = buildFogTile(theme, W, 24, 0.46 * fogK, 5.3);

    var grass = [];
    var grassSpecs = [
      [-33, 1], [-22, 2], [-10, 3], [3, 4], [15, 5], [28, 6], [36, 7]
    ];
    for (var g = 0; g < grassSpecs.length; g++) {
      var gx = TX + grassSpecs[g][0];
      if (gx < 4 || gx > W - 10) continue;
      grass.push({
        canvas: buildGrassTuft(theme, 500 + g * 13),
        x: gx,
        y: groundTopAt(gx, B) - 7,
        phase: grassSpecs[g][0] * 0.37 + 0.8,
        amp: 0.55 + (g % 3) * 0.12
      });
    }
    // Dos matas extra en la zona izquierda, discretas.
    var extraGrass = [Math.round(W * 0.085), Math.round(W * 0.46)];
    for (var eg = 0; eg < extraGrass.length; eg++) {
      var ex = extraGrass[eg];
      grass.push({
        canvas: buildGrassTuft(theme, 800 + eg * 17),
        x: ex,
        y: groundTopAt(ex, B) - 7,
        phase: 2.2 + eg * 1.9,
        amp: 0.5
      });
    }

    // Estrellas (solo oscuro).
    var stars = [];
    var srng = makeRng(13579);
    for (var s = 0; s < STAR_COUNT; s++) {
      var sx = 4 + srng() * (W - 8);
      var sy = 4 + srng() * (B - 54);
      if (Math.hypot(sx - orbX, sy - orbY) < 26) continue;
      stars.push({
        x: Math.round(sx), y: Math.round(sy),
        base: 0.35 + srng() * 0.65,
        speed: 0.5 + srng() * 1.7,
        phase: srng() * TAU,
        bright: srng() > 0.82,
        col: srng() > 0.75 ? '#b6d0d6' : '#dcebed'
      });
    }

    // Luciérnagas (oscuridad) / motas de luz (día).
    var flies = [];
    var frng = makeRng(24680);
    for (var f = 0; f < FIREFLY_COUNT; f++) {
      var fx = W * (0.08 + frng() * 0.86);
      var fy = lerp(B - 105, B + 12, frng());
      flies.push({
        x: fx, y: fy,
        ax: 7 + frng() * 16,
        ay: 4 + frng() * 9,
        sx: 0.16 + frng() * 0.24,
        sy: 0.2 + frng() * 0.3,
        px: frng() * TAU,
        py: frng() * TAU,
        bs: 0.7 + frng() * 1.0,
        bp: frng() * TAU,
        drift: 1.8 + frng() * 2.4
      });
    }

    return {
      theme: theme, W: W, H: H, B: B, TX: TX, pal: pal,
      bg: bg, trunk: trunk, pads: pads,
      shadow: shadow, glow: glow, orbX: orbX, orbY: orbY,
      fogHigh: fogHigh, fogMid: fogMid, fogLow: fogLow,
      grass: grass, stars: stars, flies: flies
    };
  }

  /* ------------------------------------------------------------------ *
   *  Estado de la API
   * ------------------------------------------------------------------ */

  var state = {
    canvas: null,
    ctx: null,
    mounted: false,
    enabled: true,
    theme: 'light',
    wind: 2,
    shift: 0,
    motion: true,
    raf: 0,
    running: false,
    lastTick: 0,
    lastDraw: 0,
    time: 0,
    pendingGust: false
  };

  var view = {
    W: 400, H: 225, B: 187, TX: 282,
    cssW: 0, cssH: 0, dpr: 1,
    buf: null, bufCtx: null
  };

  var sceneCache = { H: -1, light: null, dark: null };
  var currentScene = null;

  var gustState = { active: false, t: 0, dur: 2.8, strength: 1 };
  var nextGustIn = 2.8;

  var leaves = [];
  var streaks = [];
  var leafAcc = 0;
  var streakAcc = 0;
  var fxRng = makeRng(97531);

  for (var li = 0; li < MAX_LEAVES; li++) leaves.push({ active: false });
  for (var si = 0; si < MAX_STREAKS; si++) streaks.push({ active: false });

  var WIND_BASE = [0.05, 0.42, 0.86, 1.35];

  function gustEnvelope() {
    if (!gustState.active) return 0;
    var p = clamp(gustState.t / gustState.dur, 0, 1);
    return Math.pow(Math.sin(Math.PI * p), 1.5) * gustState.strength;
  }

  function beginGust(scale) {
    if (!state.mounted) {
      state.pendingGust = true;
      return;
    }
    if (!currentScene) return;
    gustState.active = true;
    gustState.t = 0;
    gustState.strength = 0.72 + 0.28 * clamp(scale, 0, 1);
    gustState.dur = 2.5 + 0.8 * clamp(scale, 0, 1);
    // Ráfaga de hojas y trazos inmediata.
    var burst = currentScene.theme === 'light' ? 12 : 10;
    for (var k = 0; k < burst; k++) spawnLeaf(true);
    for (var j = 0; j < 9; j++) spawnStreak(true);
  }

  /* ------------------------------------------------------------------ *
   *  Partículas
   * ------------------------------------------------------------------ */

  function spawnLeaf(force) {
    if (!currentScene) return;
    var sc = currentScene;
    var windBase = WIND_BASE[state.wind];
    var slot = null;
    for (var i = 0; i < MAX_LEAVES; i++) {
      if (!leaves[i].active) { slot = leaves[i]; break; }
    }
    if (!slot) return;
    var pad = sc.pads[Math.floor(fxRng() * sc.pads.length)];
    var sx = pad.ax + (fxRng() * 2 - 1) * pad.spec.rx * 0.85;
    var sy = pad.ay + pad.spec.ry * (0.2 + fxRng() * 0.7);
    var env = gustEnvelope();
    slot.active = true;
    slot.x = sx;
    slot.y = sy;
    slot.vx = 3 + fxRng() * 9 + windBase * 5 + env * 22;
    slot.vy = -3 + fxRng() * 5 - env * 2;
    slot.age = 0;
    slot.maxLife = 4.8 + fxRng() * 5.5;
    slot.phase = fxRng() * TAU;
    slot.flut = 3.5 + fxRng() * 3.0;
    slot.size = fxRng() > 0.42 ? 2 : 1;
    slot.kind = fxRng() > 0.72 ? 1 : 0; // 1 = pétalo / mota clara
    slot.color = Math.floor(fxRng() * sc.pal.leafRamp.length);
    slot.spin = fxRng() * TAU;
    slot.settled = false;
  }

  function spawnStreak(force) {
    if (!currentScene) return;
    var sc = currentScene;
    var slot = null;
    for (var i = 0; i < MAX_STREAKS; i++) {
      if (!streaks[i].active) { slot = streaks[i]; break; }
    }
    if (!slot) return;
    var env = gustEnvelope();
    slot.active = true;
    slot.y = 8 + fxRng() * Math.max(20, (sc.B - 28));
    // Algunas ráfagas nacen dentro de la zona visible para que se vean de inmediato.
    slot.x = force ? (fxRng() < 0.55 ? -8 - fxRng() * 46 : fxRng() * sc.W * 0.48) : -12 - fxRng() * 40;
    slot.len = 13 + fxRng() * 27;
    slot.speed = (62 + fxRng() * 66) * (0.55 + 0.30 * WIND_BASE[state.wind] + env * 0.85);
    slot.alpha = 0.26 + fxRng() * 0.36;
    slot.phase = fxRng() * TAU;
    slot.curve = 0.8 + fxRng() * 1.4;
    slot.alt = fxRng() < 0.42;
    slot.dash = fxRng();
    slot.delay = force ? fxRng() * 22 : 0;
  }

  function updateParticles(dt, t) {
    if (!currentScene) return;
    var sc = currentScene;
    var env = gustEnvelope();
    var base = WIND_BASE[state.wind];
    var rateScale = [0.22, 0.48, 0.86, 1.20][state.wind];

    // Hojas
    var leafRate = (0.24 + rateScale * 2.3) + env * 20;
    if (state.wind === 0 && env < 0.02) leafRate = 0.10;
    leafAcc += dt * leafRate;
    var guard = 0;
    while (leafAcc >= 1 && guard++ < 6) {
      leafAcc -= 1;
      spawnLeaf(false);
    }
    var i, lf;
    for (i = 0; i < MAX_LEAVES; i++) {
      lf = leaves[i];
      if (!lf.active) continue;
      lf.age += dt;
      if (lf.settled) {
        lf.age += dt * 2.2;
      } else {
        lf.vx += (base * 3.0 + env * 18) * dt;
        lf.vy += 5.5 * dt;
        lf.vx *= (1 - 0.35 * dt);
        lf.x += lf.vx * dt + Math.sin(lf.age * lf.flut + lf.phase) * (1.6 + base * 1.6 + env * 3.5) * dt;
        lf.y += lf.vy * dt + Math.cos(lf.age * lf.flut * 0.8 + lf.phase) * 1.7 * dt;
        var gl = groundTopAt(lf.x, sc.B) + 1;
        if (lf.y >= gl) {
          lf.y = gl;
          lf.settled = true;
          lf.vx = 0;
        }
        if (lf.x > sc.W + 12 || lf.x < -12 || lf.y > sc.H + 6) {
          lf.active = false;
          continue;
        }
      }
      if (lf.age >= lf.maxLife) lf.active = false;
    }

    // Trazos de viento
    var streakRate = [0, 0.7, 1.6, 2.4][state.wind];
    streakAcc += dt * (streakRate + env * 26);
    guard = 0;
    while (streakAcc >= 1 && guard++ < 6) {
      streakAcc -= 1;
      spawnStreak(false);
    }
    for (i = 0; i < MAX_STREAKS; i++) {
      var st = streaks[i];
      if (!st.active) continue;
      if (st.delay > 0) {
        st.delay -= dt * 60;
        if (st.delay > 0) continue;
      }
      st.x += st.speed * dt;
      if (st.x - st.len > sc.W + 16) st.active = false;
    }
  }

  /* ------------------------------------------------------------------ *
   *  Dibujo del fotograma
   * ------------------------------------------------------------------ */

  function drawWrapped(ctx, tile, y, offset, alpha) {
    if (alpha <= 0.004) return;
    var tw = tile.w;
    var ox = ((Math.floor(offset) % tw) + tw) % tw;
    ctx.globalAlpha = alpha;
    var x = -ox;
    ctx.drawImage(tile.canvas, x, y);
    ctx.drawImage(tile.canvas, x + tw, y);
    ctx.globalAlpha = 1;
  }

  function drawStars(ctx, sc, t) {
    if (sc.theme !== 'dark') return;
    for (var i = 0; i < sc.stars.length; i++) {
      var s = sc.stars[i];
      var tw = 0.5 + 0.5 * Math.sin(t * s.speed + s.phase);
      var a = s.base * (0.28 + 0.72 * tw * tw);
      ctx.globalAlpha = a;
      ctx.fillStyle = s.col;
      ctx.fillRect(s.x, s.y, 1, 1);
      if (s.bright && a > 0.6) {
        ctx.globalAlpha = a * 0.42;
        ctx.fillRect(s.x - 1, s.y, 3, 1);
        ctx.fillRect(s.x, s.y - 1, 1, 3);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawLeaves(ctx, sc, t) {
    var pal = sc.pal;
    for (var i = 0; i < MAX_LEAVES; i++) {
      var lf = leaves[i];
      if (!lf.active) continue;
      var fade = 1;
      if (lf.age > lf.maxLife - 1.2) fade = clamp((lf.maxLife - lf.age) / 1.2, 0, 1);
      ctx.globalAlpha = fade;
      var px = Math.round(lf.x);
      var py = Math.round(lf.y);
      var ci = lf.kind === 1 ? pal.leaves.length - 1 : (lf.color % Math.max(1, pal.leaves.length - 1));
      var col = pal.leaves[ci];
      var colDark = pal.leaves[Math.max(0, ci - 1)];
      ctx.fillStyle = col;
      if (lf.settled) {
        ctx.fillRect(px, py, 2, 1);
      } else {
        var flip = Math.sin(lf.age * lf.flut * 1.4 + lf.phase);
        if (lf.size > 1 && lf.kind === 0) {
          if (flip > 0.15) {
            ctx.fillRect(px, py, 2, 1);
            ctx.fillStyle = colDark;
            ctx.fillRect(px + 1, py + 1, 1, 1);
          } else if (flip < -0.3) {
            ctx.fillRect(px, py, 1, 2);
            ctx.fillStyle = colDark;
            ctx.fillRect(px - 1, py + 1, 1, 1);
          } else {
            ctx.fillRect(px, py, 2, 1);
          }
        } else if (lf.kind === 1) {
          ctx.fillRect(px, py, 2, 1);
          ctx.globalAlpha = fade * 0.55;
          ctx.fillRect(px - 1, py - 1, 1, 1);
        } else {
          ctx.fillRect(px, py, 1, 1);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStreaks(ctx, sc, t) {
    if (state.wind === 0 && gustEnvelope() < 0.04) return;
    var pal = sc.pal;
    for (var i = 0; i < MAX_STREAKS; i++) {
      var st = streaks[i];
      if (!st.active) continue;
      var alpha = st.alpha * (state.wind === 0 ? clamp(gustEnvelope() * 1.6, 0, 1) : 1);
      if (alpha < 0.02) continue;
      var col = st.alt ? pal.windBRgb : pal.windARgb;
      ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
      var x0 = st.x;
      var len = st.len;
      var gapStart = (0.42 + st.dash * 0.2) * len;
      var gapLen = len * 0.16;
      for (var k = 0; k < len; k++) {
        if (k > gapStart && k < gapStart + gapLen) continue;
        var px = Math.round(x0 - k);
        if (px < 0 || px >= sc.W) continue;
        var fade = 1 - k / len;
        var py = Math.round(st.y + Math.sin((x0 - k) * 0.075 + st.phase) * st.curve * fade);
        ctx.globalAlpha = alpha * (0.35 + 0.65 * fade);
        ctx.fillRect(px, py, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFlies(ctx, sc, t, gust) {
    if (sc.theme === 'dark') {
      for (var i = 0; i < sc.flies.length; i++) {
        var f = sc.flies[i];
        var fx = f.x + Math.sin(t * f.sx + f.px) * f.ax + t * f.drift * 0.0 + gust * Math.sin(t * 1.7 + f.px) * 3.5;
        var fy = f.y + Math.cos(t * f.sy + f.py) * f.ay + Math.sin(t * 0.7 + f.px) * 2.0;
        fx = ((fx % sc.W) + sc.W) % sc.W;
        if (fy < 6) fy = 6;
        if (fy > sc.H - 4) fy = sc.H - 4;
        var blink = 0.5 + 0.5 * Math.sin(t * f.bs + f.bp);
        blink = blink * blink;
        var a = 0.08 + 0.92 * smooth(clamp((blink - 0.18) / 0.72, 0, 1));
        if (a < 0.12) continue;
        var ix = Math.round(fx), iy = Math.round(fy);
        ctx.fillStyle = sc.pal.fireflyCenter;
        ctx.globalAlpha = a;
        ctx.fillRect(ix, iy, 1, 1);
        ctx.fillStyle = sc.pal.fireflyMid;
        ctx.globalAlpha = a * 0.62;
        ctx.fillRect(ix - 1, iy, 1, 1);
        ctx.fillRect(ix + 1, iy, 1, 1);
        ctx.fillRect(ix, iy - 1, 1, 1);
        ctx.fillRect(ix, iy + 1, 1, 1);
        if (a > 0.55) {
          ctx.fillStyle = sc.pal.fireflyDim;
          ctx.globalAlpha = a * 0.32;
          ctx.fillRect(ix - 2, iy, 1, 1);
          ctx.fillRect(ix + 2, iy, 1, 1);
          ctx.fillRect(ix, iy - 2, 1, 1);
          ctx.fillRect(ix, iy + 2, 1, 1);
        }
      }
    } else {
      // Motas de luz / polen en la versión clara.
      for (var j = 0; j < 12; j++) {
        var m = sc.flies[j];
        var mx = m.x + Math.sin(t * m.sx * 0.8 + m.px) * m.ax * 0.7 + t * m.drift * 0.9;
        var my = m.y + Math.cos(t * m.sy * 0.7 + m.py) * m.ay * 0.7 - t * 0.35;
        mx = ((mx % sc.W) + sc.W) % sc.W;
        my = ((my % (sc.H - 10)) + (sc.H - 10)) % (sc.H - 10) + 5;
        var mb = 0.5 + 0.5 * Math.sin(t * m.bs * 0.8 + m.bp);
        var ma = 0.18 + 0.5 * mb;
        var mix = Math.round(mx), miy = Math.round(my);
        ctx.globalAlpha = ma;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mix, miy, 1, 1);
        if (mb > 0.7) {
          ctx.globalAlpha = ma * 0.5;
          ctx.fillRect(mix - 1, miy, 1, 1);
          ctx.fillRect(mix, miy - 1, 1, 1);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function renderFrame() {
    if (!state.mounted || !view.buf) return;
    var sc = currentScene;
    if (!sc) return;
    var B = sc.B, TX = sc.TX;
    var ctx = view.bufCtx;
    var t = state.time;
    var base = WIND_BASE[state.wind];
    var gust = gustEnvelope();
    var theme = sc.theme;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sc.bg, 0, 0);

    // Halo / brillo suave del sol o la luna.
    var glowA = (theme === 'dark' ? 0.62 : 0.52) + 0.10 * Math.sin(t * 0.52) + 0.035 * Math.sin(t * 1.31 + 1.2);
    ctx.globalAlpha = clamp(glowA, 0, 1);
    ctx.drawImage(sc.glow.canvas, sc.orbX - sc.glow.r, sc.orbY - sc.glow.r);
    ctx.globalAlpha = 1;

    drawStars(ctx, sc, t);

    // Niebla alta (detrás del árbol) y media.
    var fogDrift = 1 + gust * 2.3;
    drawWrapped(ctx, sc.fogHigh, B - 74, t * (2.0 + base * 1.3) * fogDrift, 1);
    drawWrapped(ctx, sc.fogMid, B - 54, t * (3.2 + base * 1.5) * fogDrift + 90, 1);

    // Trazos de viento: en el aire, por detrás del bonsái.
    drawStreaks(ctx, sc, t);

    // Sombra que respira.
    var breath = 0.5 + 0.5 * Math.sin(t * 0.62);
    var shadowAlpha = (theme === 'dark' ? 0.48 : 0.30) * (0.78 + 0.22 * breath) * (0.94 + 0.06 * clamp(gust * 2, 0, 1));
    var shadowOff = Math.round(Math.sin(t * 0.31) * 1.0 + gust * 1.4);
    ctx.globalAlpha = clamp(shadowAlpha, 0, 1);
    ctx.drawImage(sc.shadow.canvas, TX - 62 + 1 + shadowOff, B + 4);
    ctx.globalAlpha = 1;

    // Tronco y ramas (leve desplazamiento global en ráfaga).
    var treeShift = Math.round(gust * 1.05 + base * 0.10);
    ctx.drawImage(sc.trunk, treeShift, 0);

    // Copas: cada placa con fase y amplitud propias.
    for (var oi = 0; oi < PAD_DRAW_ORDER.length; oi++) {
      var pad = sc.pads[PAD_DRAW_ORDER[oi]];
      var sp = pad.spec;
      var wobble = Math.sin(t * (1.42 + sp.phase * 0.07) + sp.phase) * 0.60
        + Math.sin(t * (2.35 + sp.phase * 0.05) + sp.phase * 1.7) * 0.27;
      var offX = Math.round(sp.amp * base * (0.42 + wobble) + gust * sp.amp * 1.90);
      var offY = Math.round(Math.sin(t * (1.8 + sp.phase * 0.04) + sp.phase * 2.1) * 0.35 * base
        + gust * 0.55 * Math.sin(t * 3.1 + sp.phase));
      var dx = pad.ax + treeShift + offX - pad.sprite.cx;
      var dy = Math.round(pad.ay) + offY - pad.sprite.cy;
      ctx.drawImage(pad.sprite.canvas, dx, dy);

      // Mechones colgantes con un poco más de vaivén.
      for (var ti = 0; ti < pad.sprite.tufts.length; ti++) {
        var tf = pad.sprite.tufts[ti];
        var toff = Math.round((base * 0.75 + gust * 1.15) * Math.sin(t * (2.5 + sp.phase * 0.08) + tf.phase) * tf.amp
          + gust * 0.4);
        ctx.drawImage(tf.canvas, dx + pad.sprite.cx + tf.ox - 2 + toff, dy + pad.sprite.cy + tf.oy + 1);
      }
    }

    // Hierbas del suelo.
    for (var gi = 0; gi < sc.grass.length; gi++) {
      var gr = sc.grass[gi];
      var gOff = Math.round((base * 0.62 + gust * 1.25) * Math.sin(t * (2.05 + gr.phase * 0.11) + gr.phase) * gr.amp
        + base * 0.25);
      ctx.drawImage(gr.canvas, gr.x - 4 + gOff, gr.y);
    }

    // Niebla baja, muy tenue, por delante de las raíces.
    drawWrapped(ctx, sc.fogLow, B - 11, t * (1.5 + base * 0.9) * fogDrift + 210, 0.8);

    drawFlies(ctx, sc, t, gust);
    drawLeaves(ctx, sc, t);

    // Volcado nítido al lienzo visible.
    var out = state.ctx;
    out.imageSmoothingEnabled = false;
    out.globalAlpha = 1;
    out.globalCompositeOperation = 'source-over';
    out.drawImage(view.buf, 0, 0, state.canvas.width, state.canvas.height);
  }

  /* ------------------------------------------------------------------ *
   *  Bucle de animación (máx. 30 fps, pausable)
   * ------------------------------------------------------------------ */

  function tick(ts) {
    state.raf = 0;
    // Se pausa si la ventana no tiene el foco (otra app delante) o está oculta:
    // no gasta GPU/CPU dibujando una escena que nadie está mirando.
    if (!state.mounted || !state.enabled || !state.motion || document.hidden || !document.hasFocus()) {
      state.running = false;
      return;
    }
    state.running = true;
    if (!state.lastTick) state.lastTick = ts;
    var elapsed = ts - state.lastTick;
    if (elapsed < FRAME_MS - 0.75) {
      state.raf = window.requestAnimationFrame(tick);
      return;
    }
    var dt = Math.min(elapsed, 90) / 1000;
    state.lastTick = ts;
    state.lastDraw = ts;

    // Tiempo simulado y ráfagas.
    state.time += dt;
    updateGusts(dt);
    updateParticles(dt, state.time);
    renderFrame();
    state.raf = window.requestAnimationFrame(tick);
  }

  function updateGusts(dt) {
    if (gustState.active) {
      gustState.t += dt;
      if (gustState.t >= gustState.dur) {
        gustState.active = false;
        gustState.t = 0;
      }
    }
    if (state.wind > 0) {
      nextGustIn -= dt;
      if (nextGustIn <= 0 && !gustState.active) {
        beginGust(0.62 + fxRng() * 0.38);
        var base = WIND_BASE[state.wind];
        nextGustIn = (4.2 + fxRng() * 2.6) / (0.55 + base * 0.55);
      }
    } else {
      nextGustIn = 3.2;
    }
  }

  function startLoop() {
    if (state.raf || state.running) return;
    if (!state.mounted || !state.enabled || !state.motion || document.hidden) return;
    state.lastTick = 0;
    state.lastDraw = 0;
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

  /* ------------------------------------------------------------------ *
   *  Dimensionado y montaje
   * ------------------------------------------------------------------ */

  function chooseLogicalWidth(cssW) {
    // Busca una escala casi entera para que los píxeles queden regulares.
    var s = Math.max(1, Math.ceil(cssW / 420));
    var w = Math.round(cssW / s);
    return clamp(w, 340, 420);
  }

  function resize() {
    if (!state.canvas) return;
    var cssW = state.canvas.clientWidth || window.innerWidth || 1366;
    var cssH = state.canvas.clientHeight || window.innerHeight || 768;
    var dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    var bw = Math.max(1, Math.round(cssW * dpr));
    var bh = Math.max(1, Math.round(cssH * dpr));
    var changed = (state.canvas.width !== bw || state.canvas.height !== bh);
    if (changed) {
      state.canvas.width = bw;
      state.canvas.height = bh;
    }
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.W = chooseLogicalWidth(cssW);
    var lh = Math.round(view.W * cssH / cssW);
    view.H = clamp(lh, 192, 320);
    view.B = view.H - 38;
    view.TX = Math.round(view.W * 0.705 + (state.shift || 0));
    view.ctx = state.ctx = state.canvas.getContext('2d', { alpha: false });
    view.ctx.imageSmoothingEnabled = false;

    if (!view.buf || view.buf.width !== view.W || view.buf.height !== view.H) {
      view.buf = makeCanvas(view.W, view.H);
      view.bufCtx = ctx2d(view.buf);
    }
    if (sceneCache.H !== view.H) {
      sceneCache.H = view.H;
      sceneCache.light = null;
      sceneCache.dark = null;
    }
    currentScene = getScene(state.theme);
    renderFrame();
  }

  function getScene(theme) {
    if (sceneCache[theme] && sceneCache.H === view.H && sceneCache[theme].W === view.W) return sceneCache[theme];
    var sc = buildScene(theme, view.W, view.H);
    sceneCache[theme] = sc;
    sceneCache.H = view.H;
    return sc;
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else if (state.mounted && state.enabled && state.motion) {
      if (state.pendingGust) {
        state.pendingGust = false;
        beginGust(1);
      }
      renderFrame();
      startLoop();
    }
  }

  var resizeTimer = 0;
  function onResize() {
    if (!state.mounted) return;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      if (!state.mounted) return;
      resize();
      if (state.motion && state.enabled && !document.hidden) startLoop();
    }, 60);
  }

  /* ------------------------------------------------------------------ *
   *  API pública
   * ------------------------------------------------------------------ */

  function mount(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return false;
    if (state.canvas === canvas && state.mounted) {
      resize();
      return true;
    }
    unmountInternal();
    state.canvas = canvas;
    state.mounted = true;
    canvas.style.display = state.enabled ? '' : 'none';
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (!state.focusBound) {
      state.focusBound = true;
      window.addEventListener('focus', function () {
        if (state.mounted && state.enabled && state.motion && !document.hidden) startLoop();
      });
      window.addEventListener('blur', function () { stopLoop(); });
    }
    // Reinicia partículas y ráfagas para una escena limpia.
    for (var i = 0; i < MAX_LEAVES; i++) leaves[i].active = false;
    for (var j = 0; j < MAX_STREAKS; j++) streaks[j].active = false;
    leafAcc = 0;
    streakAcc = 0;
    gustState.active = false;
    gustState.t = 0;
    nextGustIn = 2.8;
    state.time = 0;
    // Coloca unas cuantas hojas y trazos iniciales para que el primer frame tenga vida.
    resize();
    for (var k = 0; k < 5; k++) {
      spawnLeaf(false);
      if (leaves[k]) {
        leaves[k].age = fxRng() * 2.0;
        leaves[k].x = leaves[k].x + 2 + fxRng() * 25;
        leaves[k].y = leaves[k].y + 4 + fxRng() * 22;
      }
    }
    if (state.wind > 0) {
      for (var m = 0; m < 5; m++) {
        spawnStreak(true);
        if (streaks[m]) streaks[m].x = 20 + fxRng() * view.W * 0.85;
      }
    }
    if (state.pendingGust) {
      state.pendingGust = false;
      beginGust(1);
    }
    renderFrame();
    if (state.enabled && state.motion && !document.hidden) startLoop();
    return true;
  }

  function unmountInternal() {
    stopLoop();
    if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = 0; }
    if (state.canvas) {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      state.canvas.style.display = 'none';
    }
    state.canvas = null;
    state.ctx = null;
    state.mounted = false;
    state.running = false;
  }

  function setEnabled(flag) {
    state.enabled = !!flag;
    if (!state.mounted) return;
    state.canvas.style.display = state.enabled ? '' : 'none';
    if (!state.enabled) {
      stopLoop();
    } else {
      resize();
      if (state.motion && !document.hidden) {
        if (state.pendingGust) {
          state.pendingGust = false;
          beginGust(1);
          renderFrame();
        }
        startLoop();
      }
    }
  }

  function setTheme(theme) {
    if (theme !== 'light' && theme !== 'dark') return;
    state.theme = theme;
    if (!state.mounted) return;
    getScene(theme);
    currentScene = sceneCache[theme];
    renderFrame();
  }

  function setShift(px) {
    var n = Number(px);
    if (!isFinite(n)) n = 0;
    n = clamp(n, 0, 120);
    if (state.shift === n) return;
    state.shift = n;
    sceneCache.light = null;
    sceneCache.dark = null;
    if (state.mounted) {
      resize();
      if (state.enabled && state.motion && !document.hidden) startLoop();
    }
  }

  function setWind(level) {
    var n = Number(level);
    if (!isFinite(n)) return;
    n = clamp(Math.round(n), 0, 3);
    state.wind = n;
    if (n === 0) {
      // deja terminar la ráfaga actual si la hay
      nextGustIn = 3.2;
    }
    if (state.mounted && !state.motion) renderFrame();
  }

  function setMotion(flag) {
    state.motion = !!flag;
    if (!state.mounted) return;
    if (!state.motion) {
      stopLoop();
      renderFrame();
    } else if (state.enabled && !document.hidden) {
      if (state.pendingGust) {
        state.pendingGust = false;
        beginGust(1);
      }
      renderFrame();
      startLoop();
    }
  }

  function gust() {
    if (!state.mounted || !state.motion) {
      // Congelado o sin montar: la ráfaga queda lista para el primer frame activo.
      state.pendingGust = true;
      return;
    }
    beginGust(1);
  }

  function destroy() {
    unmountInternal();
    for (var i = 0; i < MAX_LEAVES; i++) leaves[i].active = false;
    for (var j = 0; j < MAX_STREAKS; j++) streaks[j].active = false;
    gustState.active = false;
    gustState.t = 0;
    state.pendingGust = false;
    state.time = 0;
    sceneCache = { H: -1, light: null, dark: null };
    currentScene = null;
    view.buf = null;
    view.bufCtx = null;
    view.ctx = null;
  }

  window.KazeBonsai = {
    mount: mount,
    setEnabled: setEnabled,
    setTheme: setTheme,
    setWind: setWind,
    setShift: setShift,
    setMotion: setMotion,
    gust: gust,
    destroy: destroy
  };
})();
