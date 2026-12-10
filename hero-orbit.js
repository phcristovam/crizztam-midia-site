/* =========================================================
   Motion do hero · "Órbita"
   Os serviços giram num anel 3D e mandam dados ao núcleo (VENDAS).
   Cliques soltos chegam de fora e são capturados pelo sistema.
   Canvas puro, sem dependências. Pausa fora da tela, respeita
   "reduzir movimento", independe da taxa de quadros.
   Desempenho: brilhos, marcações e pílulas são pré-desenhados
   (sprites); no celular roda a 30 quadros/s; só começa depois
   que a página terminou de carregar.
========================================================= */
(() => {
  const canvas = document.querySelector('.hero-orbit');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  /* ---------- Paleta e utilitários ---------- */
  const Y = [255, 178, 30], YH = [255, 205, 95], YD = [230, 149, 0], GR = [139, 136, 145], WH = [242, 240, 245];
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
  const lowPower = window.matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  const FRAME_MS = lowPower ? 1000 / 30 : 0; // celular: 30 quadros/s bastam e poupam bateria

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
  let time = 0, intro = 0, spin = 0, last = 0, raf = 0, inView = true, ready = false, DPR = 1;
  let fontsBuilt = false, glowSprite = null, tickSprite = null, tickSize = 0, coreSprite = null, coreSize = 0;
  const pillCache = new Map();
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
    if (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1 && glowSprite) return true; // mesmo tamanho: nada a refazer
    const dpr = DPR = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pillScale = clamp(w / 440, .8, 1);
    cx = w * .5; cy = h * .49;
    // em telas estreitas a órbita encolhe para as pílulas não cortarem na borda
    Ro = Math.min(w * .4, w / 2 - 74 * pillScale, h * .42);
    Ri = Ro * .66;
    Rc = Math.min(w, h) * .082;
    if (!leads.length) for (let i = 0; i < (lowPower ? 20 : 34); i++) leads.push(spawnLead({}, true));
    buildSprites();
    if (document.fonts && document.fonts.status === 'loaded') fontsBuilt = true;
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
  /* brilho amarelo: um degradê desenhado uma vez e reaproveitado */
  function glow(x, y, r, c, a) {
    if (a <= .004 || r <= 0 || !glowSprite) return;
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * Math.min(1, a);
    ctx.drawImage(glowSprite, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = prev;
  }
  function roundRect(g, x, y, ww, hh, r) {
    g.beginPath();
    if (g.roundRect) { g.roundRect(x, y, ww, hh, r); return; }
    g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r);
    g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath();
  }

  /* ---------- Sprites (pré-desenhos) ---------- */
  function buildSprites() {
    // brilho
    const gs = document.createElement('canvas'); gs.width = gs.height = 128;
    const gg = gs.getContext('2d'), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, rgba(Y, 1)); gr.addColorStop(1, rgba(Y, 0));
    gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    glowSprite = gs;
    // marcações em volta do núcleo
    const r0 = Rc * 1.62;
    tickSize = Math.ceil((r0 + 8) * 2);
    const ts = document.createElement('canvas'); ts.width = ts.height = Math.ceil(tickSize * DPR);
    const tg = ts.getContext('2d'); tg.scale(DPR, DPR); tg.translate(tickSize / 2, tickSize / 2);
    for (let i = 0; i < 72; i++) {
      const ang = i / 72 * TAU, long = i % 6 === 0, r1 = r0 + (long ? 6 : 3);
      tg.strokeStyle = rgba(Y, long ? .5 : .2); tg.lineWidth = long ? 1.3 : 1;
      tg.beginPath(); tg.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0); tg.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1); tg.stroke();
    }
    tickSprite = ts;
    buildCore();
    buildPills();
  }
  function buildPills() {
    pillCache.clear();
    const sc = pillScale * 1.18 * DPR; // maior escala que a pílula atinge na frente
    nodes.forEach((n) => {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      g.font = `700 12.5px ${FB}`;
      const pw = g.measureText(n.name).width + 50, ph = 34, pad = 2;
      c.width = Math.ceil((pw + pad * 2) * sc); c.height = Math.ceil((ph + pad * 2) * sc);
      g.scale(sc, sc); g.translate(pw / 2 + pad, ph / 2 + pad);
      paintPill(g, n, 0);
      pillCache.set(n, { c, w: pw + pad * 2, h: ph + pad * 2 });
    });
  }

  /* Anel: só a metade de trás ou da frente, com um feixe de luz percorrendo */
  function drawRing(r, pitch, roll, front, alpha, scanA) {
    const N = 72;
    ctx.beginPath();
    let open = false;
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU;
      if ((Math.sin(a) >= 0) !== front) { open = false; continue; }
      const p = proj(r, a, pitch, roll);
      if (open) ctx.lineTo(p.x, p.y); else { ctx.moveTo(p.x, p.y); open = true; }
    }
    ctx.strokeStyle = `rgba(242,240,245,${(alpha * (front ? .85 : .5)).toFixed(3)})`;
    ctx.lineWidth = 1; ctx.stroke();
    // feixe: só os segmentos perto dele
    const SEG = .06;
    for (let j = -15; j < 15; j++) {
      const a0 = scanA + j * SEG, a1 = a0 + SEG, mid = (a0 + a1) / 2;
      if ((Math.sin(mid) >= 0) !== front) continue;
      const beam = Math.pow(clamp(1 - Math.abs(mid - scanA) / .9, 0, 1), 2);
      if (beam < .02) continue;
      const p0 = proj(r, a0, pitch, roll), p1 = proj(r, a1, pitch, roll);
      const depth = (p0.d + 1) / 2;
      ctx.strokeStyle = rgba(mix(WH, Y, Math.min(1, beam * 1.5)), alpha * (.35 + depth * .65) + beam * .7 * (.4 + depth * .6));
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

  /* Pílula de serviço com ícone (desenhada centrada na origem do contexto g) */
  function paintPill(g, n, f) {
    g.font = `700 12.5px ${FB}`;
    const tw = g.measureText(n.name).width;
    const pw = tw + 50, ph = 34, x = -pw / 2, y = -ph / 2;
    if (f > .01 && g === ctx) glow(0, 0, pw * .62, Y, .4 * f);
    const bgG = g.createLinearGradient(0, y, 0, y + ph);
    bgG.addColorStop(0, 'rgba(38,33,44,.95)'); bgG.addColorStop(1, 'rgba(20,17,25,.95)');
    roundRect(g, x, y, pw, ph, 17); g.fillStyle = bgG; g.fill();
    const bd = g.createLinearGradient(x, y, x + pw, y + ph);
    bd.addColorStop(0, rgba(Y, .45 + .55 * f)); bd.addColorStop(.55, 'rgba(242,240,245,.07)'); bd.addColorStop(1, rgba(Y, .18 + .6 * f));
    g.strokeStyle = bd; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(242,240,245,.16)';
    g.beginPath(); g.moveTo(x + 16, y + .6); g.lineTo(x + pw - 16, y + .6); g.stroke();
    // selo do ícone (acende quando o serviço envia dados)
    const bx = x + 17.5;
    g.beginPath(); g.arc(bx, 0, 12, 0, TAU);
    g.fillStyle = f > .02 ? rgba(mix([62, 44, 12], Y, f), 1) : 'rgba(255,178,30,.13)'; g.fill();
    g.save(); g.translate(bx - 7.2, -7.2); g.scale(.6, .6);
    g.strokeStyle = f > .5 ? '#18151D' : rgba(Y, 1); g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
    PATHS[n.icon].forEach((pp) => g.stroke(pp));
    g.restore();
    g.fillStyle = '#ECEAF1'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(n.name, x + 36, .5);
  }
  function drawPill(n, p, a) {
    if (a <= 0) return;
    const k = (p.d + 1) / 2;
    const s = pillScale * p.s * (.86 + .14 * k);
    const al = a * (.42 + .58 * k);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.scale(s, s); ctx.globalAlpha = al;
    const cached = pillCache.get(n);
    if (n.flash > .01 || !cached) paintPill(ctx, n, n.flash);
    else ctx.drawImage(cached.c, -cached.w / 2, -cached.h / 2, cached.w, cached.h);
    ctx.restore();
  }

  /* esfera do núcleo (com reflexo e texto) desenhada uma vez */
  function buildCore() {
    const R = Rc, pad = 4;
    coreSize = Math.ceil((R + pad) * 2);
    const c = document.createElement('canvas'); c.width = c.height = Math.ceil(coreSize * DPR * 1.1);
    const g2 = c.getContext('2d'); const k = c.width / coreSize; g2.scale(k, k); g2.translate(coreSize / 2, coreSize / 2);
    const g = g2.createRadialGradient(0 - R * .38, 0 - R * .45, R * .05, 0, 0, R * 1.02);
    g.addColorStop(0, rgba(YH, 1)); g.addColorStop(.45, rgba(Y, 1)); g.addColorStop(.85, rgba(YD, 1)); g.addColorStop(1, rgba([130, 72, 0], 1));
    g2.fillStyle = g; g2.beginPath(); g2.arc(0, 0, R, 0, TAU); g2.fill();
    const sh = g2.createRadialGradient(0 + R * .3, 0 + R * .55, 0, 0 + R * .3, 0 + R * .55, R);
    sh.addColorStop(0, `rgba(70,40,0,${.35 * 1})`); sh.addColorStop(1, 'rgba(70,40,0,0)');
    g2.fillStyle = sh; g2.beginPath(); g2.arc(0, 0, R, 0, TAU); g2.fill();
    g2.save(); g2.translate(0 - R * .34, 0 - R * .46); g2.rotate(-.55);
    const sp = g2.createRadialGradient(0, 0, 0, 0, 0, R * .42);
    sp.addColorStop(0, `rgba(242,240,245,${.6 * 1})`); sp.addColorStop(1, 'rgba(242,240,245,0)');
    g2.fillStyle = sp; g2.beginPath(); g2.ellipse(0, 0, R * .42, R * .22, 0, 0, TAU); g2.fill();
    g2.restore();
    g2.strokeStyle = `rgba(255,226,160,${.55 * 1})`; g2.lineWidth = 1;
    g2.beginPath(); g2.arc(0, 0, R - .5, 0, TAU); g2.stroke();

    const fs = clamp(R * .3, 9, 12.5);
    g2.font = `800 ${fs}px ${FD}`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    if ('letterSpacing' in ctx) g2.letterSpacing = '1px';
    g2.fillStyle = `rgba(24,21,29,${.88 * 1})`; g2.fillText('VENDAS', 0 + .5, 0 + 1);
    if ('letterSpacing' in ctx) g2.letterSpacing = '0px';
    coreSprite = c;
  }

  /* Núcleo: esfera com reflexo, anel de marcações e batida */
  function drawCore(a) {
    const b = easeOut(core.beat);
    const R = Rc * (1 + .08 * b) * a;
    if (R <= 1) return;
    const al = clamp(a, 0, 1);
    glow(cx, cy, R * 4.4, Y, (.17 + .16 * b) * al);

    if (tickSprite) {
      const k = R / Rc;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(time * .12); ctx.scale(k, k); ctx.globalAlpha = al;
      ctx.drawImage(tickSprite, -tickSize / 2, -tickSize / 2, tickSize, tickSize);
      ctx.restore();
    }

    if (coreSprite) {
      const k = R / Rc;
      ctx.save(); ctx.globalAlpha = al; ctx.translate(cx, cy); ctx.scale(k, k);
      ctx.drawImage(coreSprite, -coreSize / 2, -coreSize / 2, coreSize, coreSize);
      ctx.restore();
    }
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
    raf = requestAnimationFrame(loop);
    if (!last) last = now;
    const el = now - last;
    if (FRAME_MS && el < FRAME_MS - 2) return;
    const dt = Math.min(.05, el / 1000); last = now;
    step(dt); render();
  }
  function play() { if (ready && !raf && !reduce && inView && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } }
  function pause() { cancelAnimationFrame(raf); raf = 0; }
  function still() { intro = 1; spin = .35; time = 2; render(); }

  if (!setup()) return;
  // só começa depois que a página carregou, para não disputar o processador com o primeiro desenho
  const begin = () => { ready = true; if (reduce) still(); else play(); };
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
  const kick = () => idle(begin, { timeout: 1500 });
  if (document.readyState === 'complete') kick(); else addEventListener('load', kick, { once: true });

  // pausa quando sai da tela ou quando a aba fica em segundo plano
  new IntersectionObserver(([en]) => { inView = en.isIntersecting; inView ? play() : pause(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { if (setup() && !raf && ready) (reduce ? still() : render()); }).observe(canvas);
  } else {
    window.addEventListener('resize', () => { if (setup() && !raf) render(); });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (document.fonts.status !== 'loaded' || fontsBuilt) return; fontsBuilt = true; buildCore(); buildPills(); if (!raf && ready) (reduce ? still() : render()); });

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
