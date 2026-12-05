// 히어로 배경: WebGL 셰이더로 그린 블랙홀
// 픽셀마다 빛줄기를 쏘아 중력에 휘는 경로를 따라가며(레이마칭) 강착원반·광자 고리·별을 그린다.
// 단위는 사건의 지평선 반지름 = 1. 스크롤 진행도(window.heroProgress)에 따라 카메라가 지평선으로 다가간다.
// WebGL을 못 쓰면 아무것도 하지 않고 orbit.js(2D 버전)가 대신 그린다.
(function () {
  const canvas = document.getElementById('orbitCanvas');
  if (!canvas) return;
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return;
  canvas.dataset.engine = 'webgl';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

  const vert = `
    attribute vec2 aPos;
    void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const frag = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uTime;
    uniform float uProgress;
    uniform vec2 uPointer;
    uniform float uSteps;
    uniform float uIntro;
    uniform float uDetail;     // 가는 빛줄기 세기 (작은 화면에선 낮춰 자글거림 방지)

    const vec3 EMBER = vec3(0.95, 0.32, 0.03);
    const vec3 GOLD  = vec3(1.0, 0.62, 0.16);
    const float DISK_IN = 3.0;
    const float TAU = 6.2831853;
    const float DISK_OUT = 14.0;

    float hash(vec2 p) {
      p = fract(p * vec2(234.34, 435.345));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.07 + vec2(5.2, 1.3); a *= 0.5; }
      return v;
    }

    // 방향별로 흩뿌린 별
    vec3 stars(vec3 d) {
      vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * 70.0;
      vec2 id = floor(uv), f = fract(uv) - 0.5;
      float h = hash(id);
      vec2 off = vec2(hash(id + 3.7), hash(id + 9.1)) - 0.5;
      float s = step(0.965, h) * smoothstep(0.09, 0.0, length(f - off * 0.6));
      float tw = 0.75 + 0.25 * sin(uTime * 2.0 + h * 40.0);
      return s * tw * mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hash(id + 1.3)) * (0.4 + 1.6 * fract(h * 13.0));
    }

    // 궤도를 따라 길게 늘어난 가는 빛줄기: 반지름 방향으로는 촘촘하고, 각도 방향으로는 길다
    // lod: 원반을 정면에 가깝게 볼수록 1, 비스듬히(납작하게) 볼수록 0 — 0에 가까우면 가는 줄을 흐리게 해 자글거림을 막는다
    float filaments(float r, float a, float lod) {
      float warp = fbm(vec2(r * 2.5, a * 1.5) + vec2(0.0, uTime * 0.05)) * 5.0;
      float base = fbm(vec2(r * 6.0 + warp * 0.4, a * 1.2));
      // 궤도를 따라 밝고 어두운 덩어리가 지나가야 흐름이 눈에 보인다
      float clump = noise(vec2(r * 3.5, a * 5.0));
      float strand = 1.0 - abs(noise(vec2(r * 24.0 + warp, a * 2.0)) * 2.0 - 1.0);
      float fine = 1.0 - abs(noise(vec2(r * 52.0 + warp * 1.7, a * 2.5)) * 2.0 - 1.0);
      float sw = mix(0.3, 1.0, lod);
      return (base * 0.55 + clump * 0.45) * (0.75 + (1.0 - sw) * 0.35) + pow(strand, mix(2.2, 3.0, uDetail)) * 0.75 * sw + pow(fine, 6.0) * 0.3 * uDetail * lod;
    }

    // 뜨거운 정도에 따른 색: 짙은 적갈색 → 주황 → 금빛 → 흰빛
    vec3 ramp(float h) {
      vec3 c = mix(vec3(0.35, 0.06, 0.01), EMBER, smoothstep(0.0, 0.3, h));
      c = mix(c, GOLD, smoothstep(0.3, 0.62, h));
      return mix(c, vec3(1.0, 0.86, 0.6), smoothstep(0.62, 1.0, h));
    }

    // 원반 위 한 점의 색과 불투명도. 안쪽일수록 빠르게 돌고(차등 회전) 뜨겁다
    vec4 disk(vec3 p, vec3 rd) {
      float r = length(p.xz);
      float edge = smoothstep(DISK_IN, DISK_IN + 0.3, r) * (1.0 - smoothstep(DISK_OUT * 0.45, DISK_OUT, r));
      if (edge <= 0.0) return vec4(0.0);

      // 각도가 π에서 -π로 넘어가는 이음매: 그 직전 구간에서만 한 바퀴 앞의 값과 섞어 이어 붙인다
      float a = atan(p.z, p.x);
      float aa = a + uTime * 5.0 / pow(r, 1.5);
      float lod = smoothstep(0.04, 0.35, abs(rd.y));
      float n = filaments(r, aa, lod);
      float seam = smoothstep(2.4, 3.14159265, a);
      if (seam > 0.0) n = mix(n, filaments(r, aa - TAU, lod), seam);

      float heat = clamp(pow(DISK_IN * 1.1 / r, 1.5), 0.0, 1.0);
      vec3 col = ramp(clamp(heat + n * 0.18, 0.0, 1.0));

      // 도플러: 다가오는 쪽은 밝게, 멀어지는 쪽은 어둡게
      vec3 vel = normalize(vec3(-p.z, 0.0, p.x)) * sqrt(0.5 / r);
      float g = 1.0 / (1.0 - dot(vel, -rd));
      float beam = clamp(pow(g, 2.6), 0.3, 3.0);

      float dens = clamp(0.22 + n, 0.0, 1.6) * edge;
      float bright = (0.45 + 3.0 * pow(heat, 1.3)) * beam;
      return vec4(col * bright * dens, clamp(dens * 0.8, 0.0, 0.95));
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;

      // 카메라: 처음엔 멀리서 다가오고(uIntro), 스크롤하면 지평선까지 들어간다
      float p = uProgress;
      // 세로로 긴 모바일 화면에서는 블랙홀이 글자를 덮지 않도록 카메라를 조금 뒤로
      float rest = uRes.x < uRes.y ? 19.5 : 15.0;
      float dist = mix(rest + 9.0, rest, uIntro);
      // 스크롤하면 블랙홀 중심(검은 그림자)으로 다가가며 망원 렌즈처럼 확대된다.
      // 그림자가 점점 커져 화면을 검게 채우고, 원반이 그림자를 가리지 않도록 위에서 내려다보는 각도로 바뀐다
      dist = mix(dist, 6.0, p);
      float zoom = exp(p * 2.3);
      float yaw = uPointer.x * 0.12 + uTime * 0.01;
      float pitch = mix(0.105, 1.2, smoothstep(0.1, 0.7, p)) + uPointer.y * 0.04 * (1.0 - p);
      vec3 ro = dist * vec3(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
      vec3 fw = normalize(-ro);
      vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw));
      vec3 up = cross(fw, rt);
      // 약간 기울어진 화면 (영화 느낌)
      float roll = -0.05;
      vec3 rt2 = rt * cos(roll) + up * sin(roll);
      vec3 up2 = up * cos(roll) - rt * sin(roll);
      vec3 rd = normalize(fw * 1.35 * zoom + rt2 * uv.x + up2 * uv.y);

      vec3 pos = ro;
      vec3 dir = rd;
      vec3 h = cross(pos, dir);
      float h2 = dot(h, h);
      vec3 col = vec3(0.0);
      float trans = 1.0;
      float halo = 0.0;

      for (int i = 0; i < 220; i++) {
        if (float(i) >= uSteps) break;
        float r = length(pos);
        if (r < 1.0) { trans = 0.0; break; }

        float dt = clamp(0.07 * r, 0.015, 1.6);
        // 빛이 블랙홀 쪽으로 휘는 가속 (슈바르츠실트 근사)
        vec3 acc = -1.5 * h2 * pos / pow(r, 5.0);
        vec3 npos = pos + dir * dt;
        dir = normalize(dir + acc * dt);

        // 원반 평면(y = 0)을 지나면 그 지점의 빛을 더한다 (렌즈로 여러 번 지날 수 있음)
        if (pos.y * npos.y < 0.0) {
          vec3 hit = mix(pos, npos, pos.y / (pos.y - npos.y));
          vec4 d = disk(hit, dir);
          col += trans * d.rgb * d.a;
          trans *= 1.0 - d.a * 0.92;
          if (trans < 0.01) break;
        }

        // 광자 구(r = 1.5) 근처의 빛 번짐
        halo += exp(-pow((r - 1.5) * 9.0, 2.0)) * dt * 0.16;
        // 원반 위아래로 퍼지는 뜨거운 가스 안개
        float rr = length(pos.xz);
        float haze = exp(-pos.y * pos.y * 3.0)
          * smoothstep(DISK_IN - 0.6, DISK_IN + 1.2, rr) * (1.0 - smoothstep(5.0, DISK_OUT, rr))
          * pow(DISK_IN / max(rr, 1.0), 1.6);
        col += trans * EMBER * haze * dt * 0.018;
        pos = npos;
        if (r > 70.0 && dot(pos, dir) > 0.0) break;
      }

      col += trans * (stars(dir) * (1.0 - p) + vec3(0.016, 0.012, 0.01));
      col += halo * vec3(1.0, 0.8, 0.55) * trans;

      // 톤 매핑: 밝은 곳은 흰빛으로 타오르되 채도는 살린다
      col = 1.0 - exp(-col * 1.5);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = clamp(mix(vec3(lum), col, 1.18), 0.0, 1.0);
      col = pow(col, vec3(0.9));
      // 줄무늬(밴딩) 방지용 미세 노이즈
      col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
      col *= 1.0 - 0.35 * dot(uv * 0.5, uv * 0.5);
      // 배경색(#110f0d)에 맞춘 바닥
      col = max(col, vec3(0.066, 0.059, 0.051));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('blackhole shader:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  const vs = compile(gl.VERTEX_SHADER, vert);
  const fs = compile(gl.FRAGMENT_SHADER, frag);
  const prog = gl.createProgram();
  if (!vs || !fs) { delete canvas.dataset.engine; return; }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { delete canvas.dataset.engine; return; }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = {};
  ['uRes', 'uTime', 'uProgress', 'uPointer', 'uSteps', 'uIntro', 'uDetail'].forEach((n) => { u[n] = gl.getUniformLocation(prog, n); });

  // 무거운 셰이더라 낮은 해상도로 그리고 CSS로 키운다. 프레임이 느리면 해상도를 더 낮춘다
  let scale = isSmall ? 0.72 : 0.8;
  const steps = isSmall ? 96 : 170;
  // 스크롤 신호가 들쭉날쭉해도 확대가 부드럽게 따라가도록 진행도를 보간한다
  let progress = 0;
  let lastW = 0, lastH = 0;
  let visible = true;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const start = performance.now();
  let slowFrames = 0;
  let last = start;

  function resize() {
    // 모바일 주소창이 줄었다 늘었다 할 때(높이만 조금 바뀔 때)는 캔버스를 다시 만들지 않는다
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (lastW && cw === lastW && Math.abs(ch - lastH) < 160) return;
    lastW = cw;
    lastH = ch;
    const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 2 : 1.5);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function draw(now) {
    const t = (now - start) / 1000;
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    const intro = reduceMotion ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.1), 3);
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uTime, reduceMotion ? 0 : t);
    const target = Math.min(1, Math.max(0, window.heroProgress || 0));
    progress += (target - progress) * (reduceMotion ? 1 : 0.16);
    if (Math.abs(target - progress) < 0.0005) progress = target;
    gl.uniform1f(u.uProgress, progress);
    gl.uniform2f(u.uPointer, pointer.x, pointer.y);
    gl.uniform1f(u.uSteps, steps);
    gl.uniform1f(u.uIntro, intro);
    gl.uniform1f(u.uDetail, isSmall ? 0.3 : 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function loop(now) {
    if (visible) {
      draw(now);
      const dt = now - last;
      slowFrames = dt > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 20 && scale > 0.3) {
        scale -= 0.1;
        slowFrames = 0;
        lastW = 0;
        resize();
      }
    }
    last = now;
    if (!reduceMotion) requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  // Safari는 CSS가 적용되기 전에 스크립트가 돌 수 있어, 캔버스의 실제 표시 크기가 바뀔 때마다 다시 잰다
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  window.addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });
  if (reduceMotion) window.addEventListener('scroll', () => draw(performance.now()), { passive: true });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvas);
  }

  resize();
  requestAnimationFrame(loop);
})();
