/* One Class Center - teacher room: Today, Students, Inbox.
   Needs teacher.js loaded first (styles) and globals from oneclass.html: api, draw, go, esc, $ */
(function () {
const P = window.P = { ok: false, loading: false, students: [], subs: [], doubts: [], tab: 'h', filter: 'all', err: '' };
const LOADING = '<p class="mut">Loading...</p>';
const isPaid = s => !!(s.paid_until && new Date(s.paid_until) > Date.now());
const inTrial = s => !!(s.trial_ends_at && new Date(s.trial_ends_at) > Date.now());
const fmt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const first = s => String(s.name || '').split(' ')[0];

function ready() {
  if (P.ok) return true;
  if (!P.loading) {
    P.loading = true;
    Promise.all([api('/api/teacher/students'), api('/api/teacher/submissions'), api('/api/teacher/doubts')])
      .then(([a, b, c]) => { P.students = a; P.subs = b; P.doubts = c; P.err = ''; })
      .catch(e => { P.err = e.message; })
      .finally(() => { P.ok = true; P.loading = false; draw(); });
  }
  return false;
}

/* WhatsApp messages, already written. The teacher can still edit them before sending. */
const MSG = {
  expiring: s => `Olá ${first(s)}! O teu plano no One Class Center termina a ${fmt(s.paid_until)}. Queres renovar para não perderes nenhuma lição?`,
  idle: s => `Olá ${first(s)}! Notei que não fazes uma lição há uns dias. Está tudo bem? A tua próxima lição já está à tua espera.`,
  lost: s => `Olá ${first(s)}! O teu teste grátis terminou. Para continuares com uma lição por dia, activa o plano (Multicaixa Express, TPA ou transferência). Posso ajudar?`,
  cheer: s => s.lessons_done
    ? `Parabéns ${first(s)}! Já concluíste ${s.lessons_done} lição(ões) e tens ${s.streak} dia(s) seguidos. Continua assim!`
    : `Olá ${first(s)}! Sou o professor do One Class Center. Precisas de ajuda para começar a tua primeira lição?`
};
const wa = (s, text) => `https://wa.me/${s.phone.length === 9 ? '244' + s.phone : s.phone}?text=${encodeURIComponent(text)}`;
const chip = s => isPaid(s) ? `<span class="chip">Paid until ${fmt(s.paid_until)}</span>`
  : inTrial(s) ? `<span class="chip">Trial: ${Math.max(1, Math.ceil((new Date(s.trial_ends_at) - Date.now()) / 36e5))}h left</span>` : '<span class="chip">No plan</span>';

function stuRow(s, kind, full) {
  return `<div class="card"><div class="row"><div><b>${esc(s.name)}</b> <span class="chip lv">${esc(s.level || 'no level')}</span>${chip(s)}<br>
<span class="mut">${esc(s.phone)} · ${s.lessons_done} lessons · ${s.points} pts · ${s.streak}-day streak</span></div>
<div><a class="btn sm" target="_blank" rel="noopener" href="${wa(s, MSG[kind](s))}">WhatsApp</a> <button class="sm p" onclick="payS(${s.id})">Activate 30 days</button></div></div>
${full ? `<div style="margin-top:8px"><select id="lv${s.id}" style="width:auto;margin:0 6px 0 0">${LV.map(l => `<option ${l === s.level ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="sm" onclick="setLv(${s.id})">Set level</button></div>` : ''}</div>`;
}

/* ---------- Today ---------- */
window.tTodayV = function () {
  if (!ready()) return LOADING;
  const S = P.students, D = 864e5;
  const dq = P.doubts.filter(x => !x.answer && !x.answer_audio).length, hw = P.subs.filter(x => !x.feedback && !x.feedback_audio).length;
  const exp = S.filter(s => isPaid(s) && new Date(s.paid_until) - Date.now() <= 3 * D);
  const idle = S.filter(s => isPaid(s) && (s.idle_days === null || s.idle_days >= 2));
  const lost = S.filter(s => !isPaid(s) && s.trial_ends_at && !inTrial(s));
  const task = (c, label, tab) => `<div class="card row"><span><b>${c}</b> ${label}</span>${c ? `<button class="sm p" onclick="goI('${tab}')">Open</button>` : '<span class="ok">All clear</span>'}</div>`;
  const sec = (t, arr, kind) => arr.length ? `<h2>${t}</h2>` + arr.map(s => stuRow(s, kind)).join('') : '';
  return `<h1>Today</h1>${P.err ? `<p class="bad">${esc(P.err)}</p>` : ''}
<div class="card row"><span><b>${S.length}</b> students · <b>${S.filter(isPaid).length}</b> paying · <b>${S.filter(s => !isPaid(s) && inTrial(s)).length}</b> in trial</span><button class="sm" onclick="P.ok=false;draw()">Refresh</button></div>
${task(dq, 'question(s) waiting for your answer', 'd')}${task(hw, 'homework to review', 'h')}
${sec('Plans ending in 3 days', exp, 'expiring')}${sec('Stopped for 2+ days', idle, 'idle')}${sec('Free trial ended, no plan', lost, 'lost')}
${exp.length || idle.length || lost.length ? '' : '<p class="mut">No student needs you right now.</p>'}`;
};
window.goI = t => { P.tab = t; go('ti'); };

/* ---------- Students ---------- */
window.tStudentsV = function () {
  if (!ready()) return LOADING;
  const F = { all: () => true, paid: isPaid, trial: s => !isPaid(s) && inTrial(s), none: s => !isPaid(s) && !inTrial(s) };
  const list = P.students.filter(F[P.filter]);
  return `<h1>Students</h1>${P.err ? `<p class="bad">${esc(P.err)}</p>` : ''}<div class="tabs">${[['all', 'All'], ['paid', 'Paying'], ['trial', 'In trial'], ['none', 'No plan']]
    .map(([k, v]) => `<button class="${P.filter === k ? 'on' : ''}" onclick="P.filter='${k}';draw()">${v} (${P.students.filter(F[k]).length})</button>`).join('')}</div>` +
    (list.length ? list.map(s => stuRow(s, 'cheer', true)).join('') : '<p class="mut">No students here.</p>');
};
window.payS = async id => {
  const s = P.students.find(x => x.id === id);
  if (!s || !confirm(`Activate 30 days of access for ${s.name}?`)) return;
  try { await api('/api/teacher/students/' + id + '/pay', { days: 30 }); } catch (e) { alert(e.message); }
  P.ok = false; draw();
};
window.setLv = async id => {
  try { await api('/api/teacher/students/' + id + '/level', { level: $('#lv' + id).value }); } catch (e) { alert(e.message); }
  P.ok = false; draw();
};

/* ---------- Inbox ---------- */
let rc = null; const REC = {};
window.recR = async key => {
  const b = $('#rb-' + key);
  if (rc && rc.state === 'recording') { rc.stop(); return; }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true }), ch = [];
    rc = new MediaRecorder(s);
    rc.ondataavailable = e => ch.push(e.data);
    rc.onstop = () => {
      s.getTracks().forEach(t => t.stop());
      const r = new FileReader();
      r.onload = () => { REC[key] = r.result; $('#rp-' + key).innerHTML = `<audio controls src="${r.result}"></audio>`; b.textContent = '🎙 Record again'; };
      r.readAsDataURL(new Blob(ch, { type: rc.mimeType }));
    };
    rc.start(); b.textContent = '⏹ Stop recording';
  } catch (e) { alert('Microphone not available.'); }
};
window.sendR = async (k, id) => {
  const key = k + id, text = String(($('#r-' + key) || {}).value || '').trim(), audio = REC[key] || null;
  if (!text && !audio) { alert('Write or record your reply first.'); return; }
  try {
    if (k === 's') await api('/api/teacher/submissions/' + id + '/feedback', { feedback: text, audio });
    else await api('/api/teacher/doubts/' + id + '/answer', { answer: text, audio, faq: !!($('#r-f' + id) || {}).checked });
    delete REC[key]; P.ok = false; draw();
  } catch (e) { alert(e.message); }
};
const reply = (k, id, ph, extra) => `<textarea id="r-${k}${id}" rows="2" placeholder="${ph}"></textarea>${extra || ''}
<button class="sm" id="rb-${k}${id}" onclick="recR('${k}${id}')">🎙 Record voice reply</button> <button class="sm p" onclick="sendR('${k}',${id})">Send</button><div id="rp-${k}${id}"></div>`;

window.tInboxV = function () {
  if (!ready()) return LOADING;
  const pH = P.subs.filter(x => !x.feedback && !x.feedback_audio).length, pD = P.doubts.filter(x => !x.answer && !x.answer_audio).length;
  const tabs = `<div class="tabs"><button class="${P.tab === 'h' ? 'on' : ''}" onclick="P.tab='h';draw()">Homework (${pH} pending)</button><button class="${P.tab === 'd' ? 'on' : ''}" onclick="P.tab='d';draw()">Questions (${pD} pending)</button></div>`;
  const head = x => `<div class="row"><b>${esc(x.name)}</b><span class="mut">${esc(x.title || 'Lesson removed')} · ${fmt(x.created_at)}</span></div>`;
  let body;
  if (P.tab === 'h') body = P.subs.length ? P.subs.map(x => {
    const done = x.feedback || x.feedback_audio;
    return `<div class="card ex">${head(x)}${x.text ? `<p>${esc(x.text)}</p>` : ''}${x.audio ? `<audio controls src="${x.audio}"></audio>` : ''}
${done ? `<p><span class="ok">Replied.</span> ${esc(x.feedback || '')}</p>${x.feedback_audio ? `<audio controls src="${x.feedback_audio}"></audio>` : ''}` : ''}
${reply('s', x.id, done ? 'Write a new feedback to replace the previous one' : 'Write your feedback')}</div>`;
  }).join('') : '<p class="mut">No homework yet.</p>';
  else body = P.doubts.length ? P.doubts.map(x => {
    const done = x.answer || x.answer_audio;
    return `<div class="card ex">${head(x)}<p>${esc(x.question)}</p>
${done ? `<p><span class="ok">Answered${x.faq ? ' · FAQ' : ''}.</span> ${esc(x.answer || '')}</p>${x.answer_audio ? `<audio controls src="${x.answer_audio}"></audio>` : ''}` : ''}
${reply('d', x.id, done ? 'Write a new answer to replace the previous one' : 'Write your answer',
      `<label class="opt"><input type="checkbox" id="r-f${x.id}">Publish as FAQ on this lesson (text answers only)</label>`)}</div>`;
  }).join('') : '<p class="mut">No questions yet.</p>';
  return `<h1>Inbox</h1>${P.err ? `<p class="bad">${esc(P.err)}</p>` : ''}${tabs}${body}`;
};
})();