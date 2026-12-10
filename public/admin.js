/* One Class Center - admin room: Overview, Students, Settings.
   Needs globals from oneclass.html: api, draw, esc, $, LV */
(function () {
const AD = window.AD = { ov: null, st: null, filter: 'all', err: '', busy: {} };
const LOADING = '<p class="mut">Loading...</p>';
const kz = n => (+n || 0).toLocaleString('en-GB') + ' Kz';
const fmt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const isPaid = s => !!(s.paid_until && new Date(s.paid_until) > Date.now());
const inTrial = s => !!(s.trial_ends_at && new Date(s.trial_ends_at) > Date.now());
const first = s => String(s.name || '').split(' ')[0];
const wa = (phone, text) => `https://wa.me/${phone.length === 9 ? '244' + phone : phone}?text=${encodeURIComponent(text)}`;

function load(key, path, apply) {
  if (AD.busy[key]) return; AD.busy[key] = true;
  api(path).then(d => { apply(d); AD.err = ''; }).catch(e => { AD.err = e.message; apply(key === 'ov' ? { students: {}, revenue: {}, payments: [], settings: {} } : []); })
    .finally(() => { AD.busy[key] = false; draw(); });
}
const needOv = () => { if (AD.ov) return true; load('ov', '/api/admin/overview', d => { AD.ov = d; }); return false; };
const needSt = () => { if (AD.st) return true; load('st', '/api/teacher/students', d => { AD.st = d; }); return false; };
const reload = () => { AD.ov = null; AD.st = null; draw(); };

/* ---------- Overview ---------- */
window.aOverviewV = function () {
  if (!needOv()) return LOADING;
  const o = AD.ov, s = o.students || {}, r = o.revenue || {}, set = o.settings || {};
  const stat = (n, t) => `<div class="card" style="flex:1;min-width:130px;text-align:center"><h2 style="margin:0">${n || 0}</h2><span class="mut">${t}</span></div>`;
  return `<h1>Overview</h1>${AD.err ? `<p class="bad">${esc(AD.err)}</p>` : ''}
${!set.price || !set.whatsapp ? '<div class="banner">Set the monthly price and your WhatsApp number in <a href="#" onclick="go(\'aset\');return false">Settings</a> so students can pay.</div>' : ''}
<div class="row" style="align-items:stretch">${stat(s.total, 'students')}${stat(s.paying, 'paying')}${stat(s.trial, 'in free trial')}${stat(s.expiring, 'ending in 3 days')}</div>
<div class="row" style="align-items:stretch"><div class="card" style="flex:1;min-width:150px"><span class="mut">This month</span><h2 style="margin:4px 0">${kz(r.month)}</h2></div>
<div class="card" style="flex:1;min-width:150px"><span class="mut">All time</span><h2 style="margin:4px 0">${kz(r.total)}</h2></div></div>
<div class="row"><h2>Recent payments</h2><button class="sm" onclick="AD_refresh()">Refresh</button></div>` +
    ((o.payments || []).length ? o.payments.map(p => `<div class="card row"><span><b>${esc(p.name)}</b> <span class="mut">${p.days} days · ${fmt(p.created_at)}</span></span><b>${kz(p.amount)}</b></div>`).join('')
      : '<p class="mut">No payments yet. Activate a student in Students and it appears here.</p>');
};
window.AD_refresh = reload;

/* ---------- Students ---------- */
const chip = s => isPaid(s) ? `<span class="chip">Paid until ${fmt(s.paid_until)}</span>`
  : inTrial(s) ? `<span class="chip">Trial: ${Math.max(1, Math.ceil((new Date(s.trial_ends_at) - Date.now()) / 36e5))}h left</span>` : '<span class="chip">No plan</span>';
window.aStudentsV = function () {
  if (!needSt()) return LOADING;
  const F = { all: () => true, paid: isPaid, trial: s => !isPaid(s) && inTrial(s), none: s => !isPaid(s) && !inTrial(s) };
  const list = AD.st.filter(F[AD.filter]);
  const msg = s => isPaid(s) ? `Olá ${first(s)}! O teu plano no One Class Center termina a ${fmt(s.paid_until)}. Queres renovar?`
    : `Olá ${first(s)}! Para continuares com uma lição por dia no One Class Center, activa o plano. Posso ajudar?`;
  return `<h1>Students</h1>${AD.err ? `<p class="bad">${esc(AD.err)}</p>` : ''}<div class="tabs">${[['all', 'All'], ['paid', 'Paying'], ['trial', 'In trial'], ['none', 'No plan']]
    .map(([k, v]) => `<button class="${AD.filter === k ? 'on' : ''}" onclick="AD.filter='${k}';draw()">${v} (${AD.st.filter(F[k]).length})</button>`).join('')}</div>` +
    (list.length ? list.map(s => `<div class="card"><div class="row"><div><b>${esc(s.name)}</b> <span class="chip lv">${esc(s.level || 'no level')}</span>${chip(s)}<br>
<span class="mut">${esc(s.phone)} · ${s.lessons_done} lessons · ${s.points} pts</span></div>
<div><a class="btn sm" target="_blank" rel="noopener" href="${wa(s.phone, msg(s))}">WhatsApp</a> <button class="sm p" onclick="aPay(${s.id})">Activate 30 days</button></div></div>
<div style="margin-top:8px"><select id="alv${s.id}" style="width:auto;margin:0 6px 0 0">${LV.map(l => `<option ${l === s.level ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="sm" onclick="aLevel(${s.id})">Set level</button></div></div>`).join('')
      : '<p class="mut">No students here.</p>');
};
window.aPay = async id => {
  const s = AD.st.find(x => x.id === id), price = ((AD.ov || {}).settings || {}).price;
  if (!s || !confirm(`Activate 30 days for ${s.name}?` + (price ? ` Payment recorded: ${kz(price)}.` : ' No price is set yet, so the payment will be recorded as 0 Kz.'))) return;
  try { await api('/api/teacher/students/' + id + '/pay', { days: 30 }); } catch (e) { alert(e.message); }
  reload();
};
window.aLevel = async id => {
  try { await api('/api/teacher/students/' + id + '/level', { level: $('#alv' + id).value }); } catch (e) { alert(e.message); }
  AD.st = null; draw();
};

/* ---------- Settings ---------- */
window.aSettingsV = function () {
  if (!needOv()) return LOADING;
  const set = AD.ov.settings || {};
  return `<h1>Settings</h1><div class="card"><h3>Monthly plan</h3>
<label>Price per 30 days (Kz)</label><input id="aprice" inputmode="numeric" value="${set.price || ''}" placeholder="e.g. 5000">
<label>WhatsApp number for payments (with country code)</label><input id="awa" inputmode="tel" value="${esc(set.whatsapp || '')}" placeholder="e.g. 244923000000">
<p class="mut">Students see this price and are sent to this WhatsApp to pay. You confirm the payment in Students.</p>
<p class="bad" id="aerr"></p><p class="ok" id="aok"></p><button class="p" onclick="aSave()">Save</button></div>`;
};
window.aSave = async () => {
  try {
    const d = await api('/api/admin/settings', { price: $('#aprice').value, whatsapp: $('#awa').value }, 'PUT');
    AD.ov.settings = d; $('#aerr').textContent = ''; $('#aok').textContent = 'Saved.';
  } catch (e) { $('#aok').textContent = ''; $('#aerr').textContent = e.message; }
};
})();