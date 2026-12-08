(() => {
  const $ = (s) => document.querySelector(s);
  const root = document.documentElement;
  const plates = [...document.querySelectorAll('.plate')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- memory fade: plates come into focus as they are reached ---------- */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
    : null;
  const resetPlates = () => {
    plates.forEach((p) => {
      p.classList.remove('in');
      if (io) io.observe(p); else p.classList.add('in');
    });
  };

  /* ---------- lightbox ---------- */
  const lb = $('#lb'), stage = $('#stage'), img = $('#lbImg');
  const num = $('#lbNum'), med = $('#lbMed');
  const btns = [$('#lbPrev'), $('#lbNext'), $('#lbClose')];
  const MAX = 5, TAP = 2.5;
  let idx = 0, s = 1, x = 0, y = 0, opener = null;
  const ptr = new Map();
  let down = null, moved = false, pinched = false, startDist = 0, startS = 1;

  const pad = (n) => String(n).padStart(2, '0');
  const apply = () => {
    img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    img.style.cursor = s > 1 ? 'grab' : 'zoom-in';
  };
  const clampPan = () => {
    const mx = Math.max(0, (img.clientWidth * s - stage.clientWidth) / 2);
    const my = Math.max(0, (img.clientHeight * s - stage.clientHeight) / 2);
    x = Math.min(mx, Math.max(-mx, x));
    y = Math.min(my, Math.max(-my, y));
  };
  const reset = () => { s = 1; x = 0; y = 0; apply(); };
  const setZoom = (ns, cx, cy) => {
    ns = Math.min(MAX, Math.max(1, ns));
    const r = stage.getBoundingClientRect();
    const px = cx - (r.left + r.width / 2);
    const py = cy - (r.top + r.height / 2);
    x = px - (px - x) * (ns / s);
    y = py - (py - y) * (ns / s);
    s = ns;
    if (s < 1.02) { s = 1; x = 0; y = 0; }
    clampPan();
    apply();
  };

  const show = (n, dir = 0) => {
    idx = (n + plates.length) % plates.length;
    const p = plates[idx], pi = p.querySelector('img');
    const spans = p.querySelectorAll('figcaption span');
    img.style.opacity = 0;
    reset();
    img.onload = () => {
      img.style.opacity = 1;
      if (!reduced.matches && img.animate) {
        img.animate(
          [{ opacity: 0, translate: `${dir * 56}px 0`, filter: 'blur(10px) brightness(.8)' },
           { opacity: 1, translate: '0 0', filter: 'blur(0) brightness(.95)' }],
          { duration: 750, easing: 'cubic-bezier(.2, .6, .2, 1)' }
        );
      }
    };
    img.src = pi.currentSrc || pi.src;
    img.alt = pi.alt;
    num.textContent = `${spans[0].textContent} / ${pad(plates.length)}`;
    med.textContent = spans[1].textContent;
    [idx - 1, idx + 1].forEach((j) => {
      new Image().src = plates[(j + plates.length) % plates.length].querySelector('img').src;
    });
  };
  const open = (n, from) => {
    opener = from;
    lb.hidden = false;
    root.style.overflow = 'hidden';
    show(n);
    $('#lbClose').focus();
  };
  const close = (refocus = true) => {
    lb.hidden = true;
    root.style.overflow = '';
    ptr.clear();
    if (refocus && opener) opener.focus();
  };

  plates.forEach((p, n) => {
    const b = p.querySelector('button');
    b.addEventListener('click', () => open(n, b));
  });
  $('#lbPrev').addEventListener('click', () => show(idx - 1, -1));
  $('#lbNext').addEventListener('click', () => show(idx + 1, 1));
  $('#lbClose').addEventListener('click', () => close());

  img.addEventListener('pointerdown', (e) => {
    img.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 1) { down = { x: e.clientX, y: e.clientY }; moved = false; pinched = false; }
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()];
      startDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      startS = s;
      pinched = true;
    }
  });
  img.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) moved = true;
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()];
      setZoom(startS * Math.hypot(a.x - b.x, a.y - b.y) / startDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (s > 1) {
      x += dx; y += dy; clampPan(); apply();
    }
  });
  img.addEventListener('pointerup', (e) => {
    const single = ptr.size === 1;
    ptr.delete(e.pointerId);
    if (!single || pinched) return;
    if (!moved) {
      if (s > 1) reset(); else setZoom(TAP, e.clientX, e.clientY);
    } else if (s === 1 && down && Math.abs(e.clientX - down.x) > 60) {
      show(idx + (e.clientX < down.x ? 1 : -1), e.clientX < down.x ? 1 : -1);
    }
  });
  img.addEventListener('pointercancel', (e) => ptr.delete(e.pointerId));
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    setZoom(s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
  }, { passive: false });
  window.addEventListener('resize', () => { if (!lb.hidden) { clampPan(); apply(); } });

  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    const r = stage.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') show(idx + 1, 1);
    else if (e.key === 'ArrowLeft') show(idx - 1, -1);
    else if (e.key === '+' || e.key === '=') setZoom(s * 1.4, cx, cy);
    else if (e.key === '-') setZoom(s / 1.4, cx, cy);
    else if (e.key === '0') reset();
    else if (e.key === 'Tab') {
      const first = btns[0], last = btns[btns.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- ink-cloud veil: a band of rim-lit clouds sweeps up the screen ---------- */
  const veil = $('#veil'), canvas = $('#veilCanvas'), vtitle = $('#veilTitle');
  const ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2;
  const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

  function puff(cx, cy, r, fill, rim) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    if (rim > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, Math.PI * 1.04, Math.PI * 1.68);
      ctx.strokeStyle = `rgba(214,205,186,${rim})`;
      ctx.lineWidth = Math.max(2, r * 0.045);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function playVeil(label, swap, done) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const W = innerWidth, H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const R = Math.min(150, Math.max(64, W * 0.09));
    const T = H * 1.35;                       /* band thickness: taller than the screen, so it fully covers mid-sweep */
    const y0 = H + R * 1.4;
    const travel = H + T + R * 2.4;
    const rand = lcg((Math.random() * 1e9) | 0);
    const row = (step, scale) => {
      const a = [];
      for (let px = -R; px < W + R * 1.5; px += step * (0.75 + rand() * 0.5)) {
        a.push({ x: px, r: R * (0.7 + rand() * 0.55) * scale, j: (rand() - 0.5) * R * 0.5, ph: rand() * TAU });
      }
      return a;
    };
    const lead = [row(R * 0.9, 1), row(R * 0.8, 0.9), row(R * 0.7, 0.85)];
    const trail = [row(R * 0.9, 1), row(R * 0.8, 0.85)];
    const wisps = Array.from({ length: 9 }, () => ({ y: rand(), len: W * (0.25 + rand() * 0.35), x: rand() * W, sp: 30 + rand() * 50, amp: 10 + rand() * 20 }));
    const bits = Array.from({ length: 72 }, () => ({
      x: rand() * W, y: rand() * H, s: 1.5 + rand() * 3.5,
      vx: 60 + rand() * 90, vy: -(20 + rand() * 60), ph: rand() * TAU, red: rand() < 0.16
    }));

    vtitle.firstElementChild.textContent = label;
    vtitle.style.opacity = 0;
    veil.hidden = false;
    root.style.overflow = 'hidden';

    const D = 1900;
    let t0 = null, last = 0, swapped = false;

    function frame(ts) {
      if (t0 === null) { t0 = ts; last = ts; }
      const u = Math.min(1, (ts - t0) / D);
      const e = ease(u);
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      const yL = y0 - travel * e;             /* leading edge of the band */
      const yT = yL + T;                      /* trailing edge */
      const now = ts / 1000;

      ctx.clearRect(0, 0, W, H);

      /* mist above the leading edge */
      const g0 = ctx.createLinearGradient(0, yL - R * 1.3, 0, yL + R * 0.5);
      g0.addColorStop(0, 'rgba(214,205,186,0)');
      g0.addColorStop(1, 'rgba(214,205,186,.07)');
      ctx.fillStyle = g0;
      ctx.fillRect(0, yL - R * 1.3, W, R * 1.8);

      /* band body */
      const top = yL + R * 0.9, bot = yT - R * 0.6;
      if (bot > top) {
        const gb = ctx.createLinearGradient(0, top, 0, bot);
        gb.addColorStop(0, '#1d1915');
        gb.addColorStop(0.18, '#14110f');
        gb.addColorStop(1, '#0d0c0b');
        ctx.fillStyle = gb;
        ctx.fillRect(0, top, W, bot - top);
      }

      /* leading clouds, deep row first so the top row sits in front */
      for (let k = lead.length - 1; k >= 0; k--) {
        const shade = ['#221d18', '#1a1613', '#15120f'][k];
        lead[k].forEach((p) => {
          const sway = Math.sin(now * 1.1 + p.ph) * R * 0.05;
          puff(p.x + sway, yL + k * R * 0.6 + p.j, p.r, shade, k === 0 ? 0.42 : 0.22);
        });
      }

      /* trailing clouds: softer, lit from beneath */
      for (let k = trail.length - 1; k >= 0; k--) {
        trail[k].forEach((p) => {
          const sway = Math.sin(now * 0.9 + p.ph) * R * 0.05;
          const cy = yT - R * 0.6 - k * R * 0.45 + p.j;
          ctx.beginPath();
          ctx.arc(p.x + sway, cy, p.r, 0, TAU);
          ctx.fillStyle = k === 0 ? '#16130f' : '#110e0c';
          ctx.fill();
          if (k === 0) {
            ctx.beginPath();
            ctx.arc(p.x + sway, cy, p.r - 1.5, Math.PI * 0.12, Math.PI * 0.62);
            ctx.strokeStyle = 'rgba(214,205,186,.14)';
            ctx.lineWidth = Math.max(2, p.r * 0.04);
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        });
      }

      /* wind streaks */
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(214,205,186,.1)';
      wisps.forEach((w) => {
        const wx = ((w.x + now * w.sp) % (W + w.len)) - w.len;
        const wy = Math.min(H, Math.max(0, w.y * H));
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.bezierCurveTo(wx + w.len * 0.3, wy - w.amp, wx + w.len * 0.6, wy + w.amp, wx + w.len, wy - w.amp * 0.4);
        ctx.stroke();
      });

      /* drifting seeds and a few red petals */
      const env = Math.pow(Math.sin(Math.PI * u), 0.8);
      bits.forEach((b) => {
        b.x += b.vx * dt;
        b.y += (b.vy + Math.sin(now * 2 + b.ph) * 25) * dt;
        if (b.x > W + 10) b.x = -10;
        if (b.y < -10) b.y = H + 10;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.ph + now * 1.1);
        ctx.fillStyle = b.red ? `rgba(154,53,45,${0.85 * env})` : `rgba(214,205,186,${0.55 * env})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, b.s * 1.6, b.s * 0.7, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      });

      /* title card while the page is covered */
      vtitle.style.opacity = String(smooth(0.4, 0.47, e) * (1 - smooth(0.55, 0.62, e)));

      if (!swapped && yL <= -H * 0.175) { swapped = true; swap(); }

      if (u < 1) {
        requestAnimationFrame(frame);
      } else {
        if (!swapped) swap();
        veil.hidden = true;
        root.style.overflow = '';
        ctx.clearRect(0, 0, W, H);
        done();
      }
    }
    requestAnimationFrame(frame);
  }

  /* ---------- pages (hash routes) ---------- */
  const PAGES = ['home', 'works', 'about', 'contact'];
  const LABEL = { home: 'Karthik Krishna K', works: 'Selected works', about: 'About', contact: 'Contact' };
  const TITLE = { home: 'Karthik Krishna K', works: 'Works · Karthik Krishna K', about: 'About · Karthik Krishna K', contact: 'Contact · Karthik Krishna K' };
  const fromHash = () => { const h = location.hash.slice(1); return PAGES.includes(h) ? h : 'home'; };
  let current = fromHash(), busy = false, pending = null;

  const mark = (page) => {
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  };
  const enter = (page, focus) => {
    root.dataset.page = page;
    current = page;
    document.title = TITLE[page];
    if (!lb.hidden) close(false);
    scrollTo({ top: 0, behavior: 'instant' });
    mark(page);
    if (page === 'works') resetPlates();
    flow.sync();
    if (focus) {
      const h = $(`#page-${page} h1`);
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
  };
  const go = (next) => {
    if (busy) { pending = next; return; }
    if (next === current) return;
    busy = true;
    const finish = () => {
      busy = false;
      const n = pending;
      pending = null;
      if (n && n !== current) go(n);
    };
    if (reduced.matches) {
      enter(next, true);
      $('main').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
      finish();
      return;
    }
    playVeil(LABEL[next], () => enter(next, true), finish);
  };
  window.addEventListener('hashchange', () => go(fromHash()));
  document.title = TITLE[current];
  mark(current);
  if (current === 'works') resetPlates();

  /* ---------- works flow: wind specks and drifting plates, driven by scrolling ---------- */
  const flow = (() => {
    const wind = $('#wind');
    if (reduced.matches || !wind) return { sync() {} };
    const wctx = wind.getContext('2d');
    let W = 0, H = 0, bits = [], running = false, boost = 0, lastY = 0, last = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = innerWidth; H = innerHeight;
      wind.width = Math.round(W * dpr); wind.height = Math.round(H * dpr);
      wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const mk = () => ({ x: Math.random() * W, y: Math.random() * H, s: 1.2 + Math.random() * 2.4, z: 0.4 + Math.random() * 0.9, ph: Math.random() * 6.28, red: Math.random() < 0.14 });
    const drift = (t) => {
      plates.forEach((p, i) => {
        const r = p.getBoundingClientRect();
        const c = (r.top + r.height / 2 - H / 2) / H;
        p.style.setProperty('--fy', (c * (i % 2 ? 46 : 78)).toFixed(1) + 'px');
        p.style.setProperty('--fx', (Math.sin(t / 2600 + i * 1.7) * 7).toFixed(1) + 'px');
      });
    };
    const frame = (ts) => {
      if (!running) return;
      const dt = Math.min(0.05, (ts - (last || ts)) / 1000);
      last = ts;
      boost += ((scrollY - lastY) - boost) * 0.12;
      lastY = scrollY;
      wctx.clearRect(0, 0, W, H);
      bits.forEach((b) => {
        b.x += (16 + 28 * b.z) * dt + Math.abs(boost) * 0.22 * b.z;
        b.y += (-8 * b.z + Math.sin(ts / 900 + b.ph) * 10) * dt - boost * 0.35 * b.z;
        if (b.x > W + 10) b.x = -10;
        if (b.y < -10) b.y = H + 10;
        if (b.y > H + 10) b.y = -10;
        wctx.save();
        wctx.translate(b.x, b.y);
        wctx.rotate(b.ph + ts / 1200);
        wctx.fillStyle = b.red ? 'rgba(154,53,45,.55)' : 'rgba(214,205,186,.32)';
        wctx.beginPath();
        wctx.ellipse(0, 0, b.s * 1.6, b.s * 0.7, 0, 0, 6.283);
        wctx.fill();
        wctx.restore();
      });
      drift(ts);
      requestAnimationFrame(frame);
    };
    const sync = () => {
      const on = root.dataset.page === 'works' && !document.hidden;
      if (on && !running) {
        running = true; last = 0; lastY = scrollY;
        resize();
        if (!bits.length) bits = Array.from({ length: 30 }, mk);
        requestAnimationFrame(frame);
      } else if (!on) {
        running = false;
      }
    };
    addEventListener('resize', () => { if (running) resize(); });
    document.addEventListener('visibilitychange', sync);
    return { sync };
  })();
  flow.sync();

  /* ---------- backdrop drift: drawings shift a little with the pointer and the scroll ---------- */
  if (!reduced.matches) {
    let raf = 0, px = 0, py = 0;
    const setVars = () => {
      raf = 0;
      root.style.setProperty('--mx', px.toFixed(3));
      root.style.setProperty('--my', py.toFixed(3));
      root.style.setProperty('--sy', String(Math.round(scrollY)));
    };
    const tick = () => { if (!raf) raf = requestAnimationFrame(setVars); };
    addEventListener('pointermove', (e) => {
      px = e.clientX / innerWidth * 2 - 1;
      py = e.clientY / innerHeight * 2 - 1;
      tick();
    }, { passive: true });
    addEventListener('scroll', tick, { passive: true });
  }

  /* ---------- copy email ---------- */
  const copy = $('#copy'), mail = $('#mail');
  copy.addEventListener('click', () => {
    const select = () => {
      const r = document.createRange();
      r.selectNodeContents(mail);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    };
    const done = (t) => { copy.textContent = t; setTimeout(() => { copy.textContent = 'Copy address'; }, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(mail.textContent.trim()).then(() => done('Copied'), () => { select(); done('Selected'); });
    } else { select(); done('Selected'); }
  });
})();
