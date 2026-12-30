/* Shared behaviour layer for the seven sample sites.
   Every visual choice lives in each site's own CSS. This file only wires
   motion, the step viewer, the scroll route, the offer filter, the
   WhatsApp enquiry form and the phone tap-to-hide bars.
   If GSAP, ScrollTrigger or Lenis fail to load, everything still shows. */
(() => {
  const d = document, html = d.documentElement;
  const conn = navigator.connection || {};
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches || conn.saveData === true;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const G = window.gsap, ST = window.ScrollTrigger;
  const anim = !rm && !!G && !!ST;
  html.classList.add('js');
  if (rm) html.classList.add('rm');
  if (anim) { G.registerPlugin(ST); html.classList.add('anim'); }

  // Base helpers that every site needs. Low specificity so site CSS wins.
  const css = d.createElement('style');
  css.textContent = `
  .sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
  .w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em;margin-bottom:-.08em}
  .w>span{display:inline-block}
  a,button,summary,select,[role=tab],label[for]{cursor:pointer}
  input,textarea{cursor:text}
  [data-steps-stage]{display:grid;touch-action:pan-y}
  [data-step]{grid-area:1/1;opacity:0;visibility:hidden;transform:translateY(12px);transition:opacity .45s ease,transform .45s cubic-bezier(.2,.8,.2,1),visibility 0s .45s}
  [data-step].is-on{opacity:1;visibility:visible;transform:none;transition:opacity .45s ease,transform .45s cubic-bezier(.2,.8,.2,1),visibility 0s}
  [data-step] .zoom{transition:transform .35s ease;will-change:transform}
  [data-step].mag .zoom{transform:scale(1.07)}
  :where(.btn){position:relative;overflow:hidden}
  .ripple{position:absolute;border-radius:50%;pointer-events:none;background:currentColor;opacity:.25;transform:scale(0);animation:rip .6s ease-out forwards}
  @keyframes rip{to{transform:scale(1);opacity:0}}
  [data-header],[data-bar]{transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .3s ease,background-color .3s ease}
  .bars-hidden [data-header]{transform:translateY(-110%)}
  .bars-hidden [data-bar]{transform:translateY(110%)}
  .paused,.paused *{animation-play-state:paused!important}
  .rm *,.rm *::before,.rm *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
  [data-form-msg]:empty{display:none}
  [data-progress]{transform-origin:0 50%;transform:scaleX(0)}
  `;
  d.head.prepend(css);

  // Smooth scroll on mouse devices only.
  let lenis = null;
  if (anim && fine && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.12, anchors: true });
    lenis.on('scroll', ST.update);
    G.ticker.add(t => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
  }

  // Progress line and header shadow.
  const bar = d.querySelector('[data-progress]');
  const hdr = d.querySelector('[data-header]');
  const showBars = () => html.classList.remove('bars-hidden');
  const onScroll = () => {
    const y = scrollY, h = html.scrollHeight - innerHeight;
    if (bar) bar.style.transform = `scaleX(${h > 0 ? Math.min(1, y / h) : 0})`;
    if (hdr) hdr.classList.toggle('scrolled', y > 8);
    if (y < 10) showBars();
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Phone: tap empty space to hide header and bottom bar, tap again to show.
  const phone = matchMedia('(max-width: 760px)');
  d.addEventListener('click', e => {
    if (!phone.matches) return;
    if (e.target.closest('a,button,input,select,textarea,label,summary,details,[data-steps],[data-header],[data-bar],[data-notap]')) return;
    html.classList.toggle('bars-hidden');
  });
  d.addEventListener('focusin', showBars);

  // Word-by-word heading reveal. Full text kept once for screen readers.
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  d.querySelectorAll('[data-split]').forEach(el => {
    if (!anim) return;
    const txt = el.textContent.trim().replace(/\s+/g, ' ');
    el.innerHTML = `<span class="sr">${esc(txt)}</span><span aria-hidden="true">` +
      txt.split(' ').map(w => `<span class="w"><span>${esc(w)}</span></span>`).join(' ') + '</span>';
    G.from(el.querySelectorAll('.w>span'), {
      yPercent: 105, duration: 0.7, ease: 'power3.out', stagger: 0.05,
      scrollTrigger: { trigger: el, start: 'top 90%', once: true }
    });
  });

  // Section colours that change as each section scrolls in.
  const tinted = [...d.querySelectorAll('[data-bg]')];
  if (tinted.length) {
    if (anim) {
      tinted.forEach(s => ST.create({
        trigger: s, start: 'top 55%', end: 'bottom 55%',
        onToggle: self => self.isActive && G.to(d.body, { backgroundColor: s.dataset.bg, color: s.dataset.fg || null, duration: 0.6, overwrite: true })
      }));
    } else {
      tinted.forEach(s => { s.style.backgroundColor = s.dataset.bg; if (s.dataset.fg) s.style.color = s.dataset.fg; });
    }
  }

  // Step viewer: tabs, arrow keys, wheel over the image, sideways swipe.
  d.querySelectorAll('[data-steps]').forEach(box => {
    const tabs = [...box.querySelectorAll('[data-step-tab]')];
    const panels = [...box.querySelectorAll('[data-step]')];
    const stage = box.querySelector('[data-steps-stage]');
    let i = Math.max(0, panels.findIndex(p => p.classList.contains('is-on')));
    const render = () => {
      panels.forEach((p, k) => { p.classList.toggle('is-on', k === i); p.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
      tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i ? 'true' : 'false'); t.tabIndex = k === i ? 0 : -1; });
    };
    const go = n => {
      n = Math.max(0, Math.min(panels.length - 1, n));
      if (n === i) return false;
      i = n; render(); return true;
    };
    render();
    tabs.forEach((t, k) => t.addEventListener('click', () => go(k)));
    box.addEventListener('keydown', e => {
      if (['ArrowDown', 'ArrowRight'].includes(e.key)) { if (go(i + 1)) e.preventDefault(); focusTab(); }
      if (['ArrowUp', 'ArrowLeft'].includes(e.key)) { if (go(i - 1)) e.preventDefault(); focusTab(); }
    });
    const focusTab = () => { if (tabs.includes(d.activeElement)) tabs[i].focus(); };
    if (!stage) return;
    let lock = 0;
    stage.addEventListener('wheel', e => {
      if (Math.abs(e.deltaY) < 4) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const edge = (dir > 0 && i === panels.length - 1) || (dir < 0 && i === 0);
      if (edge) return; // let the page scroll on
      e.preventDefault(); e.stopPropagation();
      const now = Date.now();
      if (now - lock < 650) return;
      lock = now; go(i + dir);
    }, { passive: false });
    let sx = null, sy = null;
    stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
    stage.addEventListener('pointerup', e => {
      if (sx == null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1));
    });
    if (fine) {
      stage.addEventListener('mousemove', e => {
        const p = panels[i], z = p.querySelector('.zoom'); if (!z) return;
        const r = z.getBoundingClientRect();
        z.style.transformOrigin = `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
        p.classList.add('mag');
      });
      stage.addEventListener('mouseleave', () => panels.forEach(p => p.classList.remove('mag')));
    }
  });

  // Scroll-driven route: an icon follows an SVG path, stops light up.
  d.querySelectorAll('[data-route]').forEach(box => {
    const path = box.querySelector('.route-path');
    const draw = box.querySelector('.route-draw');
    const dot = box.querySelector('.route-dot');
    const stops = [...box.querySelectorAll('[data-at]')];
    if (!path || !dot) return;
    const len = path.getTotalLength();
    const set = p => {
      const pt = path.getPointAtLength(p * len);
      const pt2 = path.getPointAtLength(Math.min(len, p * len + 1));
      const ang = Math.atan2(pt2.y - pt.y, pt2.x - pt.x) * 180 / Math.PI;
      dot.setAttribute('transform', `translate(${pt.x} ${pt.y})` + (box.dataset.route === 'rotate' ? ` rotate(${ang})` : ''));
      if (draw) { draw.style.strokeDasharray = len; draw.style.strokeDashoffset = len * (1 - p); }
      stops.forEach(s => s.classList.toggle('reached', p >= parseFloat(s.dataset.at)));
    };
    if (anim) {
      set(0);
      ST.create({ trigger: box, start: 'top 75%', end: 'bottom 45%', scrub: 0.6, onUpdate: self => set(self.progress) });
    } else set(1);
  });

  // Offer grid: filter tabs, search, sort, empty state, re-entry motion.
  d.querySelectorAll('[data-offer]').forEach(box => {
    const list = box.querySelector('[data-list]');
    const items = [...box.querySelectorAll('[data-item]')];
    const tabs = [...box.querySelectorAll('[data-filter]')];
    const search = box.querySelector('[data-search]');
    const sort = box.querySelector('[data-sort]');
    const empty = box.querySelector('[data-empty]');
    const count = box.querySelector('[data-count]');
    items.forEach((it, k) => { it.dataset.order = k; });
    let cat = 'all';
    const apply = () => {
      const q = (search && search.value || '').trim().toLowerCase();
      const mode = sort ? sort.value : 'default';
      const shown = items.filter(it => {
        const okCat = cat === 'all' || it.dataset.cat.split(' ').includes(cat);
        const okQ = !q || it.textContent.toLowerCase().includes(q);
        it.hidden = !(okCat && okQ);
        return okCat && okQ;
      });
      const sorted = [...items].sort((a, b) => {
        if (mode === 'az') return a.dataset.name.localeCompare(b.dataset.name);
        if (mode === 'za') return b.dataset.name.localeCompare(a.dataset.name);
        return a.dataset.order - b.dataset.order;
      });
      sorted.forEach(it => list.appendChild(it));
      if (empty) empty.hidden = shown.length > 0;
      if (count) count.textContent = shown.length === 1 ? '1 item shown' : `${shown.length} items shown`;
      if (anim && shown.length) G.fromTo(shown, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: 'power2.out', stagger: 0.04, overwrite: true });
    };
    tabs.forEach(t => t.addEventListener('click', () => {
      cat = t.dataset.filter;
      tabs.forEach(x => x.setAttribute('aria-pressed', x === t ? 'true' : 'false'));
      apply();
    }));
    if (search) search.addEventListener('input', apply);
    if (sort) sort.addEventListener('change', apply);
    const reset = box.querySelector('[data-reset]');
    if (reset) reset.addEventListener('click', () => { cat = 'all'; if (search) search.value = ''; tabs.forEach(x => x.setAttribute('aria-pressed', x.dataset.filter === 'all' ? 'true' : 'false')); apply(); });
    if (count) count.textContent = `${items.length} items shown`;
  });

  // Price stickers slap on.
  if (anim) {
    ST.batch('.sticker', {
      start: 'top 92%', once: true,
      onEnter: els => G.fromTo(els, { scale: 1.7, rotate: -14, opacity: 0 }, { scale: 1, rotate: (i, el) => parseFloat(el.dataset.rot || -4), opacity: 1, duration: 0.5, ease: 'back.out(2.2)', stagger: 0.06 })
    });
  }

  // Card tilt with the pointer (mouse only).
  if (anim && fine) {
    d.querySelectorAll('[data-tilt]').forEach(el => {
      const rx = G.quickTo(el, 'rotationX', { duration: 0.4, ease: 'power2.out' });
      const ry = G.quickTo(el, 'rotationY', { duration: 0.4, ease: 'power2.out' });
      G.set(el, { transformPerspective: 700 });
      el.addEventListener('mousemove', e => {
        const r = el.getBoundingClientRect();
        ry(((e.clientX - r.left) / r.width - 0.5) * 8);
        rx(-((e.clientY - r.top) / r.height - 0.5) * 8);
      });
      el.addEventListener('mouseleave', () => { rx(0); ry(0); });
    });
  }

  // Press ripples.
  d.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn'); if (!b || rm) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    const sp = d.createElement('span'); sp.className = 'ripple';
    sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(sp); setTimeout(() => sp.remove(), 650);
  });

  // Pause looping art while it is off screen.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(en => en.target.classList.toggle('paused', !en.isIntersecting)));
    d.querySelectorAll('[data-loop]').forEach(el => io.observe(el));
  }

  // Enquiry form: validate, block bots for free, save locally, open WhatsApp.
  const loaded = Date.now();
  d.querySelectorAll('[data-wa-form]').forEach(f => {
    const msg = f.querySelector('[data-form-msg]');
    const say = (t, ok) => {
      msg.textContent = t; msg.classList.toggle('ok', !!ok); msg.classList.toggle('bad', !ok);
      if (anim) G.fromTo(msg, { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(2)' });
    };
    f.addEventListener('submit', e => {
      e.preventDefault();
      if (f.elements.website && f.elements.website.value) return; // honeypot
      if (Date.now() - loaded < 2500) { say('That was very fast. Wait a moment and press the button again.', false); return; }
      const bad = [...f.elements].find(el => el.willValidate && !el.checkValidity());
      if (bad) {
        const lab = f.querySelector(`label[for="${bad.id}"]`);
        say(`Check "${lab ? lab.textContent.replace('*', '').trim() : bad.name}": ${bad.validationMessage}`, false);
        bad.focus(); return;
      }
      const lines = [];
      [...f.elements].forEach(el => {
        if (!el.name || el.name === 'website' || !el.value || el.type === 'submit') return;
        const lab = f.querySelector(`label[for="${el.id}"]`);
        lines.push(`${lab ? lab.textContent.replace('*', '').trim() : el.name}: ${el.value.trim()}`);
      });
      const text = (f.dataset.intro || 'Hello, I would like to ask about your services.') + '\n' + lines.join('\n');
      try {
        const k = 'enquiries:' + location.pathname;
        const all = JSON.parse(localStorage.getItem(k) || '[]');
        all.push({ at: new Date().toISOString(), text }); localStorage.setItem(k, JSON.stringify(all));
      } catch (_) { /* storage blocked: WhatsApp still opens */ }
      window.open(`https://wa.me/${f.dataset.wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      say('Saved on this device. WhatsApp opened in a new tab with your details. Press send there to finish.', true);
      f.reset();
    });
  });

  // Site-specific hook.
  if (window.SITE && typeof window.SITE.init === 'function') {
    try { window.SITE.init({ gsap: G, ST, anim, fine, lenis }); } catch (err) { console.warn(err); }
  }
  if (anim) addEventListener('load', () => ST.refresh());
})();
