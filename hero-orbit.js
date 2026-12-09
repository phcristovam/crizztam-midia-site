/* =========================================================
   Motion do hero · "Órbita"
   Os serviços giram num anel 3D e mandam dados ao núcleo (VENDAS).
   Cliques soltos chegam de fora e são capturados pelo sistema.
   Canvas puro, sem dependências. Pausa fora da tela, respeita
   "reduzir movimento", independe da taxa de quadros.
========================================================= */
(() => {
  const canvas = document.querySelector('.hero-orbit');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  /* ---------- Paleta e utilitários ---------- */
  const Y = [251, 196, 58], YH = [255, 220, 120], YD = [224, 166, 21], GR = [140, 140, 136], WH = [255, 255, 255];
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(3)})`;
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const FB = 'Manrope, system-ui, sans-serif';
  const FD = 'Archivo, system-ui, sans-serif';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Ícones (mesmos traços do fluxo do site) ---------- */
  const ICONS = {
    ads: ['M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'],
    lp: ['M5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11A2.5 2.5 0 0 1 5.5 4z', 'M3 9h18', 'M8 13h8', 'M8 16h5'],
    ia: ['M4 5h16v11H9l-5 4z', 'M8.5 10.5h.01', 'M12 10.5h.01', 'M15.5 10.5h.01'],
    crm: ['M3 4h5v16H3z', 'M9.5 4h5v11h-5z', 'M16 4h5v7h-5z'],
    auto: ['M13 2L4 14h7l-1 8 9-12h-7z']
  };
  const PATHS = {};
  for (const k in ICONS) PATHS[k] = ICONS[k].map((d) => new Path2D(d));

  const SERVICES = [
    ['Anúncios', 'ads'], ['Landing page', 'lp'], ['IA no WhatsApp', 'ia'], ['CRM', 'crm'], ['Automações', 'auto']
  ];

  /* ---------- Estado ---------- */
  let w = 0, h = 0, cx = 0, cy = 0, Ro = 0, Ri = 0, Rc = 0, pillScale = 1;
  let time = 0, intro = 0, spin = 0, last = 0, raf = 0, inView = true;
  const BASE_PITCH = .82, BASE_ROLL = -.14;
  const cam = { pitch: BASE_PITCH, roll: BASE_ROLL };
  const pointer = { x: 0, y: 0, active: false };
  const core = { beat: 0 };
  const nodes = SERVICES.map(([name, icon], i) => ({
    name, icon, base: i * TAU / SERVICES.length, flash: 0, next: .6 + i * .55 + rand(0, .4)
  }));
  const pulses = [], ripples = [], leads = [];
  const sats = [0, TAU / 3, TAU * 2 / 3].map((a) => ({ a }));

  /* ---------- Layout ---------- */
  function setup() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pillScale = clamp(w / 440, .8, 1);
    cx = w * .5; cy = h * .49;
    // em telas estreitas a órbita encolhe para as pílulas não cortarem na borda
    Ro = Math.min(w * .4, w / 2 - 74 * pillScale, h * .42);
    Ri = Ro * .66;
    Rc = Math.min(w, h) * .082;
    if (!leads.length) for (let i = 0; i < 34; i++) leads.push(spawnLead({}, true));
    return true;
  }

  /* ---------- Projeção 3D de um ponto do anel ---------- */
  const D = 900;
  function proj(r, a, pitch, roll) {
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const y = z * Math.sin(pitch), zz = z * Math.cos(pitch);
    const X = x * Math.cos(roll) - y * Math.sin(roll);
    const Yv = x * Math.sin(roll) + y * Math.cos(roll);
    const s = D / (D - zz);
    return { x: cx + X * s, y: cy + Yv * s, s, d: Math.sin(a) }; // d > 0 = na frente
  }

  /* ---------- Primitivas ---------- */
  function glow(x, y, r, c, a) {
    if (a <= 0 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function roundRect(x, y, ww, hh, r) {
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, ww, hh, r); return; }
    ctx.moveTo(x + r, y); ctx.arcTo(x + ww, y, x + ww, y + hh, r); ctx.arcTo(x + ww, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + ww, y, r); ctx.closePath();
  }

  /* Anel: só a metade de trás ou da frente, com um feixe de luz percorrendo */
  function drawRing(r, pitch, roll, front, alpha, scanA) {
    const N = 120;
    for (let i = 0; i < N; i++) {
      const a0 = i / N * TAU, a1 = (i + 1) / N * TAU;
      if ((Math.sin((a0 + a1) / 2) >= 0) !== front) continue;
      const p0 = proj(r, a0, pitch, roll), p1 = proj(r, a1, pitch, roll);
      const depth = (p0.d + 1) / 2;
      const dd = ((a0 - scanA) % TAU + TAU) % TAU;
      const dist = Math.min(dd, TAU - dd);
      const beam = Math.pow(clamp(1 - dist / .9, 0, 1), 2);
      const base = alpha * (.35 + depth * .65);
      ctx.strokeStyle = rgba(mix(WH, Y, Math.min(1, beam * 1.5)), base + beam * .7 * (.4 + depth * .6));
      ctx.lineWidth = 1 + beam * 1.2;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
  }

  /* Curva do serviço até o núcleo */
  function curve(p) {
    const mx = (p.x + cx) / 2, my = (p.y + cy) / 2, dx = cx - p.x, dy = cy - p.y;
    return { x0: p.x, y0: p.y, qx: mx - dy * .22, qy: my + dx * .22 };
  }
  const bez = (c, t) => ({
    x: (1 - t) * (1 - t) * c.x0 + 2 * (1 - t) * t * c.qx + t * t * cx,
    y: (1 - t) * (1 - t) * c.y0 + 2 * (1 - t) * t * c.qy + t * t * cy
  });

  /* Pílula de serviço com ícone */
  function drawPill(n, p, a) {
    if (a <= 0) return;
    const k = (p.d + 1) / 2;
    const s = pillScale * p.s * (.86 + .14 * k);
    const al = a * (.42 + .58 * k);
    const f = n.flash;
    ctx.save();
    ctx.translate(p.x, p.y); ctx.scale(s, s); ctx.globalAlpha = al;
    ctx.font = `700 12.5px ${FB}`;
    const tw = ctx.measureText(n.name).width;
    const pw = tw + 50, ph = 34, x = -pw / 2, y = -ph / 2;

    if (f > .01) glow(0, 0, pw * .62, Y, .4 * f);

    const g = ctx.createLinearGradient(0, y, 0, y + ph);
    g.addColorStop(0, 'rgba(38,35,28,.95)'); g.addColorStop(1, 'rgba(9,9,9,.95)');
    roundRect(x, y, pw, ph, 17); ctx.fillStyle = g; ctx.fill();
    const bg = ctx.createLinearGradient(x, y, x + pw, y + ph);
    bg.addColorStop(0, rgba(Y, .45 + .55 * f)); bg.addColorStop(.55, 'rgba(255,255,255,.07)'); bg.addColorStop(1, rgba(Y, .18 + .6 * f));
    ctx.strokeStyle = bg; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.moveTo(x + 16, y + .6); ctx.lineTo(x + pw - 16, y + .6); ctx.stroke();

    // selo do ícone (acende quando o serviço envia dados)
    const bx = x + 17.5;
    ctx.beginPath(); ctx.arc(bx, 0, 12, 0, TAU);
    ctx.fillStyle = f > .02 ? rgba(mix([60, 48, 18], Y, f), 1) : 'rgba(251,196,58,.13)'; ctx.fill();
    ctx.save(); ctx.translate(bx - 7.2, -7.2); ctx.scale(.6, .6);
    ctx.strokeStyle = f > .5 ? '#111' : rgba(Y, 1); ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    PATHS[n.icon].forEach((pp) => ctx.stroke(pp));
    ctx.restore();

    ctx.fillStyle = '#f3f3f1'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(n.name, x + 36, .5);
    ctx.restore();
  }

  /* Núcleo: esfera com reflexo, anel de marcações e batida */
  function drawCore(a) {
    const b = easeOut(core.beat);
    const R = Rc * (1 + .08 * b) * a;
    if (R <= 1) return;
    const al = clamp(a, 0, 1);
    glow(cx, cy, R * 4.4, Y, (.17 + .16 * b) * al);

    ctx.save(); ctx.translate(cx, cy); ctx.rotate(time * .12);
    for (let i = 0; i < 72; i++) {
      const ang = i / 72 * TAU, long = i % 6 === 0;
      const r0 = R * 1.62, r1 = r0 + (long ? 6 : 3);
      ctx.strokeStyle = rgba(Y, (long ? .5 : .2) * al); ctx.lineWidth = long ? 1.3 : 1;
      ctx.beginPath(); ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1); ctx.stroke();
    }
    ctx.restore();

    const g = ctx.createRadialGradient(cx - R * .38, cy - R * .45, R * .05, cx, cy, R * 1.02);
    g.addColorStop(0, rgba(YH, al)); g.addColorStop(.45, rgba(Y, al)); g.addColorStop(.85, rgba(YD, al)); g.addColorStop(1, rgba([120, 78, 0], al));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    const sh = ctx.createRadialGradient(cx + R * .3, cy + R * .55, 0, cx + R * .3, cy + R * .55, R);
    sh.addColorStop(0, `rgba(70,40,0,${.35 * al})`); sh.addColorStop(1, 'rgba(70,40,0,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(cx - R * .34, cy - R * .46); ctx.rotate(-.55);
    const sp = ctx.createRadialGradient(0, 0, 0, 0, 0, R * .42);
    sp.addColorStop(0, `rgba(255,255,255,${.6 * al})`); sp.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sp; ctx.beginPath(); ctx.ellipse(0, 0, R * .42, R * .22, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = `rgba(255,236,170,${.55 * al})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R - .5, 0, TAU); ctx.stroke();

    const fs = clamp(R * .3, 9, 12.5);
    ctx.font = `800 ${fs}px ${FD}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1px';
    ctx.fillStyle = `rgba(20,14,0,${.88 * al})`; ctx.fillText('VENDAS', cx + .5, cy + 1);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  /* ---------- Cliques soltos chegando de fora ---------- */
  function spawnLead(l, first) {
    const ang = rand(0, TAU), far = Math.max(w, h) * rand(.55, .78) * (first ? rand(.6, 1) : 1);
    l.x = cx + Math.cos(ang) * far; l.y = cy + Math.sin(ang) * far * .85;
    l.v = rand(16, 30); l.sw = rand(-.7, .7); l.s = rand(.9, 1.9); l.age = 0; l.out = 0;
    return l;
  }

  /* ---------- Simulação ---------- */
  function step(dt) {
    time += dt;
    intro = Math.min(1, intro + dt / 1.6);
    spin += dt * .2;

    // câmera: parallax com o mouse, ou balanço suave
    const tp = BASE_PITCH + (pointer.active ? pointer.y * .22 : Math.sin(time * .35) * .05);
    const tr = BASE_ROLL + (pointer.active ? pointer.x * .16 : Math.cos(time * .27) * .04);
    const k = 1 - Math.exp(-dt * 3);
    cam.pitch = lerp(cam.pitch, tp, k); cam.roll = lerp(cam.roll, tr, k);

    core.beat = Math.max(0, core.beat - dt * 1.8);

    nodes.forEach((n) => {
      n.flash = Math.max(0, n.flash - dt * 1.6);
      n.next -= dt;
      if (n.next <= 0 && intro > .7) {
        pulses.push({ n, t: 0, dur: rand(1, 1.4) });
        n.flash = 1; n.next = rand(2.2, 3.8);
      }
    });
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]; p.t += dt / p.dur;
      if (p.t >= 1) { pulses.splice(i, 1); core.beat = 1; ripples.push({ r: Rc * 1.2, a: .5 }); }
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.r += dt * Ro * .55; r.a -= dt * .32;
      if (r.a <= 0) ripples.splice(i, 1);
    }
    sats.forEach((s) => { s.a -= dt * .55; });

    leads.forEach((l) => {
      const dx = cx - l.x, dy = cy - l.y, d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      l.x += (nx - ny * l.sw) * l.v * dt; l.y += (ny + nx * l.sw) * l.v * dt;
      l.age += dt;
      if (d < Ro * 1.02) l.out += dt * 1.6;
      if (l.out >= 1) spawnLead(l, false);
    });
  }

  /* ---------- Quadro ---------- */
  function render() {
    ctx.clearRect(0, 0, w, h);
    const e = easeOut(intro);
    const ro = Ro * (.55 + .45 * e), ri = Ri * (.4 + .6 * e);
    const { pitch, roll } = cam;
    const ip = pitch + .22, ir = roll + .5; // anel interno, inclinado diferente
    const scanA = time * .9;

    // cliques chegando
    leads.forEach((l) => {
      const d = Math.hypot(cx - l.x, cy - l.y);
      const near = clamp(1 - (d - Ro) / (Ro * 1.2), 0, 1);
      const a = clamp(l.age * 1.2, 0, 1) * (1 - l.out) * (.25 + .5 * near) * e;
      ctx.fillStyle = rgba(mix(GR, Y, near), a);
      ctx.beginPath(); ctx.arc(l.x, l.y, l.s, 0, TAU); ctx.fill();
      if (near > .5) glow(l.x, l.y, 6, Y, a * .4);
    });

    // metade de trás dos anéis
    drawRing(ri, ip, ir, false, .1 * e, -scanA * 1.4);
    drawRing(ro, pitch, roll, false, .12 * e, scanA);

    const pts = nodes.map((n) => ({ n, p: proj(ro, n.base + spin, pitch, roll) }));

    // ondas no plano do anel
    ripples.forEach((r) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(roll);
      ctx.strokeStyle = rgba(Y, r.a * e); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r, r.r * Math.sin(pitch), 0, 0, TAU); ctx.stroke();
      ctx.restore();
    });

    // conexões curvas
    pts.forEach(({ n, p }) => {
      const c = curve(p), dep = (p.d + 1) / 2;
      const g = ctx.createLinearGradient(p.x, p.y, cx, cy);
      g.addColorStop(0, rgba(Y, (.08 + .12 * dep + .35 * n.flash) * e)); g.addColorStop(1, rgba(Y, .02));
      ctx.strokeStyle = g; ctx.lineWidth = 1 + n.flash;
      ctx.beginPath(); ctx.moveTo(c.x0, c.y0); ctx.quadraticCurveTo(c.qx, c.qy, cx, cy); ctx.stroke();
    });

    // pulsos com rastro
    pulses.forEach((pl) => {
      const c = curve(pts.find((x) => x.n === pl.n).p), t = easeInOut(pl.t);
      for (let i = 10; i >= 0; i--) {
        const tt = t - i * .018; if (tt < 0) continue;
        const q = bez(c, tt), f = 1 - i / 11;
        ctx.fillStyle = rgba(YH, .85 * f); ctx.beginPath(); ctx.arc(q.x, q.y, .6 + 2 * f, 0, TAU); ctx.fill();
      }
      const q = bez(c, t); glow(q.x, q.y, 14, Y, .55);
    });

    const nodeA = (n) => easeOut(clamp((intro - .15 - nodes.indexOf(n) * .07) / .45, 0, 1));
    const drawSat = (front) => sats.forEach((s) => {
      const p = proj(ri, s.a, ip, ir);
      if ((p.d >= 0) !== front) return;
      for (let i = 6; i > 0; i--) {
        const q = proj(ri, s.a + i * .045, ip, ir);
        ctx.fillStyle = rgba(Y, .35 * (1 - i / 7) * e); ctx.beginPath(); ctx.arc(q.x, q.y, 1.6, 0, TAU); ctx.fill();
      }
      glow(p.x, p.y, 11, Y, .5 * e);
      ctx.fillStyle = rgba(YH, e); ctx.beginPath(); ctx.arc(p.x, p.y, 2.6 * p.s, 0, TAU); ctx.fill();
    });

    // de trás pra frente: pílulas de trás, núcleo, anéis da frente, pílulas da frente
    pts.filter((x) => x.p.d < 0).sort((a, b) => a.p.d - b.p.d).forEach(({ n, p }) => drawPill(n, p, nodeA(n)));
    drawSat(false);
    drawCore(easeBack(clamp(intro * 1.25, 0, 1)));
    drawRing(ri, ip, ir, true, .1 * e, -scanA * 1.4);
    drawRing(ro, pitch, roll, true, .12 * e, scanA);
    drawSat(true);
    pts.filter((x) => x.p.d >= 0).sort((a, b) => a.p.d - b.p.d).forEach(({ n, p }) => drawPill(n, p, nodeA(n)));
  }

  /* ---------- Loop ---------- */
  function loop(now) {
    if (!last) last = now;
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    step(dt); render();
    raf = requestAnimationFrame(loop);
  }
  function play() { if (!raf && !reduce && inView && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } }
  function pause() { cancelAnimationFrame(raf); raf = 0; }
  function still() { intro = 1; spin = .35; time = 2; render(); }

  if (!setup()) return;
  if (reduce) still(); else play();

  // pausa quando sai da tela ou quando a aba fica em segundo plano
  new IntersectionObserver(([en]) => { inView = en.isIntersecting; inView ? play() : pause(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { if (setup() && !raf) (reduce ? still() : render()); }).observe(canvas);
  } else {
    window.addEventListener('resize', () => { if (setup() && !raf) render(); });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!raf) (reduce ? still() : render()); });

  // parallax 3D: só com mouse de verdade (no celular, balanço automático)
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', (ev) => {
      pointer.x = ev.clientX / window.innerWidth - .5;
      pointer.y = ev.clientY / window.innerHeight - .5;
      pointer.active = true;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; });
  }
})();
