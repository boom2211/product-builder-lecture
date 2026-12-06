// 아이폰 Safari 엔진에서 캔버스 실제 픽셀 크기와 화면 크기 비율을 확인
const { webkit, chromium, devices } = require('playwright-core');
(async () => {
  for (const [name, bt, opts] of [['webkit', webkit, {}], ['chrome', chromium, { channel: 'chrome' }]]) {
    const b = await bt.launch({ headless: true, ...opts });
    const page = await (await b.newContext(devices['iPhone 15'])).newPage();
    await page.goto(process.argv[2], { waitUntil: 'networkidle' });
    const read = () => page.evaluate(() => { const c = document.getElementById('orbitCanvas'); return { buf: `${c.width}x${c.height}`, css: `${c.clientWidth}x${c.clientHeight}`, bufRatio: +(c.width / c.height).toFixed(3), cssRatio: +(c.clientWidth / c.clientHeight).toFixed(3) }; });
    const a = await read();
    await page.waitForTimeout(4000);
    console.log(name, 'start', JSON.stringify(a), 'after4s', JSON.stringify(await read()));
    await b.close();
  }
})();
