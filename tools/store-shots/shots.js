// Chrome Web Store screenshots (1280x800) of the LLM Cost Calculator extension popup.
// Usage: (cd tools/store-shots && npm i --no-save @fontsource/ibm-plex-mono@5.1.1) && node tools/store-shots/shots.js chrome-extension chrome-extension/store-assets
// Needs Playwright with Chromium. Re-run after any popup or price change, then re-upload the PNGs.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const extDir = path.resolve(process.argv[2]);
const outDir = path.resolve(process.argv[3]);
const fontDir = path.join(path.dirname(require.resolve('@fontsource/ibm-plex-mono/package.json')), 'files');
fs.mkdirSync(outDir, { recursive: true });

const SAMPLE = `You are a support assistant for an online store. Answer the customer in a friendly, concise tone.
Use only the order details and policy below. If the answer is not in them, say you will pass the question to a human.

Return policy: items can be returned within 30 days of delivery if unused and in original packaging. Refunds go back to the original payment method within 5 to 7 business days after we receive the item. Shipping fees are not refunded unless the item arrived damaged or was the wrong item.

Customer message: Hi, my order arrived yesterday but the jacket is the wrong size. Can I swap it for a medium, and do I have to pay for the return shipping?`;

const SHOTS = [
  { file: '1-cost-calculator.png', tab: null, title: 'What will your AI feature cost?',
    lines: ['Per request, day, month and year.', 'Every Claude, GPT and Gemini model side by side, cheapest first.', 'All prices editable.'] },
  { file: '2-token-counter.png', tab: '#tab-count', title: 'Count tokens before you send',
    lines: ['Paste any prompt or document.', 'See estimated tokens and input cost per model.', 'Nothing leaves your browser.'] },
  { file: '3-model-picker.png', tab: '#tab-pick', title: 'Pick the right model in 4 questions',
    lines: ['Job, priority, provider, volume.', 'Get the cheapest model in the right size class', 'and its monthly cost.'] },
];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 588, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  const raw = [];
  for (const s of SHOTS) {
    await page.goto('file://' + path.join(extDir, 'popup.html'));
    await page.waitForLoadState('load');
    if (s.tab) await page.click(s.tab);
    if (s.tab === '#tab-count') {
      await page.fill('#text', SAMPLE);
      await page.dispatchEvent('#text', 'input');
    }
    if (s.tab === '#tab-pick') {
      await page.check('input[name=mp-job][value=fast]');
      await page.check('input[name=mp-prio][value=balance]');
      await page.fill('#mp-perDay', '5000');
      await page.dispatchEvent('#mp-perDay', 'input');
    }
    await page.waitForTimeout(300);
    // Crop to the visible panel only (skip the shared footer card), max 1150 CSS px tall.
    const box = await page.evaluate(sel => {
      const panel = document.querySelector(sel);
      const r = panel.getBoundingClientRect();
      return { bottom: r.bottom + window.scrollY };
    }, s.tab ? s.tab.replace('#tab-', '#panel-') : '#panel-calc');
    const height = Math.min(Math.ceil(box.bottom) + 4, 1000);
    const buf = await page.screenshot({ clip: { x: 0, y: 0, width: await page.evaluate(() => document.documentElement.scrollWidth), height }, fullPage: true });
    const tmp = path.join(require('os').tmpdir(), 'raw-' + s.file);
    fs.writeFileSync(tmp, buf);
    raw.push({ ...s, tmp, height });
    // Sanity checks on what the screenshot shows
    const facts = await page.evaluate(() => ({
      rows: document.querySelectorAll('#compare tr').length,
      tokens: document.querySelector('#tokens').textContent,
      pick: document.querySelector('#mp-name').textContent,
      month: document.querySelector('#perMonth').textContent,
    }));
    console.log(s.file, 'popup crop height', height, JSON.stringify(facts));
  }

  // Compose 1280x800 frames
  const frame = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const fp = await frame.newPage();
  for (const s of raw) {
    const img = 'data:image/png;base64,' + fs.readFileSync(s.tmp).toString('base64');
    const font = (w) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(fontDir, `ibm-plex-mono-latin-${w}-normal.woff2`)).toString('base64');
    const dispH = 736; // fits inside 800 with 32px margins
    const dispW = Math.round(588 * dispH / s.height);
    const html = `<!doctype html><html><head><style>
      @font-face{font-family:Plex;src:url(${font(400)}) format('woff2');font-weight:400}
      @font-face{font-family:Plex;src:url(${font(700)}) format('woff2');font-weight:700}
      html,body{margin:0;width:1280px;height:800px;background:#F5F7F2;font-family:Plex,monospace;color:#101915;overflow:hidden}
      .wrap{display:flex;height:800px;align-items:center;gap:56px;padding:0 64px;box-sizing:border-box}
      .copy{flex:1}
      .tag{color:#2743E3;font-weight:700;font-size:18px;letter-spacing:.04em;margin-bottom:18px}
      h1{font-size:40px;line-height:1.15;margin:0 0 24px}
      p{font-size:20px;line-height:1.5;margin:0;color:#33413a}
      .shot{height:${dispH}px;width:${dispW}px;border:3px solid #101915;border-radius:8px;box-shadow:10px 10px 0 #2743E3;background:#fff;object-fit:cover;object-position:top}
    </style></head><body><div class="wrap"><div class="copy">
      <div class="tag">LLM COST CALCULATOR</div><h1>${s.title}</h1>
      <p>${s.lines.join('<br>')}</p>
      <p style="margin-top:28px;font-size:16px;color:#66746C">Free · works offline · no data collected</p>
    </div><div style="position:relative"><img class="shot" src="${img}"><div style="position:absolute;left:3px;right:3px;bottom:3px;height:70px;border-radius:0 0 6px 6px;background:linear-gradient(rgba(245,247,242,0),#F5F7F2)"></div></div></div></body></html>`;
    await fp.setContent(html, { waitUntil: 'load' });
    await fp.evaluate(() => document.fonts.ready);
    await fp.screenshot({ path: path.join(outDir, s.file), type: 'png' });
  }
  await browser.close();
  if (errors.length) { console.error('PAGE ERRORS:', errors); process.exit(1); }
  console.log('ok');
})();
