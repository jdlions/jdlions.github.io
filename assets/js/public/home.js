// Homepage interactions (external so the page can run under a strict CSP).
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const $ = s => document.querySelector(s);

  // ----- Nav: scrolled state, mobile menu, active section
  const nav = $('#nav'), menu = $('#menu-btn');
  const onScroll = () => nav.classList.toggle('is-scrolled', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  menu.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  });
  const links = [...nav.querySelectorAll('.nav-links a')];
  links.forEach(a => a.addEventListener('click', () => { nav.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); }));
  const spy = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(a => a.classList.toggle('is-active', a.hash === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  links.forEach(a => { const s = document.querySelector(a.hash); if (s) spy.observe(s); });

  // ----- Hero: light follows the pointer
  const hero = $('#hero');
  if (fine && !reduce) {
    let raf;
    hero.addEventListener('pointermove', e => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = hero.getBoundingClientRect();
        hero.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
        hero.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
      });
    });
    hero.addEventListener('pointerleave', () => { hero.style.setProperty('--mx', '50%'); hero.style.setProperty('--my', '30%'); });
  }

  // ----- Reveal on scroll
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // ----- Count-up numbers
  const countUp = el => {
    if (reduce) return;
    const target = Number(el.dataset.count) || 0, start = performance.now();
    const tick = t => {
      const p = Math.min(1, (t - start) / 1400);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(tick); else el.textContent = el.dataset.count;
    };
    requestAnimationFrame(tick);
  };
  setTimeout(() => document.querySelectorAll('.hero-facts [data-count]').forEach(countUp), 1300);

  // ----- About: words light up while scrolling (Toss-style)
  const para = document.querySelector('[data-words]');
  if (para && !reduce) {
    para.innerHTML = para.textContent.split(/(\s+)/).map(t => /^\s+$/.test(t) ? t : `<span class="wd">${t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</span>`).join('');
    const words = [...para.querySelectorAll('.wd')];
    const update = () => {
      const r = para.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (innerHeight * .9 - r.top) / (r.height + innerHeight * .4)));
      const n = Math.round(p * words.length);
      words.forEach((w, i) => w.classList.toggle('on', i < n));
    };
    addEventListener('scroll', update, { passive: true }); update();
  }

  // ----- 3D tilt + shine on covers
  const tilt = (card, cover, max) => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cover.style.setProperty('--ry', ((x - .5) * max * 2) + 'deg');
      cover.style.setProperty('--rx', ((.5 - y) * max * 1.4) + 'deg');
      cover.style.setProperty('--gx', (x * 100) + '%'); cover.style.setProperty('--gy', (y * 100) + '%');
    });
    card.addEventListener('pointerleave', () => { cover.style.removeProperty('--ry'); cover.style.removeProperty('--rx'); });
  };
  const stage = $('#latest-stage');
  if (fine && !reduce) stage.addEventListener('pointerenter', () => { const c = stage.querySelector('.cover'); if (c && !c.dataset.tilt) { c.dataset.tilt = 1; tilt(stage, c, 14); } });

  // ----- Archive: staggered entrance, filter, tilt
  const list = $('#archive-list');
  const seg = $('#season-filter'), pill = seg.querySelector('.seg-pill');
  const movePill = () => {
    const b = seg.querySelector('[aria-pressed="true"]');
    pill.style.width = b.offsetWidth + 'px';
    pill.style.transform = `translateX(${b.offsetLeft}px)`;
  };
  const cardIo = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    cardIo.unobserve(e.target);
    setTimeout(() => e.target.classList.remove('pre'), (Number(e.target.dataset.i) % 6) * 70);
  }), { rootMargin: '0px 0px -6% 0px' });
  const filter = (animate = true) => {
    const season = seg.querySelector('[aria-pressed="true"]').dataset.season;
    let i = 0;
    list.querySelectorAll('.issue').forEach(card => {
      const show = season === 'all' || card.dataset.season === season;
      card.hidden = !show;
      if (show && animate && !reduce) {
        card.classList.add('pre'); card.dataset.i = i++;
        requestAnimationFrame(() => requestAnimationFrame(() => cardIo.observe(card)));
      }
    });
  };
  const prepare = () => {
    list.querySelectorAll('.issue').forEach((card, i) => {
      if (!reduce) { card.classList.add('pre'); card.dataset.i = i; cardIo.observe(card); }
      if (fine && !reduce) tilt(card, card.querySelector('.cover'), 10);
    });
    filter(false);
  };
  seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    movePill(); filter(true);
  });
  addEventListener('resize', movePill);
  document.fonts?.ready.then(movePill); movePill();
  prepare();
  document.addEventListener('archive:rendered', () => { stage.querySelector('.cover')?.removeAttribute('data-tilt'); prepare(); });

  // ----- Copy e-mail
  const toast = $('#toast-message'); let timer;
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-copy]'); if (!btn) return;
    const text = btn.dataset.copy;
    const done = () => { toast.classList.add('show'); clearTimeout(timer); timer = setTimeout(() => toast.classList.remove('show'), 2200); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => { location.href = 'mailto:' + text; });
    else location.href = 'mailto:' + text;
  });
})();
