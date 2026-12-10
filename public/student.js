/* One Class Center - student lessons: path, video, notes, exercises, homework, doubts.
   Needs globals from oneclass.html: api, draw, go, esc, $, me, sync, testV, cur  and from questions.js: sh, LVN */
(function () {
const st = document.createElement('style');
st.textContent = `.fb{border-radius:10px;padding:10px 12px;margin:10px 0;font-weight:bold}.fb.ok{background:#e4f7ec;color:#0c7a3d}.fb.no{background:#fde8e8;color:#b32d2d}
.step{display:flex;gap:8px;align-items:center;margin:6px 0}.dot{width:22px;height:22px;border-radius:50%;background:var(--line);display:inline-flex;align-items:center;justify-content:center;font-size:13px;color:#fff;flex:none}.dot.on{background:var(--ok)}
.today{border:2px solid var(--sky)}.vidw{position:relative;padding-top:56.25%;border-radius:12px;overflow:hidden;background:#000;margin:10px 0 4px}
.vidw iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pair button{text-align:left;border-radius:10px;color:var(--ink);border-color:var(--line);width:100%;margin-bottom:6px}
.pair button.sel{border-color:var(--sky);background:#eaf6ff}.qa{border-left:4px solid var(--line);padding-left:10px;margin:8px 0}
.lrow{display:flex;gap:10px;align-items:center;justify-content:space-between}.lock{opacity:.6;cursor:default}`;
document.head.appendChild(st);

const S = window.S = { list: null, lesson: null, faq: [], subs: [], doubts: [], hw: '', dq: '', note: '', best: 0, err: '', flash: '', loading: false };
let Q = null; const REC = { hw: null };
const nz = s => String(s).toLowerCase().replace(/[^a-z0-9' ]/g, '').replace(/\s+/g, ' ').trim();
const ytId = u => { const m = String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
const fmt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const caption = l => `<span class="chip lv">${esc(l.level || '')}</span>${l.topic ? `<span class="chip">${esc(l.topic)}</span>` : ''}<span class="chip">${esc(l.minutes)} min</span>` +
  (l.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('');
const audio = a => a ? `<audio controls src="${a}"></audio>` : '';
const keep = () => { const a = $('#hw'), b = $('#dq'); if (a) S.hw = a.value; if (b) S.dq = b.value; };

/* ---------- lesson path ---------- */
function loadList() {
  if (S.loading) return; S.loading = true;
  api('/api/lessons').then(async d => { try { S.certs = await api('/api/certificates'); } catch (e) { S.certs = null; } S.list = d.lessons; S.err = ''; }).catch(e => { S.list = []; S.err = e.message; })
    .finally(() => { S.loading = false; draw(); });
}
window.sLearnV = function () {
  const u = me();
  if (!u.level) return testV();
  if (!S.list) { loadList(); return '<p class="mut">Loading...</p>'; }
  const L = S.list, done = L.filter(x => x.status === 'done').length, pc = L.length ? Math.round(done / L.length * 100) : 0;
  const today = L.find(x => x.status === 'open'), next = L.find(x => x.status === 'locked');
  const trial = !u.paid && u.trial_ends_at && new Date(u.trial_ends_at) > Date.now();
  const plan = u.paid ? `<span class="chip">Plan active until ${fmt(u.paid_until)}</span>`
    : trial ? `<span class="chip">Free trial: ${Math.max(1, Math.ceil((new Date(u.trial_ends_at) - Date.now()) / 36e5))}h left</span>` : '';
  let h = S.flash ? `<div class="banner">${esc(S.flash)}</div>` : ''; S.flash = '';
  if (!u.paid && !trial) h += `<div class="banner">Your free trial has ended. <a href="#" onclick="go('plans');return false">See plans</a> to keep learning.</div>`;
  h += `<div class="card row"><div><h3>Level ${esc(u.level)} · ${esc(LVN[u.level])}</h3><span class="mut">${u.points} points · ${u.streak}-day streak</span><br>${plan}</div>
<button onclick="tl=0;tq=null;go('test')">Retake test</button></div>`;
  const certs = (S.certs && S.certs.certs) || [], cc = certs.find(c => c.level === u.level), nextLv = LV[LV.indexOf(u.level) + 1];
  if (cc) h += `<div class="card today"><span class="tag">Level complete</span><h3>You earned the ${esc(u.level)} certificate!</h3>
<button class="p" onclick="go('cert',${cc.id})">View certificate</button> ${nextLv ? `<button class="p" onclick="sAdvance()">Start level ${nextLv}</button>` : '<span class="mut">You reached the highest level.</span>'}</div>`;
  const older = certs.filter(c => c.level !== u.level);
  if (older.length) h += `<p class="mut">My certificates: ${older.map(c => `<a href="#" onclick="go('cert',${c.id});return false">${esc(c.level)}</a>`).join(' · ')}</p>`;
  h += S.err ? `<p class="bad">${esc(S.err)}</p>` : '';
  h += `<div class="row"><b>Your path</b><span class="mut">${done}/${L.length} lessons · ${pc}%</span></div><div class="bar"><i style="width:${pc}%"></i></div>`;
  if (today) h += `<div class="card today big"><span class="tag">Today's lesson</span><h2>${esc(today.title)}</h2><div>${caption({ ...today, level: u.level })}</div>
<p class="mut">${esc(today.objective || '')}</p><button class="p" onclick="sOpen(${today.id})">Start lesson</button></div>`;
  else if (L.length && done < L.length && next) h += `<div class="card today"><h3>Great work today.</h3><p class="mut">${esc(next.reason || 'Your next lesson opens tomorrow.')}</p></div>`;
  else if (L.length && done === L.length) h += '<div class="card today"><h3>You finished every lesson available.</h3><p class="mut">New lessons are coming soon.</p></div>';
  h += L.length ? L.map((x, i) => `<div class="card tr ${x.status === 'locked' ? 'lock' : 'lesson'} s-${x.status}" ${x.status === 'locked' ? '' : `onclick="sOpen(${x.id})"`}>
<div class="lrow"><div><h3>${i + 1}. ${esc(x.title)}</h3><div>${caption({ ...x, level: u.level })}</div></div>
${x.status === 'done' ? `<span class="ok">Done ${x.score}%</span>` : x.status === 'open' ? '<span class="tag">Open</span>' : '<span>🔒</span>'}</div></div>`).join('')
    : '<div class="card mut">Your teacher is preparing the first lessons for this level.</div>';
  return h;
};
window.sOpen = id => { S.lesson = null; S.faq = []; S.best = 0; Q = null; REC.hw = null; go('lesson', id); };
window.sBack = () => { keep(); S.lesson = null; S.list = null; go('learn'); };

/* ---------- exercises ---------- */
function prep(q) {
  const o = { ...q };
  if (q.t === 'mc') { o.opts = sh(q.o); o.ans = q.o[q.a || 0]; }
  else if (q.t === 'order') o.tiles = sh(q.s.replace(/[.?!]$/, '').split(/\s+/));
  else if (q.t === 'translate') o.tiles = sh(q.s.replace(/[.?!]$/, '').split(/\s+/).concat(q.x || []));
  else if (q.t === 'match') { o.rights = sh(q.pairs.map((p, i) => i)); o.m = {}; o.sel = null; }
  return o;
}
const startQuiz = items => ({ items: (items || []).map(prep), i: 0, score: 0, fb: null, end: false, pct: 0 });
const qRender = () => { const e = $('#quiz'); if (e) e.innerHTML = quizV(); };
const tilesH = q => `<div id="ans" class="tiles"></div><div id="pool" class="tiles">${q.tiles.map(w => `<button class="tile" onclick="qMv(this)">${esc(w)}</button>`).join('')}</div>`;
const badge = n => n ? ` <span class="chip lv">${n}</span>` : '';

function qHead(q) {
  if (q.t === 'mc') return `<h3>Choose the correct answer</h3><p>${esc(q.q).replace('___', '<b>____</b>')}</p>`;
  if (q.t === 'type') return `<h3>Type the missing word</h3><p>${esc(q.q).replace('___', '<b>____</b>')}</p>`;
  if (q.t === 'order') return '<h3>Put the words in order</h3>';
  if (q.t === 'listen') return '<h3>Listen and type what you hear</h3>';
  if (q.t === 'translate') return `<h3>Translate into English</h3><p><b>${esc(q.pt)}</b></p>`;
  return '<h3>Match the pairs</h3><p class="mut">Tap a word on the left, then its match on the right.</p>';
}
function qBody(q) {
  if (Q.fb) return qHead(q) + `<div class="fb ${Q.fb.ok ? 'ok' : 'no'}">${Q.fb.ok ? 'Correct!' : 'Not quite. Correct answer: ' + esc(Q.fb.ans)}</div>
<button class="p" onclick="qNext()">${Q.i + 1 < Q.items.length ? 'Continue' : 'See result'}</button>`;
  let b = '';
  if (q.t === 'mc') b = q.opts.map((o, j) => `<label class="opt"><input type="radio" name="qa" value="${j}">${esc(o)}</label>`).join('');
  else if (q.t === 'type') b = '<input id="qa" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Your answer">';
  else if (q.t === 'listen') b = ('speechSynthesis' in window ? '<button onclick="qSay()">🔊 Play</button> <button onclick="qSay(.6)">Slow</button>' : '<p class="mut">Audio is not available on this device.</p>') +
    '<input id="qa" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Type what you hear">';
  else if (q.t === 'order' || q.t === 'translate') b = tilesH(q);
  else b = `<div class="pair"><div>${q.pairs.map((p, i) => `<button class="${q.sel === i ? 'sel' : ''}" onclick="qSel(${i})">${esc(p[0])}${badge(i in q.m ? i + 1 : '')}</button>`).join('')}</div>
<div>${q.rights.map(r => { const li = Object.keys(q.m).find(k => q.m[k] === r); return `<button onclick="qPair(${r})">${esc(q.pairs[r][1])}${badge(li !== undefined ? +li + 1 : '')}</button>`; }).join('')}</div></div>`;
  return qHead(q) + b + '<p class="bad" id="qw"></p><button class="p" onclick="qCheck()">Check</button>';
}
function quizV() {
  if (!Q || !Q.items.length) return '<p class="mut">This lesson has no exercises.</p>';
  if (Q.end) return `<div class="card"><h3>${Q.pct >= 60 ? '🎉 ' : '💪 '}Practice finished</h3><p><b>${Q.pct}%</b> · ${Q.score} of ${Q.items.length} correct.</p>
${S.best >= 60 ? '<p class="ok">Practice passed ✓</p>' : '<p class="bad">You need 60% to pass.</p>'}<button onclick="qRestart()">${Q.pct >= 60 ? 'Practice again' : 'Try again'}</button></div>`;
  return `<div class="bar"><i style="width:${Q.i / Q.items.length * 100}%"></i></div><p class="mut" style="margin:8px 0 0">Question ${Q.i + 1} of ${Q.items.length}</p><div class="card">${qBody(Q.items[Q.i])}</div>`;
}
const warn = t => { const e = $('#qw'); if (e) e.textContent = t; };
window.qMv = b => { const A = $('#ans'), P = $('#pool'); (b.parentNode === A ? P : A).appendChild(b); };
window.qSel = i => { Q.items[Q.i].sel = i; qRender(); };
window.qPair = r => { const q = Q.items[Q.i]; if (q.sel === null) return; for (const k in q.m) if (q.m[k] === r) delete q.m[k]; q.m[q.sel] = r; q.sel = null; qRender(); };
window.qSay = r => { const u = new SpeechSynthesisUtterance(Q.items[Q.i].s); u.lang = 'en-US'; u.rate = r || .9; speechSynthesis.cancel(); speechSynthesis.speak(u); };
window.qCheck = () => {
  const q = Q.items[Q.i]; let ok = false, ans = '', v;
  if (q.t === 'mc') { const c = document.querySelector('input[name=qa]:checked'); if (!c) return warn('Choose an answer.'); ok = q.opts[+c.value] === q.ans; ans = q.ans; }
  else if (q.t === 'type') { v = $('#qa').value.trim(); if (!v) return warn('Type your answer.'); ans = q.o[0]; ok = nz(v) === nz(ans); }
  else if (q.t === 'listen') { v = $('#qa').value.trim(); if (!v) return warn('Type what you hear.'); ans = q.s; ok = nz(v) === nz(ans); }
  else if (q.t === 'order' || q.t === 'translate') { const w = [...$('#ans').children].map(x => x.textContent); if (!w.length) return warn('Tap the words in order.'); ans = q.s; ok = nz(w.join(' ')) === nz(q.s); }
  else { if (Object.keys(q.m).length < q.pairs.length) return warn('Match every pair.'); ok = q.pairs.every((p, i) => q.m[i] === i); ans = q.pairs.map(p => p[0] + ' = ' + p[1]).join(' · '); }
  Q.fb = { ok, ans }; if (ok) Q.score++; qRender();
};
window.qNext = () => {
  Q.fb = null; Q.i++;
  if (Q.i >= Q.items.length) { Q.end = true; Q.pct = Math.round(Q.score / Q.items.length * 100); S.best = Math.max(S.best, Q.pct); keep(); draw(); } else qRender();
};
window.qRestart = () => { Q = startQuiz(S.lesson.quiz); keep(); draw(); };

/* ---------- lesson page ---------- */
function loadLesson(id) {
  if (S.loading) return; S.loading = true;
  Promise.all([api('/api/lessons/' + id), api('/api/lessons/' + id + '/faq'), api('/api/submissions'), api('/api/doubts')])
    .then(([L, f, sb, dd]) => {
      S.lesson = L; S.faq = f; S.subs = sb.filter(x => x.lesson_id === L.id); S.doubts = dd.filter(x => x.lesson_id === L.id);
      Q = startQuiz(L.quiz); S.hw = ''; S.dq = ''; S.err = '';
      try { S.note = localStorage['occ_note_' + L.id] || ''; } catch (e) { S.note = ''; }
    })
    .catch(e => { S.err = e.message; S.lesson = { id, error: true }; })
    .finally(() => { S.loading = false; draw(); });
}
window.sLessonV = function () {
  const id = +cur;
  if (!S.lesson || S.lesson.id !== id) { loadLesson(id); return '<p class="mut">Loading...</p>'; }
  const L = S.lesson;
  if (L.error) return `<p><button onclick="sBack()">Back</button></p><p class="bad">${esc(S.err)}</p>`;
  const vid = ytId(L.video_url), noQ = !(L.quiz || []).length, passed = noQ || S.best >= 60, sent = S.subs.length > 0, isDone = L.status === 'done';
  const step = (ok, t) => `<div class="step"><span class="dot ${ok ? 'on' : ''}">${ok ? '✓' : ''}</span>${t}</div>`;
  return `<p><button onclick="sBack()">Back to lessons</button></p><div>${caption(L)}</div><h1>${esc(L.title)}</h1>${L.objective ? `<p class="mut">Goal: ${esc(L.objective)}</p>` : ''}
${vid ? `<div class="vidw"><iframe src="https://www.youtube-nocookie.com/embed/${vid}?rel=0&modestbranding=1" title="${esc(L.title)}" allow="encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
<p class="mut">Slow internet? Tap the gear in the player and choose a lower quality.</p>` : '<div class="card mut">The teacher has not added a video to this lesson yet.</div>'}
${L.body ? `<div class="card"><h3>Key points</h3>${esc(L.body).replace(/\n/g, '<br>')}</div>` : ''}
<div class="card"><h3>My notes</h3><p class="mut">Write what you learned. Only you can see this, on this device.</p><textarea id="note" rows="4" oninput="sNote(this.value)">${esc(S.note)}</textarea></div>
<h2>Practice</h2><div id="quiz">${quizV()}</div>
<h2>Homework</h2><div class="card"><p>${esc(L.homework || 'Send your answer to the teacher.')}</p>
<textarea id="hw" rows="3" placeholder="Write your answer">${esc(S.hw)}</textarea>
<button id="hrb" onclick="sRec()">🎙 Record</button> <button class="p" onclick="sHw()">Send homework</button><div id="hrp">${audio(REC.hw)}</div><p class="bad" id="hwe"></p>
${S.subs.map(x => `<div class="qa"><span class="mut">${fmt(x.created_at)}</span> ${esc(x.text)}${audio(x.audio)}${x.feedback || x.feedback_audio ? `<p><b>Teacher:</b> ${esc(x.feedback || '')}</p>${audio(x.feedback_audio)}` : '<p class="mut">Waiting for the teacher.</p>'}</div>`).join('')}</div>
<h2>Questions</h2><div class="card">${S.faq.length ? '<h3>Other students asked</h3>' + S.faq.map(f => `<div class="qa"><b>${esc(f.question)}</b><br>${esc(f.answer)}</div>`).join('') : ''}
<h3>Ask your teacher</h3><textarea id="dq" rows="2" placeholder="What did you not understand?">${esc(S.dq)}</textarea><button class="p" onclick="sAsk()">Send question</button><p class="bad" id="dqe"></p>
${S.doubts.map(x => `<div class="qa"><b>${esc(x.question)}</b><br>${x.answer || x.answer_audio ? esc(x.answer || '') + audio(x.answer_audio) : '<span class="mut">Waiting for the teacher.</span>'}</div>`).join('')}</div>
<h2>Finish</h2><div class="card">${step(true, 'Watch the video and write your notes')}${step(passed, 'Pass the practice (60%)')}${step(sent, 'Send your homework')}
${isDone ? '<p class="ok">Lesson completed ✓</p>' : `<button class="p" ${passed && sent ? '' : 'disabled'} onclick="sFinish()">Finish lesson</button><p class="bad" id="fe"></p><p class="mut">Your next lesson opens tomorrow.</p>`}</div>`;
};
window.sNote = v => { S.note = v; try { localStorage['occ_note_' + S.lesson.id] = v; } catch (e) { } };

let rc = null;
window.sRec = async () => {
  const b = $('#hrb');
  if (rc && rc.state === 'recording') { rc.stop(); return; }
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true }), ch = [];
    rc = new MediaRecorder(s); rc.ondataavailable = e => ch.push(e.data);
    rc.onstop = () => {
      s.getTracks().forEach(t => t.stop()); const r = new FileReader();
      r.onload = () => { REC.hw = r.result; $('#hrp').innerHTML = audio(r.result); b.textContent = '🎙 Record again'; };
      r.readAsDataURL(new Blob(ch, { type: rc.mimeType }));
    };
    rc.start(); b.textContent = '⏹ Stop recording';
  } catch (e) { alert('Microphone not available. Write your answer instead.'); }
};
window.sHw = async () => {
  const text = $('#hw').value.trim(), au = REC.hw;
  if (!text && !au) { $('#hwe').textContent = 'Write or record your homework first.'; return; }
  try {
    await api('/api/lessons/' + S.lesson.id + '/homework', { text, audio: au });
    REC.hw = null; S.hw = ''; S.subs = (await api('/api/submissions')).filter(x => x.lesson_id === S.lesson.id); const d = $('#dq'); if (d) S.dq = d.value; draw();
  } catch (e) { $('#hwe').textContent = e.message; }
};
window.sAsk = async () => {
  const q = $('#dq').value.trim();
  if (!q) { $('#dqe').textContent = 'Write your question first.'; return; }
  try {
    await api('/api/lessons/' + S.lesson.id + '/doubts', { question: q });
    S.dq = ''; S.doubts = (await api('/api/doubts')).filter(x => x.lesson_id === S.lesson.id); const h = $('#hw'); if (h) S.hw = h.value; draw();
  } catch (e) { $('#dqe').textContent = e.message; }
};
/* ---------- inbox: everything the teacher answered ---------- */
const ikey = x => x.kind + x.id, seenK = () => 'occ_seen_' + me().id;
const getSeen = () => { try { return JSON.parse(localStorage[seenK()] || '[]'); } catch (e) { return []; } };
function loadInbox(cb) {
  if (S.inboxLoading) return; S.inboxLoading = true;
  api('/api/inbox').then(d => { S.inbox = d; }).catch(() => { S.inbox = S.inbox || []; })
    .finally(() => { S.inboxLoading = false; if (cb) cb(); });
}
window.sBadge = function () {
  if (view !== 'inbox') { S.fresh = null; S.inboxFresh = false; }
  if (!S.inbox) { loadInbox(draw); return ''; }
  const seen = getSeen(), n = S.inbox.filter(x => !seen.includes(ikey(x))).length;
  return n && view !== 'inbox' ? ' (' + n + ')' : '';
};
window.sInboxV = function () {
  if (!S.inboxFresh) { S.inboxFresh = true; loadInbox(draw); return '<p class="mut">Loading...</p>'; }
  if (!S.fresh) {
    const seen = getSeen(); S.fresh = new Set(S.inbox.filter(x => !seen.includes(ikey(x))).map(ikey));
    try { localStorage[seenK()] = JSON.stringify(S.inbox.map(ikey)); } catch (e) { }
  }
  return '<h1>Inbox</h1>' + (S.inbox.length ? S.inbox.map(x => `<div class="card ex"><div class="row"><b>${x.kind === 's' ? 'Homework feedback' : 'Answer to your question'}</b>${S.fresh.has(ikey(x)) ? '<span class="tag">New</span>' : ''}</div>
<span class="mut">${esc(x.title || 'Lesson removed')} · ${fmt(x.at)}</span>
<div class="qa"><span class="mut">You:</span> ${esc(x.body || '')}${audio(x.body_audio)}</div>
<div class="qa"><b>Teacher:</b> ${esc(x.reply || '')}${audio(x.reply_audio)}</div>
${x.title ? `<button class="sm" onclick="sOpen(${x.lesson_id})">Open lesson</button>` : ''}</div>`).join('')
    : '<p class="mut">No replies yet. When your teacher answers a question or reviews your homework, it appears here.</p>');
};
/* ---------- ranking from the server (top 10) ---------- */
window.sRankV = function () {
  if (!S.rank || Date.now() - S.rankAt > 30000) {
    if (!S.rankLoading) {
      S.rankLoading = true;
      api('/api/ranking').then(d => { S.rank = d; S.rankErr = ''; }).catch(e => { S.rank = S.rank || []; S.rankErr = e.message; })
        .finally(() => { S.rankLoading = false; S.rankAt = Date.now(); draw(); });
    }
    if (!S.rank) return '<p class="mut">Loading...</p>';
  }
  const medal = ['🥇', '🥈', '🥉'], id = me().id;
  return `<h1>Ranking</h1>${S.rankErr ? `<p class="bad">${esc(S.rankErr)}</p>` : ''}<div class="row"><span class="mut">Top 10 by points</span><button class="sm" onclick="S.rankAt=0;draw()">Refresh</button></div>` +
    (S.rank.length ? S.rank.map((x, i) => `<div class="card row${x.id === id ? ' today' : ''}"><span><b>${medal[i] || (i + 1) + '.'}</b> ${esc(x.name)}${x.id === id ? ' (you)' : ''}</span><b>${x.points} pts</b></div>`).join('')
      : '<p class="mut">No students yet.</p>');
};
/* ---------- plans: price and payment by WhatsApp ---------- */
window.sCheck = () => api('/api/me').then(u => { sync(u); S.planNote = u.paid ? 'Your plan is active. Enjoy your lessons!' : 'Not active yet. Your teacher confirms payments on WhatsApp.'; draw(); }).catch(e => { S.planNote = e.message; draw(); });
window.sPlansV = function () {
  const u = me();
  if (!S.cfg || Date.now() - S.cfgAt > 60000) {
    if (!S.cfgLoading) {
      S.cfgLoading = true;
      api('/api/settings').then(d => { S.cfg = d; }).catch(() => { S.cfg = S.cfg || { price: 0, whatsapp: '' }; })
        .finally(() => { S.cfgLoading = false; S.cfgAt = Date.now(); draw(); });
    }
    if (!S.cfg) return '<p class="mut">Loading...</p>';
  }
  const c = S.cfg, kz = n => (+n || 0).toLocaleString('en-GB') + ' Kz';
  const trial = !u.paid && u.trial_ends_at && new Date(u.trial_ends_at) > Date.now();
  const status = u.paid ? `Your plan is active until ${fmt(u.paid_until)}.`
    : trial ? `Free trial: ${Math.max(1, Math.ceil((new Date(u.trial_ends_at) - Date.now()) / 36e5))}h left.` : 'Your free trial has ended. Activate a plan to keep learning.';
  const text = `Olá! Quero activar o plano de 30 dias do One Class Center${c.price ? ' (' + kz(c.price) + ')' : ''}. Nome: ${u.name}. WhatsApp: ${u.phone}.`;
  const link = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(text)}` : '';
  const note = S.planNote ? `<p class="mut">${esc(S.planNote)}</p>` : ''; S.planNote = '';
  return `<h1>Plans</h1><div class="card"><p><span class="chip">${esc(status)}</span></p>
<h3>One Class Center · 30 days</h3><h2>${c.price ? kz(c.price) : 'Price coming soon'}</h2>
<ul><li>One lesson every day, for your level</li><li>Exercises and homework with feedback from your teacher</li><li>Your questions answered by the teacher</li><li>Points, streaks and the ranking</li></ul></div>
<div class="card"><h3>How to pay</h3><p>1. Tap the button to message the teacher on WhatsApp.<br>2. Pay as the teacher explains and send the receipt.<br>3. When your plan is activated, tap “Check my plan”.</p>
${link ? `<a class="btn p" target="_blank" rel="noopener" href="${link}">Pay on WhatsApp</a>` : '<p class="mut">Payments are not open yet. Please try again soon.</p>'}
<button onclick="sCheck()">Check my plan</button>${note}</div>`;
};
/* ---------- level certificate ---------- */
window.sAdvance = async () => {
  const next = LV[LV.indexOf(me().level) + 1];
  if (!next || !confirm(`Start level ${next} · ${LVN[next]}? Your first lesson there opens right away.`)) return;
  try {
    sync(await api('/api/level/advance', {}));
    S.list = null; S.certs = null; S.flash = `Welcome to level ${next}! Your first lesson is ready.`; go('learn');
  } catch (e) { S.err = e.message; draw(); }
};
window.sCertV = function () {
  const u = me(), c = ((S.certs || {}).certs || []).find(x => x.id === +cur);
  if (!c) return '<p><button onclick="go(\'learn\')">Back</button></p><p class="mut">Certificate not found.</p>';
  const d = new Date(c.issued_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<div class="noprint"><button onclick="go('learn')">Back</button> <button class="p" onclick="window.print()">Print or save as PDF</button></div>
<div class="cert"><div class="org">One Class Center</div><h1>Certificate of Completion</h1><p>This is to certify that</p><div class="n">${esc(u.name)}</div>
<p>has successfully completed the English course level</p><div class="lvl">${esc(c.level)} · ${esc(LVN[c.level])}</div>
<p class="mut">${c.lessons} lessons completed · average score ${c.avg_score}%</p><div class="seal">${esc(c.level)}</div>
<div class="sign"><div><b>${d}</b><div class="ln" style="margin-top:6px">Date of issue</div></div><div><div class="ln">Teacher</div></div></div>
<div class="ser">Certificate No. ${esc(c.serial)}</div></div>`;
};
/* ---------- practice by topics (vocabulary) ---------- */
window.sTopicOpen = id => { S.topic = null; S.mode = 'words'; S.award = null; Q = null; go('topic', id); };
function loadTopics() {
  if (S.topicsLoading) return; S.topicsLoading = true;
  api('/api/topics').then(d => { S.topics = d; S.tErr = ''; }).catch(e => { S.topics = S.topics || []; S.tErr = e.message; })
    .finally(() => { S.topicsLoading = false; S.topicsAt = Date.now(); draw(); });
}
window.sPracticeV = function () {
  if (!S.topics || Date.now() - S.topicsAt > 60000) { loadTopics(); if (!S.topics) return '<p class="mut">Loading...</p>'; }
  const locked = me().access === false;
  return `<h1>Practice</h1><p class="mut">Pick a topic, learn the words and practise. Finish with 60% or more to earn 5 points (once per topic each day).</p>
${locked ? '<div class="banner">Your free trial has ended. <a href="#" onclick="go(\'plans\');return false">See plans</a> to keep practising.</div>' : ''}${S.tErr ? `<p class="bad">${esc(S.tErr)}</p>` : ''}
<div class="feats">${S.topics.map(t => `<div class="feat" style="cursor:pointer" onclick="${locked ? "go('plans')" : `sTopicOpen(${t.id})`}"><span class="ic">${esc(t.emoji)}</span><h3>${esc(t.title)}</h3>${t.level ? `<span class="chip lv">${esc(t.level)}</span>` : ''}<span class="mut">${t.total} words</span>${locked ? ' 🔒' : ''}</div>`).join('') || '<p class="mut">Your teacher is preparing the topics.</p>'}</div>`;
};
function loadTopic(id) {
  if (S.loading) return; S.loading = true;
  api('/api/topics/' + id).then(t => { S.topic = t; }).catch(e => { S.topic = { id, error: e.message }; })
    .finally(() => { S.loading = false; draw(); });
}
function topicItems(T) {
  const W = sh(T.words), say = 'speechSynthesis' in window;
  const opts = (key, w) => [w[key], ...sh(T.words.filter(x => x[key] !== w[key])).slice(0, 2).map(x => x[key])];
  const items = W.slice(0, 6).map((w, i) => {
    if (i % 3 === 2 && say) return { t: 'listen', s: w.w };
    if (i % 3 === 1) return { t: 'mc', q: `Which English word means “${w.pt}”?`, o: opts('w', w), a: 0 };
    return { t: 'mc', q: `What does “${w.w}” mean? ${w.e || ''}`, o: opts('pt', w), a: 0 };
  });
  items.push({ t: 'match', pairs: W.slice(0, 4).map(x => [x.w, x.pt]) });
  return items;
}
window.sTStart = () => { Q = startQuiz(topicItems(S.topic)); S.best = 0; S.award = null; S.mode = 'quiz'; draw(); };
window.sTMode = m => { S.mode = m; draw(); };
window.sWord = i => { const u = new SpeechSynthesisUtterance(S.topic.words[i].w); u.lang = 'en-US'; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); };
window.sTopicV = function () {
  const id = +cur;
  if (!S.topic || S.topic.id !== id) { loadTopic(id); return '<p class="mut">Loading...</p>'; }
  const T = S.topic;
  if (T.error) return `<p><button onclick="go('practice')">Back</button></p><p class="bad">${esc(T.error)}</p><p><a href="#" onclick="go('plans');return false">See plans</a></p>`;
  const head = `<p><button onclick="go('practice')">Back to topics</button></p><h1>${esc(T.emoji)} ${esc(T.title)} ${T.level ? `<span class="chip lv">${esc(T.level)}</span>` : ''}</h1>`;
  if (S.mode === 'quiz' && Q) {
    const aw = Q.end ? (S.award > 0 ? '<p class="ok">+5 points added to your score!</p>' : S.award === 0 && Q.pct >= 60 ? '<p class="mut">You already earned points for this topic today. Come back tomorrow!</p>' : '') : '';
    return `${head}<div class="tabs"><button onclick="sTMode('words')">Words</button><button class="on">Practice</button></div><div id="quiz">${quizV()}</div>${aw}`;
  }
  return `${head}<div class="tabs"><button class="on">Words</button><button onclick="sTStart()">Practice</button></div>
<div class="feats">${T.words.map((x, i) => `<div class="feat"><span class="ic">${esc(x.e || '')}</span><h3>${esc(x.w)}</h3><span class="mut">${esc(x.pt)}</span> <button class="sm" aria-label="Listen" onclick="sWord(${i})">🔊</button></div>`).join('')}</div>
<p><button class="p" onclick="sTStart()">Start practice</button></p>`;
};
const _qNext = window.qNext, _qRestart = window.qRestart;
window.qNext = function () {
  _qNext();
  if (view === 'topic' && Q && Q.end && !Q.paid) {
    Q.paid = true;
    api('/api/topics/' + S.topic.id + '/practice', { score: Q.pct }).then(d => { sync(d.user); S.award = d.awarded; draw(); }).catch(() => { S.award = 0; draw(); });
  }
};
window.qRestart = function () { if (view === 'topic') { S.best = 0; S.award = null; Q = startQuiz(topicItems(S.topic)); draw(); } else _qRestart(); };
window.sFinish = async () => {
  const score = (S.lesson.quiz || []).length ? S.best : 100;
  try {
    await api('/api/lessons/' + S.lesson.id + '/complete', { score });
    S.flash = `Lesson complete! +${10 + Math.floor(score / 20)} points. Your next lesson opens tomorrow.`;
    S.lesson = null; S.list = null; api('/api/me').then(u => { sync(u); draw(); }).catch(() => { }); go('learn');
  } catch (e) { const f = $('#fe'); if (f) f.textContent = e.message; }
};
})();