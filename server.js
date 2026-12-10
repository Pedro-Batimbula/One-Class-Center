require('dotenv').config();
const express = require('express'), { Pool, neonConfig } = require('@neondatabase/serverless'), bcrypt = require('bcryptjs'),
  jwt = require('jsonwebtoken'), crypto = require('crypto'), helmet = require('helmet'),
  cors = require('cors'), rateLimit = require('express-rate-limit'), path = require('path');

const { DATABASE_URL, JWT_SECRET, TEACHER_CODE, PORT = 3000, TRIAL_HOURS = 24, TRIAL_UNLOCK_ALL = 'true' } = process.env;
const ADMIN_CODE = process.env.ADMIN_CODE || JWT_SECRET; // admin password: ADMIN_CODE if set, otherwise JWT_SECRET
if (!DATABASE_URL || !JWT_SECRET || !TEACHER_CODE) {
  console.error('Missing DATABASE_URL, JWT_SECRET or TEACHER_CODE in .env');
  process.exit(1);
}

neonConfig.webSocketConstructor = require('ws');
const db = new Pool({ connectionString: DATABASE_URL });
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const TODAY = `(now() at time zone 'Africa/Luanda')::date`;

const app = express();
app.use(helmet({ contentSecurityPolicy: false }), cors(), express.json({ limit: '8mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- helpers ---------- */
const wrap = f => (req, res, next) => f(req, res, next).catch(next);
const fail = (res, code, error) => res.status(code).json({ error });
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sign = u => jwt.sign({ id: u.id, role: u.role }, JWT_SECRET, { expiresIn: '30d' });
const now = () => new Date();
const isPaid = u => !!(u.paid_until && new Date(u.paid_until) > now());
const inTrial = u => !!(u.trial_ends_at && new Date(u.trial_ends_at) > now());
const access = u => u.role === 'teacher' || u.role === 'admin' || isPaid(u) || inTrial(u);
const pub = u => ({ id: u.id, name: u.name, phone: u.phone, role: u.role, level: u.level, points: u.points, streak: u.streak,
  paid_until: u.paid_until, trial_ends_at: u.trial_ends_at, paid: isPaid(u), access: access(u) });

const auth = wrap(async (req, res, next) => {
  let id;
  try { id = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), JWT_SECRET).id; }
  catch { return fail(res, 401, 'Please sign in.'); }
  const { rows } = await db.query('select * from users where id=$1', [id]);
  if (!rows[0]) return fail(res, 401, 'Please sign in.');
  req.user = rows[0];
  next();
});
const teacher = (req, res, next) => req.user.role === 'teacher' ? next() : fail(res, 403, 'Teacher only.');
const T = [auth, teacher];
const admin = (req, res, next) => req.user.role === 'admin' ? next() : fail(res, 403, 'Admin only.');
const A = [auth, admin];
const TA = [auth, (req, res, next) => ['teacher', 'admin'].includes(req.user.role) ? next() : fail(res, 403, 'Staff only.')];
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });

/* ---------- auth ---------- */
app.post('/api/register', limiter, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim(), phone = String(req.body.phone || '').replace(/\D/g, ''), pw = String(req.body.password || '');
  if (!name || phone.length < 7) return fail(res, 400, 'Enter your name and a valid WhatsApp number.');
  if (pw.length < 6 || same(pw, TEACHER_CODE) || same(pw, ADMIN_CODE)) return fail(res, 400, 'Choose a different password (at least 6 characters).');
  try {
    const { rows } = await db.query('insert into users(name,phone,password_hash) values($1,$2,$3) returning *', [name, phone, await bcrypt.hash(pw, 10)]);
    res.json({ token: sign(rows[0]), user: pub(rows[0]) });
  } catch (e) { if (e.code === '23505') return fail(res, 409, 'This number already has an account. Sign in instead.'); throw e; }
}));

app.post('/api/login', limiter, wrap(async (req, res) => {
  const pw = String(req.body.password || '');
  if (same(pw, ADMIN_CODE)) { // the password matches the admin code: go to the admin room
    const { rows } = await db.query(`insert into users(name,phone,password_hash,role) values('Admin','admin','-','admin')
      on conflict (phone) do update set role='admin' returning *`);
    return res.json({ token: sign(rows[0]), user: pub(rows[0]) });
  }
  if (same(pw, TEACHER_CODE)) { // the password matches the teacher code: go to the teacher room
    const { rows } = await db.query(`insert into users(name,phone,password_hash,role) values('Teacher','teacher','-','teacher')
      on conflict (phone) do update set role='teacher' returning *`);
    return res.json({ token: sign(rows[0]), user: pub(rows[0]) });
  }
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  const { rows } = await db.query(`select * from users where phone=$1 and role='student'`, [phone]);
  if (!rows[0] || !(await bcrypt.compare(pw, rows[0].password_hash))) return fail(res, 401, 'Wrong number or password.');
  res.json({ token: sign(rows[0]), user: pub(rows[0]) });
}));

app.get('/api/me', auth, (req, res) => res.json(pub(req.user)));

/* Saves the result of the level test and starts the free trial (once). */
app.post('/api/placement', auth, wrap(async (req, res) => {
  if (!LV.includes(req.body.level)) return fail(res, 400, 'Invalid level.');
  const { rows } = await db.query(`update users set level=$1, trial_ends_at=coalesce(trial_ends_at, now() + ($2 || ' hours')::interval)
    where id=$3 returning *`, [req.body.level, String(TRIAL_HOURS), req.user.id]);
  res.json(pub(rows[0]));
}));

/* ---------- lessons: one per day ---------- */
async function levelLessons(u, level) {
  const { rows } = await db.query(`select l.id, l.position, l.title, l.minutes, l.topic, l.objective, l.tags, p.completed_at, p.score,
      (p.completed_at at time zone 'Africa/Luanda')::date < ${TODAY} as before_today
    from lessons l left join progress p on p.lesson_id=l.id and p.user_id=$2
    where l.level=$1 order by l.position, l.id`, [level, u.id]);
  const acc = access(u), openAll = u.role === 'teacher' || (!isPaid(u) && acc && TRIAL_UNLOCK_ALL === 'true');
  let prevOk = true; // previous lesson finished on an earlier day
  return rows.map(r => {
    const done = !!r.completed_at;
    const status = done ? 'done' : !acc ? 'locked' : (openAll || prevOk) ? 'open' : 'locked';
    prevOk = done && r.before_today;
    const reason = status !== 'locked' ? null : acc ? "Opens tomorrow, after you finish today's lesson and homework." : 'Subscribe to continue.';
    return { id: r.id, position: r.position, title: r.title, minutes: r.minutes, topic: r.topic, objective: r.objective, tags: r.tags, score: r.score, status, reason };
  });
}

async function openLesson(req, res) {
  const { rows } = await db.query('select * from lessons where id=$1', [req.params.id]);
  const L = rows[0];
  if (!L) { fail(res, 404, 'Lesson not found.'); return null; }
  const s = (await levelLessons(req.user, L.level)).find(x => x.id === L.id);
  if (req.user.role !== 'teacher') {
    if (L.level !== req.user.level) { fail(res, 403, 'This lesson is for another level.'); return null; }
    if (s.status === 'locked') { fail(res, 403, s.reason); return null; }
  }
  return { ...L, status: s.status };
}

app.get('/api/lessons', auth, wrap(async (req, res) => {
  const level = req.user.role === 'teacher' ? (LV.includes(req.query.level) ? req.query.level : 'A1') : req.user.level;
  if (!level) return fail(res, 400, 'Take the level test first.');
  res.json({ level, lessons: await levelLessons(req.user, level) });
}));

app.get('/api/lessons/:id', auth, wrap(async (req, res) => { const L = await openLesson(req, res); if (L) res.json(L); }));

app.post('/api/lessons/:id/homework', auth, wrap(async (req, res) => {
  const L = await openLesson(req, res); if (!L) return;
  const text = String(req.body.text || '').trim(), audio = req.body.audio ? String(req.body.audio) : null;
  if (!text && !audio) return fail(res, 400, 'Write or record your homework first.');
  if (audio && !audio.startsWith('data:audio/')) return fail(res, 400, 'Invalid audio.');
  await db.query('insert into submissions(user_id,lesson_id,text,audio) values($1,$2,$3,$4)', [req.user.id, L.id, text, audio]);
  res.json({ ok: true });
}));

/* The next lesson only opens when quiz >= 60% AND homework was sent. */
app.post('/api/lessons/:id/complete', auth, wrap(async (req, res) => {
  const L = await openLesson(req, res); if (!L) return;
  const score = Math.max(0, Math.min(100, Math.round(+req.body.score || 0)));
  if (score < 60) return fail(res, 400, 'You need at least 60% to finish the lesson.');
  const hw = await db.query('select 1 from submissions where user_id=$1 and lesson_id=$2 limit 1', [req.user.id, L.id]);
  if (!hw.rowCount) return fail(res, 400, 'Send your homework first.');
  const ins = await db.query('insert into progress(user_id,lesson_id,score) values($1,$2,$3) on conflict do nothing returning 1', [req.user.id, L.id, score]);
  if (ins.rowCount) await db.query(`update users set points=points+$1,
      streak=case when last_active=${TODAY} then streak when last_active=${TODAY}-1 then streak+1 else 1 end,
      last_active=${TODAY} where id=$2`, [10 + Math.floor(score / 20), req.user.id]);
  else await db.query('update progress set score=greatest(score,$3) where user_id=$1 and lesson_id=$2', [req.user.id, L.id, score]);
  res.json({ ok: true });
}));

/* ---------- student: doubts, feedback, ranking ---------- */
app.post('/api/lessons/:id/doubts', auth, wrap(async (req, res) => {
  const L = await openLesson(req, res); if (!L) return;
  const q = String(req.body.question || '').trim();
  if (!q) return fail(res, 400, 'Write your question.');
  await db.query('insert into doubts(user_id,lesson_id,question) values($1,$2,$3)', [req.user.id, L.id, q]);
  res.json({ ok: true });
}));
app.get('/api/doubts', auth, wrap(async (req, res) =>
  res.json((await db.query('select id,lesson_id,question,answer,answer_audio,created_at from doubts where user_id=$1 order by id desc', [req.user.id])).rows)));
app.get('/api/submissions', auth, wrap(async (req, res) =>
  res.json((await db.query('select id,lesson_id,text,audio,feedback,feedback_audio,created_at from submissions where user_id=$1 order by id desc', [req.user.id])).rows)));
/* Student inbox: everything the teacher already answered (homework feedback + doubts) */
app.get('/api/inbox', auth, wrap(async (req, res) => res.json((await db.query(`
  select 's' as kind, s.id, s.lesson_id, l.title, s.text as body, s.audio as body_audio, s.feedback as reply, s.feedback_audio as reply_audio, s.created_at as at
    from submissions s left join lessons l on l.id=s.lesson_id
    where s.user_id=$1 and (s.feedback is not null or s.feedback_audio is not null)
  union all
  select 'd', d.id, d.lesson_id, l.title, d.question, null, d.answer, d.answer_audio, coalesce(d.answered_at, d.created_at)
    from doubts d left join lessons l on l.id=d.lesson_id
    where d.user_id=$1 and (d.answer is not null or d.answer_audio is not null)
  order by at desc limit 50`, [req.user.id])).rows)));
app.get('/api/ranking', auth, wrap(async (req, res) =>
  res.json((await db.query(`select id,name,points from users where role='student' order by points desc, id limit 10`)).rows)));

/* ---------- teacher room ---------- */
const lessonFields = b => [String(b.title || '').trim(), Math.max(1, +b.minutes || 15), b.video_url ? String(b.video_url).trim() : null,
  String(b.body || ''), String(b.homework || ''), JSON.stringify(Array.isArray(b.quiz) ? b.quiz : []),
  String(b.topic || '').trim() || null, String(b.objective || '').trim() || null,
  (Array.isArray(b.tags) ? b.tags : []).map(t => String(t).trim()).filter(Boolean).slice(0, 8)];

app.post('/api/teacher/lessons', T, wrap(async (req, res) => {
  if (!LV.includes(req.body.level) || !String(req.body.title || '').trim()) return fail(res, 400, 'Level and title are required.');
  const { rows } = await db.query(`insert into lessons(level,position,title,minutes,video_url,body,homework,quiz,topic,objective,tags)
    values($1,(select coalesce(max(position),0)+1 from lessons where level=$1),$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`, [req.body.level, ...lessonFields(req.body)]);
  res.json(rows[0]);
}));
app.put('/api/teacher/lessons/:id', T, wrap(async (req, res) => {
  const { rows } = await db.query(`update lessons set title=$1,minutes=$2,video_url=$3,body=$4,homework=$5,quiz=$6,topic=$7,objective=$8,tags=$9
    where id=$10 returning *`, [...lessonFields(req.body), req.params.id]);
  rows[0] ? res.json(rows[0]) : fail(res, 404, 'Lesson not found.');
}));
app.post('/api/teacher/lessons/:id/move', T, wrap(async (req, res) => {
  const L = (await db.query('select id, level, position from lessons where id=$1', [req.params.id])).rows[0];
  if (!L) return fail(res, 404, 'Lesson not found.');
  const up = req.body.dir === 'up';
  const n = (await db.query(`select id, position from lessons where level=$1 and position ${up ? '<' : '>'} $2 order by position ${up ? 'desc' : 'asc'} limit 1`, [L.level, L.position])).rows[0];
  if (n) {
    await db.query('update lessons set position=$1 where id=$2', [n.position, L.id]);
    await db.query('update lessons set position=$1 where id=$2', [L.position, n.id]);
  }
  res.json({ ok: true });
}));
app.delete('/api/teacher/lessons/:id', T, wrap(async (req, res) => { await db.query('delete from lessons where id=$1', [req.params.id]); res.json({ ok: true }); }));

app.get('/api/teacher/students', TA, wrap(async (req, res) => res.json((await db.query(`select u.id,u.name,u.phone,u.level,u.points,u.streak,u.paid_until,u.trial_ends_at,(${TODAY} - u.last_active)::int as idle_days,
    (select count(*) from progress p where p.user_id=u.id)::int as lessons_done
  from users u where u.role='student' order by u.created_at desc`)).rows)));
app.post('/api/teacher/students/:id/pay', TA, wrap(async (req, res) => { // adds days of paid access (default 30) and records the payment
  const days = Math.max(1, Math.min(366, +req.body.days || 30));
  const { rows } = await db.query(`update users set paid_until=greatest(coalesce(paid_until,now()),now()) + ($1 || ' days')::interval
    where id=$2 and role='student' returning *`, [String(days), req.params.id]);
  if (!rows[0]) return fail(res, 404, 'Student not found.');
  const price = +((await db.query(`select value from settings where key='price'`)).rows[0] || {}).value || 0;
  await db.query('insert into payments(user_id,amount,days) values($1,$2,$3)', [rows[0].id, Math.round(price * days / 30), days]);
  res.json(pub(rows[0]));
}));

/* ---------- plans + admin room ---------- */
const getSettings = async () => {
  const o = {}; (await db.query('select key,value from settings')).rows.forEach(r => { o[r.key] = r.value; });
  return { price: +o.price || 0, whatsapp: o.whatsapp || '' };
};
app.get('/api/settings', auth, wrap(async (req, res) => res.json(await getSettings())));
app.put('/api/admin/settings', A, wrap(async (req, res) => {
  const price = Math.round(+req.body.price), wa = String(req.body.whatsapp || '').replace(/\D/g, '');
  if (!(price >= 0 && price <= 10000000)) return fail(res, 400, 'Enter a valid price.');
  if (wa.length < 7 || wa.length > 15) return fail(res, 400, 'Enter a valid WhatsApp number (with country code).');
  for (const [k, v] of [['price', String(price)], ['whatsapp', wa]])
    await db.query('insert into settings(key,value) values($1,$2) on conflict (key) do update set value=excluded.value', [k, v]);
  res.json(await getSettings());
}));
app.get('/api/admin/overview', A, wrap(async (req, res) => {
  const c = (await db.query(`select count(*)::int as total,
    count(*) filter (where paid_until > now())::int as paying,
    count(*) filter (where (paid_until is null or paid_until <= now()) and trial_ends_at > now())::int as trial,
    count(*) filter (where paid_until > now() and paid_until < now() + interval '3 days')::int as expiring
    from users where role='student'`)).rows[0];
  const r = (await db.query(`select coalesce(sum(amount),0)::int as total,
    coalesce(sum(amount) filter (where created_at >= date_trunc('month', now())),0)::int as month from payments`)).rows[0];
  const pays = (await db.query(`select p.id,p.amount,p.days,p.created_at,u.name from payments p join users u on u.id=p.user_id order by p.id desc limit 50`)).rows;
  res.json({ students: c, revenue: r, payments: pays, settings: await getSettings() });
}));
app.post('/api/teacher/students/:id/level', TA, wrap(async (req, res) => {
  if (!LV.includes(req.body.level)) return fail(res, 400, 'Invalid level.');
  await db.query(`update users set level=$1 where id=$2 and role='student'`, [req.body.level, req.params.id]);
  res.json({ ok: true });
}));
const audioOf = a => typeof a === 'string' && a.startsWith('data:audio/') ? a : null;

app.get('/api/teacher/submissions', T, wrap(async (req, res) => res.json((await db.query(`select s.id,s.text,s.audio,s.feedback,s.feedback_audio,s.created_at,u.name,l.title
  from submissions s join users u on u.id=s.user_id join lessons l on l.id=s.lesson_id
  order by (s.feedback is null and s.feedback_audio is null) desc, s.id desc limit 100`)).rows)));
app.post('/api/teacher/submissions/:id/feedback', T, wrap(async (req, res) => {
  const fb = String(req.body.feedback || '').trim(), au = audioOf(req.body.audio);
  if (!fb && !au) return fail(res, 400, 'Write or record your feedback.');
  await db.query('update submissions set feedback=$1, feedback_audio=$2 where id=$3', [fb || null, au, req.params.id]);
  res.json({ ok: true });
}));
app.get('/api/teacher/doubts', T, wrap(async (req, res) => res.json((await db.query(`select d.id,d.question,d.answer,d.answer_audio,d.faq,d.created_at,u.name,l.title
  from doubts d join users u on u.id=d.user_id left join lessons l on l.id=d.lesson_id
  order by (d.answer is null and d.answer_audio is null) desc, d.id desc limit 100`)).rows)));
app.post('/api/teacher/doubts/:id/answer', T, wrap(async (req, res) => {
  const an = String(req.body.answer || '').trim(), au = audioOf(req.body.audio);
  if (!an && !au) return fail(res, 400, 'Write or record your answer.');
  await db.query('update doubts set answer=$1, answer_audio=$2, faq=$3, answered_at=now() where id=$4', [an || null, au, !!req.body.faq && !!an, req.params.id]);
  res.json({ ok: true });
}));
/* FAQ of a lesson: answered doubts the teacher published */
app.get('/api/lessons/:id/faq', auth, wrap(async (req, res) => {
  const L = await openLesson(req, res); if (!L) return;
  res.json((await db.query('select question,answer from doubts where lesson_id=$1 and faq order by answered_at desc limit 20', [L.id])).rows);
}));
/* ---------- levels finished by the teacher + certificates ---------- */
const closedLevels = async () => (await db.query(`select key from settings where key like 'closed:%'`)).rows.map(r => r.key.slice(7));
app.get('/api/levels', auth, wrap(async (req, res) => res.json({ closed: await closedLevels() })));
app.post('/api/teacher/levels/:level/close', T, wrap(async (req, res) => { // body { closed: true|false }
  if (!LV.includes(req.params.level)) return fail(res, 400, 'Invalid level.');
  const key = 'closed:' + req.params.level;
  if (req.body.closed) await db.query(`insert into settings(key,value) values($1,'1') on conflict (key) do update set value='1'`, [key]);
  else await db.query('delete from settings where key=$1', [key]);
  res.json({ closed: await closedLevels() });
}));

/* The certificate of a level is issued when the teacher finished the level AND the student completed every lesson it has.
   Once issued it is kept, even if the teacher adds lessons later. */
const serial = c => `OCC-${c.level}-${String(c.id).padStart(4, '0')}`;
app.get('/api/certificates', auth, wrap(async (req, res) => {
  const level = req.user.level;
  let current = null;
  if (level) {
    const st = (await db.query(`select count(l.id)::int as total, count(p.lesson_id)::int as done, coalesce(round(avg(p.score)),0)::int as avg
      from lessons l left join progress p on p.lesson_id=l.id and p.user_id=$2 where l.level=$1`, [level, req.user.id])).rows[0];
    const closed = (await closedLevels()).includes(level);
    current = { level, closed, total: st.total, done: st.done, eligible: closed && st.total > 0 && st.done === st.total };
    if (current.eligible) await db.query('insert into certificates(user_id,level,lessons,avg_score) values($1,$2,$3,$4) on conflict (user_id,level) do nothing',
      [req.user.id, level, st.total, st.avg]);
  }
  const certs = (await db.query('select id,level,lessons,avg_score,issued_at from certificates where user_id=$1 order by issued_at', [req.user.id])).rows
    .map(c => ({ ...c, serial: serial(c) }));
  res.json({ current, certs });
}));
app.post('/api/level/advance', auth, wrap(async (req, res) => { // only with the certificate of the current level
  const lv = req.user.level, next = LV[LV.indexOf(lv) + 1];
  if (!lv) return fail(res, 400, 'Take the level test first.');
  if (!next) return fail(res, 400, 'You are already at the final level.');
  const c = await db.query('select 1 from certificates where user_id=$1 and level=$2', [req.user.id, lv]);
  if (!c.rowCount) return fail(res, 403, 'Earn the certificate of your level first.');
  const { rows } = await db.query('update users set level=$1 where id=$2 returning *', [next, req.user.id]);
  res.json(pub(rows[0]));
}));

/* ---------- practice topics (vocabulary): free practice for students with access ---------- */
const clean = s => String(s == null ? '' : s).trim();
const cleanWords = a => (Array.isArray(a) ? a : []).slice(0, 80)
  .map(x => ({ w: clean(x && x.w).slice(0, 60), pt: clean(x && x.pt).slice(0, 60), e: clean(x && x.e).slice(0, 8) })).filter(x => x.w && x.pt);
const needAccess = (req, res, next) => access(req.user) ? next() : fail(res, 402, 'Your free trial has ended. Activate a plan to keep practising.');
const topicId = (req, res) => Number.isInteger(+req.params.id) ? +req.params.id : (fail(res, 404, 'Topic not found.'), null);

app.get('/api/topics', auth, wrap(async (req, res) => res.json((await db.query(
  'select id,title,emoji,level,jsonb_array_length(words)::int as total from topics order by position, id')).rows)));
app.get('/api/topics/:id', auth, needAccess, wrap(async (req, res) => {
  const id = topicId(req, res); if (id === null) return;
  const { rows } = await db.query('select id,title,emoji,level,words from topics where id=$1', [id]);
  rows[0] ? res.json(rows[0]) : fail(res, 404, 'Topic not found.');
}));
app.post('/api/topics/:id/practice', auth, needAccess, wrap(async (req, res) => { // +5 points with 60%+, once per topic per day
  const id = topicId(req, res); if (id === null) return;
  if (!(+req.body.score >= 60)) return res.json({ awarded: 0, user: pub(req.user) });
  if (!(await db.query('select 1 from topics where id=$1', [id])).rowCount) return fail(res, 404, 'Topic not found.');
  const ins = await db.query(`insert into practice_log(user_id,topic_id,day) values($1,$2,${TODAY}) on conflict do nothing`, [req.user.id, id]);
  if (!ins.rowCount) return res.json({ awarded: 0, user: pub(req.user) });
  const { rows } = await db.query('update users set points=points+5 where id=$1 returning *', [req.user.id]);
  res.json({ awarded: 5, user: pub(rows[0]) });
}));

const topicFields = b => [clean(b.title).slice(0, 60), clean(b.emoji).slice(0, 8) || '📚', LV.includes(b.level) ? b.level : null, JSON.stringify(cleanWords(b.words))];
const topicCheck = (f, res) => !f[0] ? fail(res, 400, 'Give the topic a title.') : JSON.parse(f[3]).length < 4 ? fail(res, 400, 'Add at least 4 words.') : null;
app.get('/api/teacher/topics', T, wrap(async (req, res) => res.json((await db.query('select id,title,emoji,level,words from topics order by position, id')).rows)));
app.post('/api/teacher/topics', T, wrap(async (req, res) => {
  const f = topicFields(req.body); if (topicCheck(f, res)) return;
  const { rows } = await db.query(`insert into topics(title,emoji,level,words,position) values($1,$2,$3,$4,(select coalesce(max(position),0)+1 from topics)) returning *`, f);
  res.json(rows[0]);
}));
app.put('/api/teacher/topics/:id', T, wrap(async (req, res) => {
  const f = topicFields(req.body); if (topicCheck(f, res)) return;
  const { rows } = await db.query('update topics set title=$1,emoji=$2,level=$3,words=$4 where id=$5 returning *', [...f, req.params.id]);
  rows[0] ? res.json(rows[0]) : fail(res, 404, 'Topic not found.');
}));
app.delete('/api/teacher/topics/:id', T, wrap(async (req, res) => { await db.query('delete from topics where id=$1', [req.params.id]); res.json({ ok: true }); }));

/* starter pack, added once on the first start: title | emoji | level | word=translation=emoji; ... */
const TOPIC_SEED = [
['Food', '🍽', 'A1', 'apple=maçã=🍎;bread=pão=🍞;rice=arroz=🍚;chicken=frango=🍗;fish=peixe=🐟;egg=ovo=🥚;milk=leite=🥛;water=água=💧;cheese=queijo=🧀;banana=banana=🍌;tomato=tomate=🍅;potato=batata=🥔;juice=sumo=🧃;coffee=café=☕;meat=carne=🥩;salad=salada=🥗'],
['Family', '👨‍👩‍👧', 'A1', 'mother=mãe=👩;father=pai=👨;sister=irmã=👧;brother=irmão=👦;grandmother=avó=👵;grandfather=avô=👴;baby=bebé=👶;daughter=filha=👧;son=filho=👦;uncle=tio=🧔;aunt=tia=👩‍🦰;cousin=primo=🧑;husband=marido=🤵;wife=esposa=👰;friend=amigo=🤝;family=família=👪'],
['Clothes', '👕', 'A1', 'shirt=camisa=👔;trousers=calças=👖;dress=vestido=👗;shoes=sapatos=👟;hat=chapéu=🎩;jacket=casaco=🧥;socks=meias=🧦;shorts=calções=🩳;scarf=cachecol=🧣;gloves=luvas=🧤;glasses=óculos=👓;bag=bolsa=👜;ring=anel=💍;watch=relógio=⌚;boots=botas=🥾;cap=boné=🧢'],
['Home', '🏠', 'A1', 'house=casa=🏠;door=porta=🚪;window=janela=🪟;bed=cama=🛏️;chair=cadeira=🪑;kitchen=cozinha=🍳;bathroom=casa de banho=🚿;key=chave=🔑;lamp=candeeiro=💡;sofa=sofá=🛋️;fridge=frigorífico=🧊;garden=jardim=🌳;telephone=telefone=📞;television=televisão=📺;mirror=espelho=🪞;table=mesa=🍽️'],
['Travel', '✈️', 'A2', 'airport=aeroporto=✈️;ticket=bilhete=🎫;passport=passaporte=🛂;suitcase=mala=🧳;hotel=hotel=🏨;map=mapa=🗺️;train=comboio=🚆;bus=autocarro=🚌;taxi=táxi=🚕;beach=praia=🏖️;flight=voo=🛫;car=carro=🚗;road=estrada=🛣️;ship=navio=🚢;city=cidade=🏙️;tourist=turista=📸'],
['Shopping', '🛒', 'A2', 'shop=loja=🏪;price=preço=🏷️;money=dinheiro=💵;cheap=barato=🪙;expensive=caro=💎;discount=desconto=🔖;receipt=recibo=🧾;market=mercado=🧺;customer=cliente=🧑‍💼;to buy=comprar=🛍️;to sell=vender=💰;size=tamanho=📏;change=troco=🪙;card=cartão=💳;bag=saco=👜;sale=promoção=📢'],
['Health', '🩺', 'A2', 'doctor=médico=🩺;hospital=hospital=🏥;medicine=remédio=💊;headache=dor de cabeça=🤕;fever=febre=🤒;cough=tosse=😷;nurse=enfermeira=👩‍⚕️;pain=dor=😣;healthy=saudável=🥦;sick=doente=🤢;blood=sangue=🩸;tooth=dente=🦷;eye=olho=👁️;hand=mão=✋;heart=coração=❤️;sleep=dormir=😴'],
['Work', '💼', 'B1', 'job=emprego=💼;office=escritório=🏢;boss=chefe=🧑‍💼;colleague=colega=🤝;meeting=reunião=🗓️;salary=salário=💵;computer=computador=💻;email=email=📧;interview=entrevista=🎤;company=empresa=🏭;team=equipa=👥;project=projecto=📊;deadline=prazo=⏰;engineer=engenheiro=👷;teacher=professor=🧑‍🏫;manager=gestor=📋']];
async function seedTopics() {
  try {
    if ((await db.query(`select 1 from settings where key='topics_seeded'`)).rowCount) return;
    for (const [i, t] of TOPIC_SEED.entries())
      await db.query('insert into topics(title,emoji,level,words,position) values($1,$2,$3,$4,$5)',
        [t[0], t[1], t[2], JSON.stringify(t[3].split(';').map(x => { const [w, pt, e] = x.split('='); return { w, pt, e }; })), i + 1]);
    await db.query(`insert into settings(key,value) values('topics_seeded','1') on conflict (key) do nothing`);
    console.log('Starter practice topics added.');
  } catch (e) { console.error('Practice topics are not ready yet (run the topics SQL in Neon):', e.message); }
}

/* ---------- errors ---------- */
app.use('/api', (req, res) => fail(res, 404, 'Not found.'));
app.use((err, req, res, next) => { console.error(err); fail(res, 500, 'Something went wrong. Try again.'); });

seedTopics();
app.listen(PORT, () => console.log(`One Class Center running on http://localhost:${PORT}`));