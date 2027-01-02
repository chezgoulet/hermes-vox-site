(() => {
  const boot = () => {
    try { start(); }
    catch (e) { window.__voxerr = String(e && e.stack || e); document.body.classList.add('no-webgl'); }
  };
  function start() {
    const live = () => document.body.classList.add('live');
    if (typeof Vox === 'undefined' || !Vox.ok) {
      document.body.classList.add('no-webgl');
      return;
    }
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    const dprCap = 1.6;

    function fit(canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) return 0;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      return w / h;
    }

    function makeWater(canvas, mode, obj) {
      const mobile = window.innerWidth < 760;
      const n = mode === 'task' ? (mobile ? 2200 : 3000) : (mobile ? 1700 : 2400);
      const w = new Vox.Water(n);
      w.busy = false;
      if (mode === 'task') w.set('task', obj);
      else w.set(mode);
      return w;
    }

    const hero = document.getElementById('hero-being');
    if (!hero) return;
    const heroWater = new Vox.Water(window.innerWidth < 760 ? 4200 : 6800);
    heroWater.set('rest');
    const heroItem = { canvas: hero, w: heroWater, on: true, hero: true };

    const others = Array.from(document.querySelectorAll('canvas.being')).map((canvas) => ({
      canvas,
      w: null,
      on: false,
      mode: canvas.dataset.mode || 'rest',
      obj: canvas.dataset.obj || null,
    }));
    const items = [heroItem, ...others];

    const io = 'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            const it = others.find((x) => x.canvas === entry.target);
            if (!it) return;
            it.on = entry.isIntersecting;
            if (it.on && !it.w) it.w = makeWater(it.canvas, it.mode, it.obj);
          });
        }, { rootMargin: '180px' })
      : null;
    others.forEach((it) => { if (io) io.observe(it.canvas); else it.w = makeWater(it.canvas, it.mode, it.obj); });

    let grab = null;
    hero.addEventListener('pointerdown', (e) => {
      grab = [e.clientX, e.clientY, heroWater.orbit, heroWater.tilt];
      heroWater.held = true;
      try { hero.setPointerCapture(e.pointerId); } catch (_) {}
    });
    hero.addEventListener('pointermove', (e) => {
      if (!grab) return;
      heroWater.orbit = grab[2] + (e.clientX - grab[0]) * 0.009;
      heroWater.tilt = Math.max(-0.9, Math.min(0.9, grab[3] + (e.clientY - grab[1]) * 0.006));
    });
    const release = () => { grab = null; heroWater.held = false; };
    hero.addEventListener('pointerup', release);
    hero.addEventListener('pointercancel', release);

    live();

    function drawAll(dt, snap) {
      for (const it of items) {
        if (it !== heroItem && !it.on) continue;
        if (!it.w) continue;
        const a = fit(it.canvas);
        if (!a) continue;
        it.w.step(dt, a, snap);
        Vox.draw(it.w, it.canvas);
      }
    }

    drawAll(0.016, true);

    if (reduced && reduced.matches) {
      window.addEventListener('resize', () => drawAll(0.016, true));
      return;
    }

    let last = 0;
    function frame(now) {
      try {
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
        last = now;
        drawAll(dt, false);
        window.__voxframe = (window.__voxframe || 0) + 1;
      } catch (e) { window.__voxerr = String(e && e.stack || e); }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot, { once: true });
})();
