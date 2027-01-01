// Homepage interactions (external so the page can run under a strict CSP).
(() => {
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

  // ----- Reveal on scroll
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // ----- Archive: season filter
  const list = $('#archive-list'), seg = $('#season-filter'), pill = seg.querySelector('.seg-pill');
  const apply = () => {
    const b = seg.querySelector('[aria-pressed="true"]'), season = b.dataset.season;
    pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft}px)`;
    list.querySelectorAll('.issue').forEach(card => { card.hidden = season !== 'all' && card.dataset.season !== season; });
  };
  seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); apply();
  });
  addEventListener('resize', apply); document.fonts?.ready.then(apply); apply();
  document.addEventListener('archive:rendered', apply);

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
