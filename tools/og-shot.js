const { chromium } = require('playwright-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const filePath = path.join(root, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(filePath, (err, data) => {
      if (err) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise((resolve) => server.listen(8765, '127.0.0.1', resolve));

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto('http://127.0.0.1:8765/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    document.querySelector('.topbar').style.display = 'none';
    document.querySelector('.hero-readout').style.display = 'none';
    document.querySelector('.hero-copy').style.display = 'none';
    document.querySelector('.scroll-hint').style.display = 'none';
    document.querySelector('.hero-bottom').style.justifyContent = 'flex-end';
    const ticks = document.querySelector('.ticks');
    if (ticks) ticks.style.display = 'none';
  });
  await page.screenshot({ path: path.resolve(root, 'og-image.png') });
  await browser.close();
  server.close();
  console.log('done');
})();
