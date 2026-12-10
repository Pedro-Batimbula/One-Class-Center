/* One Class Center - teacher room: practice topics (vocabulary).
   Needs globals from oneclass.html: api, draw, esc, $, LV */
(function () {
const TT = window.TT = { list: null, edit: null, busy: false, err: '' };
const toText = ws => (ws || []).map(x => [x.w, x.pt, x.e].filter((v, i) => i < 2 || v).join(' = ')).join('\n');
const parse = t => String(t || '').split('\n').map(l => l.split(/\s*[=|]\s*/)).filter(p => p.length >= 2 && p[0].trim() && p[1].trim())
  .map(p => ({ w: p[0].trim(), pt: p[1].trim(), e: (p[2] || '').trim() }));

function load() {
  if (TT.busy) return; TT.busy = true;
  api('/api/teacher/topics').then(d => { TT.list = d; TT.err = ''; }).catch(e => { TT.list = TT.list || []; TT.err = e.message; })
    .finally(() => { TT.busy = false; draw(); });
}
function editV() {
  const e = TT.edit;
  return `<h1>${e.id ? 'Edit topic' : 'New topic'}</h1><div class="card">
<label>Title</label><input id="tt-title" value="${esc(e.title)}" placeholder="e.g. Food">
<label>Emoji</label><input id="tt-emoji" value="${esc(e.emoji)}" placeholder="🍽" style="max-width:120px">
<label>Level (optional)</label><select id="tt-level"><option value="">Any level</option>${LV.map(l => `<option ${l === e.level ? 'selected' : ''}>${l}</option>`).join('')}</select>
<label>Words, one per line: English = Portuguese = emoji (the emoji is optional)</label>
<textarea id="tt-words" rows="10" oninput="tpCount()" placeholder="apple = maçã = 🍎&#10;bread = pão = 🍞&#10;rice = arroz = 🍚&#10;fish = peixe = 🐟">${esc(e.text)}</textarea>
<p class="mut" id="tt-n">${parse(e.text).length} words ready. Add at least 4. Students practise with them: choose the meaning, listen and match pairs.</p>
<p class="bad" id="tt-err"></p><button class="p" onclick="tpSave()">Save topic</button> <button onclick="tpCancel()">Cancel</button></div>`;
}
window.tTopicsV = function () {
  if (!TT.list) { load(); return '<p class="mut">Loading...</p>'; }
  if (TT.edit) return editV();
  return `<div class="row"><h1>Practice topics</h1><button class="p" onclick="tpNew()">New topic</button></div>
<p class="mut">Students with access practise these words in the Practice tab and earn points.</p>${TT.err ? `<p class="bad">${esc(TT.err)}</p>` : ''}` +
    (TT.list.length ? TT.list.map(t => `<div class="card row"><div><span style="font-size:26px">${esc(t.emoji)}</span> <b>${esc(t.title)}</b> ${t.level ? `<span class="chip lv">${esc(t.level)}</span>` : ''}<br>
<span class="mut">${(t.words || []).length} words</span></div><div><button class="sm" onclick="tpEdit(${t.id})">Edit</button> <button class="sm" onclick="tpDel(${t.id})">Delete</button></div></div>`).join('')
      : '<p class="mut">No topics yet. Create the first one.</p>');
};
window.tpNew = () => { TT.edit = { id: null, title: '', emoji: '📚', level: '', text: '' }; draw(); };
window.tpEdit = id => { const t = TT.list.find(x => x.id === id); if (!t) return; TT.edit = { id, title: t.title, emoji: t.emoji, level: t.level || '', text: toText(t.words) }; draw(); };
window.tpCancel = () => { TT.edit = null; draw(); };
window.tpCount = () => { const n = parse($('#tt-words').value).length; $('#tt-n').textContent = n + ' words ready. Add at least 4. Students practise with them: choose the meaning, listen and match pairs.'; };
window.tpSave = async () => {
  const body = { title: $('#tt-title').value, emoji: $('#tt-emoji').value, level: $('#tt-level').value, words: parse($('#tt-words').value) };
  try {
    if (TT.edit.id) await api('/api/teacher/topics/' + TT.edit.id, body, 'PUT'); else await api('/api/teacher/topics', body);
    TT.edit = null; TT.list = null; TT.err = ''; draw();
  } catch (e) { $('#tt-err').textContent = e.message; }
};
window.tpDel = async id => {
  const t = TT.list.find(x => x.id === id);
  if (!t || !confirm(`Delete the topic "${t.title}"? Students will no longer see it.`)) return;
  try { await api('/api/teacher/topics/' + id, null, 'DELETE'); TT.list = null; } catch (e) { TT.err = e.message; }
  draw();
};
})();
