/* Crizztam Mídia — interações do esboço v1 */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  document.getElementById('ano').textContent = new Date().getFullYear();

  /* Refração SVG do liquid glass apenas em Chromium (Safari/Firefox ficam no blur) */
  const isChromium = !!window.chrome && /Chrome\//.test(navigator.userAgent);
  // no celular o filtro de refração é caro e quase imperceptível: fica só o blur
  if (isChromium && !reduce && fine) document.documentElement.classList.add('lg-refract');

  /* Título do hero: divide em palavras para a entrada em máscara */
  const title = document.querySelector('[data-split]');
  if (title) {
    let i = 0;
    const wrap = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span'); w.className = 'word';
            const s = document.createElement('span'); s.textContent = part; s.style.setProperty('--i', i++);
            w.append(s); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) wrap(n);
      });
    };
    wrap(title);
    requestAnimationFrame(() => setTimeout(() => title.classList.add('in'), 60));
  }

  /* Reveal ao rolar */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => {
    // escalona irmãos
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    const idx = sibs.indexOf(el);
    if (idx > 0) el.style.setProperty('--d', `${Math.min(idx, 6) * 0.08}s`);
    io.observe(el);
  });


  /* Header ao rolar */
  const header = document.querySelector('.site-header');
  const onScroll = () => header.classList.toggle('scrolled', scrollY > 30);
  onScroll(); addEventListener('scroll', onScroll, { passive: true });

  /* Fluxo do lead: acende as etapas em sequência */
  const steps = [...document.querySelectorAll('.flow-step')];
  if (steps.length && !reduce) {
    let k = 0;
    setInterval(() => {
      steps.forEach((s, j) => s.classList.toggle('lit', j === k));
      k = (k + 1) % steps.length;
    }, 800);
  }

  /* Linha do método preenche conforme a rolagem */
  const stepList = document.querySelector('.steps');
  const stepItems = [...document.querySelectorAll('.step')];
  const onMethod = () => {
    if (!stepList) return;
    const r = stepList.getBoundingClientRect();
    const p = Math.max(0, Math.min(1, (innerHeight * 0.75 - r.top) / (r.height + innerHeight * 0.25)));
    stepList.style.setProperty('--progress', p.toFixed(3));
    stepItems.forEach((s, i) => s.classList.toggle('on', p >= i / stepItems.length + 0.05));
  };
  onMethod(); addEventListener('scroll', onMethod, { passive: true });

  if (fine && !reduce) {
    /* Luz do cursor */
    const root = document.documentElement;
    addEventListener('pointermove', (e) => {
      root.style.setProperty('--mx', e.clientX + 'px');
      root.style.setProperty('--my', e.clientY + 'px');
    }, { passive: true });

    /* Reflexo do vidro segue o ponteiro dentro de cada componente */
    document.querySelectorAll('.glass').forEach((g) => {
      g.addEventListener('pointermove', (e) => {
        const r = g.getBoundingClientRect();
        g.style.setProperty('--gx', (e.clientX - r.left) + 'px');
        g.style.setProperty('--gy', (e.clientY - r.top) + 'px');
      });
    });


    /* Botões magnéticos */
    document.querySelectorAll('.magnetic').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.15}px, ${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  /* Gota de vidro no clique — segue a posição do ponteiro, não bloqueia navegação */
  document.querySelectorAll('.btn, .wa-float').forEach((b) => {
    b.addEventListener('pointerdown', (e) => {
      if (reduce) return;
      const r = b.getBoundingClientRect();
      const d = document.createElement('span');
      d.className = 'press-drop';
      d.style.left = (e.clientX - r.left) + 'px';
      d.style.top = (e.clientY - r.top) + 'px';
      b.append(d);
      setTimeout(() => d.remove(), 650);
    });
  });

  /* Cards de serviço: clique expande com descrição e especificações */
  const cards = [...document.querySelectorAll('.svc')];
  let lastPick = -1e9; // hora do último "Quero este serviço"
  const setOpen = (card, open) => {
    card.classList.toggle('open', open);
    card.querySelector('.svc-toggle').setAttribute('aria-expanded', open);
    card.querySelector('.svc-detail').hidden = !open;
    card.querySelector('.svc-close').tabIndex = open ? 0 : -1;
  };
  const toggleCard = (card) => {
    const willOpen = !card.classList.contains('open');
    const apply = () => {
      cards.forEach((c) => c !== card && c.classList.contains('open') && setOpen(c, false));
      setOpen(card, willOpen);
    };
    const done = () => {
      if (!willOpen || performance.now() - lastPick < 3000) return; // já está indo para o formulário
      const top = card.getBoundingClientRect().top + scrollY - 100;
      scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
    };
    if (document.startViewTransition && !reduce) {
      document.startViewTransition(apply).finished.then(done);
    } else { apply(); done(); }
  };
  cards.forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.svc-close')) { toggleCard(card); card.querySelector('.svc-toggle').focus({ preventScroll: true }); return; }
      if (card.classList.contains('open') && !e.target.closest('.svc-toggle')) return; // aberto: só o X ou o título fecham
      toggleCard(card);
    });
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = cards.find((c) => c.classList.contains('open'));
    if (open) { toggleCard(open); open.querySelector('.svc-toggle').focus({ preventScroll: true }); }
  });

  /* "Quero este serviço" já marca a opção no formulário */
  document.querySelectorAll('[data-pick]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const box = document.querySelector(`input[name="servico"][value="${a.dataset.pick}"]`);
      if (box) { box.checked = true; box.dispatchEvent(new Event('change', { bubbles: true })); }
      // rola até o formulário de forma explícita (não depende de outra rolagem em andamento)
      const form = document.getElementById('contato');
      if (!form) return;
      e.preventDefault();
      lastPick = performance.now();
      document.documentElement.classList.add('cv-full');
      requestAnimationFrame(() => {
        const top = form.getBoundingClientRect().top + scrollY;
        scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
        history.replaceState(null, '', '#contato');
      });
    });
  });

  /* Menu suspenso de serviços (seleção múltipla) */
  const dd = document.querySelector('.dd');
  if (dd) {
    const btn = dd.querySelector('.dd-btn'), menu = dd.querySelector('.dd-menu'), val = dd.querySelector('.dd-value');
    const boxes = [...menu.querySelectorAll('input')];
    const setDD = (open) => { menu.hidden = !open; btn.setAttribute('aria-expanded', open); dd.classList.toggle('open', open); };
    const render = () => {
      const sel = boxes.filter((b) => b.checked).map((b) => b.nextElementSibling.nextElementSibling.textContent);
      val.textContent = sel.length ? (sel.length > 2 ? `${sel.slice(0, 2).join(', ')} +${sel.length - 2}` : sel.join(', ')) : 'Selecione um ou mais serviços';
      val.classList.toggle('is-empty', !sel.length);
    };
    btn.addEventListener('click', () => setDD(menu.hidden));
    menu.addEventListener('change', render);
    document.addEventListener('click', (e) => { if (!dd.contains(e.target)) setDD(false); });
    dd.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { e.stopPropagation(); setDD(false); btn.focus(); } });
    render();
  }

  /* Máscara de telefone */
  const tel = document.querySelector('input[name="whats"]');
  tel?.addEventListener('input', () => {
    let v = tel.value.replace(/\D/g, '');
    if (v.length > 11 && v.startsWith('55')) v = v.slice(2); // preenchimento automático com +55
    v = v.slice(0, 11);
    if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, v.length - 4)}-${v.slice(-4)}`;
    else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
    else if (v.length) v = `(${v}`;
    tel.value = v;
  });

  /* Formulário → guarda o contato (czm-tracking) e abre a mensagem pronta no WhatsApp */
  const form = document.querySelector('.lead-form');
  let lastSend = -Infinity;
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (performance.now() - lastSend < 1500) return; // clique duplo não envia duas vezes
    const nome = form.nome, whats = form.whats;
    let ok = true;
    [nome, whats].forEach((f) => f.classList.remove('invalid'));
    if (!nome.value.trim()) { nome.classList.add('invalid'); ok = false; }
    // mesma regra do servidor: DDD + celular com 9 ou fixo
    if (!/^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(whats.value.replace(/\D/g, ''))) { whats.classList.add('invalid'); ok = false; }
    const note = form.querySelector('.form-note');
    if (!ok) { note.textContent = 'Confira o nome e o WhatsApp com DDD para continuar.'; note.classList.remove('ok'); return; }
    const servs = [...form.querySelectorAll('input[name="servico"]:checked')].map((c) => c.value);
    const msg = [
      `Olá! Sou ${nome.value.trim()}${form.empresa.value.trim() ? `, da ${form.empresa.value.trim()}` : ''}.`,
      'Quero receber a análise gratuita.',
      servs.length ? `Interesse: ${servs.join(', ')}.` : '',
      `Meu WhatsApp: ${whats.value}`,
    ].filter(Boolean).join('\n');
    // guarda o contato no nosso banco; se falhar, o WhatsApp abre do mesmo jeito
    lastSend = performance.now();
    try { window.czmTracking?.whatsapp?.(form.querySelector('[type=submit]')); window.czmTracking?.lead(form); } catch { /* não atrapalha o envio */ }
    note.textContent = 'Abrindo o WhatsApp com sua mensagem…'; note.classList.add('ok');
    window.open(`https://wa.me/5527981786015?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });
})();

/* ---------- FAQ: lista recolhida atrás de um botão ---------- */
(() => {
  const btn = document.querySelector('.faq-toggle');
  const panel = document.getElementById('faq-list');
  if (!btn || !panel) return;
  const label = btn.querySelector('.faq-toggle-label');
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    panel.classList.toggle('open', open);
    panel.inert = !open;
    label.textContent = open ? 'Ocultar perguntas' : 'Ver perguntas';
    if (!open) panel.querySelectorAll('details[open]').forEach((d) => { d.open = false; });
  });
})();

/* ---------- Menu do celular ---------- */
(() => {
  const header = document.querySelector('.site-header');
  const btn = document.querySelector('.nav-toggle');
  const menu = document.getElementById('menu-mobile');
  if (!header || !btn || !menu) return;
  const set = (open) => {
    header.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    menu.inert = !open;
  };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('click', (e) => { if (!header.contains(e.target)) set(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); } });
  matchMedia('(min-width: 981px)').addEventListener('change', (m) => { if (m.matches) set(false); });
})();

/* ---------- Desempenho: pausa animações que estão fora da tela ---------- */
(() => {
  if (!('IntersectionObserver' in window)) return;
  const targets = document.querySelectorAll('.hero-bg, .flow, .svc, .divider, .about-visual, .contact-glow');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const off = !e.isIntersecting;
      e.target.classList.toggle('anim-off', off);
      e.target.querySelectorAll('svg').forEach((svg) => {
        if (!svg.pauseAnimations) return;
        if (off) svg.pauseAnimations(); else svg.unpauseAnimations();
      });
    });
  }, { rootMargin: '120px 0px' });
  targets.forEach((t) => io.observe(t));
})();

/* ---------- Seções montadas sob demanda: antes de rolar por link interno, monta tudo ---------- */
(() => {
  const root = document.documentElement;
  const full = () => root.classList.add('cv-full');
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('a[href^="#"], [data-pick]')) full();
  }, true);
  if (location.hash) full();
  addEventListener('hashchange', full);
})();

/* ---------- WhatsApp flutuante: escondido no topo da página (não cobre o hero) ---------- */
(() => {
  const wa = document.querySelector('.wa-float');
  if (!wa) return;
  let ticking = false;
  const update = () => { ticking = false; wa.classList.toggle('wa-hide', scrollY < innerHeight * 0.6); };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update, { passive: true });
  update();
})();
