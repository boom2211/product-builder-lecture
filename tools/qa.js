// 내 사이트를 실제로 스크롤·클릭·호버하며 화면을 저장하고 오류를 확인한다
const { chromium } = require('playwright-core');
const [url, out] = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];

  async function run(name, viewport) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    const shot = (n) => page.screenshot({ path: `${out}/${name}_${n}.png` });

    // 히어로 스크롤 단계
    const range = await page.evaluate(() => document.getElementById('hero').offsetHeight - innerHeight);
    for (const f of [0, 0.35, 0.7, 1]) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), range * f);
      await page.waitForTimeout(700);
      await shot(`hero${Math.round(f * 100)}`);
    }

    // 문장 + 흐르는 띠
    await page.evaluate(() => window.scrollTo(0, document.getElementById('hero').offsetHeight - innerHeight));
    await page.waitForTimeout(1200);
    await shot('statement');

    // 링크 목록, 카드 호버
    await page.evaluate(() => document.getElementById('library').scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(1200);
    const card = page.locator('.card').nth(1);
    if (viewport.width > 700) await card.hover({ position: { x: 120, y: 60 } });
    await page.waitForTimeout(500);
    await shot('library');

    // 탭 클릭
    await page.locator('.tab', { hasText: 'Claude Code' }).click();
    await page.waitForTimeout(900);
    const tabState = await page.evaluate(() => ({
      title: document.getElementById('listTitle').textContent,
      cards: document.querySelectorAll('.card').length,
      count: document.getElementById('count').textContent
    }));
    await shot('tab');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    console.log(name, JSON.stringify({ tabState, horizontalOverflow: overflow }));
    await page.close();
  }

  await run('desktop', { width: 1440, height: 900 });
  await run('mobile', { width: 390, height: 844 });
  console.log('errors:', errors.length ? errors : 'none');
  await browser.close();
})();
