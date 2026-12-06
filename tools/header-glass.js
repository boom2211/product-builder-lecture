// 아이폰 Safari 엔진에서 블랙홀 위 헤더가 유리처럼 비쳐 보이는지 확인 (헤더 부분을 잘라 저장)
const { webkit, devices } = require('playwright-core');
const [url, out] = process.argv.slice(2);
(async () => {
  const b = await webkit.launch({ headless: true });
  const page = await (await b.newContext(devices['iPhone 15'])).newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  const range = await page.evaluate(() => document.getElementById('hero').offsetHeight - innerHeight);
  await page.evaluate((y) => window.scrollTo(0, y), range * 0.25);
  await page.waitForTimeout(1000);
  const cs = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.topbar')); return `backdrop=${s.webkitBackdropFilter || s.backdropFilter} bg=${s.backgroundColor}`; });
  console.log(cs);
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 393, height: 140 } });
  await b.close();
})();
