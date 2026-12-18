// Staff dashboard: what the voice agent booked and what callers said, refreshed every 3 seconds.
// In the demo video this sits beside the phone so judges see bookings appear live.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function dashboardHtml(clinic) {
  const services = JSON.stringify(Object.fromEntries(clinic.services.map((s) => [s.id, `${s.en} · ${s.ar}`])));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(clinic.name.en)} · voice desk</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#16202a;--mute:#5b6773;--line:#e2e6ea;--accent:#0b7a5c;--warn:#b54708}
@media (prefers-color-scheme:dark){:root{--bg:#0f1418;--card:#172026;--ink:#e8edf1;--mute:#9aa7b2;--line:#26313a;--accent:#35c495;--warn:#f79009}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
header{padding:16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
h1{font-size:18px;margin:0}h2{font-size:15px;margin:0 0 10px}main{display:grid;gap:16px;padding:16px;grid-template-columns:1fr}
@media(min-width:900px){main{grid-template-columns:1fr 1fr}}
section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;min-width:0}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:6px 4px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
th{color:var(--mute);font-weight:600}.pill{display:inline-block;padding:1px 8px;border-radius:99px;border:1px solid var(--line);font-size:12px}
.booked{color:var(--accent)}.cancelled,.emergency,.hung-up{color:var(--warn)}.call{border-top:1px solid var(--line);padding:8px 0}
.t{margin:2px 0}.who{color:var(--mute);font-size:12px;margin-inline-end:6px}.ar{direction:rtl;text-align:right}.mute{color:var(--mute)}
</style></head><body>
<header><h1>${esc(clinic.name.en)} · <span lang="ar">${esc(clinic.name.ar)}</span></h1><span class="mute" id="upd">connecting…</span></header>
<main>
<section><h2>Appointments booked by the voice agent</h2><table><thead><tr><th>#</th><th>Day</th><th>Time</th><th>Service</th><th>Patient</th><th>Status</th></tr></thead><tbody id="b"></tbody></table></section>
<section><h2>Recent calls</h2><div id="c" class="mute">No calls yet.</div></section>
</main>
<script>
const SV=${services};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const isAr=s=>/[\\u0600-\\u06FF]/.test(s);
async function tick(){
  try{
    const [b,c]=await Promise.all([fetch('/api/bookings').then(r=>r.json()),fetch('/api/calls').then(r=>r.json())]);
    document.getElementById('b').innerHTML=b.slice().reverse().map(a=>'<tr><td>'+esc(a.id)+'</td><td>'+esc(a.date)+'</td><td>'+esc(a.time)+'</td><td>'+esc(SV[a.serviceId]||a.serviceId)+'</td><td class="'+(isAr(a.name)?'ar':'')+'">'+esc(a.name)+'</td><td><span class="pill '+esc(a.status)+'">'+esc(a.status)+'</span></td></tr>').join('')||'<tr><td colspan="6" class="mute">None yet</td></tr>';
    document.getElementById('c').innerHTML=c.map(k=>'<div class="call"><b>'+esc(k.from||'unknown')+'</b> <span class="pill '+esc(k.outcome)+'">'+esc(k.outcome)+'</span> <span class="mute">'+esc(k.lang)+' · '+esc((k.startedAt||'').slice(11,19))+' UTC</span>'+(k.transcript||[]).slice(-8).map(t=>'<p class="t '+(isAr(t.text)?'ar':'')+'"><span class="who">'+esc(t.who)+'</span>'+esc(t.text)+'</p>').join('')+'</div>').join('')||'No calls yet.';
    document.getElementById('upd').textContent='updated '+new Date().toLocaleTimeString();
  }catch(e){document.getElementById('upd').textContent='offline';}
}
tick();setInterval(tick,3000);
</script></body></html>`;
}

module.exports = { dashboardHtml };
