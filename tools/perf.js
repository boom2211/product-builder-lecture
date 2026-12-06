// 사람처럼 마우스 휠로 천천히 스크롤하면서 프레임 속도를 잰다
const { chromium } = require('playwright-core');
const url = process.argv[2];

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: vp });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);
    await page.evaluate(() => {
      window.__frames = [];
      let last = performance.now();
      const f = (now) => { window.__frames.push(now - last); last = now; requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
    await page.mouse.move(vp.width / 2, vp.height / 2);
    for (let i = 0; i < 60; i++) {
      await page.mouse.wheel(0, 40);
      await page.waitForTimeout(50);
    }
    const stats = await page.evaluate(() => {
      const f = window.__frames.slice(5).sort((a, b) => a - b);
      const avg = f.reduce((a, b) => a + b, 0) / f.length;
      return { fps: Math.round(1000 / avg), worstFrameMs: Math.round(f[Math.floor(f.length * 0.95)]), scale: document.getElementById('orbitCanvas').width / innerWidth };
    });
    console.log(vp.width, JSON.stringify(stats));
    await page.close();
  }
  await browser.close();
})();
