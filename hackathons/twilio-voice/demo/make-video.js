// Turns two saved runs (scripts/simulate.js --save) into a short side-by-side demo video.
//   node demo/make-video.js before.json after.json out.webm
// Needs Playwright with Chromium (CHROMIUM_PATH overrides the browser). Nothing is invented here:
// every line and reply time comes from the saved runs.
const fs = require('fs');
const os = require('os');
const path = require('path');

const [beforeFile, afterFile, out = 'demo.webm'] = process.argv.slice(2);
const before = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
const after = JSON.parse(fs.readFileSync(afterFile, 'utf8'));

const SCENES = [
  { call: 'question_as_name', title: 'The caller asks a question while the agent waits for a name', note: 'Before: the booking goes to a patient called “Do You Have”.' },
  { call: 'closed_day', title: 'Tomorrow is a closed day, and the caller changes the subject', note: 'Before: the same three times, five turns in a row. The price question and the goodbye are ignored.' },
  { call: 'race', title: 'Another caller takes the slot before “yes”', note: 'The booking tool fails, so the agent offers the two nearest times.', single: true },
];

const css = `
*{box-sizing:border-box;margin:0}body{width:1280px;height:720px;background:#0d1326;color:#eef1fb;font:18px/1.45 "IBM Plex Sans","Noto Sans","Noto Sans Arabic","DejaVu Sans",sans-serif;padding:28px 40px;overflow:hidden}
h1{font-size:27px;font-weight:600;line-height:1.25}.note{color:#ffc46b;font-size:18px;min-height:27px;margin:6px 0 14px;opacity:0;transition:opacity .4s}.note.on{opacity:1}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:28px;height:512px}.cols.one{grid-template-columns:760px;justify-content:center}
.col{background:#161e38;border-radius:12px;padding:14px 18px;overflow:hidden;display:flex;flex-direction:column}
.lab{font-size:16px;color:#a9b4d6;margin-bottom:8px}.log{flex:1;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;gap:7px}
.m{max-width:88%;padding:7px 12px;border-radius:10px;font-size:16px;line-height:1.4}.caller{align-self:flex-end;background:#2743e3}.agent{align-self:flex-start;background:#25304f}
.ms{font-size:12px;color:#a9b4d6;margin-inline-start:8px;white-space:nowrap}.foot{position:absolute;left:40px;right:40px;bottom:14px;font-size:14px;color:#a9b4d6}
.big{height:100%;display:flex;flex-direction:column;justify-content:center;gap:16px}.big h1{font-size:44px}.big p{font-size:23px;color:#c9d2ee;max-width:950px}`;
const FOOT = 'Scripted calls replayed from a recorded run. The clinic, callers and prices are fictional. Reply times are the agent’s own, without speech.';

async function main() {
  const { chromium } = require('playwright');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-'));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
  const page = await ctx.newPage();
  await page.setContent(`<meta charset="utf-8"><style>${css}</style><div id="app"></div>`);
  const wait = (ms) => page.waitForTimeout(ms);
  const card = async (title, lines, ms) => {
    await page.evaluate(([t, ls]) => {
      const app = document.getElementById('app');
      app.replaceChildren(); app.style.height = '100%';
      const d = document.createElement('div'); d.className = 'big';
      const h = document.createElement('h1'); h.textContent = t; d.append(h);
      for (const l of ls) { const p = document.createElement('p'); p.textContent = l; d.append(p); }
      app.append(d);
    }, [title, lines]);
    await wait(ms);
  };
  await card('Nakheel Voice Desk', ['A phone receptionist agent for clinics, in Saudi Arabic and English.', 'The same scripted calls, before and after I fixed two booking bugs.'], 4500);

  for (const scene of SCENES) {
    const sides = scene.single ? [['After', after]] : [['Before', before], ['After', after]];
    await page.evaluate(([s, labels, foot]) => {
      const app = document.getElementById('app');
      const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
      const cols = el('div', labels.length === 1 ? 'cols one' : 'cols');
      labels.forEach((l) => { const c = el('div', 'col'); c.append(el('div', 'lab', l), el('div', 'log')); cols.append(c); });
      app.replaceChildren(el('h1', '', s.title), el('div', 'note', s.note), cols, el('div', 'foot', foot));
    }, [scene, sides.map(([l]) => l), FOOT]);
    await wait(1500);
    const logs = sides.map(([, run]) => run.calls[scene.call]);
    const steps = Math.max(...logs.map((l) => l.length));
    for (let i = 0; i < steps; i += 1) {
      const longest = Math.max(...logs.map((l) => (l[i] ? l[i].text.length : 0)));
      await page.evaluate((items) => {
        document.querySelectorAll('.log').forEach((log, k) => {
          const it = items[k];
          if (!it) return;
          const m = document.createElement('div');
          m.className = `m ${it.who}`; m.dir = 'auto'; m.textContent = it.text;
          if (it.ms !== undefined) { const t = document.createElement('span'); t.className = 'ms'; t.dir = 'ltr'; t.textContent = `${it.ms} ms`; m.append(t); }
          log.append(m);
        });
      }, logs.map((l) => l[i] || null));
      await wait(700 + longest * 16);
    }
    await page.evaluate(() => document.querySelector('.note').classList.add('on'));
    await wait(3800);
  }
  const model = after.model ? `Model for open questions: ${after.model}. ` : '';
  await card('Every turn, tool and model call above is a span in Sentry.', [`${model}Bookings, prices and opening hours never go through the model.`, 'Code: github.com/Pele360/opportunity-radar, folder hackathons/twilio-voice'], 5000);
  await ctx.close();
  fs.copyFileSync(path.join(dir, fs.readdirSync(dir).find((f) => f.endsWith('.webm'))), out);
  await browser.close();
  console.log(`saved ${out}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
