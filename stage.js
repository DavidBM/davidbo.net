// Gallery stage controller for davidbo.net: warm paper canvas hosting 11 lazy-loaded WebGL2 figures.
(() => {
  const FIGURES = [
    { id: 'lensing',       num: '01', path: './figures/01-lensing.js' },
    { id: 'gyroid',        num: '02', path: './figures/02-gyroid.js' },
    { id: 'caustics',      num: '03', path: './figures/03-caustics.js' },
    { id: 'dispersion',    num: '04', path: './figures/04-dispersion.js' },
    { id: 'thinfilm',      num: '05', path: './figures/05-thinfilm.js' },
    { id: 'fourier-time',  num: '06', path: './figures/06-fourier-time.js' },
    { id: 'lorentz-cone',  num: '07', path: './figures/07-lorentz-cone.js' },
    { id: 'hamiltonian',   num: '08', path: './figures/08-hamiltonian.js' },
    { id: 'hopf-tubes',    num: '09', path: './figures/09-hopf-tubes.js' },
    { id: 'paxos-gpu',     num: '10', path: './figures/10-paxos-gpu.js' },
    { id: 'graph-routing', num: '11', path: './figures/11-graph-routing.js' }
  ];

  // Progressive-enhancement copy-email and copy-link buttons (works even if WebGL is disabled).
  async function copyWithFallback(text, promptLabel) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    window.prompt(promptLabel, text);
    return false;
  }

  for (const btn of document.querySelectorAll('[data-copy-email]')) {
    const orig = btn.textContent;
    let timer = 0;
    btn.hidden = false;
    btn.addEventListener('click', async () => {
      const addr = btn.dataset.copyEmail || 'hi@davidbo.net';
      const copied = await copyWithFallback(addr, 'Copy email address:');
      if (copied) {
        clearTimeout(timer);
        btn.textContent = 'Copied ' + addr;
        timer = setTimeout(() => { btn.textContent = orig; }, 2000);
      }
    });
  }
  for (const btn of document.querySelectorAll('[data-copy-link]')) {
    const orig = btn.textContent;
    let timer = 0;
    btn.hidden = false;
    btn.addEventListener('click', async () => {
      const target = btn.dataset.copyLink || location.href;
      const copied = await copyWithFallback(target, 'Copy link:');
      if (copied) {
        clearTimeout(timer);
        btn.textContent = 'Link copied';
        timer = setTimeout(() => { btn.textContent = orig; }, 2000);
      }
    });
  }

  const figure = document.querySelector('figure');
  const plot = figure?.querySelector('.plot');
  const canvas = plot?.querySelector('canvas');
  const numEl = figure?.querySelector('.fig-num');
  const titleEl = figure?.querySelector('.fig-title');
  const eqEl = figure?.querySelector('.formula');
  const prevBtn = figure?.querySelector('[data-action="prev"]');
  const nextBtn = figure?.querySelector('[data-action="next"]');
  const randBtn = figure?.querySelector('[data-action="random"]');
  const shareBtn = figure?.querySelector('[data-action="share"]');
  const pauseBtn = figure?.querySelector('[data-action="pause"]');
  if (!figure || !plot || !canvas) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: true,
    powerPreference: 'low-power'
  });

  const moduleCache = new Map();
  let currentIndex = pickInitialIndex();
  let activeModule = null;
  let activeInstance = null;
  let loadSeq = 0;
  let paperFallback = null;

  function isNearViewport() {
    const r = plot.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 900;
    return r.width > 0 && r.height > 0 && r.bottom >= -60 && r.top <= vh + 60;
  }

  let visible = isNearViewport();
  let paused = motion.matches;
  let frame = 0;
  let last = 0;
  let time = 0;
  let px = 0, py = 0, aimX = 0, aimY = 0;

  function pickInitialIndex() {
    const param = new URLSearchParams(location.search).get('fig');
    if (param) {
      const byNum = Number.parseInt(param, 10);
      if (byNum >= 1 && byNum <= FIGURES.length) return byNum - 1;
      const byId = FIGURES.findIndex(f => f.id === param.toLowerCase());
      if (byId >= 0) return byId;
    }
    return Math.floor(Math.random() * FIGURES.length);
  }

  function resetGL() {
    if (!gl) return;
    gl.useProgram(null);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.clearColor(248 / 255, 248 / 255, 244 / 255, 1);
  }

  function disposeActive() {
    if (activeInstance && gl) {
      try { activeInstance.dispose?.(gl); } catch (_) {}
    }
    activeInstance = null;
    resetGL();
  }

  function syncSize() {
    const rect = plot.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * ratio));
    const h = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    return { w, h, dpr: ratio };
  }

  function drawFallback() {
    if (!activeModule?.fallback) return false;
    paperFallback ??= document.createElement('canvas');
    if (!paperFallback.isConnected) canvas.replaceWith(paperFallback);
    const rect = plot.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * ratio));
    const h = Math.max(1, Math.round(rect.height * ratio));
    paperFallback.width = w;
    paperFallback.height = h;
    const ctx = paperFallback.getContext('2d');
    if (!ctx) return false;
    activeModule.fallback(ctx, w, h);
    paperFallback.classList.add('ready');
    return true;
  }

  function renderOnce() {
    if (!activeInstance || !gl || gl.isContextLost()) {
      drawFallback();
      return;
    }
    const { w, h, dpr } = syncSize();
    activeInstance.render(gl, {
      w, h, dpr,
      time: motion.matches ? 0 : time,
      pointer: [px, py],
      reducedMotion: motion.matches
    });
    canvas.classList.add('ready');
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (last && now - last < 32) return;
    const dt = last ? Math.min(0.08, (now - last) / 1000) : 0;
    last = now;
    time += dt;
    const k = 1 - Math.exp(-dt * 5);
    px += (aimX - px) * k;
    py += (aimY - py) * k;
    renderOnce();
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    if (pauseBtn) {
      pauseBtn.hidden = !activeInstance || motion.matches;
      pauseBtn.textContent = paused ? 'Resume' : 'Pause';
      pauseBtn.classList.toggle('play', paused);
    }
    if (document.hidden || !visible) return;
    renderOnce();
    if (activeInstance && !paused && !motion.matches) {
      frame = requestAnimationFrame(tick);
    }
  }

  async function loadFigure(index, updateUrl = false) {
    const seq = ++loadSeq;
    currentIndex = (index + FIGURES.length) % FIGURES.length;
    const meta = FIGURES[currentIndex];
    let mod = moduleCache.get(meta.id);
    if (!mod) {
      try {
        const imported = await import(meta.path);
        mod = imported.default;
        moduleCache.set(meta.id, mod);
      } catch (err) {
        console.warn('Figure load failed:', meta.id, err);
        return;
      }
    }
    if (seq !== loadSeq) return;

    canvas.classList.remove('ready');
    disposeActive();
    activeModule = mod;
    time = 0;
    px = py = 0;

    if (numEl) numEl.textContent = `Fig. ${mod.num || meta.num}/${String(FIGURES.length).padStart(2, '0')}`;
    if (titleEl) titleEl.textContent = mod.title || meta.id;
    if (eqEl) eqEl.textContent = mod.equation || '';
    plot.dataset.aperture = mod.darkAperture ? 'dark' : 'paper';

    if (gl && !gl.isContextLost()) {
      if (paperFallback?.isConnected) paperFallback.replaceWith(canvas);
      try {
        activeInstance = mod.init(gl);
      } catch (err) {
        console.warn('Figure init failed:', meta.id, err);
        activeInstance = null;
      }
    }

    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('fig', meta.id);
      history.replaceState(null, '', url);
    }

    // Paint the first frame synchronously before waiting on IntersectionObserver
    // so mobile and fast-scroll visitors never see an uninitialized black canvas.
    renderOnce();
    visible = isNearViewport();
    schedule();
  }

  prevBtn?.addEventListener('click', () => loadFigure(currentIndex - 1, true));
  nextBtn?.addEventListener('click', () => loadFigure(currentIndex + 1, true));
  randBtn?.addEventListener('click', () => {
    let next = currentIndex;
    while (next === currentIndex && FIGURES.length > 1) {
      next = Math.floor(Math.random() * FIGURES.length);
    }
    loadFigure(next, true);
  });
  pauseBtn?.addEventListener('click', () => {
    paused = !paused;
    schedule();
  });
  if (shareBtn) {
    const orig = shareBtn.textContent;
    let timer = 0;
    shareBtn.hidden = false;
    shareBtn.addEventListener('click', async () => {
      const meta = FIGURES[currentIndex];
      const url = `https://davidbo.net/?fig=${meta.id}`;
      const copied = await copyWithFallback(url, 'Copy figure link:');
      if (copied) {
        clearTimeout(timer);
        shareBtn.textContent = 'Copied';
        timer = setTimeout(() => { shareBtn.textContent = orig; }, 1800);
      }
    });
  }

  plot.addEventListener('pointermove', e => {
    if (paused || motion.matches || e.pointerType === 'touch') return;
    const rect = plot.getBoundingClientRect();
    aimX = Math.max(-1, Math.min(1, 2 * (e.clientX - rect.left) / rect.width - 1));
    aimY = Math.max(-1, Math.min(1, 1 - 2 * (e.clientY - rect.top) / rect.height));
  });
  plot.addEventListener('pointerleave', () => { aimX = aimY = 0; });

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    activeInstance = null;
    schedule();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    loadFigure(currentIndex, false);
  });

  if (window.IntersectionObserver) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(plot);
  }
  if (window.ResizeObserver) {
    new ResizeObserver(() => {
      if (activeInstance) renderOnce();
      schedule();
    }).observe(plot);
  }
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', () => {
    paused = motion.matches;
    schedule();
  });
  window.addEventListener('resize', schedule);

  loadFigure(currentIndex, false);
})();
