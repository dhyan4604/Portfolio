(() => {
  const root = document.documentElement;
  const body = document.body;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const motion = hasGsap && !reduced;

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  if (motion) {
    root.classList.add('motion');
    gsap.registerPlugin(ScrollTrigger);
  }

  // =========================================
  // TEXT SPLITTING
  // =========================================

  // Wrap every word in a mask (span.w) with an inner span (span.wi), keeping nested tags intact.
  function splitWords(el) {
    if (el.dataset.splitDone) return $$('.wi', el);
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const parts = child.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(' '));
              return;
            }
            const outer = document.createElement('span');
            const inner = document.createElement('span');
            outer.className = 'w';
            inner.className = 'wi';
            inner.textContent = part;
            outer.appendChild(inner);
            frag.appendChild(outer);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR' && child.tagName !== 'I') {
          walk(child);
        }
      });
    };
    walk(el);
    el.dataset.splitDone = '1';
    return $$('.wi', el);
  }

  function splitChars(el) {
    if (el.dataset.splitDone) return $$('.c', el);
    const text = el.textContent;
    el.setAttribute('aria-label', text.trim());
    el.textContent = '';
    for (const ch of text) {
      if (ch === ' ') {
        el.appendChild(document.createTextNode(' '));
        continue;
      }
      const span = document.createElement('span');
      span.className = 'c';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = ch;
      el.appendChild(span);
    }
    el.dataset.splitDone = '1';
    return $$('.c', el);
  }

  // =========================================
  // NAVIGATION
  // =========================================

  const normalizePath = (path) => {
    const clean = path.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/+$/, '');
    return clean || '/';
  };

  const currentPath = normalizePath(window.location.pathname);
  $$('.main-nav a, .drawer-nav a').forEach((link) => {
    const url = new URL(link.href, window.location.href);
    if (url.origin === window.location.origin && normalizePath(url.pathname) === currentPath) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });

  const navToggle = $('.nav-toggle');
  const drawer = $('.drawer');
  let lenis = null;

  function setDrawer(open) {
    body.classList.toggle('drawer-open', open);
    if (drawer) drawer.setAttribute('aria-hidden', String(!open));
    if (navToggle) {
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
    if (lenis) open ? lenis.stop() : lenis.start();
  }

  if (navToggle && drawer) {
    navToggle.addEventListener('click', () => setDrawer(!body.classList.contains('drawer-open')));
    $$('a', drawer).forEach((a) => a.addEventListener('click', () => setDrawer(false)));
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setDrawer(false);
  });

  // Header: glass when scrolled, hides on scroll down, returns on scroll up
  const header = $('.site-header');
  const progress = $('.scroll-progress');
  let lastY = window.scrollY;

  function onScroll() {
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    if (header) {
      header.classList.toggle('is-scrolled', y > 30);
      const goingDown = y > lastY && y > 200;
      if (Math.abs(y - lastY) > 4 && !body.classList.contains('drawer-open')) {
        header.classList.toggle('is-hidden', goingDown);
      }
    }
    lastY = y;
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // =========================================
  // PAGE TRANSITIONS (CSS driven, so they work even if GSAP fails)
  // =========================================

  const curtain = $('.curtain');
  const preloader = $('.preloader');
  const isFirst = root.classList.contains('is-first');
  let introResolve;
  const introReady = new Promise((resolve) => (introResolve = resolve));

  function revealCurtain() {
    if (!curtain || !root.classList.contains('is-entering')) {
      introResolve();
      return;
    }
    curtain.getBoundingClientRect();
    curtain.classList.add('is-exit');
    root.classList.remove('is-entering');
    setTimeout(introResolve, 250);
  }

  function isTransitionLink(a, event) {
    if (!a || !curtain || reduced) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return false;
    if (a.target === '_blank' || a.hasAttribute('download')) return false;
    const href = a.getAttribute('href') || '';
    if (!href || href.startsWith('#') || /^(mailto|tel):/i.test(href) || /print|\.pdf$/i.test(href)) return false;
    const url = new URL(a.href, window.location.href);
    if (url.origin !== window.location.origin) return false;
    return normalizePath(url.pathname) !== currentPath || url.hash === '';
  }

  document.addEventListener('click', (event) => {
    const a = event.target.closest('a');
    if (!isTransitionLink(a, event)) return;
    const url = new URL(a.href, window.location.href);
    if (normalizePath(url.pathname) === currentPath) {
      event.preventDefault();
      lenis ? lenis.scrollTo(0) : window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    event.preventDefault();
    curtain.classList.remove('is-exit', 'is-cover');
    curtain.style.transition = 'none';
    curtain.style.transform = 'translateY(100%)';
    curtain.getBoundingClientRect();
    curtain.style.transition = '';
    curtain.style.transform = '';
    curtain.classList.add('is-cover');
    let gone = false;
    const go = () => {
      if (gone) return;
      gone = true;
      window.location.href = a.href;
    };
    curtain.addEventListener('transitionend', go, { once: true });
    setTimeout(go, 900);
  });

  // Coming back via the back button restores a covered page from bfcache
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && curtain) {
      curtain.classList.remove('is-cover');
      curtain.classList.add('is-exit');
    }
  });

  function runPreloader() {
    if (!preloader || !isFirst) {
      revealCurtain();
      return;
    }
    const count = $('[data-preload-count]', preloader);
    const bar = $('.preloader-bar span', preloader);

    if (!motion) {
      preloader.classList.add('is-done');
      introResolve();
      return;
    }

    const chars = $$('.preloader-name .c', preloader);
    const state = { v: 0 };
    const tl = gsap.timeline();
    tl.from(chars, { yPercent: 120, duration: 0.9, stagger: 0.04, ease: 'expo.out' })
      .to(state, {
        v: 100,
        duration: 1.5,
        ease: 'power3.inOut',
        onUpdate: () => {
          if (count) count.textContent = Math.round(state.v);
          if (bar) bar.style.transform = `scaleX(${state.v / 100})`;
        },
      }, 0)
      .to(chars, { yPercent: -120, duration: 0.6, stagger: 0.025, ease: 'power3.in' }, '+=0.1')
      .add(() => introResolve(), '-=0.15')
      .to(preloader, { yPercent: -100, duration: 0.9, ease: 'expo.inOut' }, '-=0.2')
      .set(preloader, { display: 'none' });
  }

  $$('.preloader-name [data-chars]').forEach(splitChars);
  runPreloader();

  // =========================================
  // NON-GSAP EXTRAS
  // =========================================

  const yearEl = $('[data-year]');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const clock = $('[data-clock]');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    });
    const tick = () => (clock.textContent = `${fmt.format(new Date())} IST`);
    tick();
    setInterval(tick, 1000);
  }

  $$('[data-to-top]').forEach((btn) =>
    btn.addEventListener('click', () => (lenis ? lenis.scrollTo(0, { duration: 1.6 }) : window.scrollTo({ top: 0, behavior: 'smooth' })))
  );

  // Button fill follows the pointer entry point
  $$('.btn').forEach((btn) => {
    btn.addEventListener('pointerenter', (e) => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--x', `${e.clientX - r.left}px`);
      btn.style.setProperty('--y', `${e.clientY - r.top}px`);
    });
    btn.addEventListener('pointerleave', (e) => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--x', `${e.clientX - r.left}px`);
      btn.style.setProperty('--y', `${e.clientY - r.top}px`);
    });
  });

  // Spotlight on cards
  $$('.card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
  });

  // Equalizer heights
  $$('.eq span').forEach((bar, i) => {
    bar.style.setProperty('--i', i);
    bar.style.setProperty('--h', (0.35 + Math.abs(Math.sin(i * 1.7)) * 0.65).toFixed(2));
  });

  // Typing terminal
  $$('[data-terminal]').forEach((term) => {
    const lines = JSON.parse(term.dataset.terminal);
    const render = (done, partial) => {
      term.innerHTML = '';
      done.forEach((l) => {
        const p = document.createElement('p');
        p.textContent = l;
        if (l.startsWith('✓')) p.className = 'ok';
        term.appendChild(p);
      });
      const p = document.createElement('p');
      p.textContent = partial;
      const caret = document.createElement('span');
      caret.className = 'caret';
      p.appendChild(caret);
      term.appendChild(p);
    };

    if (reduced) {
      render(lines, '');
      return;
    }

    let running = false;
    const type = async () => {
      if (running) return;
      running = true;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      while (term.isConnected) {
        const done = [];
        for (const line of lines) {
          const instant = line.startsWith('✓');
          if (instant) {
            await wait(260);
          } else {
            for (let i = 0; i <= line.length; i++) {
              render(done, line.slice(0, i));
              await wait(38 + Math.random() * 40);
            }
          }
          done.push(line);
          render(done, '');
          await wait(220);
        }
        await wait(2400);
      }
    };

    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        type();
        io.disconnect();
      }
    });
    io.observe(term);
  });

  // Project tabs (projects page)
  const tabsRoot = $('[data-project-tabs]');
  if (tabsRoot) {
    const tabs = $$('[data-project-target]', tabsRoot);
    const panels = $$('[data-project-panel]');
    const indicator = $('.tab-indicator', tabsRoot);

    const moveIndicator = (tab) => {
      if (!indicator) return;
      indicator.style.width = `${tab.offsetWidth}px`;
      indicator.style.transform = `translateX(${tab.offsetLeft}px)`;
    };

    const activate = (target) => {
      tabs.forEach((tab) => {
        const active = tab.dataset.projectTarget === target;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        if (active) moveIndicator(tab);
      });
      panels.forEach((panel) => {
        const show = panel.dataset.projectPanel === target;
        panel.hidden = !show;
        if (show && motion) {
          gsap.fromTo($$('.card', panel), { y: 50, opacity: 0, rotateX: -12 }, {
            y: 0, opacity: 1, rotateX: 0, duration: 0.9, stagger: 0.08, ease: 'expo.out',
          });
        }
      });
      if (hasGsap) ScrollTrigger.refresh();
    };

    tabsRoot.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-project-target]');
      if (btn) activate(btn.dataset.projectTarget);
    });
    tabsRoot.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = tabs.findIndex((t) => t.classList.contains('is-active'));
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      activate(next.dataset.projectTarget);
    });

    const initial = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
    moveIndicator(initial);
    window.addEventListener('resize', () => moveIndicator(tabs.find((t) => t.classList.contains('is-active'))));
  }

  // =========================================
  // HERO DOT FIELD (canvas)
  // =========================================

  const heroCanvas = $('[data-hero-canvas]');
  if (heroCanvas) {
    const ctx = heroCanvas.getContext('2d');
    const gap = 34;
    const radius = 170;
    let w = 0;
    let h = 0;
    let dots = [];
    let visible = true;
    const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = heroCanvas.clientWidth;
      h = heroCanvas.clientHeight;
      heroCanvas.width = w * dpr;
      heroCanvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = [];
      for (let y = gap / 2; y < h; y += gap) {
        for (let x = gap / 2; x < w; x += gap) dots.push({ x, y });
      }
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, w, h);
      mouse.x += (mouse.tx - mouse.x) * 0.12;
      mouse.y += (mouse.ty - mouse.y) * 0.12;
      for (const d of dots) {
        const wave = reduced ? 0 : Math.sin(t * 0.0009 + d.x * 0.012 + d.y * 0.01) * 3;
        const dx = d.x - mouse.x;
        const dy = d.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        let x = d.x;
        let y = d.y + wave;
        let size = 1;
        let alpha = 0.13 + (wave + 3) * 0.02;
        if (dist < radius) {
          const f = 1 - dist / radius;
          const push = f * f * 30;
          x += (dx / (dist || 1)) * push;
          y += (dy / (dist || 1)) * push;
          size += f * 2.2;
          alpha += f * 0.7;
        }
        ctx.fillStyle = dist < radius ? `rgba(214, 186, 255, ${alpha})` : `rgba(245, 242, 251, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const loop = (t) => {
      if (visible && !document.hidden) draw(t);
      requestAnimationFrame(loop);
    };

    resize();
    window.addEventListener('resize', resize);
    const hero = heroCanvas.closest('.hero') || heroCanvas.parentElement;
    hero.addEventListener('pointermove', (e) => {
      const r = heroCanvas.getBoundingClientRect();
      mouse.tx = e.clientX - r.left;
      mouse.ty = e.clientY - r.top;
    });
    hero.addEventListener('pointerleave', () => {
      mouse.tx = -9999;
      mouse.ty = -9999;
    });
    new IntersectionObserver((entries) => (visible = entries[0].isIntersecting)).observe(heroCanvas);

    if (reduced) draw(0);
    else requestAnimationFrame(loop);
  }

  // =========================================
  // CUSTOM CURSOR
  // =========================================

  const cursor = $('.cursor');
  if (cursor && finePointer && !reduced) {
    root.classList.add('has-cursor');
    const dot = $('.cursor-dot', cursor);
    const ring = $('.cursor-ring', cursor);
    const label = $('.cursor-label', cursor);
    const pos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const ringPos = { ...pos };

    window.addEventListener('pointermove', (e) => {
      pos.x = e.clientX;
      pos.y = e.clientY;
      cursor.classList.remove('is-hidden');
    });
    document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
    window.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
    window.addEventListener('pointerup', () => cursor.classList.remove('is-down'));

    document.addEventListener('pointerover', (e) => {
      const labelled = e.target.closest('[data-cursor]');
      const interactive = e.target.closest('a, button, [role="tab"]');
      cursor.classList.toggle('is-label', !!labelled);
      cursor.classList.toggle('is-hover', !labelled && !!interactive);
      if (labelled) label.textContent = labelled.dataset.cursor;
    });

    const follow = () => {
      ringPos.x += (pos.x - ringPos.x) * 0.16;
      ringPos.y += (pos.y - ringPos.y) * 0.16;
      dot.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
      requestAnimationFrame(follow);
    };
    follow();
  }

  // Everything below needs GSAP + motion allowed
  if (!motion) return;

  // =========================================
  // SMOOTH SCROLL
  // =========================================

  if (window.Lenis) {
    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);

    $$('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const target = $(a.getAttribute('href'));
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -80 });
      });
    });
  }

  // =========================================
  // MAGNETIC + TILT
  // =========================================

  if (finePointer) {
    $$('[data-magnetic]').forEach((el) => {
      const strength = parseFloat(el.dataset.magnetic) || 0.35;
      const xTo = gsap.quickTo(el, 'x', { duration: 0.8, ease: 'elastic.out(1, 0.4)' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.8, ease: 'elastic.out(1, 0.4)' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * strength);
        yTo((e.clientY - (r.top + r.height / 2)) * strength);
      });
      el.addEventListener('pointerleave', () => {
        xTo(0);
        yTo(0);
      });
    });

    $$('[data-tilt]').forEach((el) => {
      const max = parseFloat(el.dataset.tilt) || 8;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        gsap.to(el, { rotateY: px * max, rotateX: -py * max, transformPerspective: 900, duration: 0.6, ease: 'power3.out' });
      });
      el.addEventListener('pointerleave', () => {
        gsap.to(el, { rotateY: 0, rotateX: 0, duration: 1, ease: 'elastic.out(1, 0.5)' });
      });
    });
  }

  // =========================================
  // HERO INTRO
  // =========================================

  const intro = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });

  const heroChars = $$('[data-chars]').filter((el) => !el.closest('.preloader')).flatMap(splitChars);
  const pageTitle = $('[data-intro-split]');
  const pageTitleWords = pageTitle ? splitWords(pageTitle) : [];

  const navShell = $('.nav-shell');
  if (navShell) intro.from(navShell, { y: -40, opacity: 0, duration: 1.2 }, 0);
  if (heroChars.length) {
    intro.from(heroChars, { yPercent: 115, rotate: 6, duration: 1.4, stagger: 0.045 }, 0.05);
  }
  if (pageTitleWords.length) {
    intro.from(pageTitleWords, { yPercent: 115, rotate: 4, duration: 1.3, stagger: 0.05 }, 0.05);
  }
  const heroItems = $$('[data-hero-item]');
  if (heroItems.length) {
    intro.from(heroItems, { y: 40, opacity: 0, duration: 1.2, stagger: 0.1 }, 0.35);
  }
  const photo = $('[data-photo]');
  if (photo) {
    intro.from($('.photo-frame', photo), { clipPath: 'inset(100% 0% 0% 0%)', duration: 1.6, ease: 'expo.inOut' }, 0)
      .from($('.photo-frame img', photo), { scale: 1.4, duration: 2, ease: 'expo.out' }, 0.3)
      .from($('.photo-badge', photo), { scale: 0, rotate: -180, duration: 1.4 }, 0.8);
  }

  introReady.then(() => intro.play());

  // Hero leaves as you scroll
  const heroInner = $('.hero-inner');
  if (heroInner) {
    gsap.to(heroInner, {
      yPercent: 30,
      opacity: 0,
      scale: 0.94,
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });
    gsap.to('.hero-orbs', {
      yPercent: 40,
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });
  }

  // =========================================
  // SCROLL ANIMATIONS
  // =========================================

  // Headings rise word by word
  $$('[data-split]').forEach((el) => {
    const words = splitWords(el);
    gsap.from(words, {
      yPercent: 115,
      rotate: 5,
      duration: 1.2,
      stagger: 0.06,
      ease: 'expo.out',
      scrollTrigger: { trigger: el, start: 'top 88%' },
    });
  });

  // Paragraph that lights up word by word while scrubbing
  $$('[data-scrub-words]').forEach((el) => {
    const words = splitWords(el);
    gsap.fromTo(words, { opacity: 0.12 }, {
      opacity: 1,
      stagger: 0.1,
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 50%', scrub: true },
    });
  });

  // Generic fade-up, batched for natural stagger
  gsap.set('[data-reveal]', { y: 60, opacity: 0 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { y: 0, opacity: 1, duration: 1.2, stagger: 0.1, ease: 'expo.out', overwrite: true }),
  });

  // Cards flip up in 3D
  $$('[data-cards]').forEach((group) => {
    const cards = $$(':scope > *', group);
    gsap.set(cards, { transformPerspective: 1000, transformOrigin: '50% 100%' });
    gsap.from(cards, {
      y: 120,
      rotateX: -40,
      opacity: 0,
      duration: 1.3,
      stagger: 0.12,
      ease: 'expo.out',
      scrollTrigger: { trigger: group, start: 'top 85%' },
    });
  });

  // Parallax
  $$('[data-parallax]').forEach((el) => {
    const speed = parseFloat(el.dataset.parallax) || 0.15;
    gsap.fromTo(el, { yPercent: speed * 100 }, {
      yPercent: -speed * 100,
      ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });

  // Lines draw in
  $$('[data-line]').forEach((el) => {
    gsap.from(el, {
      scaleX: 0,
      transformOrigin: '0 50%',
      duration: 1.4,
      ease: 'expo.inOut',
      scrollTrigger: { trigger: el, start: 'top 92%' },
    });
  });

  // Count-up numbers
  $$('[data-count]').forEach((el) => {
    const end = parseFloat(el.dataset.count);
    const from = parseFloat(el.dataset.countFrom || 0);
    const decimals = parseInt(el.dataset.decimals || 0, 10);
    const state = { v: from };
    el.textContent = from.toFixed(decimals);
    gsap.to(state, {
      v: end,
      duration: 2,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%' },
      onUpdate: () => (el.textContent = state.v.toFixed(decimals)),
    });
  });

  // Scramble text
  $$('[data-scramble]').forEach((el) => {
    const final = el.textContent;
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&*+<>/';
    ScrollTrigger.create({
      trigger: el,
      start: 'top 90%',
      once: true,
      onEnter: () => {
        const state = { p: 0 };
        gsap.to(state, {
          p: 1,
          duration: 1.6,
          ease: 'power2.out',
          onUpdate: () => {
            const solid = Math.floor(state.p * final.length);
            el.textContent = final
              .split('')
              .map((ch, i) => (i < solid ? ch : glyphs[Math.floor(Math.random() * glyphs.length)]))
              .join('');
          },
          onComplete: () => (el.textContent = final),
        });
      },
    });
  });

  // Velocity-reactive marquees
  $$('[data-marquee]').forEach((marquee) => {
    const track = $('.marquee-track', marquee);
    const group = $('.marquee-group', track);
    if (!track || !group) return;
    const groupWidth = () => group.getBoundingClientRect().width;
    while (track.getBoundingClientRect().width < window.innerWidth * 2 + groupWidth()) {
      const clone = group.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      track.appendChild(clone);
    }
    const reverse = marquee.dataset.marquee === 'reverse' ? -1 : 1;
    let width = groupWidth();
    let x = 0;
    let dir = 1;
    let boost = 0;
    const skewTo = gsap.quickTo(track, 'skewX', { duration: 0.5, ease: 'power3.out' });
    window.addEventListener('resize', () => (width = groupWidth()));

    gsap.ticker.add((_, delta) => {
      const speed = (0.6 + boost) * (delta / 16.67);
      x -= speed * dir * reverse;
      if (x <= -width) x += width;
      if (x > 0) x -= width;
      gsap.set(track, { x });
      boost *= 0.94;
    });

    ScrollTrigger.create({
      trigger: marquee,
      start: 'top bottom',
      end: 'bottom top',
      onUpdate: (self) => {
        dir = self.direction;
        const v = self.getVelocity();
        boost = Math.min(Math.abs(v) / 150, 20);
        skewTo(gsap.utils.clamp(-8, 8, v / -300));
      },
      onLeave: () => skewTo(0),
      onLeaveBack: () => skewTo(0),
    });
  });

  // Timeline progress line
  $$('[data-timeline]').forEach((list) => {
    const fill = $('.xp-line-fill', list);
    if (fill) {
      gsap.to(fill, {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: { trigger: list, start: 'top 70%', end: 'bottom 60%', scrub: true },
      });
    }
    $$('.xp-item', list).forEach((item) => {
      ScrollTrigger.create({
        trigger: item,
        start: 'top 70%',
        onEnter: () => item.classList.add('is-active'),
        onLeaveBack: () => item.classList.remove('is-active'),
      });
      // Slide in sideways on wide screens; on phones a sideways slide clips at the screen edge
      const wide = window.innerWidth >= 900;
      gsap.from(item, {
        x: wide ? 60 : 0,
        y: wide ? 0 : 40,
        opacity: 0,
        duration: 1.2,
        ease: 'expo.out',
        scrollTrigger: { trigger: item, start: 'top 85%' },
      });
    });
  });

  // Numbered rows slide in
  $$('[data-rows]').forEach((list) => {
    gsap.from($$('.row', list), {
      yPercent: 100,
      opacity: 0,
      duration: 1.1,
      stagger: 0.1,
      ease: 'expo.out',
      scrollTrigger: { trigger: list, start: 'top 85%' },
    });
  });

  // Big contact type slides across
  $$('[data-contact-big]').forEach((el) => {
    gsap.fromTo(el, { xPercent: 5 }, {
      xPercent: -45,
      ease: 'none',
      scrollTrigger: { trigger: el.closest('section') || el, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });

  // Footer name pops letter by letter
  const footerName = $('.footer-name');
  if (footerName) {
    const chars = splitChars(footerName);
    gsap.from(chars, {
      yPercent: 100,
      duration: 1.2,
      stagger: 0.04,
      ease: 'expo.out',
      scrollTrigger: { trigger: footerName, start: 'top 98%' },
    });
  }

  // Image clip reveal + inner zoom
  $$('[data-img-reveal]').forEach((el) => {
    const img = $('img', el);
    gsap.from(el, {
      clipPath: 'inset(100% 0% 0% 0%)',
      duration: 1.6,
      ease: 'expo.inOut',
      scrollTrigger: { trigger: el, start: 'top 85%' },
    });
    if (img) {
      gsap.fromTo(img, { yPercent: -8 }, {
        yPercent: 8,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    }
  });

  // =========================================
  // RESPONSIVE PIECES (horizontal scroll, stacked cards)
  // =========================================

  const mm = gsap.matchMedia();

  mm.add('(min-width: 900px)', () => {
    $$('[data-hscroll]').forEach((section) => {
      const pin = $('.work-pin', section);
      const track = $('[data-hscroll-track]', section);
      const bar = $('.work-progress span', section);
      const distance = () => track.scrollWidth - window.innerWidth;

      const scroller = gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: pin,
          pin: true,
          start: 'center center',
          end: () => `+=${distance()}`,
          scrub: 1,
          invalidateOnRefresh: true,
          anticipatePin: 1,
          onUpdate: (self) => bar && (bar.style.transform = `scaleX(${self.progress})`),
        },
      });

      // Each card drifts and its visual parallaxes as it passes
      $$('.work-card', track).forEach((card) => {
        const inner = $('.mock-inner', card);
        gsap.fromTo(card, { rotate: 3, y: 40 }, {
          rotate: -3,
          y: -40,
          ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: scroller, start: 'left right', end: 'right left', scrub: true },
        });
        if (inner) {
          gsap.fromTo(inner, { xPercent: -8 }, {
            xPercent: 8,
            ease: 'none',
            scrollTrigger: { trigger: card, containerAnimation: scroller, start: 'left right', end: 'right left', scrub: true },
          });
        }
      });
    });

    // Projects page: cards stack and recede
    const stackCards = $$('.stack-card');
    stackCards.forEach((card, i) => {
      const next = stackCards[i + 1];
      if (!next) return;
      gsap.to(card, {
        scale: 0.9,
        opacity: 0.35,
        filter: 'blur(2px)',
        ease: 'none',
        scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 12%', scrub: true },
      });
    });
  });

  // Refresh once fonts and images settle
  const refresh = () => ScrollTrigger.refresh();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
  window.addEventListener('load', refresh);
})();
