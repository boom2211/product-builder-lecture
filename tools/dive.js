// 내 사이트: 블랙홀로 들어가 제목이 떠오르는 구간을 단계별로 찍고, 제목 투명도·위치 기록
const { chromium, webkit, devices } = require('playwright-core');
const [url, out] = process.argv.slice(2);
(async () => {
  for (const [name, bt, ctxOpt, launch] of [
    ['pc', chromium, { viewport: { width: 1440, height: 900 } }, { channel: 'chrome' }],
    ['iphone', webkit, devices['iPhone 15'], {}]
  ]) {
    const b = await bt.launch({ headless: true, ...launch });
    const page = await (await b.newContext(ctxOpt)).newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
    const range = await page.evaluate(() => document.getElementById('hero').offsetHeight - innerHeight);
    for (const f of [0.6, 0.75, 0.82, 0.88, 1.0, 1.25]) {
      await page.evaluate((y) => window.scrollTo(0, y), range * f);
      await page.waitForTimeout(700);
      const info = await page.evaluate(() => {
        const t = document.querySelector('.hero-next .statement-title');
        const r = t.getBoundingClientRect();
        return `title top=${Math.round(r.top)} op=${(+getComputedStyle(document.querySelector('.hero-next')).opacity).toFixed(2)}`;
      });
      console.log(name, f, info);
      await page.screenshot({ path: `${out}/${name}_${Math.round(f * 100)}.png` });
    }
    await b.close();
  }
})();
