// 아이폰 Safari 엔진(WebKit)으로 화면의 모든 문장이 실제로 몇 줄로, 어디서 끊기는지 뽑는다
const { webkit, devices } = require('playwright-core');
const [url, out] = process.argv.slice(2);

const targets = [
  ['iPhone16', { ...devices['iPhone 15'] }],
  ['iPhone13Pro', { ...devices['iPhone 13 Pro'] }]
];

(async () => {
  const browser = await webkit.launch({ headless: true });
  for (const [name, dev] of targets) {
    const page = await (await browser.newContext(dev)).newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    await page.addStyleTag({ content: '.reveal{opacity:1!important;transform:none!important;filter:none!important}' });

    const report = await page.evaluate(() => {
      const sel = '.logo, .hero-title, .hero-copy p, .btn, .statement-title, .statement-sub, .library-head h2, .tab, .card-tag, .card-title, .card-desc, .card-meta span, .footer span';
      const res = [];
      for (const el of document.querySelectorAll(sel)) {
        if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
        // 글자마다 위치를 재서 줄 단위로 묶는다
        const lines = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          for (let i = 0; i < node.length; i++) {
            const r = document.createRange();
            r.setStart(node, i); r.setEnd(node, i + 1);
            const rect = r.getClientRects()[0];
            if (!rect || !rect.width) continue;
            const top = Math.round(rect.top);
            let line = lines.find((l) => Math.abs(l.top - top) < rect.height * 0.5);
            if (!line) { line = { top, text: '' }; lines.push(line); }
            line.text += node.data[i];
          }
        }
        const texts = lines.sort((a, b) => a.top - b.top).map((l) => l.text.trim()).filter(Boolean);
        if (texts.length < 2) continue;
        const last = texts[texts.length - 1].replace(/[\s.,·]/g, '');
        const issues = [];
        if (last.length <= 4) issues.push(`마지막 줄이 너무 짧음("${texts[texts.length - 1]}")`);
        texts.forEach((t, i) => { if (i > 0 && /^[,.·)]/.test(t)) issues.push(`줄이 문장부호로 시작("${t}")`); });
        res.push({ cls: el.className.split(' ')[0] || el.tagName, lines: texts, issues });
      }
      return res;
    });

    console.log(`\n===== ${name} (${dev.viewport.width}x${dev.viewport.height})`);
    for (const r of report) {
      const flag = r.issues.length ? '⚠️ ' : '   ';
      console.log(`${flag}[${r.cls}] ${r.lines.join(' / ')}${r.issues.length ? '  ← ' + r.issues.join(', ') : ''}`);
    }

    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0, i = 0; y < h && i < 6; y += dev.viewport.height, i++) {
      await page.evaluate((y) => window.scrollTo(0, y), y);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/${name}_${i}.png` });
    }
    await page.close();
  }
  await browser.close();
})();
