// 히어로 배경: 어두운 핵 주위를 도는 빛 입자 고리 (canvas 2D)
// 스크롤 진행도(window.heroProgress, 0~1)에 따라 고리 안으로 다가가듯 확대된다
(function () {
  const canvas = document.getElementById('orbitCanvas');
  // WebGL 블랙홀(blackhole.js)이 그리고 있으면 이 2D 버전은 쉰다
  if (!canvas || canvas.dataset.engine === 'webgl') return;
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TILT = 0.2;        // 고리를 옆에서 본 납작한 정도
  const CORE = 0.13;       // 핵 반지름 (화면 짧은 변 대비)
  const INNER = 0.17;
  const OUTER = 0.62;
  let w, h, dpr, particles, visible = true;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeParticles() {
    const count = w < 700 ? 1600 : 3200;
    particles = Array.from({ length: count }, () => {
      // 안쪽일수록 촘촘하게
      const t = Math.pow(Math.random(), 1.8);
      const r = INNER + t * (OUTER - INNER);
      return {
        r,
        a: Math.random() * Math.PI * 2,
        speed: 0.0009 / Math.pow(r, 1.5),
        size: 0.6 + Math.random() * 1.4,
        jitter: (Math.random() - 0.5) * 0.012
      };
    });
  }

  // 안쪽은 흰 금빛, 바깥은 짙은 주황
  function color(r, alpha) {
    const k = (r - INNER) / (OUTER - INNER);
    const g = Math.round(235 - k * 150);
    const b = Math.round(200 - k * 185);
    return `rgba(255, ${g}, ${Math.max(10, b)}, ${alpha})`;
  }

  // 입자마다 궤도를 따라 짧은 빛줄기를 그려 흐르는 원반처럼 보이게 한다
  function drawDisk(cx, cy, unit, front) {
    ctx.lineCap = 'round';
    for (const p of particles) {
      const s = Math.sin(p.a);
      if ((s > 0) !== front) continue;
      const r = (p.r + p.jitter) * unit;
      const trail = 0.05 + p.speed * 40;
      const k = (p.r - INNER) / (OUTER - INNER);
      ctx.strokeStyle = color(p.r, (1 - k) * 0.5 + 0.06);
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(p.a) * r, cy + s * r * TILT);
      ctx.lineTo(cx + Math.cos(p.a - trail) * r, cy + Math.sin(p.a - trail) * r * TILT);
      ctx.stroke();
    }
  }

  // 핵 뒤쪽 원반이 위아래로 휘어 보이는 빛의 띠: 얇은 호를 여러 겹 겹쳐 부드럽게
  function drawLensing(cx, cy, unit, t) {
    for (let i = 0; i < 28; i++) {
      const k = i / 27;
      const rx = unit * (CORE + 0.012 + k * 0.075);
      const ry = rx * (1.02 + k * 0.08);
      const flicker = 0.85 + Math.sin(t * 0.0012 + i) * 0.15;
      ctx.lineWidth = 1 + (1 - k) * 2.5;
      ctx.strokeStyle = color(INNER + k * (OUTER - INNER) * 0.6, (1 - k) * 0.22 * flicker);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
      // 아래쪽에 비치는 희미한 고리
      ctx.strokeStyle = color(INNER, (1 - k) * 0.06 * flicker);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.97, ry * 0.95, 0, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }
  }

  function frame(t) {
    const p = Math.min(1, Math.max(0, window.heroProgress || 0));
    const zoom = 1 + p * p * 7;
    // 세로로 긴 모바일 화면에서는 고리가 화면 밖까지 펼쳐지도록 높이 기준으로도 키운다
    const unit = Math.max(Math.min(w, h * 1.5), h * 0.7) * zoom;
    const cx = w / 2;
    const cy = h * 0.52;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#110f0d';
    ctx.fillRect(0, 0, w, h);

    // 원반 주변 은은한 빛 번짐 (원반 크기까지만)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.45);
    const halo = ctx.createRadialGradient(0, 0, unit * CORE, 0, 0, unit * 0.6);
    halo.addColorStop(0, 'rgba(255, 110, 40, 0.22)');
    halo.addColorStop(1, 'rgba(255, 110, 40, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-unit, -unit * 2, unit * 2, unit * 4);
    ctx.restore();

    ctx.globalCompositeOperation = 'lighter';
    drawDisk(cx, cy, unit, false);
    drawLensing(cx, cy, unit, t || 0);

    // 핵
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.shadowColor = 'rgba(255, 120, 50, 0.7)';
    ctx.shadowBlur = 36;
    ctx.fillStyle = '#0b0a09';
    ctx.beginPath();
    ctx.arc(cx, cy, unit * CORE, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 228, 205, 0.6)';
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    drawDisk(cx, cy, unit, true);
    ctx.globalCompositeOperation = 'source-over';

    if (!reduceMotion) {
      for (const q of particles) q.a += q.speed * (1 + p * 3);
    }
  }

  function loop(t) {
    if (visible) frame(t);
    if (!reduceMotion) requestAnimationFrame(loop);
  }

  resize();
  makeParticles();
  window.addEventListener('resize', () => { resize(); makeParticles(); if (reduceMotion) frame(); });
  window.addEventListener('scroll', () => { if (reduceMotion) frame(); }, { passive: true });

  // 화면 밖에 있을 때는 그리지 않는다
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  }

  loop();
  if (reduceMotion) frame();
})();
