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

    const vec3 EMBER = vec3(1.0, 0.27, 0.0);
    const vec3 GOLD  = vec3(1.0, 0.48, 0.05);
    const vec3 WHITE = vec3(1.0, 0.76, 0.45);
    const vec3 ICE   = vec3(1.0, 0.86, 0.7);
    const float DISK_IN = 2.6;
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

    // 원반 위 한 점의 색과 불투명도. 안쪽일수록 빠르게 돌고(차등 회전) 뜨겁다
    vec4 disk(vec3 p, vec3 rd) {
      float r = length(p.xz);
      float edge = smoothstep(DISK_IN - 0.25, DISK_IN + 0.5, r) * (1.0 - smoothstep(DISK_OUT * 0.55, DISK_OUT, r));
      if (edge <= 0.0) return vec4(0.0);

      float rot = -uTime * 1.4 / pow(r, 1.5);
      float c = cos(rot), s = sin(rot);
      vec2 q = mat2(c, -s, s, c) * p.xz;
      // 덩어리진 가스 위에 둘레 방향의 가는 결을 얹는다
      float swirl = fbm(q * 1.1 + vec2(r * 0.5));
      float fine = 0.5 + 0.5 * sin(r * 11.0 + swirl * 5.0);
      float dens = 0.42 + 0.58 * mix(swirl * 1.3 - 0.15, fine, 0.2);
      dens = clamp(dens, 0.0, 1.0) * edge;

      // 뜨거운 정도: 안쪽 흰빛 → 금빛 → 바깥 주황
      float heat = clamp(pow(DISK_IN / r, 1.4), 0.0, 1.0);
      vec3 col = mix(EMBER, GOLD, smoothstep(0.15, 0.55, heat));
      col = mix(col, WHITE, smoothstep(0.55, 1.0, heat));

      // 도플러: 다가오는 쪽은 밝고 푸르게, 멀어지는 쪽은 어둡고 붉게
      vec3 vel = normalize(vec3(-p.z, 0.0, p.x)) * sqrt(0.5 / r);
      float g = 1.0 / (1.0 - dot(vel, -rd));
      float beam = clamp(pow(g, 3.0), 0.25, 3.5);
      col = mix(col, ICE, clamp((g - 1.0) * 0.6, 0.0, 0.2));
      col *= beam;

      float glow = 3.6 * pow(heat, 1.3) + 0.35;
      return vec4(col * glow * dens, clamp(dens * 0.95, 0.0, 0.95));
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;

      // 카메라: 처음엔 멀리서 다가오고(uIntro), 스크롤하면 지평선까지 들어간다
      float p = uProgress;
      float dist = mix(26.0, 16.5, uIntro);
      dist = mix(dist, 1.15, pow(p, 1.35));
      float yaw = uPointer.x * 0.12 + uTime * 0.01;
      float pitch = 0.105 + uPointer.y * 0.04 + p * 0.05;
      vec3 ro = dist * vec3(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
      vec3 fw = normalize(-ro);
      vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw));
      vec3 up = cross(fw, rt);
      // 약간 기울어진 화면 (영화 느낌)
      float roll = -0.05;
      vec3 rt2 = rt * cos(roll) + up * sin(roll);
      vec3 up2 = up * cos(roll) - rt * sin(roll);
      vec3 rd = normalize(fw * 1.35 + rt2 * uv.x + up2 * uv.y);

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
        halo += exp(-pow((r - 1.55) * 3.0, 2.0)) * dt * 0.06;
        // 원반 위아래로 퍼지는 뜨거운 가스 안개
        float rr = length(pos.xz);
        float haze = exp(-pos.y * pos.y * 3.0)
          * smoothstep(DISK_IN - 0.6, DISK_IN + 1.2, rr) * (1.0 - smoothstep(5.0, DISK_OUT, rr))
          * pow(DISK_IN / max(rr, 1.0), 1.6);
        col += trans * mix(EMBER, GOLD, 0.5) * haze * dt * 0.07;
        pos = npos;
        if (r > 70.0 && dot(pos, dir) > 0.0) break;
      }

      col += trans * (stars(dir) * (1.0 - p) + vec3(0.016, 0.012, 0.01));
      col += halo * GOLD * (1.0 - p * 0.6);

      // 톤 매핑 + 비네트
      // 밝기만 압축해 색이 하얗게 날아가지 않게(주황 유지), 가장 뜨거운 곳만 살짝 흰빛
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 keep = col * (1.0 - exp(-lum * 1.9)) / max(lum, 1e-4);
      vec3 burn = 1.0 - exp(-col * 1.7);
      col = mix(keep, burn, 0.25);
      col = min(col, vec3(1.0));
      col = pow(col, vec3(0.95));
      col *= 1.0 - 0.35 * dot(uv * 0.5, uv * 0.5);
      // 배경색(#110f0d)에 맞춘 바닥
      col = max(col, vec3(0.066, 0.059, 0.051) * (1.0 - p));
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
  ['uRes', 'uTime', 'uProgress', 'uPointer', 'uSteps', 'uIntro'].forEach((n) => { u[n] = gl.getUniformLocation(prog, n); });

  // 무거운 셰이더라 낮은 해상도로 그리고 CSS로 키운다. 프레임이 느리면 해상도를 더 낮춘다
  let scale = isSmall ? 0.5 : 0.6;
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
    const dpr = Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 2);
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
