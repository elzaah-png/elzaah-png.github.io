// Sheet A-001: a steel-frame building that erects itself in the hero.
// Plain canvas and orthographic projection, no libraries.
// Drag the drawing to turn it; the schedule bar builds it up or rolls it back.
(function () {
  'use strict';
  var fig = document.querySelector('.erect');
  if (!fig) return;
  var canvas = fig.querySelector('canvas');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  var range = fig.querySelector('.erect__range');
  var btn = fig.querySelector('.erect__play');
  var phaseEl = fig.querySelector('.erect__phase');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Colors come from custom properties on the figure, so the page can theme the drawing.
  var root = getComputedStyle(fig);
  function token(name, fallback) { return root.getPropertyValue(name).trim() || fallback; }
  var INK = token('--ink', '#16191d');
  var PAPER2 = token('--paper-2', '#e3e6e1');
  var LINE = token('--line', '#cbd1ca');
  var STEEL = token('--steel', '#1f4e79');
  var SAFETY = token('--safety', '#e8651a');
  var MUTED = token('--muted', '#646b73');
  var FONT = '"Archivo", system-ui, sans-serif';

  // Model, in feet: BX x BZ bays at 30 ft, LEVELS floors at 13 ft.
  var BAY = 30, BX = 4, BZ = 3, LEVELS = 7, FH = 13;
  var W = BX * BAY, D = BZ * BAY, H = LEVELS * FH;
  var CX = W / 2, CZ = D / 2;
  var MAST = { x: -34, z: D + 26, h: H + 36 };
  var JIB = 150, COUNTER = 36;
  // Each face: start x, z, end x, z, bays.
  var FACES = [[0, 0, W, 0, BX], [W, 0, W, D, BZ], [W, D, 0, D, BX], [0, D, 0, 0, BZ]];

  // Schedule, as fractions of the bar.
  var STEEL0 = 0.13, STEEL1 = 0.72, SKIN0 = 0.30, SKIN1 = 0.95, TOP = 0.965;
  var LEVEL_SPAN = (STEEL1 - STEEL0) / LEVELS, SKIN_SPAN = (SKIN1 - SKIN0) / LEVELS;
  var BUILD_MS = 8000;
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp01((t - a) / (b - a)); }
  function steelP(t, i) { var a = STEEL0 + i * LEVEL_SPAN; return seg(t, a, a + LEVEL_SPAN); }
  function skinP(t, i) { var a = SKIN0 + i * SKIN_SPAN; return seg(t, a, a + SKIN_SPAN); }
  function activeLevel(t) { return Math.min(LEVELS, Math.floor((t - STEEL0) / LEVEL_SPAN) + 1); }
  function phaseText(t) {
    if (t < STEEL0) return 'Site work and footings';
    if (t < STEEL1) return 'Steel, level ' + activeLevel(t) + ' of ' + LEVELS;
    if (t < TOP) return 'Curtain wall going in';
    return 'Topped out';
  }

  // Orthographic camera orbiting the building.
  var PITCH = 0.55, cosP = Math.cos(PITCH), sinP = Math.sin(PITCH);
  var yaw = 0.62, cosY = 1, sinY = 0;
  var S = 1, OX = 0, OY = 0, cssW = 0, cssH = 0, dpr = 1;
  function P(x, y, z) {
    x -= CX; z -= CZ;
    var xr = x * cosY + z * sinY, zr = -x * sinY + z * cosY;
    return [OX + xr * S, OY - (y * cosP + zr * sinP) * S, zr * cosP - y * sinP];
  }
  function pen(color, width, alpha) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha == null ? 1 : alpha;
  }
  function seg3(x1, y1, z1, x2, y2, z2) {
    var a = P(x1, y1, z1), b = P(x2, y2, z2);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
  }
  function path(pts) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var p = P(pts[i][0], pts[i][1], pts[i][2]);
      if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
    }
    ctx.closePath();
  }

  var t = reduce ? 1 : 0;
  var motion = !reduce, autoBuild = !reduce, dragging = false;
  var clock = 0, last = 0, raf = 0, onScreen = true, shownPhase = '', shownT = -1;

  function ground() {
    var k = seg(t, 0, 0.07);
    pen(LINE, 1);
    ctx.beginPath();
    for (var gx = -60; gx <= W + 60; gx += BAY) seg3(gx, 0, -30, gx, 0, -30 + (D + 60) * k);
    for (var gz = 0; gz <= D; gz += BAY) seg3(-45, 0, gz, -45 + (W + 90) * k, 0, gz);
    ctx.stroke();
    var a = seg(t, 0.04, 0.1);
    if (a <= 0) return;
    ctx.font = '600 10px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var i = 0; i <= BX; i++) bubble(P(i * BAY, 0, -39), String(i + 1), a);
    for (var j = 0; j <= BZ; j++) bubble(P(-54, 0, j * BAY), 'ABCD'.charAt(j), a);
    ctx.globalAlpha = 1;
  }
  function bubble(p, label, a) {
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); pen(INK, 1, a); ctx.stroke();
    ctx.fillStyle = INK; ctx.fillText(label, p[0], p[1] + 0.5);
  }

  function dims() {
    var a = seg(t, 0.03, 0.1);
    if (a <= 0) return;
    var zl = P(CX, 0, 0)[2] < P(CX, 0, D)[2] ? -15 : D + 15;
    dimLine(0, zl, W, zl, BX + ' @ 30\'-0" = ' + W + '\'-0"', BX, a);
    var xl = P(0, 0, CZ)[2] < P(W, 0, CZ)[2] ? -15 : W + 15;
    dimLine(xl, 0, xl, D, BZ + ' @ 30\'-0" = ' + D + '\'-0"', BZ, a);
    ctx.globalAlpha = 1;
  }
  function dimLine(x1, z1, x2, z2, label, n, a) {
    var p = P(x1, 0, z1), q = P(x2, 0, z2);
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 70) return;  // edge seen end-on
    pen(MUTED, 0.9, a);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    for (var j = 0; j <= n; j++) {
      var m = P(x1 + (x2 - x1) * j / n, 0, z1 + (z2 - z1) * j / n);
      ctx.moveTo(m[0] - 4, m[1] + 4); ctx.lineTo(m[0] + 4, m[1] - 4);
    }
    ctx.stroke();
    var ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    if (ang > Math.PI / 2) ang -= Math.PI;
    if (ang < -Math.PI / 2) ang += Math.PI;
    ctx.save();
    ctx.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); ctx.rotate(ang);
    ctx.fillStyle = MUTED; ctx.font = '500 11px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(label, 0, -5);
    ctx.restore();
  }

  function footings() {
    var k = seg(t, 0.05, 0.13);
    if (k <= 0) return;
    var n = (BX + 1) * (BZ + 1), idx = 0;
    ctx.fillStyle = PAPER2;
    for (var gz = 0; gz <= D; gz += BAY) {
      for (var gx = 0; gx <= W; gx += BAY) {
        var kk = clamp01(k * 1.8 - (idx++ / n) * 0.8);
        if (kk <= 0) continue;
        var r = 4.5 * kk;
        path([[gx - r, 0, gz - r], [gx + r, 0, gz - r], [gx + r, 0, gz + r], [gx - r, 0, gz + r]]);
        ctx.globalAlpha = 1; ctx.fill(); pen(INK, 1); ctx.stroke();
      }
    }
  }

  function skin(f, y0, y1, s) {
    if (s <= 0) return;
    var n = f[4], dx = (f[2] - f[0]) / n, dz = (f[3] - f[1]) / n;
    for (var j = 0; j < n; j++) {
      var bp = clamp01(s * n - j);
      if (bp <= 0) break;
      var x0 = f[0] + dx * j, z0 = f[1] + dz * j, x1 = x0 + dx, z1 = z0 + dz;
      path([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]]);
      ctx.globalAlpha = 0.15 * bp; ctx.fillStyle = STEEL; ctx.fill();
      pen(STEEL, 0.9, 0.7 * bp); ctx.stroke();
      ctx.beginPath();
      seg3((x0 + x1) / 2, y0, (z0 + z1) / 2, (x0 + x1) / 2, y1, (z0 + z1) / 2);
      seg3(x0, y0 + 3, z0, x1, y0 + 3, z1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function level(i, front) {
    var p = steelP(t, i);
    if (p <= 0) return;
    var y0 = i * FH, y1 = y0 + FH, s = skinP(t, i), live = p < 1;
    var kc = seg(p, 0, 0.45), kb = seg(p, 0.35, 0.75), kd = seg(p, 0.7, 1);
    var f;
    for (f = 0; f < 4; f++) if (!front[f]) skin(FACES[f], y0, y1, s);
    pen(live ? SAFETY : INK, live ? 1.7 : 1.2);
    ctx.beginPath();
    for (var gz = 0; gz <= D; gz += BAY) for (var gx = 0; gx <= W; gx += BAY) seg3(gx, y0, gz, gx, y0 + FH * kc, gz);
    if (kb > 0) {
      for (gz = 0; gz <= D; gz += BAY) seg3(0, y1, gz, W * kb, y1, gz);
      for (gx = 0; gx <= W; gx += BAY) seg3(gx, y1, 0, gx, y1, D * kb);
    }
    ctx.stroke();
    for (f = 0; f < 4; f++) if (front[f]) skin(FACES[f], y0, y1, s);
    if (kd > 0) {
      path([[0, y1, 0], [W, y1, 0], [W, y1, D], [0, y1, D]]);
      ctx.globalAlpha = kd; ctx.fillStyle = PAPER2; ctx.fill();
      pen(live ? SAFETY : INK, 1.2, kd); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function flag() {
    var k = seg(t, TOP, 1);
    if (k <= 0) return;
    var fx = CX + 22, fz = CZ, top = H + 24 * k;
    pen(INK, 1.2); ctx.beginPath(); seg3(fx, H, fz, fx, top, fz); ctx.stroke();
    path([[fx, top, fz], [fx + 16 * k, top - 4, fz], [fx, top - 8, fz]]);
    ctx.globalAlpha = 1; ctx.fillStyle = SAFETY; ctx.fill();
  }

  function mast() {
    var k = seg(t, 0.06, 0.16);
    if (k <= 0) return;
    var h = MAST.h * k, x = MAST.x, z = MAST.z, r = 3.5;
    pen(INK, 0.9, 0.9);
    ctx.beginPath();
    seg3(x - r, 0, z - r, x - r, h, z - r); seg3(x + r, 0, z - r, x + r, h, z - r);
    seg3(x + r, 0, z + r, x + r, h, z + r); seg3(x - r, 0, z + r, x - r, h, z + r);
    for (var y = 0, j = 0; y + 7 <= h; y += 7, j++) {
      var a = j % 2 ? -r : r;
      seg3(x + a, y, z - r, x - a, y + 7, z - r);
      seg3(x - r, y, z + a, x - r, y + 7, z - a);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function jib() {
    if (seg(t, 0.06, 0.16) < 1) return;
    var x = MAST.x, z = MAST.z, h = MAST.h;
    var a = Math.atan2(CZ - z, CX - x) + 0.28 * Math.sin(clock * 0.00032);
    var ca = Math.cos(a), sa = Math.sin(a);
    var tx = x + ca * JIB, tz = z + sa * JIB, kx = x - ca * COUNTER, kz = z - sa * COUNTER;
    pen(INK, 1.1);
    ctx.beginPath();
    seg3(x, h, z, tx, h, tz);
    seg3(x, h, z, kx, h, kz);
    seg3(x, h, z, x, h + 12, z);
    seg3(x, h + 12, z, x + ca * JIB * 0.6, h, z + sa * JIB * 0.6);
    seg3(x, h + 12, z, kx, h, kz);
    for (var j = 1; j < 10; j++) {  // jib lacing
      var d0 = JIB * (j - 1) / 10, d1 = JIB * j / 10;
      seg3(x + ca * d0, h, z + sa * d0, x + ca * (d0 + d1) / 2, h - 3, z + sa * (d0 + d1) / 2);
      seg3(x + ca * (d0 + d1) / 2, h - 3, z + sa * (d0 + d1) / 2, x + ca * d1, h, z + sa * d1);
    }
    ctx.stroke();
    path([[kx, h, kz], [kx + ca * 8, h, kz + sa * 8], [kx + ca * 8, h - 7, kz + sa * 8], [kx, h - 7, kz]]);
    ctx.fillStyle = INK; ctx.fill();

    var reach = Math.min(JIB - 6, Math.hypot(CX - x, CZ - z) + 22 * Math.sin(clock * 0.00041));
    var hx = x + ca * reach, hz = z + sa * reach;
    var lifting = t >= STEEL0 && t < STEEL1;
    var loadY = lifting ? activeLevel(t) * FH + 8 : (t < STEEL0 ? 14 : H + 20);
    pen(INK, 0.8);
    ctx.beginPath(); seg3(hx, h, hz, hx, loadY + 5, hz); ctx.stroke();
    if (lifting || t < STEEL0) {
      pen(SAFETY, 0.8);
      ctx.beginPath();
      seg3(hx, loadY + 5, hz, hx - sa * 10, loadY, hz + ca * 10);
      seg3(hx, loadY + 5, hz, hx + sa * 10, loadY, hz - ca * 10);
      ctx.stroke();
      pen(SAFETY, 2.6);
      ctx.beginPath(); seg3(hx - sa * 13, loadY, hz + ca * 13, hx + sa * 13, loadY, hz - ca * 13); ctx.stroke();
    }
  }

  function draw() {
    cosY = Math.cos(yaw); sinY = Math.sin(yaw);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ground();
    dims();
    footings();
    var mid = P(CX, 0, CZ)[2];
    var front = FACES.map(function (f) { return P((f[0] + f[2]) / 2, 0, (f[1] + f[3]) / 2)[2] < mid; });
    var mastBehind = P(MAST.x, 0, MAST.z)[2] > mid;
    if (mastBehind) mast();
    for (var i = 0; i < LEVELS; i++) level(i, front);
    flag();
    if (!mastBehind) mast();
    jib();
    ctx.globalAlpha = 1;

    var text = phaseText(t);
    if (text !== shownPhase) {
      shownPhase = text;
      if (phaseEl) phaseEl.textContent = text;
      if (range) range.setAttribute('aria-valuetext', text);
    }
    if (range && Math.abs(t - shownT) > 0.0005) {
      shownT = t;
      range.style.setProperty('--t', (t * 100).toFixed(2) + '%');
    }
  }

  function tick(now) {
    raf = 0;
    var dt = last ? Math.min(50, now - last) : 16;
    last = now;
    if (motion) {
      clock += dt;
      if (autoBuild) {
        t = Math.min(1, t + dt / BUILD_MS);
        if (range) range.value = String(Math.round(t * 1000));
        if (t >= 1) { autoBuild = false; label(); }
      }
      if (!dragging) yaw += dt * 0.00006;
    }
    draw();
    if (motion && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
    else last = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }

  function label() {
    if (!btn) return;
    btn.textContent = motion ? 'Pause' : (t >= 1 ? 'Replay' : 'Play');
  }
  if (btn) btn.addEventListener('click', function () {
    if (motion) { motion = false; }
    else {
      if (t >= 1) { t = 0; if (range) range.value = '0'; }
      motion = true; autoBuild = true;
    }
    label(); kick();
  });
  if (range) range.addEventListener('input', function () {
    t = Number(range.value) / 1000;
    autoBuild = false; label(); kick();
  });

  var startX = 0, startYaw = 0;
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; startX = e.clientX; startYaw = yaw;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    yaw = startYaw + (e.clientX - startX) * 0.008;
    kick();
  });
  function stopDrag() { dragging = false; canvas.classList.remove('is-dragging'); }
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);

  function fit() {
    cssW = canvas.clientWidth; cssH = canvas.clientHeight;
    if (!cssW || !cssH) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    S = Math.min(cssW / 330, cssH / 300);
    OX = cssW / 2; OY = cssH / 2 + 64 * S;
    last = 0; kick();
  }
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(canvas);
  else window.addEventListener('resize', fit);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
      if (onScreen) { last = 0; kick(); }
    }).observe(fig);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { last = 0; kick(); } });

  fig.classList.add('is-live');
  label();
  fit();
})();
