/* One Class Center - teacher room: lessons, video captions and guided quiz builder.
   Uses globals from oneclass.html: api, draw, esc, $, LV */
(function () {
const st = document.createElement('style');
st.textContent = `.chip{display:inline-block;font-size:12px;padding:2px 9px;border-radius:99px;background:#e6f4ff;color:#0b5fa5;font-weight:bold;margin:0 4px 4px 0}
.chip.lv{background:var(--ink);color:#fff}
.types{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}
.type{text-align:left;border-radius:12px;padding:10px;color:var(--ink);border-color:var(--line)}
.type.on{border-color:var(--sky);background:#eaf6ff}.type small{display:block;font-weight:normal;color:var(--mut)}
.vid{aspect-ratio:16/9;width:100%;border:0;border-radius:10px;background:#000;margin:6px 0}
.ex{border-left:4px solid var(--sky)}.how{background:#f3f8fc;border-radius:8px;padding:8px 10px;font-size:14px;margin:8px 0}
.sm{padding:4px 10px;font-size:13px}.danger{border-color:var(--bad);color:var(--bad)}button:disabled{opacity:.4;cursor:default}`;
document.head.appendChild(st);

const TOPICS = ['Grammar', 'Vocabulary', 'Conversation', 'Listening', 'Pronunciation', 'Writing', 'Everyday English', 'Business English'];
const TN = { mc: 'Multiple choice', type: 'Type the word', order: 'Word order', listen: 'Listen and type', translate: 'Translation', match: 'Match pairs' };
const TYPES = {
  choice: { n: 'Multiple choice', d: 'Pick the right word', how: 'One sentence per line. Put the correct word between [brackets]. The site creates the wrong options for you.', ex: 'She [goes] to school every day.\nThey are [from] Angola.' },
  type: { n: 'Type the word', d: 'Fill the gap by typing', how: 'One sentence per line. Put the word the student must type between [brackets].', ex: 'I [have] two brothers.\nWe [are] happy today.' },
  order: { n: 'Word order', d: 'Tap words in order', how: 'One sentence per line (3 to 12 words). The site scrambles the words.', ex: 'I usually get up at six.\nWhere do you live?' },
  listen: { n: 'Listen and type', d: 'Hear it, write it', how: 'One sentence per line. The site reads it aloud and the student types what they hear.', ex: 'My brother works in a bank.' },
  translate: { n: 'Translation', d: 'Portuguese to English', how: 'One pair per line: Portuguese = English. The site builds the word bank with extra words.', ex: 'Eu gosto de café. = I like coffee.' },
  match: { n: 'Match pairs', d: 'Connect words and meanings', how: 'One pair per line: word = meaning. Use 3 to 5 pairs; more are split into several exercises.', ex: 'happy = feliz\nsad = triste\nbig = grande' }
};

/* ---------- quiz generator ---------- */
const lines = t => t.split('\n').map(s => s.trim()).filter(Boolean);
const shuf = a => a.slice().sort(() => Math.random() - .5);
const SETS = [['am', 'is', 'are'], ['do', 'does', 'did'], ['have', 'has', 'had'], ['was', 'were'], ['a', 'an', 'the'], ['in', 'on', 'at'],
  ['to', 'for', 'of', 'from', 'with', 'by'], ['I', 'you', 'he', 'she', 'it', 'we', 'they'], ['my', 'your', 'his', 'her', 'our', 'their'],
  ['this', 'that', 'these', 'those'], ['much', 'many', 'some', 'any'], ['can', 'could', 'will', 'would', 'should', 'must'],
  ['who', 'what', 'where', 'when', 'why', 'how'], ['before', 'after', 'during', 'since'],
  ['go', 'goes', 'went', 'going', 'gone'], ['eat', 'eats', 'ate', 'eating', 'eaten'], ['see', 'sees', 'saw', 'seeing', 'seen'], ['take', 'takes', 'took', 'taking', 'taken'],
  ['make', 'makes', 'made', 'making'], ['get', 'gets', 'got', 'getting'], ['come', 'comes', 'came', 'coming'], ['buy', 'buys', 'bought', 'buying'],
  ['write', 'writes', 'wrote', 'writing', 'written'], ['read', 'reads', 'reading'], ['play', 'plays', 'played', 'playing'], ['work', 'works', 'worked', 'working'],
  ['live', 'lives', 'lived', 'living'], ['like', 'likes', 'liked', 'liking'], ['want', 'wants', 'wanted', 'wanting'], ['study', 'studies', 'studied', 'studying'],
  ['watch', 'watches', 'watched', 'watching'], ['speak', 'speaks', 'spoke', 'speaking', 'spoken'], ['drink', 'drinks', 'drank', 'drinking', 'drunk'],
  ['run', 'runs', 'ran', 'running'], ['know', 'knows', 'knew', 'knowing', 'known'], ['think', 'thinks', 'thought', 'thinking'], ['wake', 'wakes', 'woke', 'waking']];
function forms(w) {
  const l = w.toLowerCase();
  const o = l.endsWith('ing') ? l.slice(0, -3) : l.endsWith('ed') ? l.slice(0, -2) : l.endsWith('s') && !l.endsWith('ss') ? l.slice(0, -1) : l + 's';
  return o !== l && o.length > 1 ? [o] : [];
}
function wrong(a, pool, first) {
  const l = a.toLowerCase(), s = SETS.find(x => x.some(y => y.toLowerCase() === l));
  let c = s ? s.filter(y => y.toLowerCase() !== l) : [];
  if (c.length < 2 && !/\s/.test(a)) c = c.concat(forms(a));
  if (c.length < 2) c = c.concat(pool.filter(p => p.toLowerCase() !== l && !c.includes(p)));
  return shuf([...new Set(c)]).slice(0, 2).map(x => first ? x[0].toUpperCase() + x.slice(1) : x);
}
const pair = l => { const k = l.indexOf('='); return k < 0 ? null : [l.slice(0, k).trim(), l.slice(k + 1).trim()]; };

function gen(type, text) {
  const L = lines(text), items = [], warn = [];
  if (!L.length) return { items, warn: ['Write at least one line.'] };
  if (type === 'choice' || type === 'type') {
    const P = L.map(l => (l.match(/\[(.+?)\]/) || [])[1]).filter(Boolean).map(x => x.trim());
    L.forEach((l, i) => {
      const m = l.match(/\[(.+?)\]/);
      if (!m) { warn.push(`Line ${i + 1}: put the answer between [brackets].`); return; }
      const a = m[1].trim(), s = l.replace(m[0], a), q = l.replace(m[0], '___');
      if (type === 'type') items.push({ t: 'type', q, o: [a], a: 0, s });
      else items.push({ t: 'mc', q, o: [a, ...wrong(a, P, l.indexOf('[') === 0)], a: 0, s });
    });
  } else if (type === 'order' || type === 'listen') {
    L.forEach((l, i) => {
      const n = l.replace(/[.?!]$/, '').split(/\s+/).length;
      if (type === 'order' && (n < 3 || n > 12)) { warn.push(`Line ${i + 1}: use 3 to 12 words for word order.`); return; }
      items.push({ t: type, s: l });
    });
  } else if (type === 'translate') {
    const P = L.map(pair);
    const words = [...new Set(P.flatMap(p => (p ? p[1] : '').replace(/[.?!,]/g, '').split(/\s+/)).filter(Boolean))];
    P.forEach((p, i) => {
      if (!p || !p[0] || !p[1]) { warn.push(`Line ${i + 1}: use Portuguese = English.`); return; }
      const own = p[1].replace(/[.?!,]/g, '').split(/\s+/).map(x => x.toLowerCase());
      items.push({ t: 'translate', pt: p[0], s: p[1], x: shuf(words.filter(w => !own.includes(w.toLowerCase()))).slice(0, 3) });
    });
  } else {
    const P = L.map(pair).filter(p => p && p[0] && p[1]);
    if (P.length < L.length) warn.push('Some lines were skipped. Use: word = meaning.');
    if (P.length < 3) warn.push('Use at least 3 pairs.');
    else for (let i = 0; i < P.length; i += 5) { let c = P.slice(i, i + 5); if (c.length < 3) c = P.slice(-5); items.push({ t: 'match', pairs: c }); }
  }
  return { items, warn };
}

/* ---------- state ---------- */
const T = window.T = { level: 'A1', list: null, E: null, type: 'choice', draft: null, warn: [], err: '', xin: '' };
const ytId = u => { const m = String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ''; };
const caption = l => `<span class="chip lv">${esc(l.level)}</span>${l.topic ? `<span class="chip">${esc(l.topic)}</span>` : ''}<span class="chip">${esc(l.minutes)} min</span>` +
  (l.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('');
const sum = q => q.t === 'translate' ? `${q.pt} → ${q.s}` : q.t === 'match' ? `${q.pairs.length} pairs: ${q.pairs.map(p => p[0]).join(', ')}` : q.t === 'type' ? `${q.q}  →  ${q.o[0]}` : q.s;
const tagsOf = s => String(s).split(',').map(x => x.trim()).filter(Boolean);

window.syncE = () => { ['level', 'title', 'topic', 'objective', 'tags', 'minutes', 'video_url', 'body', 'homework'].forEach(k => { const e = $('#e-' + k); if (e) T.E[k] = e.value; }); };

/* ---------- views ---------- */
window.tLessonsV = function () {
  if (T.E) return editV();
  if (!T.list) { load(); return '<p class="mut">Loading...</p>'; }
  return `<h1>Lessons</h1><div class="tabs">${LV.map(l => `<button class="${l === T.level ? 'on' : ''}" onclick="T.level='${l}';T.list=null;draw()">${l}</button>`).join('')}</div>
<p><button class="p" onclick="newL()">New lesson in ${T.level}</button></p>
<div class="card row"><span>${(T.closed || []).includes(T.level) ? '<span class="ok">Level finished.</span> Students who complete every lesson get the certificate.' : '<span class="mut">Level in progress: no certificates yet. Finish it when you have published every lesson.</span>'}</span><button class="sm ${(T.closed || []).includes(T.level) ? '' : 'p'}" onclick="closeL(${!(T.closed || []).includes(T.level)})">${(T.closed || []).includes(T.level) ? 'Reopen level' : 'Mark level as finished'}</button></div><p class="bad">${esc(T.err)}</p>` +
    (T.list.length ? T.list.map((l, i) => `<div class="card"><div>${caption({ ...l, level: T.level })}</div><h3>${i + 1}. ${esc(l.title)}</h3>
<p class="mut" style="margin:2px 0 8px">${esc(l.objective || '')}</p>
<button class="sm" onclick="editL(${l.id})">Edit</button> <button class="sm" onclick="moveL(${l.id},'up')" ${i ? '' : 'disabled'}>↑</button> <button class="sm" onclick="moveL(${l.id},'down')" ${i < T.list.length - 1 ? '' : 'disabled'}>↓</button> <button class="sm danger" onclick="delL(${l.id})">Delete</button></div>`).join('')
      : '<div class="card mut">No lessons in this level yet.</div>');
};
window.closeL = async closed => {
  if (closed && !confirm(`Mark level ${T.level} as finished? Students who completed every lesson of ${T.level} will receive their certificate.`)) return;
  try { T.closed = (await api('/api/teacher/levels/' + T.level + '/close', { closed })).closed; T.err = ''; } catch (e) { T.err = e.message; }
  draw();
};
async function load() { try { T.list = (await api('/api/lessons?level=' + T.level)).lessons; T.closed = (await api('/api/levels')).closed; } catch (e) { T.list = []; T.err = e.message; } draw(); }

function editV() {
  const E = T.E, id = ytId(E.video_url), tp = TYPES[T.type];
  return `<p><button onclick="backL()">Back to lessons</button></p><h1>${E.id ? 'Edit lesson' : 'New lesson'}</h1>
<div class="card"><h3>1. Lesson information</h3><p class="mut">This is the caption the student sees with the video.</p>
<label>Level</label><select id="e-level" ${E.id ? 'disabled' : ''}>${LV.map(l => `<option ${l === E.level ? 'selected' : ''}>${l}</option>`).join('')}</select>
<label>Topic</label><select id="e-topic">${TOPICS.map(t => `<option ${t === E.topic ? 'selected' : ''}>${t}</option>`).join('')}</select>
<label>Title</label><input id="e-title" value="${esc(E.title)}" placeholder="Present Simple: daily routines">
<label>Goal: what will the student be able to do after this lesson?</label><input id="e-objective" value="${esc(E.objective)}" placeholder="Talk about your daily routine">
<label>Key points, separated by commas</label><input id="e-tags" value="${esc(E.tags)}" placeholder="Present Simple, Daily routine, Time expressions">
<label>Length (minutes)</label><input id="e-minutes" type="number" min="1" value="${esc(E.minutes)}">
<label>YouTube link</label><input id="e-video_url" value="${esc(E.video_url)}" placeholder="https://youtu.be/..." onchange="syncE();draw()">
${id ? `<iframe class="vid" src="https://www.youtube-nocookie.com/embed/${id}?rel=0" allowfullscreen></iframe>` : E.video_url ? '<p class="bad">This is not a valid YouTube link.</p>' : ''}
<label>Lesson notes (what the student should write down)</label><textarea id="e-body" rows="5">${esc(E.body)}</textarea>
<label>Homework instructions</label><textarea id="e-homework" rows="3" placeholder="Record yourself describing your day in 5 sentences.">${esc(E.homework)}</textarea>
<p class="mut" style="margin-bottom:2px">The student will see:</p><div>${caption({ level: E.level, topic: E.topic, minutes: E.minutes, tags: tagsOf(E.tags) })}</div></div>
<div class="card"><h3>2. Exercises (${E.quiz.length})</h3>
${E.quiz.map((q, i) => `<div class="card ex row"><span><b>${TN[q.t] || q.t}</b><br>${esc(sum(q))}</span><button class="sm danger" onclick="rmQ(${i})">Remove</button></div>`).join('') || '<p class="mut">No exercises yet. Add some below.</p>'}
<h3>Add exercises</h3><div class="types">${Object.entries(TYPES).map(([k, v]) => `<button class="type ${k === T.type ? 'on' : ''}" onclick="pickT('${k}')">${v.n}<small>${v.d}</small></button>`).join('')}</div>
<div class="how"><b>${tp.n}.</b> ${tp.how}<br><span class="mut">Example:</span><pre style="margin:4px 0;font:inherit;white-space:pre-wrap">${esc(tp.ex)}</pre></div>
<textarea id="x-in" rows="5" placeholder="${esc(tp.ex)}">${esc(T.xin)}</textarea>
<p class="bad" id="xw">${T.warn.map(esc).join('<br>')}</p><button class="p" onclick="genQ()">Create exercises</button>${T.draft ? draftV() : ''}</div>
<p class="bad" id="err">${esc(T.err)}</p><button class="p" onclick="saveL()">Save lesson</button>`;
}
function draftV() {
  return `<h3>Preview: ${T.draft.length} exercise(s)</h3>` + T.draft.map((q, i) => q.t === 'mc'
    ? `<div class="card ex"><b>${esc(q.q)}</b><br><span class="ok">✓ ${esc(q.o[0])}</span><label>Wrong option 1</label><input id="d${i}a" value="${esc(q.o[1] || '')}"><label>Wrong option 2</label><input id="d${i}b" value="${esc(q.o[2] || '')}"></div>`
    : `<div class="card ex"><b>${TN[q.t]}</b><br>${esc(sum(q))}</div>`).join('') + (T.draft.length ? '<button class="p" onclick="addQ()">Add to lesson</button>' : '');
}

/* ---------- actions ---------- */
const blank = () => ({ id: null, level: T.level, title: '', topic: 'Grammar', objective: '', tags: '', minutes: 15, video_url: '', body: '', homework: '', quiz: [] });
const open = E => { T.E = E; T.draft = null; T.warn = []; T.err = ''; T.xin = ''; draw(); };
window.newL = () => open(blank());
window.editL = async id => {
  try { const d = await api('/api/lessons/' + id); open({ id, level: d.level, title: d.title, topic: d.topic || 'Grammar', objective: d.objective || '', tags: (d.tags || []).join(', '),
    minutes: d.minutes, video_url: d.video_url || '', body: d.body, homework: d.homework, quiz: d.quiz || [] }); }
  catch (e) { T.err = e.message; draw(); }
};
window.backL = () => { T.E = null; T.draft = null; T.err = ''; draw(); };
window.moveL = async (id, dir) => { try { await api('/api/teacher/lessons/' + id + '/move', { dir }); } catch (e) { T.err = e.message; } T.list = null; draw(); };
window.delL = async id => {
  if (!confirm('Delete this lesson and the progress of students on it?')) return;
  try { await api('/api/teacher/lessons/' + id, null, 'DELETE'); } catch (e) { T.err = e.message; } T.list = null; draw();
};
window.pickT = k => { syncE(); T.type = k; T.xin = ''; T.draft = null; T.warn = []; draw(); };
window.genQ = () => { syncE(); T.xin = $('#x-in').value; const r = gen(T.type, T.xin); T.draft = r.items; T.warn = r.warn; draw(); };
window.addQ = () => {
  syncE(); const out = [];
  for (let i = 0; i < T.draft.length; i++) {
    const q = T.draft[i];
    if (q.t === 'mc') {
      const o = [q.o[0], ($('#d' + i + 'a') || {}).value, ($('#d' + i + 'b') || {}).value].map(x => (x || '').trim()).filter(Boolean);
      if (o.length < 2 || new Set(o.map(x => x.toLowerCase())).size < o.length) { $('#xw').textContent = `Exercise ${i + 1}: add at least one wrong option, different from the answer.`; return; }
      out.push({ ...q, o });
    } else out.push(q);
  }
  T.E.quiz.push(...out); T.draft = null; T.xin = ''; T.warn = []; draw();
};
window.rmQ = i => { syncE(); T.E.quiz.splice(i, 1); draw(); };
window.saveL = async () => {
  syncE(); const E = T.E;
  if (!E.title.trim() || !E.body.trim()) { T.err = 'Add a title and the lesson notes.'; return draw(); }
  if (E.video_url && !ytId(E.video_url)) { T.err = 'The video link is not a valid YouTube link.'; return draw(); }
  const b = { level: E.level, title: E.title, topic: E.topic, objective: E.objective, tags: tagsOf(E.tags), minutes: +E.minutes || 15,
    video_url: E.video_url, body: E.body, homework: E.homework, quiz: E.quiz };
  try { E.id ? await api('/api/teacher/lessons/' + E.id, b, 'PUT') : await api('/api/teacher/lessons', b); }
  catch (e) { T.err = e.message; return draw(); }
  T.level = E.level; T.E = null; T.list = null; T.err = ''; draw();
};
})();