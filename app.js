'use strict';
/* =========================================================
   منصة شعلة القيادة — منطق التطبيق
   ========================================================= */
const C = window.APP_CONFIG;
const KINDS = [
  { id: 'knowledge', name: 'نقل المعرفة', day: 'الثلاثاء', mins: 15,
    hint: 'انقل ما تعلّمته في لقاء الاثنين إلى شخص من أسرتك أو زملائك. اكتب ماذا نقلت، ولمن، وكيف كانت استجابته.' },
  { id: 'task', name: 'مشروع الجدارة', day: 'الأربعاء', mins: 30,
    hint: 'خطط لمشروع قيادي في بيئتك: نوعه وفكرته واحتياجاته وإجراءاته.' },
  { id: 'shadow', name: 'معايشة قائد', day: 'الخميس', mins: 15,
    hint: 'لاحظ قائدًا في أسرتك أو مدرستك أو مجتمعك. اكتب موقفًا قياديًا رأيته وماذا استفدت منه.' }
];
const ROLE = { student: 'مستفيد', specialist: 'أخصائي', admin: 'مدير النظام', observer: 'الشريك الاستشاري' };
const SUB = { draft: 'مسودة', pending: 'بانتظار المراجعة', approved: 'مقبولة', rejected: 'مطلوب إعادتها' };
const ATT = { present: 'حاضر', absent: 'غائب', excused: 'مستأذن' };
const FLAG = { ok: 'منتظم', warn: 'إنذار', exclude: 'مستحق للاستبعاد' };
const P = C.POINTS, R = C.RULES;
const WEEK_MAX = P.attendance + KINDS.reduce((a, k) => a + P[k.id], 0);
const NAV = {
  observer: [['home', 'لوحة المتابعة'], ['students', 'الطلاب'], ['specialists', 'متابعة الأخصائيين'], ['leaders', 'الأوائل'], ['media', '📷 الوسائط'], ['posts', '📣 النشر الإعلامي'], ['impact', '📊 قياس الأثر'], ['reports', 'التقارير'], ['system', '📘 نظام البرنامج'], ['profile', 'حسابي']],
  student: [['home', 'إنجازي'], ['leaders', 'الأوائل'], ['media', '📷 الوسائط'], ['system', '📘 نظام البرنامج'], ['profile', 'حسابي']],
  specialist: [['home', 'لوحة المتابعة'], ['attendance', 'التحضير'], ['review', 'مراجعة الممارسات'], ['students', 'الطلاب'], ['leaders', 'الأوائل'], ['media', '📷 الوسائط'], ['posts', '📣 النشر الإعلامي'], ['impact', '📊 قياس الأثر'], ['reports', 'التقارير'], ['system', '📘 نظام البرنامج'], ['profile', 'حسابي']],
  admin: [['home', 'لوحة المتابعة'], ['attendance', 'التحضير'], ['review', 'مراجعة الممارسات'], ['students', 'الطلاب'], ['specialists', 'الأخصائيون'], ['leaders', 'الأوائل'], ['media', '📷 الوسائط'], ['posts', '📣 النشر الإعلامي'], ['impact', '📊 قياس الأثر'], ['reports', 'التقارير'], ['users', 'المستخدمون'], ['weeks', 'الأسابيع'], ['system', '📘 نظام البرنامج'], ['profile', 'حسابي']]
};

const app = document.getElementById('app');
const S = { session: null, me: null, weeks: [], staff: [], onlyMine: true };
let PG = {}; // حالة الصفحة الحالية

/* ---------- أدوات ---------- */
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = x => (Math.round((+x || 0) * 10) / 10).toLocaleString('ar-SA-u-nu-latn');
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const toLatin = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const digits = s => toLatin(s).replace(/\D/g, '');
const loginEmail = v => { v = toLatin(String(v).trim().toLowerCase()); return v.includes('@') ? v : (digits(v) ? digits(v) + '@' + C.USERNAME_DOMAIN : ''); };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const wDate = w => new Date(w.meeting_date + 'T00:00:00');
const addDays = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return x; };
const started = w => wDate(w) <= today();
const practicesDue = w => addDays(wDate(w), 7) <= today(); // بعد انتهاء مدة الرفع (الأحد)
const weekState = w => { const d = wDate(w), t = today(); return d > t ? 'upcoming' : addDays(d, 6) >= t ? 'current' : 'done'; };
const fmtDate = s => { try { return new Date(s + (s.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return s; } };
const $ = id => document.getElementById(id);
const fmtTime = ts => { try { return new Date(ts).toLocaleTimeString('ar-SA-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' }); } catch { return ''; } };
const EARLY = '<span class="chip early" title="حضور مبكر">⭐ مبكر</span>';
const val = id => { const el = $(id); return el ? el.value.trim() : ''; };

let tt;
function toast(msg, bad) {
  const t = $('toast'); t.innerHTML = `<div class="${bad ? 'bad' : ''}">${h(msg)}</div>`;
  clearTimeout(tt); tt = setTimeout(() => t.innerHTML = '', 3600);
}
function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || '';
  if (/Invalid login credentials/i.test(m)) return 'رقم الهوية أو كلمة المرور غير صحيحة.';
  if (/submission window closed/i.test(m)) return 'انتهت مدة رفع ممارسات هذا الأسبوع (حتى يوم الأحد).';
  if (/national id exists/i.test(m)) return 'رقم الهوية مسجّل مسبقًا في المنصة.';
  if (/invalid national id/i.test(m)) return 'رقم الهوية يجب أن يكون 10 أرقام.';
  if (/name required/i.test(m)) return 'اكتب الاسم.';
  if (/cannot delete self/i.test(m)) return 'لا يمكنك حذف حسابك.';
  if (/not authorized/i.test(m)) return 'لا تملك صلاحية تنفيذ هذا الإجراء.';
  if (/Password should be at least|weak password/i.test(m)) return 'كلمة المرور قصيرة. استخدم 6 خانات على الأقل.';
  if (/same_password|should be different/i.test(m)) return 'اختر كلمة مرور مختلفة عن الحالية.';
  if (/row-level security|permission|not authorized/i.test(m)) return 'لا تملك صلاحية تنفيذ هذا الإجراء.';
  if (/exceeded the maximum allowed size|Payload too large/i.test(m)) return 'الملف أكبر من 10 ميجابايت.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'تعذّر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.';
  if (/[\u0600-\u06FF]/.test(m)) return m;
  return 'حدث خطأ: ' + (m || 'غير معروف');
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
async function busy(btn, fn, ok) {
  if (btn) { if (btn.disabled) return; btn.disabled = true; }
  try { await fn(); if (ok) toast(ok); }
  catch (e) { console.error(e); toast(errMsg(e), true); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
}
async function openFile(bucket, path) {
  const w = window.open('', '_blank');
  try {
    const d = await q(sb.storage.from(bucket).createSignedUrl(path, 3600));
    if (w) w.location = d.signedUrl; else location.href = d.signedUrl;
  } catch (e) { if (w) w.close(); toast(errMsg(e), true); }
}
function safeExt(name) { const e = (String(name).split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6); return e || 'bin'; }
function downloadCSV(name, rows) {
  const csv = '\ufeff' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- الاتصال بقاعدة البيانات ---------- */
let sb = null;
if (C && /^https:\/\//.test(C.SUPABASE_URL) && window.supabase) {
  sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY);
}

/* ---------- البيانات ---------- */
const loadWeeks = async (force) => { if (force || !S.weeks.length) S.weeks = await q(sb.from('weeks').select('*').order('id')); return S.weeks; };
const loadStaff = async () => { S.staff = await q(sb.from('profiles').select('id,full_name,role').in('role', ['specialist', 'admin']).eq('status', 'active').order('full_name')); return S.staff; };
/* تاريخ الانضمام: لا يُحتسب على الطالب أسبوع لقاؤه قبل انضمامه (إلا إن كان له فيه حضور أو ممارسة) */
const JOIN = {};
const regJoin = l => { (l || []).forEach(x => { if (x && x.id) JOIN[x.id] = x.joined_on || null; }); return l; };
const inWeek = (sid, w, rec) => { const j = JOIN[sid]; return !j || !w || !w.meeting_date || w.meeting_date >= j || !!rec; };
const loadStudents = () => q(sb.from('profiles').select('id,full_name,username,phone,school,grade,status,specialist_id,joined_on').eq('role', 'student').neq('status', 'pending').order('full_name')).then(regJoin);
const loadSubsMeta = (sid) => { let x = sb.from('submissions').select('id,student_id,week_id,kind,status,score,created_at,reviewed_by,reviewed_at,self_rating').neq('status', 'draft'); if (sid) x = x.eq('student_id', sid); return q(x.range(0, 9999)); };
const loadAtt = (sid) => { let x = sb.from('attendance').select('week_id,student_id,status,marked_at,early,points,checkout_at,leave_penalty'); if (sid) x = x.eq('student_id', sid); return q(x.range(0, 9999)); };
const OTHER = 'أخرى';
const schoolList = (extra = []) => { const set = new Set(); [...C.SCHOOLS, ...extra].forEach(x => { x = String(x || '').trim(); if (x && x !== OTHER) set.add(x); }); return [...set].sort((a, b) => a.localeCompare(b, 'ar')); };
const schoolOpts = (cur, extra = []) => { const l = schoolList(extra.concat(cur ? [cur] : [])); return `<option value="">— اختر المدرسة —</option>` + l.map(x => `<option ${x === cur ? 'selected' : ''}>${h(x)}</option>`).join('') + `<option value="${OTHER}">${OTHER} (اكتب اسم المدرسة)…</option>`; };
const isStaff = () => S.me && (S.me.role === 'specialist' || S.me.role === 'admin');
const staffName = id => (S.staff.find(s => s.id === id) || {}).full_name || '';
const normAr = t => String(t || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
const matchName = (s, term) => { const t = normAr(term); if (!t) return true; const d = digits(term); return normAr(s.full_name).includes(t) || (d && d.length >= 3 && ((s.phone || '').includes(d) || (s.username || '').includes(d))); };
function scoped(students) {
  if (S.me.role === 'specialist' && S.onlyMine && students.some(s => s.specialist_id === S.me.id)) return students.filter(s => s.specialist_id === S.me.id);
  return students;
}
function indexData(subs, att) {
  const sub = new Map(), at = new Map(), atp = new Map();
  subs.forEach(s => sub.set(s.student_id + '|' + s.week_id + '|' + s.kind, s));
  att.forEach(a => { at.set(a.student_id + '|' + a.week_id, a.status); if (a.status === 'present') atp.set(a.student_id + '|' + a.week_id, Math.max((a.points || P.attendance) - (a.leave_penalty || 0), 0)); });
  return { sub, at, atp };
}
function progress(sid, weeks, ix) {
  let total = 0, absences = 0, presents = 0, missing = 0, approved = 0, submitted = 0, startedWeeks = 0, due = 0;
  const perWeek = weeks.map(w => {
    const a = ix.at.get(sid + '|' + w.id) || null;
    const ws = {}; let score = 0;
    KINDS.forEach(k => { ws[k.id] = ix.sub.get(sid + '|' + w.id + '|' + k.id) || null; });
    if (!inWeek(sid, w, a || KINDS.some(k => ws[k.id]))) return { w, a, ws, score: 0, pre: true };
    if (started(w)) startedWeeks++;
    if (practicesDue(w)) due++;
    if (a === 'present') { score += ix.atp && ix.atp.has(sid + '|' + w.id) ? ix.atp.get(sid + '|' + w.id) : P.attendance; presents++; }
    if (a === 'absent') absences++;
    KINDS.forEach(k => {
      const s = ws[k.id];
      if (s && s.status !== 'rejected') submitted++;
      if (s && s.status === 'approved') { approved++; score += s.score != null ? +s.score : P[k.id]; }
    });
    if (practicesDue(w)) missing += KINDS.filter(k => !ws[k.id] || ws[k.id].status === 'rejected').length;
    total += score;
    return { w, a, ws, score };
  });
  const flag = (absences >= R.absenceExclusion || missing >= R.practiceExclusion) ? 'exclude'
    : (absences >= R.absenceWarning || missing >= R.practiceWarning) ? 'warn' : 'ok';
  return { perWeek, total, absences, presents, missing, approved, submitted, flag, maxSoFar: startedWeeks * WEEK_MAX, startedWeeks, due };
}
function currentWeek(weeks) {
  return weeks.find(w => weekState(w) === 'current') || [...weeks].reverse().find(started) || weeks[0];
}

/* ---------- الهيكل العام ---------- */
function shell(active) {
  const MORE = ['specialists', 'media', 'posts', 'users', 'weeks', 'system', 'profile'];
  const all = NAV[S.me.role], useMore = all.length > 7;
  const main = useMore ? all.filter(([id]) => !MORE.includes(id)) : all, more = useMore ? all.filter(([id]) => MORE.includes(id)) : [];
  const a = ([id, name]) => `<a href="#/${id}" ${id === active ? 'aria-current="page"' : ''}>${name}</a>`;
  const activeMore = more.find(([id]) => id === active);
  const links = `<div class="nav-main">${main.map(a).join('')}</div>${more.length ? `<details class="nav-more"><summary ${activeMore ? 'aria-current="page"' : ''}>${activeMore ? activeMore[1] : 'المزيد'} ▾</summary><div class="nav-menu">${more.map(a).join('')}</div></details>` : ''}`;
  app.innerHTML = `
  <header class="top"><div class="top-in">
    <a href="#/home" aria-label="الرئيسية"><img class="brand" src="assets/program-logo.png" alt="${h(C.PROGRAM_NAME)}"></a>
    <img class="assoc" src="assets/association-logo-light.png" alt="${h(C.ORG_NAME)}">
    <div class="who"><button class="bell" data-act="notif" aria-label="الإشعارات" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><span class="bell-n" id="bell-n" hidden></span></button><div class="who-name"><b>${h(S.me.full_name)}</b><small>${ROLE[S.me.role]}</small></div>
      <button class="btn-out" data-act="logout">خروج</button></div>
  </div></header>
  ${NAV[S.me.role].length > 1 ? `<nav class="nav"><div class="nav-in">${links}</div></nav>` : ''}
  <main class="wrap" id="main"><p class="loading">جارٍ التحميل…</p></main>
  <footer class="foot"><img src="assets/association-logo.png" alt="${h(C.ORG_NAME)}"><img src="assets/supporter-logo.png" alt="مؤسسة العوهلي" class="sup"><img src="assets/center-logo.png" alt="مركز دراسات القيادة" class="sup" onerror="this.remove()"><span>${h(C.ORG_NAME)}<br>${h(C.SUPPORTER)}</span></footer>`;
  closeNotif(); paintBell(); refreshBell();
  if (!NOTIF.timer) { NOTIF.timer = setInterval(refreshBell, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); }); }
  return $('main');
}

/* ---------- الإشعارات ---------- */
const NOTIF = { unread: 0, timer: null, list: [], compose: false };
async function refreshBell() {
  if (!sb || !S.me) return;
  const { count, error } = await sb.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  if (error) return;
  NOTIF.unread = count || 0; paintBell();
}
function paintBell() {
  const b = $('bell-n'); if (!b) return;
  b.hidden = !NOTIF.unread; b.textContent = NOTIF.unread > 99 ? '99+' : n(NOTIF.unread);
  const btn = b.closest('.bell'); btn.classList.toggle('has', !!NOTIF.unread);
  btn.setAttribute('aria-label', NOTIF.unread ? `الإشعارات: ${NOTIF.unread} غير مقروء` : 'الإشعارات');
}
function timeAgo(ts) {
  const m = Math.round((Date.now() - Date.parse(ts)) / 6e4);
  if (m < 1) return 'الآن';
  if (m < 60) return m === 1 ? 'قبل دقيقة' : m === 2 ? 'قبل دقيقتين' : `قبل ${n(m)} ${m <= 10 ? 'دقائق' : 'دقيقة'}`;
  const hh = Math.round(m / 60);
  if (hh < 24) return hh === 1 ? 'قبل ساعة' : hh === 2 ? 'قبل ساعتين' : `قبل ${n(hh)} ${hh <= 10 ? 'ساعات' : 'ساعة'}`;
  const d = Math.round(hh / 24);
  if (d === 1) return 'أمس'; if (d === 2) return 'قبل يومين'; if (d <= 10) return `قبل ${n(d)} أيام`;
  return fmtDate(new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }));
}
function closeNotif() { const p = $('notif-panel'); if (p) p.remove(); const b = document.querySelector('.bell'); if (b) b.setAttribute('aria-expanded', 'false'); }
function placeNotif() {
  const p = $('notif-panel'), b = document.querySelector('.bell'); if (!p || !b) return;
  const r = b.getBoundingClientRect();
  p.style.top = Math.round(r.bottom + 10) + 'px';
  p.style.left = Math.max(12, Math.round(Math.min(r.left, innerWidth - p.offsetWidth - 12))) + 'px';
}
async function openNotif(btn) {
  if ($('notif-panel')) return closeNotif();
  const p = document.createElement('div'); p.id = 'notif-panel'; p.className = 'notif-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'الإشعارات');
  p.innerHTML = '<div class="np-h"><b>الإشعارات</b></div><p class="np-empty">جارٍ التحميل…</p>';
  document.body.appendChild(p); placeNotif(); btn.setAttribute('aria-expanded', 'true');
  try {
    NOTIF.list = await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50));
    drawNotif();
    if (NOTIF.list.some(x => !x.read_at) || NOTIF.unread) {
      await q(sb.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null));
      NOTIF.unread = 0; paintBell();
    }
  } catch (e) { console.error(e); const pp = $('notif-panel'); if (pp) pp.innerHTML = `<p class="np-empty">${h(errMsg(e))}</p>`; }
}
function drawNotif() {
  const p = $('notif-panel'); if (!p) return;
  const role = S.me.role, canSend = role === 'admin' || role === 'specialist';
  const aud = role === 'admin' ? `<option value="all">الجميع (الطلاب والأخصائيون)</option><option value="students">الطلاب فقط</option><option value="staff">الأخصائيون والمديرون فقط</option>` : `<option value="students">الطلاب</option>`;
  p.innerHTML = `<div class="np-h"><b>الإشعارات</b><span class="grow"></span>
      ${canSend ? `<button class="btn sm ${NOTIF.compose ? 'ghost' : 'gold'}" data-act="notif-compose">${NOTIF.compose ? 'إلغاء' : '✉️ إرسال إشعار'}</button>` : ''}
      ${NOTIF.list.length ? '<button class="np-clear" data-act="notif-clear">مسح الكل</button>' : ''}</div>
    ${NOTIF.compose ? `<div class="np-form">
      <label class="field"><span>إلى</span><select id="np-aud">${aud}</select></label>
      <label class="field"><span>العنوان*</span><input type="text" id="np-title" maxlength="90" placeholder="مثال: تذكير بلقاء الأحد"></label>
      <label class="field"><span>النص</span><textarea id="np-body" rows="3" maxlength="600" placeholder="اكتب تفاصيل الإشعار (اختياري)"></textarea></label>
      <button class="btn" data-act="notif-send">إرسال</button></div>` : ''}
    ${NOTIF.list.length ? `<ul class="np-list">${NOTIF.list.map(x => `<li><button class="ni ${x.read_at ? '' : 'new'} ${x.link ? '' : 'nolink'}" data-act="notif-go" data-id="${x.id}">
        <b>${h(x.title)}</b>${x.body ? `<span class="ni-b">${h(x.body)}</span>` : ''}<small>${h(timeAgo(x.created_at))}</small></button></li>`).join('')}</ul>`
      : '<p class="np-empty">🔔 لا توجد إشعارات بعد.<br><small>ستصلك هنا تحديثات الحضور والممارسات والأسابيع الجديدة.</small></p>'}`;
  placeNotif();
}
function fail(main, e) { console.error(e); main.innerHTML = `<div class="card empty">${h(errMsg(e))}<div class="actions" style="justify-content:center"><button class="btn ghost sm" data-act="reload">إعادة المحاولة</button></div></div>`; }

/* ---------- الدخول والتسجيل ---------- */
function authLayout(inner) {
  app.innerHTML = `<div class="auth">
    <section class="auth-brand">
      ${(C.LOGIN_PHOTOS || []).length ? `<div class="slides" aria-hidden="true">${C.LOGIN_PHOTOS.map((src, i) => `<img src="${h(src)}" alt="" class="${i ? '' : 'on'}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>` : ''}
      <img class="brand" src="assets/program-logo.png" alt="${h(C.PROGRAM_NAME)}">
      <div><h2>صناعة قادة المستقبل.. تبدأ من هنا</h2><p>منصة متابعة التحضير الأسبوعي والممارسات القيادية</p></div>
    </section>
    <section class="auth-form"><div class="auth-box">${inner}
      <div class="partners">
        <figure><img src="assets/association-logo.png" alt="${h(C.ORG_NAME)}"><figcaption>الجهة المنفذة</figcaption></figure>
        <figure><img src="assets/supporter-logo.png" alt="مؤسسة عبدالعزيز بن محمد العوهلي الأهلية"><figcaption>الشريك الداعم</figcaption></figure>
        <figure><img src="assets/center-logo.png" alt="مركز دراسات القيادة" onerror="this.parentNode.remove()"><figcaption>الشريك الاستشاري</figcaption></figure>
      </div></div></section>
  </div>`;
  startSlides();
}
let slideTimer;
function startSlides() {
  clearInterval(slideTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  slideTimer = setInterval(() => {
    const imgs = document.querySelectorAll('.slides img');
    if (!imgs.length) return clearInterval(slideTimer);
    const i = [...imgs].findIndex(x => x.classList.contains('on'));
    imgs[i].classList.remove('on'); imgs[(i + 1) % imgs.length].classList.add('on');
  }, 6000);
}

/* ---------- بانر الصفحات بالصور ---------- */
const dayIdx = () => Math.floor(Date.now() / 864e5);
function heroAttr(i) {
  const g = C.GALLERY || [];
  if (!g.length) return 'class="head"';
  return `class="head hero" style="--ph:url('${h(g[((i % g.length) + g.length) % g.length])}')"`;
}

/* ---------- معرض الصور ---------- */
function galleryCard() {
  const g = C.GALLERY || [];
  if (!g.length) return '';
  return `<div class="card"><h2>من لقاءات البرنامج</h2><p class="sub">اضغط على أي صورة لعرضها بالحجم الكامل.</p>
    <div class="gallery">${g.map((src, i) => `<button class="g-item" data-act="photo" data-i="${i}" aria-label="عرض الصورة ${i + 1}"><img src="${h(src)}" alt="" loading="lazy"></button>`).join('')}</div></div>`;
}
let lbIndex = 0;
let LB = null;
function openPhoto(i, list) {
  if (list) LB = list;
  const g = LB || C.GALLERY || []; if (!g.length) return;
  lbIndex = (i + g.length) % g.length;
  let lb = $('lightbox');
  if (!lb) {
    lb = document.createElement('div'); lb.id = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
    lb.innerHTML = `<button class="lb-x" data-act="lb-close" aria-label="إغلاق">✕</button><button class="lb-nav lb-prev" data-act="lb-prev" aria-label="السابقة">›</button><img alt=""><button class="lb-nav lb-next" data-act="lb-next" aria-label="التالية">‹</button><div class="lb-count"></div>`;
    lb.addEventListener('click', e => { if (e.target === lb) closePhoto(); });
    document.body.appendChild(lb);
    document.addEventListener('keydown', e => { if (!$('lightbox')) return; if (e.key === 'Escape') closePhoto(); if (e.key === 'ArrowLeft') openPhoto(lbIndex + 1); if (e.key === 'ArrowRight') openPhoto(lbIndex - 1); });
  }
  lb.querySelector('img').src = g[lbIndex];
  lb.querySelector('.lb-count').textContent = `${n(lbIndex + 1)} / ${n(g.length)}`;
}
function closePhoto() { const lb = $('lightbox'); if (lb) lb.remove(); LB = null; }
function renderSetup() {
  authLayout(`<h1>المنصة غير مربوطة بعد</h1><p>افتح ملف <b dir="ltr">config.js</b> وضع فيه رابط مشروع Supabase ومفتاحه، ثم أعد رفع الموقع.</p>`);
}
function renderLogin() {
  authLayout(`<h1>تسجيل الدخول</h1><p>أدخل رقم هويتك وكلمة المرور للوصول إلى لوحتك.</p>
  <form class="grid" id="f-login" novalidate>
    <label class="field"><span>رقم الهوية*</span><input type="text" id="l-user" inputmode="numeric" autocomplete="username" dir="ltr" maxlength="10" placeholder="1xxxxxxxxx" required></label>
    <label class="field"><span>كلمة المرور*</span><input type="password" id="l-pass" autocomplete="current-password" required></label>
    <div class="err" id="l-err"></div>
    <button class="btn block" type="submit">تسجيل الدخول</button>
  </form>
  <p class="switch">يُنشئ مدير البرنامج حسابات المستفيدين. إذا نسيت كلمة المرور فتواصل مع الأخصائي.</p>`);
  $('f-login').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.submitter || e.target.querySelector('button'); const id = digits(val('l-user')), password = $('l-pass').value;
    if (!/^\d{10}$/.test(id)) { $('l-err').textContent = 'رقم الهوية يجب أن يكون 10 أرقام.'; return; }
    if (!password) { $('l-err').textContent = 'أدخل كلمة المرور.'; return; }
    btn.disabled = true; $('l-err').textContent = '';
    const { data, error } = await sb.auth.signInWithPassword({ email: loginEmail(id), password });
    btn.disabled = false;
    if (error) { $('l-err').textContent = errMsg(error); return; }
    S.session = data.session; S.me = null; location.hash = '#/home'; route();
  });
}
function renderPending() {
  authLayout(`<h1>حسابك بانتظار التفعيل</h1>
  <p>أهلًا ${h(S.me.full_name)}. وصل طلبك إلى مدير النظام، وستتمكن من الدخول إلى لوحتك فور تفعيل حسابك.</p>
  <div class="actions"><button class="btn" data-act="reload">تحديث</button><button class="btn ghost" data-act="logout">خروج</button></div>`);
}

/* ---------- حسابي ---------- */
function pwBanner() {
  if (!S.me || !S.me.must_change_password) return '';
  return `<div class="banner warn"><b>كلمة مرورك ما زالت الافتراضية</b>غيّرها لحماية حسابك. <a href="#/profile">تغيير كلمة المرور</a></div>`;
}
async function renderProfile() {
  const main = shell('profile');
  if (!S.staff.length) await loadStaff().catch(() => {});
  const m = S.me, st = m.role === 'student';
  const rows = [['الاسم', m.full_name], ['رقم الهوية', m.username], ['الجوال', m.phone], st && ['المدرسة', m.school], st && ['الصف', m.grade], st && ['الأخصائي', staffName(m.specialist_id)], ['نوع الحساب', ROLE[m.role]]].filter(Boolean);
  main.innerHTML = `<div ${heroAttr(1)}><div class="grow"><h1>حسابي</h1><p>بياناتك في المنصة وكلمة المرور</p></div></div>
  ${m.must_change_password ? `<div class="banner warn"><b>كلمة مرورك ما زالت الافتراضية</b>اختر كلمة مرور خاصة بك من النموذج أدناه.</div>` : ''}
  <div class="grid g2">
    <div class="card"><h2>البيانات الشخصية</h2><p class="sub">لتصحيح أي بيان تواصل مع مدير البرنامج.</p>
      ${rows.map(([k, v]) => `<div class="row-line"><div class="grow hint">${k}</div><b>${h(v || '—')}</b></div>`).join('')}</div>
    <div class="card"><h2>تغيير كلمة المرور</h2><p class="sub">6 خانات على الأقل، ولا تشاركها مع أحد.</p>
      <form class="grid" id="f-pw" novalidate>
        <label class="field"><span>كلمة المرور الحالية</span><input type="password" id="pw-old" autocomplete="current-password"></label>
        <label class="field"><span>كلمة المرور الجديدة</span><input type="password" id="pw-new" autocomplete="new-password"></label>
        <label class="field"><span>تأكيد كلمة المرور الجديدة</span><input type="password" id="pw-new2" autocomplete="new-password"></label>
        <div class="err" id="pw-err"></div>
        <button class="btn" type="submit">حفظ كلمة المرور</button>
      </form></div>
  </div>`;
  $('f-pw').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button'), err = $('pw-err'), old = $('pw-old').value, nw = $('pw-new').value;
    if (!old) return err.textContent = 'اكتب كلمة المرور الحالية.';
    if (nw.length < 6) return err.textContent = 'كلمة المرور الجديدة يجب ألا تقل عن 6 خانات.';
    if (nw === old || nw === '123456') return err.textContent = 'اختر كلمة مرور مختلفة عن الحالية والافتراضية.';
    if (nw !== $('pw-new2').value) return err.textContent = 'كلمتا المرور الجديدتان غير متطابقتين.';
    err.textContent = ''; btn.disabled = true;
    try {
      const chk = await sb.auth.signInWithPassword({ email: loginEmail(m.username), password: old });
      if (chk.error) { err.textContent = 'كلمة المرور الحالية غير صحيحة.'; return; }
      await q(sb.auth.updateUser({ password: nw }));
      await sb.rpc('mark_password_changed');
      S.me.must_change_password = false;
      toast('تغيّرت كلمة المرور. استخدمها في دخولك القادم.');
      renderProfile();
    } catch (x) { err.textContent = errMsg(x); }
    finally { if (btn.isConnected) btn.disabled = false; }
  });
}

/* ---------- لوحة المستفيد ---------- */
function weekCard(pw, href) {
  const st = weekState(pw.w);
  const dots = KINDS.map(k => { const s = pw.ws[k.id]; return `<span class="dot ${s ? s.status : ''}" title="${h(k.name)}: ${s ? SUB[s.status] : 'لم تُرفع'}">${k.name}</span>`; }).join('');
  const attChip = pw.pre ? '<span class="chip none">قبل الانضمام — لا يُحتسب</span>' : pw.a ? `<span class="chip ${pw.a}">${ATT[pw.a]}</span>` : `<span class="chip none">${st === 'upcoming' ? 'لم يبدأ' : 'لم يُسجّل الحضور'}</span>`;
  return `<a class="wk ${st}${pw.pre ? ' pre' : ''}" href="${href}">
    <div class="wk-top"><span class="wk-n">${pw.w.id}</span><div><h3>${h(pw.w.title)}</h3><small>${fmtDate(pw.w.meeting_date)}</small></div></div>
    <div class="wk-comp">${h(pw.w.competency)}${pw.w.note ? ' — ' + h(pw.w.note) : ''}</div>
    <div>${attChip}</div>
    <div class="dots">${dots}</div>
    <div class="wk-score"><span class="meter"><i style="width:${pct(pw.score, WEEK_MAX)}%"></i></span><b>${n(pw.score)}</b> من ${WEEK_MAX}</div>
  </a>`;
}
function flagBanner(pr) {
  if (pr.flag === 'ok') return '';
  const parts = [];
  if (pr.absences) parts.push(`غياب ${n(pr.absences)} ${pr.absences === 1 ? 'مرة' : 'مرات'}`);
  if (pr.missing) parts.push(`${n(pr.missing)} ممارسة غير منفّذة`);
  return `<div class="banner ${pr.flag}"><b>${pr.flag === 'exclude' ? 'وصلت إلى حد الاستبعاد من البرنامج' : 'لديك إنذار بالاستبعاد'}</b>
    ${parts.join('، ')}. يُنذر الطالب عند الغياب مرتين أو عدم تنفيذ ${R.practiceWarning} ممارسات، ويُستبعد عند الغياب ${R.absenceExclusion} مرات أو عدم تنفيذ ${R.practiceExclusion} ممارسة.</div>`;
}
/* ---------- التحضير الذاتي بالموقع ---------- */
const loadSettings = async () => { try { const r = await q(sb.from('settings').select('*').eq('id', 1)); return r[0] || null; } catch { return null; } };
const todayStr = () => { const d = today(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function checkInCard(w, status, st) {
  if (!w || status === 'present') return '';
  const place = (st && st.place_name) || 'مقر البرنامج';
  return `<div class="card checkin"><div class="checkin-in">
    <div class="pin" aria-hidden="true">📍</div>
    <div class="grow"><h2>لقاء اليوم: الأسبوع ${w.id}</h2><p class="sub" style="margin:0">سجّل حضورك عند وصولك إلى ${h(place)}. ستطلب المنصة إذن الوصول إلى موقعك.</p></div>
    <button class="btn gold" data-act="checkin">سجّل حضوري</button></div></div>`;
}
function geoError(e) {
  if (e && e.code === 1) return 'لم تسمح للمنصة بمعرفة موقعك. فعّل خدمة الموقع للمتصفح من إعدادات الجوال، ثم أعد المحاولة.';
  if (e && e.code === 3) return 'تأخر تحديد الموقع. اقترب من نافذة أو مكان مفتوح وأعد المحاولة.';
  return 'تعذّر تحديد موقعك. تأكد أن خدمة الموقع مفعّلة ثم أعد المحاولة.';
}
async function selfCheckIn(btn) {
  if (!navigator.geolocation) return toast('جهازك لا يدعم تحديد الموقع.', true);
  btn.disabled = true; const label = btn.textContent; btn.textContent = 'جارٍ تحديد موقعك…';
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
    const { latitude, longitude, accuracy } = pos.coords;
    const { error } = await sb.rpc('self_check_in', { p_lat: latitude, p_lng: longitude, p_accuracy: accuracy });
    if (error) {
      const m = error.message || '', far = m.match(/too far:(\d+)/);
      if (far) toast(`أنت على بُعد ${n(+far[1])} متر تقريبًا من مقر اللقاء. سجّل حضورك بعد وصولك.`, true);
      else if (/no meeting today/.test(m)) toast('لا يوجد لقاء اليوم.', true);
      else if (/outside checkin time/.test(m)) toast('التحضير غير متاح في هذا الوقت.', true);
      else if (/location not set/.test(m)) toast('لم يُحدَّد موقع اللقاء بعد. تواصل مع مدير البرنامج.', true);
      else toast(errMsg(error), true);
      return;
    }
    toast('سُجّل حضورك. أهلًا بك في لقاء اليوم!');
    if (PG.reload) await PG.reload(); else route();
  } catch (e) { toast(e && e.code ? geoError(e) : errMsg(e), true); }
  finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = label; } }
}

/* ---------- مدة الرفع ---------- */
const windowEnd = w => addDays(wDate(w), 6);
const windowOpen = w => started(w) && windowEnd(w) >= today();

async function studentDashboard(main, student, isSelf) {
  const [weeks, subs, att, st, fbs] = await Promise.all([loadWeeks(), loadSubsMeta(student.id), loadAtt(student.id), isSelf ? loadSettings() : null,
    isSelf ? q(sb.from('feedback').select('type,ref').eq('student_id', student.id)).catch(() => []) : []]);
  if (!S.staff.length) await loadStaff().catch(() => {});
  regJoin([student]);
  const pr = progress(student.id, weeks, indexData(subs, att));
  const cw = currentWeek(weeks);
  const href = w => isSelf ? `#/week/${w.id}` : `#/student/${student.id}/${w.id}`;
  const meetingToday = weeks.find(w => w.meeting_date === todayStr());
  const todayAtt = meetingToday && (att.find(a => a.week_id === meetingToday.id) || {}).status;
  const open = cw && windowOpen(cw);
  const limited = !!(st && st.limit_submission_window);
  const todo = isSelf && student.status === 'active' ? pr.perWeek.filter(pw => started(pw.w) && !pw.pre).map(pw => {
    const items = KINDS.map(k => ({ k, s: pw.ws[k.id] })).filter(x => !x.s || x.s.status === 'rejected' || x.s.status === 'draft')
      .filter(x => !limited || windowOpen(pw.w) || (x.s && x.s.status === 'rejected'));
    return { pw, items };
  }).filter(x => x.items.length).reverse() : [];
  const todoCard = !todo.length ? '' : `<div class="card todo-card"><h2>📤 ممارسات لم ترفعها بعد</h2>
    <p class="sub">${limited ? 'ارفع ممارساتك قبل انتهاء مدة الرفع (الأحد بعد اللقاء). الممارسة المرفوضة تستطيع إعادة رفعها في أي وقت.' : 'تستطيع رفع ممارسات الأسابيع السابقة في أي وقت. اضغط «ارفعها الآن» بجانب الأسبوع.'}</p>
    <div class="todo-list">${todo.map(({ pw, items }) => `<div class="todo-row"><div class="grow"><b>الأسبوع ${pw.w.id}${pw.w.title ? ' — ' + h(pw.w.title) : ''}</b>
      <div class="todo-chips">${items.map(x => `<span class="chip ${x.s && x.s.status === 'rejected' ? 'bad' : x.s ? 'warn' : ''}">${x.k.name}${x.s && x.s.status === 'rejected' ? ' · مرفوضة، أعد رفعها' : x.s ? ' · مسودة لم تُرسل' : ''}</span>`).join('')}</div></div>
      <a class="btn gold sm" href="${href(pw.w)}">ارفعها الآن</a></div>`).join('')}</div></div>`;
  main.innerHTML = `
  <div ${heroAttr(dayIdx())}><div class="grow"><h1>${isSelf ? 'أهلًا ' + h(student.full_name.split(' ')[0]) : h(student.full_name)}</h1>
    <p>${[student.school, student.grade, student.specialist_id ? 'الأخصائي: ' + staffName(student.specialist_id) : '', student.joined_on ? 'انضم ' + fmtDate(student.joined_on) : ''].filter(Boolean).map(h).join(' — ')}</p></div>
    ${isSelf && open ? `<a class="btn gold" href="#/week/${cw.id}">ارفع ممارسات الأسبوع ${cw.id}</a>` : isSelf && todo.length ? `<a class="btn gold" href="${href(todo[0].pw.w)}">ارفع ممارساتك المتبقية</a>` : ''}
    ${!isSelf ? `<a class="btn ghost sm" href="#/students">كل الطلاب</a>` : ''}</div>
  ${isSelf ? pwBanner() : ''}
  ${isSelf && student.status === 'active' ? checkInCard(meetingToday, todayAtt, st) : ''}
  ${isSelf && student.status === 'active' ? surveyCards(weeks, st, fbs) : ''}
  ${student.status === 'excluded' ? `<div class="banner exclude"><b>${isSelf ? 'حسابك' : 'هذا الطالب'} مستبعد من البرنامج</b>لا يمكن رفع ممارسات جديدة.</div>` : flagBanner(pr)}
  ${todoCard}
  ${isSelf && open && st && st.limit_submission_window ? `<p class="hint" style="margin-top:-6px">رفع ممارسات الأسبوع ${cw.id} متاح حتى يوم الأحد ${fmtDate(todayFmt(windowEnd(cw)))}.</p>` : ''}
  <div class="kpis">
    <div class="kpi hero"><b>${n(pr.total)}</b><span>مجموع الدرجات من ${n(pr.maxSoFar)} حتى الآن</span></div>
    <div class="kpi"><b>${n(pr.presents)}/${n(pr.startedWeeks)}</b><span>لقاءات حضرتها${att.some(x => x.early && x.status === 'present') ? ` · ⭐ ${n(att.filter(x => x.early && x.status === 'present').length)} مبكر` : ''}</span></div>
    <div class="kpi"><b>${n(pr.approved)}</b><span>ممارسة مقبولة</span></div>
    <div class="kpi"><b>${n(pr.missing)}</b><span>ممارسة غير منفّذة</span></div>
  </div>
  <div class="card"><h2>الإنجاز الأسبوعي</h2><p class="sub">كل أسبوع: حضور لقاء الاثنين (${P.attendance} درجة) وثلاث ممارسات قيادية: نقل المعرفة (${P.knowledge})، والمهمة التطبيقية (${P.task})، ومعايشة قائد (${P.shadow}).</p>
    <div class="weeks">${pr.perWeek.map(pw => weekCard(pw, href(pw.w))).join('')}</div></div>`;
  if (isSelf) PG = { reload: () => studentDashboard(main, student, isSelf) };
}
function todayFmt(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

/* ---------- كراسة الممارسات الفعالة ---------- */
const FORMS = {
  knowledge: { sections: [
    { title: 'تجهيزات نقل المعرفة', fields: [
      { id: 'date', label: 'التاريخ', type: 'date' },
      { id: 'title', label: 'عنوان محتوى المعرفة', req: 1, ph: 'مثال: الثقة بالقدرات القيادية' },
      { id: 'idea', label: 'الفكرة التي سيتم التأكيد عليها', type: 'area', ph: 'الفكرة الأهم التي تريد أن تبقى في ذهن من تنقل له المعرفة' },
      { id: 'tools', label: 'الأدوات والوسائل', ph: 'مثال: ورقة وقلم، صورة، مقطع قصير' },
      { id: 'trained', label: 'هل تم التدريب على نقل المعرفة؟ كم المدة؟', ph: 'مثال: نعم، تدربت 10 دقائق' },
      { id: 'place', label: 'مكان نقل المعرفة', ph: 'مثال: المنزل، المدرسة، المسجد' },
      { id: 'time', label: 'وقت نقل المعرفة', ph: 'مثال: الثلاثاء بعد العشاء' }] },
    { title: 'تقرير نقل المعرفة', fields: [
      { id: 'to', label: 'لمن نقلت المعرفة؟', req: 1, ph: 'مثال: أخي الأصغر، زملائي في الفصل' },
      { id: 'dur', label: 'مدة اللقاء', ph: 'مثال: 15 دقيقة' },
      { id: 'summary', label: 'ملخص المعرفة', type: 'area', req: 1, ph: 'ماذا شرحت؟ وكيف شرحته؟ وما المثال الذي استخدمته؟' },
      { id: 'pos', label: 'ما الإيجابيات؟', type: 'area', ph: 'ما الذي نجح في اللقاء؟' },
      { id: 'improve', label: 'ما التحسينات التي تحتاجها للمرة المقبلة؟', type: 'area', ph: 'ما الذي ستفعله بشكل أفضل في المرة القادمة؟' },
      { id: 'note', label: 'ملاحظة واحدة عن اللقاء', type: 'area', ph: 'موقف أو تعليق لفت انتباهك' }] },
    { title: 'تقييم نقل المعرفة', fields: [
      { id: 'rate', label: 'قيّم نقلك للمعرفة من 0 إلى 10', type: 'gauge', min: 'لم يتم النقل', max: 'تم النقل بكفاءة', req: 1 }] }] },
  shadow: { guide: true, sections: [
    { title: 'تقريرك', fields: [
      { id: 'date', label: 'التاريخ', type: 'date' },
      { id: 'leader', label: 'اسم القائد', req: 1, ph: 'مثال: أ. عبدالرحمن السالم' },
      { id: 'org', label: 'المؤسسة التي يعمل بها', ph: 'مثال: مدير مدرسة، رئيس جمعية، صاحب مشروع' },
      { id: 'questions', label: 'الأسئلة التي طرحتها', type: 'area', ph: 'اكتب أسئلتك المرتبطة بجدارة الأسبوع، سؤالًا في كل سطر' },
      { id: 'dur', label: 'مدة اللقاء', ph: 'مثال: 15 دقيقة' },
      { id: 'exp', label: 'الخبرة المكتسبة من القائد', type: 'area', req: 1, ph: 'ما أهم ما تعلمته من القائد؟ وكيف ستطبقه؟' }] },
    { title: 'تقييم معايشة القائد', fields: [
      { id: 'rate', label: 'قيّم المعايشة من 0 إلى 10', type: 'gauge', min: 'اكتساب خبرة أقل', max: 'اكتساب خبرة أكثر', req: 1 }] },
    { title: 'صور توثيق معايشة القائد', fields: [
      { id: 'photos', label: 'أضف حتى 4 صور', type: 'photos', max: 4 }] }] },
  task: { intro: 'عزيزي قائد المستقبل: بعد الاستفادة من التدريب التشاركي والممارسات الفعالة، جاء وقت إضافة أفكارك كقائد ملهم يستطيع أن يبني مشاريع قيادية. استخدم النموذج التالي في عرض مشروع جدارتك.', sections: [
    { title: 'مشروع الجدارة', fields: [
      { id: 'date', label: 'التاريخ', type: 'date' },
      { id: 'type', label: 'نوع المشروع', req: 1, ph: 'مثال: مدرسي، أسري، تطوعي، مجتمعي' },
      { id: 'idea', label: 'فكرة المشروع', type: 'area', req: 1, ph: 'اكتب فكرة مشروعك في جملتين: ماذا ستفعل؟ ولمن؟' },
      { id: 'needs', label: 'احتياجات المشروع', type: 'list', n: 4, ph: 'احتياج (مثال: موافقة، أدوات، فريق)' },
      { id: 'steps', label: 'إجراءات المشروع', type: 'list', n: 5, req: 1, ph: 'خطوة تنفيذية بالترتيب' },
      { id: 'drawing', label: 'رسم صورة للفكرة (ليس بالضرورة جودة الرسم)', type: 'photos', max: 2 }] }] }
};
const PRACTICE_GUIDE = {
  knowledge: { goal: 'أن تنقل ما تعلّمته في لقاء الاثنين إلى شخص آخر، فتتعمق معرفتك وتمارس دور القائد المعلّم.',
    steps: ['اقرأ «محتوى المعرفة» لهذا الأسبوع جيدًا.', 'جهّز: اختر الفكرة الأهم، والأدوات، والمكان، والوقت.', 'انقل المعرفة لشخص من أسرتك أو زملائك في نحو 15 دقيقة.', 'اكتب تقرير النقل، وقيّم أداءك من 0 إلى 10.'],
    tip: 'استخدم مثالًا من حياة من تنقل له المعرفة، فيفهمها أسرع.' },
  shadow: { goal: 'أن تتعلّم من قائد حقيقي في مجتمعك كيف يمارس جدارة الأسبوع في عمله.',
    steps: ['اختر قائدًا (مدير، معلم، رئيس جمعية، صاحب مشروع) وتواصل معه لتحديد اللقاء.', 'حضّر أسئلتك من جدارة الأسبوع.', 'قابله أو اتصل به نحو 15 دقيقة، ودوّن إجاباته.', 'اكتب التقرير، وقيّم المعايشة، وأرفق صور التوثيق بعد استئذانه.'],
    tip: 'اسأل القائد عن موقف حقيقي مرّ به، لا عن رأي عام.' },
  task: { goal: 'أن تحوّل جدارة الأسبوع إلى مشروع قيادي صغير تخطّط له وتنفّذه في بيئتك.',
    steps: ['حدّد نوع المشروع: مدرسي، أو أسري، أو تطوعي، أو مجتمعي.', 'اكتب الفكرة في جملتين: ماذا ستفعل؟ ولمن؟', 'اذكر احتياجات المشروع، ثم رتّب إجراءاته خطوة بخطوة.', 'ارسم فكرتك على ورقة وصوّرها، فلا يشترط جودة الرسم.'],
    tip: 'المشروع الصغير الذي يُنفّذ فعلًا أفضل من المشروع الكبير الذي لا يكتمل.' }
};
function practiceGuide(kind, open) {
  const g = PRACTICE_GUIDE[kind]; if (!g) return '';
  return `<details class="pg-box" ${open ? 'open' : ''}><summary>📌 ما المطلوب في هذه الممارسة؟</summary>
    <p class="pg-goal"><b>الهدف:</b> ${h(g.goal)}</p>
    <ol class="pg-steps">${g.steps.map(x => `<li>${h(x)}</li>`).join('')}</ol>
    <p class="pg-tip">💡 ${h(g.tip)}</p></details>`;
}
const SHADOW_GUIDE = {
  'إرشادنا': ['ارجع للمدرب عند الحاجة.', 'الاتصال بالقائد لتحديد اللقاء.', 'الحوار يتم تحضيره من الجدارة.', 'كتابة تقرير اللقاء.'],
  'احتياجاتك': ['ورقة وقلم وجوال.', 'صياغة الأسئلة.', 'تحديد القائد.', 'مكان مناسب أو موعد اتصال.']
};
function knowledgeHTML(txt) {
  const lines = String(txt || '').split('\n').map(l => l.trim()).filter(Boolean);
  let out = '', i = 0;
  const cells = l => l.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  while (i < lines.length) {
    const l = lines[i];
    if (l.includes('|')) {
      const rows = []; while (i < lines.length && lines[i].includes('|')) { if (!/^\|?\s*-{3,}/.test(lines[i])) rows.push(cells(lines[i])); i++; }
      const [head, ...body] = rows;
      out += `<div class="scroll"><table class="kn-table"><thead><tr>${head.map(c => `<th>${h(c)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((c, j) => `<td data-label="${h(head[j] || '')}"${j === 0 ? ' class="kn-key"' : ''}>${h(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }
    const img = l.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (img) {
      const src = img[2];
      if (src.startsWith('wb:')) out += `<img class="kn-img" data-wb="${h(src.slice(3))}" alt="${h(img[1])}">`;
      else if (/^assets\/[\w\-/.]+$/.test(src) || /^data:image\/(png|jpe?g|webp);base64,/.test(src)) out += `<img class="kn-img" src="${h(src)}" alt="${h(img[1])}">`;
    } else if (l.startsWith('## ')) out += `<h4>${h(l.slice(3))}</h4>`;
    else if (l.startsWith('- ')) out += `<p class="kn-li">• ${h(l.slice(2))}</p>`;
    else { const m = l.match(/^([^:]{2,24}):\s*(.*)$/); out += m ? `<p><b>${h(m[1])}:</b> ${h(m[2])}</p>` : `<p>${h(l)}</p>`; }
    i++;
  }
  return out;
}
async function hydrateWorkbookImages(root) {
  const imgs = [...(root || document).querySelectorAll('img[data-wb]:not([src])')];
  if (!imgs.length) return;
  try {
    const r = await q(sb.storage.from('workbooks').createSignedUrls([...new Set(imgs.map(i => i.dataset.wb))], 3600));
    const m = {}; (r || []).forEach(o => { if (o.signedUrl) m[o.path] = o.signedUrl; });
    imgs.forEach(i => { if (m[i.dataset.wb]) i.src = m[i.dataset.wb]; });
  } catch (e) { console.error(e); }
}
function knowledgeBox(w) {
  if (!w.knowledge && !w.workbook_path) return '';
  return `<details class="kn-box" open><summary>📖 أولًا: محتوى المعرفة</summary>
    ${w.knowledge ? `<div class="kn-body">${knowledgeHTML(w.knowledge)}</div>` : ''}
    ${w.workbook_path ? `<div class="actions"><button class="btn ghost sm" data-act="file" data-b="workbooks" data-p="${h(w.workbook_path)}">📘 كراسة الأسبوع (PDF)</button></div>` : ''}</details>`;
}
function shadowGuide() {
  return `<div class="sg">${Object.entries(SHADOW_GUIDE).map(([t, items], i) => `<div class="sg-card"><h4><span>${n(i + 1)}</span>${t}</h4>${items.map(x => `<p>‹ ${h(x)}</p>`).join('')}</div>`).join('')}</div>`;
}
const phKey = (kind, fid) => kind + '.' + fid;
function fieldEdit(kind, f, v) {
  const id = `fm-${kind}-${f.id}`, lab = `<span>${h(f.label)}${f.req ? ' <b class="req">*</b>' : ''}</span>`;
  if (f.type === 'area') return `<label class="field full">${lab}<textarea id="${id}" maxlength="2000" placeholder="${h(f.ph || '')}">${h(v || '')}</textarea></label>`;
  if (f.type === 'date') return `<label class="field">${lab}<input type="date" id="${id}" value="${h(v || '')}"></label>`;
  if (f.type === 'list') { const arr = Array.isArray(v) ? v : [];
    return `<div class="field full">${lab}<div class="fm-list">${Array.from({ length: f.n }, (_, i) => `<label><span class="fm-n">${n(i + 1)}</span><input type="text" id="${id}-${i}" value="${h(arr[i] || '')}" maxlength="200" placeholder="${i === 0 ? h(f.ph || '') : ''}"></label>`).join('')}</div></div>`; }
  if (f.type === 'gauge') return `<div class="field full">${lab}<div class="gauge">${[...Array(11).keys()].map(x => `<label><input type="radio" name="${id}" value="${x}" ${v !== undefined && v !== null && v !== '' && +v === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div><div class="gauge-ends"><span>${h(f.min)}</span><span>${h(f.max)}</span></div></div>`;
  if (f.type === 'photos') { const arr = PG.ph[phKey(kind, f.id)] || [];
    return `<div class="field full">${lab}<div class="fv-photos">${arr.map((p, i) => `<div class="ph-item"><img data-path="${h(p.path)}" alt=""><button class="ph-rm" data-act="ph-rm" data-key="${phKey(kind, f.id)}" data-path="${h(p.path)}" aria-label="حذف الصورة">✕</button></div>`).join('')}</div>
      ${arr.length < f.max ? `<input type="file" id="${id}-file" accept="image/*,.heic,.heif,.cr2,.cr3,.nef,.arw,.dng" multiple><span class="hint">حتى ${n(f.max)} صور، وتُصغَّر تلقائيًا.</span>` : ''}</div>`; }
  return `<label class="field">${lab}<input type="text" id="${id}" value="${h(v || '')}" maxlength="300" placeholder="${h(f.ph || '')}"></label>`;
}
function formEdit(kind, data) {
  const F = FORMS[kind]; data = data || {};
  return (F.intro ? `<p class="fm-intro">${h(F.intro)}</p>` : '') + (F.guide ? shadowGuide() : '') +
    F.sections.map(sec => `<fieldset class="fm-sec"><legend>${h(sec.title)}</legend><div class="fm-grid">${sec.fields.map(f => fieldEdit(kind, f, data[f.id])).join('')}</div></fieldset>`).join('');
}
function formView(kind, data) {
  const F = FORMS[kind]; if (!F || !data) return '';
  return F.sections.map(sec => {
    const rows = sec.fields.map(f => { const v = data[f.id];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '';
      if (f.type === 'list') return `<div class="fv-row full"><span>${h(f.label)}</span><ol>${v.map(x => `<li>${h(x)}</li>`).join('')}</ol></div>`;
      if (f.type === 'gauge') return `<div class="fv-row full"><span>${h(f.label)}</span><div class="fv-gauge"><span class="meter"><i style="width:${+v * 10}%"></i></span><b>${n(+v)} من 10</b></div></div>`;
      if (f.type === 'photos') return `<div class="fv-row full"><span>${h(f.label)}</span><div class="fv-photos">${v.map(p => `<button class="ph-view" data-act="ph-open"><img data-path="${h(p.path)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'ph-bad',textContent:'⚠️ صيغة غير مدعومة'}))"></button>`).join('')}</div></div>`;
      if (f.type === 'date') return `<div class="fv-row"><span>${h(f.label)}</span><p>${fmtDate(v)}</p></div>`;
      return `<div class="fv-row ${f.type === 'area' ? 'full' : ''}"><span>${h(f.label)}</span><p>${h(v)}</p></div>`; }).join('');
    return rows ? `<div class="fv-sec"><h4>${h(sec.title)}</h4><div class="fv-grid">${rows}</div></div>` : '';
  }).join('');
}
function formCollect(kind) {
  const F = FORMS[kind], data = {}, missing = [];
  F.sections.forEach(sec => sec.fields.forEach(f => {
    const id = `fm-${kind}-${f.id}`; let v;
    if (f.type === 'list') { v = Array.from({ length: f.n }, (_, i) => val(`${id}-${i}`)).filter(Boolean); if (f.req && !v.length) missing.push(f.label); }
    else if (f.type === 'gauge') { const r = document.querySelector(`input[name="${id}"]:checked`); v = r ? +r.value : null; if (f.req && v === null) missing.push(f.label); }
    else if (f.type === 'photos') v = (PG.ph[phKey(kind, f.id)] || []).slice();
    else { v = val(id); if (f.req && !v) missing.push(f.label); }
    data[f.id] = v;
  }));
  return { data, missing };
}
function formSummary(kind, data) {
  return FORMS[kind].sections.flatMap(sec => sec.fields).filter(f => !['photos', 'gauge', 'date'].includes(f.type) && data[f.id] && (!Array.isArray(data[f.id]) || data[f.id].length))
    .map(f => `${f.label}: ${Array.isArray(data[f.id]) ? data[f.id].join('، ') : data[f.id]}`).join('\n').slice(0, 3000);
}
async function hydratePhotos(root) {
  const imgs = [...(root || document).querySelectorAll('img[data-path]:not([src])')];
  if (!imgs.length) return;
  const paths = [...new Set(imgs.map(i => i.dataset.path))];
  try {
    const r = await q(sb.storage.from('submissions').createSignedUrls(paths, 3600));
    const m = {}; (r || []).forEach(o => { if (o.signedUrl) m[o.path] = o.signedUrl; });
    imgs.forEach(i => { if (m[i.dataset.path]) i.src = m[i.dataset.path]; });
  } catch (e) { console.error(e); }
}
function subBody(s, isSelf) {
  const k = KINDS.find(x => x.id === s.kind);
  return `${s.data ? `<div class="fv">${formView(s.kind, s.data)}</div>` : (s.content ? `<p>${h(s.content)}</p>` : '')}
    ${s.link || s.file_path ? `<div class="actions">${s.link ? `<a href="${h(s.link)}" target="_blank" rel="noopener">فتح الرابط</a>` : ''}${s.file_path ? `<button class="linkish" data-act="file" data-b="submissions" data-p="${h(s.file_path)}">📎 ${h(s.file_name || 'فتح الملف المرفق')}</button>` : ''}</div>` : ''}
    ${s.self_rating ? `<div class="hint" style="margin-top:6px">${isSelf ? 'تقييمك لاستفادتك' : 'تقييم الطالب لاستفادته'}: ${stars(s.self_rating)}</div>` : ''}
    ${s.status !== 'draft' && (s.feedback || s.status === 'approved') ? `<div class="fb">${s.status === 'approved' ? `الدرجة: <b>${n(s.score ?? P[k.id])}</b> من ${P[k.id]}` : ''}${s.feedback ? `<div>ملاحظة الأخصائي: ${h(s.feedback)}</div>` : ''}</div>` : ''}`;
}

const FILE_ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
async function weekPage(main, student, wid, isSelf) {
  const weeks = await loadWeeks(); const w = weeks.find(x => x.id === +wid);
  if (!w) { main.innerHTML = `<div class="card empty">هذا الأسبوع غير موجود.</div>`; return; }
  const [subs, att, st] = await Promise.all([
    q(sb.from('submissions').select('*').eq('student_id', student.id).eq('week_id', w.id)),
    q(sb.from('attendance').select('status,method,marked_at,early,points,checkout_at,leave_penalty').eq('student_id', student.id).eq('week_id', w.id)),
    isSelf ? loadSettings() : null,
    q(sb.from('feedback').select('answers').eq('student_id', student.id).eq('type', 'day').eq('ref', String(w.id))).catch(() => [])
  ]).then(r => { PG.dayFb = r[3] && r[3][0]; return r; });
  const a = att[0] && att[0].status, selfMarked = att[0] && att[0].method === 'self';
  const limited = !!(st && st.limit_submission_window) || (!isSelf && false);
  const active = isSelf && student.status === 'active', open = limited ? windowOpen(w) : true;
  const endTxt = fmtDate(todayFmt(windowEnd(w)));
  const idx = weeks.indexOf(w), prev = weeks[idx - 1], next = weeks[idx + 1];
  const base = isSelf ? '#/week/' : `#/student/${student.id}/`;
  PG.ph = {};
  const panels = KINDS.map(k => {
    const s = subs.find(x => x.kind === k.id);
    const canSubmit = active && (s ? s.status !== 'approved' && (open || s.status === 'rejected') : open);
    const show = s && s.status !== 'draft' ? `<div class="sub-box">${subBody(s, isSelf)}</div>` : '';
    let form = '';
    if (canSubmit) {
      (s && s.data ? FORMS[k.id].sections.flatMap(x => x.fields).filter(f => f.type === 'photos') : []).forEach(f => { PG.ph[phKey(k.id, f.id)] = (s.data[f.id] || []).slice(); });
      form = `<div class="fm" id="fm-${k.id}">${formEdit(k.id, s && s.data)}
        <div class="field"><span>${h(C.PRACTICE_QUESTION.replace('{الممارسة}', k.name))} <b class="req">*</b> <small class="hint">(1 منخفض، 5 مرتفع)</small></span>${scale('r-' + k.id, s && s.self_rating)}</div>
        <label class="field"><span>إرفاق صفحة الكراسة أو ملف (اختياري: صورة أو PDF أو Word)</span><input type="file" id="f-${k.id}" accept="image/*,${FILE_ACCEPT}">${s && s.file_path ? `<span class="hint">المرفق الحالي: ${h(s.file_name || 'ملف')}</span>` : ''}</label>
        <div class="actions" style="margin-top:0"><button class="btn gold" data-act="submit" data-k="${k.id}" data-w="${w.id}">${s && s.status !== 'draft' ? 'إعادة الإرسال للمراجعة' : 'إرسال للمراجعة'}</button><button class="btn ghost" data-act="submit" data-draft="1" data-k="${k.id}" data-w="${w.id}">💾 حفظ مسودة</button></div></div>`;
      if (s && s.status !== 'draft') form = `<details class="edit"><summary class="btn ghost sm">${s.status === 'rejected' ? 'أعد إرسال الممارسة' : 'تعديل الممارسة'}</summary>${form}</details>`;
    }
    let note = '';
    if (!s && !canSubmit) note = isSelf ? (student.status !== 'active' ? '' : !started(w) ? `يُفتح الرفع يوم اللقاء ${fmtDate(w.meeting_date)}.` : `انتهت مدة الرفع يوم الأحد ${endTxt}.`) : 'لم يرفع الطالب هذه الممارسة.';
    let review = '';
    if (!isSelf && isStaff() && s && s.status !== 'draft') review = reviewControls(s, k);
    return `<div class="prac"><div class="prac-h"><h3>${k.name}</h3><span class="hint">${k.day} — ${k.mins} دقيقة — ${P[k.id]} درجة</span>
      <span class="chip ${s ? s.status : 'none'}">${s ? SUB[s.status] : 'لم تُرفع'}</span></div>
      ${isSelf ? practiceGuide(k.id, !s) : ''}${k.id === 'knowledge' ? knowledgeBox(w) : ''}
      ${note ? `<p class="hint">${note}</p>` : ''}${show}${form}${review}</div>`;
  }).join('');
  const isToday = w.meeting_date === todayStr();
  main.innerHTML = `
  <div ${heroAttr(w.id * 2 + 3)}><div class="grow"><p>${h(w.competency)}${!isSelf ? ' — ' + h(student.full_name) : ''}</p><h1>الأسبوع ${w.id}: ${h(w.title)}</h1>
    <p>لقاء الاثنين ${fmtDate(w.meeting_date)}${w.hijri_date ? ' — ' + h(w.hijri_date) : ''}${w.note ? ' — ' + h(w.note) : ''}</p></div>
    <span class="chip ${a || 'none'}">${a ? 'حضور اللقاء: ' + ATT[a] + (selfMarked ? ' (بالموقع)' : '') + (a === 'present' && att[0].marked_at ? ' — ' + fmtTime(att[0].marked_at) : '') : 'لم يُسجّل الحضور'}</span>${a === 'present' && att[0].early ? EARLY : ''}${a === 'present' ? `<span class="chip">${n(Math.max((att[0].points || P.attendance) - (att[0].leave_penalty || 0), 0))} درجة${att[0].points && att[0].points < 30 ? ' · ' + PTS[att[0].points] : ''}</span>` : ''}${a === 'present' && att[0].checkout_at ? `<span class="chip ${att[0].leave_penalty ? 'bad' : 'none'}">انصراف ${fmtTime(att[0].checkout_at)}${att[0].leave_penalty ? ' · −' + n(att[0].leave_penalty) : ''}</span>` : ''}</div>
  ${active && isToday ? checkInCard(w, a, st) : ''}
  ${isSelf && a === 'present' ? dayRatingCard(w) : ''}
  <div class="card"><h2>الممارسات القيادية</h2><p class="sub">${limited && open ? `الرفع متاح من يوم اللقاء حتى نهاية يوم الأحد ${endTxt}. ` : ''}الممارسات تُنفّذ حتى لو غاب الطالب عن اللقاء. عبّئ نموذج كل ممارسة من كراسة الممارسات الفعالة، واحفظه مسودة إن لم تكمله.</p>${panels}</div>
  <div class="actions">${prev ? `<a class="btn ghost sm" href="${base}${prev.id}">الأسبوع السابق</a>` : ''}<a class="btn ghost sm" href="${isSelf ? '#/home' : '#/student/' + student.id}">كل الأسابيع</a>${next ? `<a class="btn ghost sm" href="${base}${next.id}">الأسبوع التالي</a>` : ''}</div>`;
  PG = { reload: () => weekPage(main, student, wid, isSelf), ph: PG.ph };
  hydratePhotos(main); hydrateWorkbookImages(main);
}
async function submitPractice(btn) {
  const kind = btn.dataset.k, wid = +btn.dataset.w, draft = !!btn.dataset.draft;
  const { data, missing } = formCollect(kind);
  const rating = +((document.querySelector(`input[name="r-${kind}"]:checked`) || {}).value || 0);
  if (!draft) {
    if (missing.length) return toast(`أكمل الحقول المطلوبة: ${missing.join('، ')}`, true);
    if (!rating) return toast('اختر تقييم استفادتك من الممارسة (من 1 إلى 5).', true);
  }
  const att = $('f-' + kind) && $('f-' + kind).files[0];
  if (att && att.size > 10 * 1024 * 1024) return toast('الملف أكبر من 10 ميجابايت.', true);
  const photoFields = FORMS[kind].sections.flatMap(x => x.fields).filter(f => f.type === 'photos');
  for (const f of photoFields) { const inp = $(`fm-${kind}-${f.id}-file`); if (inp && inp.files.length + data[f.id].length > f.max) return toast(`الحد الأقصى ${n(f.max)} صور في «${f.label}».`, true); }
  await busy(btn, async () => {
    for (const f of photoFields) {
      const inp = $(`fm-${kind}-${f.id}-file`); if (!inp) continue;
      let i = 0;
      for (const f0 of inp.files) {
        i++; const img = await prepareImage(f0);
        const path = `${S.me.id}/w${wid}-${kind}-${f.id}-${Date.now()}-${i}.${safeExt(img.name)}`;
        await q(sb.storage.from('submissions').upload(path, img, { contentType: img.type || undefined }));
        data[f.id].push({ path, name: f0.name.slice(0, 80) });
      }
    }
    const row = { student_id: S.me.id, week_id: wid, kind, data, content: formSummary(kind, data) || '—', self_rating: rating || null, link: null, status: draft ? 'draft' : 'pending' };
    if (att) {
      const f = /^image\//.test(att.type) || isHeic(att) ? await prepareImage(att) : att;
      const path = `${S.me.id}/w${wid}-${kind}-${Date.now()}.${safeExt(f.name)}`;
      await q(sb.storage.from('submissions').upload(path, f, { contentType: f.type || undefined }));
      Object.assign(row, { file_path: path, file_name: att.name.slice(0, 120) });
    }
    await q(sb.from('submissions').upsert(row, { onConflict: 'student_id,week_id,kind' }));
    await PG.reload();
  }, draft ? 'حُفظت المسودة، ويمكنك إكمالها لاحقًا.' : 'أُرسلت الممارسة إلى الأخصائي للمراجعة.');
}

/* ---------- المراجعة ---------- */
function reviewControls(s, k) {
  return `<div class="grid g2" style="margin-top:8px">
    <label class="field"><span>الدرجة من ${P[k.id]}</span><input type="number" id="sc-${s.id}" min="0" max="${P[k.id]}" step="1" value="${s.score ?? P[k.id]}" inputmode="numeric"></label>
    <label class="field"><span>ملاحظة للطالب</span><input type="text" id="fb-${s.id}" maxlength="400" value="${h(s.feedback || '')}"></label></div>
    <div class="actions"><button class="btn ok sm" data-act="rv" data-s="approved" data-id="${s.id}" data-k="${k.id}">قبول</button>
    <button class="btn no sm" data-act="rv" data-s="rejected" data-id="${s.id}" data-k="${k.id}">طلب إعادة</button></div>`;
}
async function reviewAction(btn) {
  const id = btn.dataset.id, st = btn.dataset.s, max = P[btn.dataset.k];
  let score = st === 'approved' ? +val('sc-' + id) : 0;
  if (st === 'approved' && (isNaN(score) || score < 0 || score > max)) return toast(`الدرجة يجب أن تكون بين 0 و${max}.`, true);
  const feedback = val('fb-' + id);
  if (st === 'rejected' && !feedback) return toast('اكتب ملاحظة توضّح للطالب ما المطلوب تعديله.', true);
  await busy(btn, async () => {
    await q(sb.from('submissions').update({ status: st, score, feedback: feedback || null, reviewed_by: S.me.id, reviewed_at: new Date().toISOString() }).eq('id', id));
    if (PG.reload) await PG.reload();
  }, st === 'approved' ? 'قُبلت الممارسة.' : 'أُعيدت الممارسة للطالب.');
}
async function renderReview() {
  const main = shell('review');
  try {
    const [weeks, students] = await Promise.all([loadWeeks(), loadStudents()]);
    PG.f = PG.f || { week: 'all', kind: 'all', status: 'pending' };
    const f = PG.f;
    const mine = scoped(students), ids = new Set(mine.map(s => s.id)), byId = Object.fromEntries(students.map(s => [s.id, s]));
    let x = sb.from('submissions').select('*').order('created_at', { ascending: true }).range(0, 299);
    if (f.status !== 'all') x = x.eq('status', f.status); else x = x.neq('status', 'draft');
    if (f.week !== 'all') x = x.eq('week_id', +f.week);
    if (f.kind !== 'all') x = x.eq('kind', f.kind);
    const rows = (await q(x)).filter(s => ids.has(s.student_id));
    const opt = (v, cur, label) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
    main.innerHTML = `
    <div class="head"><div class="grow"><h1>مراجعة الممارسات</h1><p>${n(rows.length)} ممارسة${f.status === 'pending' ? ' بانتظار المراجعة' : ''}</p></div>
      <label>الأسبوع <select data-f="week">${opt('all', f.week, 'الكل')}${weeks.map(w => opt(w.id, f.week, 'الأسبوع ' + w.id)).join('')}</select></label>
      <label>النوع <select data-f="kind">${opt('all', f.kind, 'الكل')}${KINDS.map(k => opt(k.id, f.kind, k.name)).join('')}</select></label>
      <label>الحالة <select data-f="status">${opt('pending', f.status, SUB.pending)}${opt('approved', f.status, SUB.approved)}${opt('rejected', f.status, SUB.rejected)}${opt('all', f.status, 'الكل')}</select></label>
      ${S.me.role === 'specialist' ? scopeToggle() : ''}</div>
    ${rows.length ? rows.map(s => { const k = KINDS.find(z => z.id === s.kind); const st = byId[s.student_id] || {};
      return `<div class="card"><div class="prac-h"><h3>${h(st.full_name || '')}</h3><span class="chip">الأسبوع ${s.week_id}</span><span class="chip">${k.name}</span><span class="chip ${s.status}">${SUB[s.status]}</span></div>
        <div class="sub-box">${subBody(s, false)}</div>
        ${reviewControls(s, k)}</div>`; }).join('')
      : `<div class="card empty">${f.status === 'pending' ? 'لا توجد ممارسات بانتظار المراجعة. أحسنت!' : 'لا توجد ممارسات بهذه التصفية.'}</div>`}`;
    PG.reload = renderReview;
    hydratePhotos(main);
  } catch (e) { fail(main, e); }
}
function scopeToggle() {
  return `<label><input type="checkbox" data-act-change="scope" ${S.onlyMine ? 'checked' : ''}> طلابي فقط</label>`;
}

/* ---------- التحضير ---------- */
async function renderAttendance(arg) {
  const main = shell('attendance');
  try {
    const [weeks, students] = await Promise.all([loadWeeks(), loadStudents()]);
    const w = weeks.find(x => x.id === +arg) || currentWeek(weeks);
    const [att, sheets] = await Promise.all([
      q(sb.from('attendance').select('student_id,status,method,distance_m,marked_at,early,points,checkout_at,leave_penalty').eq('week_id', w.id)),
      q(sb.from('attendance_sheets').select('*').eq('week_id', w.id).order('created_at', { ascending: false }))
    ]);
    const list = scoped(students).filter(s => s.status === 'active');
    PG = { w, list, att: Object.fromEntries(att.map(a => [a.student_id, a.status])), meth: Object.fromEntries(att.map(a => [a.student_id, a])), sheets, sel: new Set(), reload: () => renderAttendance(w.id) };
    drawAttendance(main, weeks);
  } catch (e) { fail(main, e); }
}
const PTS = { 30: 'مبكر', 20: 'العصر', 10: 'المغرب' };
const nowHM = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' });
function drawAttendance(main, weeks) {
  const { w, list, att, sheets } = PG;
  const admin = S.me.role === 'admin';
  const c = { present: 0, absent: 0, excused: 0 }; list.forEach(s => { if (att[s.id]) c[att[s.id]]++; });
  const unmarked = list.length - c.present - c.absent - c.excused;
  const out = list.filter(s => att[s.id] === 'present' && PG.meth[s.id] && PG.meth[s.id].checkout_at).length;
  const ptsSel = s => { const m = PG.meth[s.id] || {}, v = m.points || 30;
    return `<select class="pts-sel" data-act-change="att-pts" data-sid="${s.id}" aria-label="درجة الحضور">${[30, 20, 10].map(x => `<option value="${x}" ${x === v ? 'selected' : ''}>${x} · ${PTS[x]}</option>`).join('')}</select>`; };
  main.innerHTML = `
  <div class="head"><div class="grow"><h1>التحضير الأسبوعي</h1><p>لقاء الاثنين ${fmtDate(w.meeting_date)} — ${h(w.title)}</p></div>
    <label>الأسبوع <select data-act-change="att-week">${weeks.map(x => `<option value="${x.id}" ${x.id === w.id ? 'selected' : ''}>الأسبوع ${x.id} — ${fmtDate(x.meeting_date)}</option>`).join('')}</select></label>
    ${S.me.role === 'specialist' ? scopeToggle() : ''}</div>
  <div class="exp-bar"><span class="hint">كشوف الحضور لكل الأسابيع${S.me.role === 'specialist' && S.onlyMine ? ' (طلابك فقط)' : ''}:</span>
    <button class="btn ghost sm" data-act="att-xlsx">⬇️ تصدير Excel</button>
    <button class="btn gold sm" data-act="att-pdf">🖨️ طباعة / حفظ PDF</button></div>
  <div class="kpis">
    <div class="kpi"><b>${n(c.present)}</b><span>حاضر</span></div>
    <div class="kpi"><b>${n(c.absent)}</b><span>غائب</span></div>
    <div class="kpi"><b>${n(c.excused)}</b><span>مستأذن</span></div>
    <div class="kpi"><b>${n(unmarked)}</b><span>لم يُحضَّر</span></div>
    <div class="kpi"><b>${n(out)}/${n(c.present)}</b><span>انصرفوا</span></div>
  </div>
  <div class="card"><div class="prac-h"><h2 style="flex:1">كشف الحضور</h2>${unmarked ? `<button class="btn gold sm" data-act="att-all">تسجيل غير المحضَّرين حاضرين</button>` : ''}</div>
    <div class="att-mode"><label for="att-mode"><b>فترة الحضور عند التحضير</b></label>
      <select id="att-mode" data-act-change="att-mode">${[['', 'تلقائي حسب وقت التحضير'], ['30', '⭐ حضور مبكر (30)'], ['20', 'فترة العصر (20)'], ['10', 'فترة المغرب (10)']].map(([v, t]) => `<option value="${v}" ${String(S.attMode || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <span class="hint">${S.attMode ? `كل طالب تسجّله «حاضر» الآن يُعطى ${n(S.attMode)} (${PTS[S.attMode]}).` : 'تُحسب من وقت ضغطك على «حاضر». التحضير لأسبوع سابق يُعطى 30 ما لم تختر فترة.'}</span></div>
    ${list.length ? `<div class="search-row"><input type="search" id="att-q" placeholder="🔍 ابحث باسم الطالب أو رقم هويته" value="${h(PG.q || '')}" autocomplete="off"><span class="hint" id="att-q-count"></span></div>` : ''}
    <p class="sub">درجة الحضور تُحسب تلقائيًا من وقت التحضير: <b>مبكر 30</b> · <b>العصر 20</b> · <b>المغرب 10</b>، ويمكن تعديلها من عمود «الدرجة». والانصراف قبل فترة المغرب يخصم 10، وقبل فترة العصر 20.</p>
    ${admin && c.present ? `<div class="checkout-bar"><label class="check"><input type="checkbox" data-act-change="sel-all" ${PG.sel.size && PG.sel.size === list.filter(s => att[s.id] === 'present').length ? 'checked' : ''}> تحديد كل الحاضرين</label>
      <span class="hint">${n(PG.sel.size)} محدد</span>
      <label class="field-inline">وقت الانصراف <input type="time" id="co-time" value="${PG.coTime || nowHM()}"></label>
      <button class="btn sm" data-act="checkout" ${PG.sel.size ? '' : 'disabled'}>تسجيل انصراف المحددين</button></div>` : ''}
    ${list.length ? `<div class="scroll"><table><thead><tr>${admin ? '<th style="width:40px"></th>' : ''}<th>الطالب</th><th>الحضور</th><th>الدرجة</th><th>الانصراف</th><th>الحالة</th></tr></thead><tbody>
    ${list.map(s => { const m = PG.meth[s.id] || {}, pres = att[s.id] === 'present';
      return `<tr data-sid="${s.id}">${admin ? `<td>${pres ? `<input type="checkbox" class="row-chk" data-act-change="sel" data-sid="${s.id}" ${PG.sel.has(s.id) ? 'checked' : ''} aria-label="تحديد ${h(s.full_name)}">` : ''}</td>` : ''}
      <td><b>${h(s.full_name)}</b><div class="hint">${h(s.school || '')}${m.method === 'self' && pres ? ' · 📍 حضّر نفسه' : ''}</div>${!inWeek(s.id, w, att[s.id]) ? `<div class="hint warn-t" title="انضم بعد هذا الأسبوع، فلا يُحتسب عليه ما لم تحضّره">🆕 انضم ${s.joined_on ? fmtDate(s.joined_on) : 'لاحقًا'}</div>` : ''}</td>
      <td>${pres && m.marked_at ? `<span class="time">${fmtTime(m.marked_at)}</span>${m.early ? ' ' + EARLY : ''}` : '<span class="hint">—</span>'}</td>
      <td>${pres ? ptsSel(s) : '<span class="hint">—</span>'}</td>
      <td>${pres && m.checkout_at ? `<span class="time">${fmtTime(m.checkout_at)}</span>${m.leave_penalty ? ` <span class="chip bad" title="انصراف قبل نهاية اللقاء">−${n(m.leave_penalty)}</span>` : ''}${admin ? ` <button class="linkish" data-act="co-clear" data-sid="${s.id}" title="إلغاء الانصراف">✕</button>` : ''}` : '<span class="hint">—</span>'}</td>
      <td><div class="seg3">${['present', 'absent', 'excused'].map(st => `<button class="${st}" aria-pressed="${att[s.id] === st}" data-act="att" data-sid="${s.id}" data-st="${st}">${ATT[st]}</button>`).join('')}</div></td></tr>`; }).join('')}
    <tr class="att-none" hidden><td colspan="${admin ? 6 : 5}" class="empty">لا يوجد طالب بهذا الاسم.</td></tr>
    </tbody></table></div>` : '<div class="empty">لا يوجد طلاب مفعّلون بعد.</div>'}
  </div>
  <div class="card"><h2>رفع كشف التحضير الورقي</h2><p class="sub">صورة أو ملف PDF لكشف الحضور الموقّع للقاء هذا الأسبوع.</p>
    <div class="actions" style="margin-top:0"><input type="file" id="sheet-file" accept="image/*,application/pdf"><button class="btn sm" data-act="sheet-up">رفع الكشف</button></div>
    ${sheets.length ? sheets.map(sh => `<div class="row-line"><div class="grow">${h(sh.file_name || 'كشف')}<div class="hint">${fmtDate(sh.created_at.slice(0, 10))}${sh.uploaded_by ? ' — ' + h(staffName(sh.uploaded_by)) : ''}</div></div><button class="btn ghost sm" data-act="file" data-b="sheets" data-p="${h(sh.file_path)}">فتح</button></div>`).join('') : '<p class="hint">لم يُرفع كشف لهذا الأسبوع.</p>'}
  </div>`;
  filterAttendance();
  const qi = $('att-q');
  if (qi) qi.addEventListener('input', e => { PG.q = e.target.value; filterAttendance(); });
}
function filterAttendance() {
  const rows = [...document.querySelectorAll('#main tr[data-sid]')]; if (!rows.length) return;
  const byId = new Map(PG.list.map(x => [x.id, x])); let shown = 0;
  rows.forEach(r => { const ok = matchName(byId.get(r.dataset.sid), PG.q); r.hidden = !ok; if (ok) shown++; });
  const none = document.querySelector('#main .att-none'); if (none) none.hidden = shown > 0;
  const c = $('att-q-count'); if (c) c.textContent = PG.q && PG.q.trim() ? `${n(shown)} من ${n(rows.length)}` : '';
}
const ATT_SEL = 'student_id,status,method,distance_m,marked_at,early,points,checkout_at,leave_penalty';

/* ---------- تصدير كشوف الحضور لكل الأسابيع (Excel / PDF) ---------- */
async function attExportData() {
  const [weeks, students, att] = await Promise.all([loadWeeks(), loadStudents(), q(sb.from('attendance').select('week_id,' + ATT_SEL).range(0, 19999))]);
  if (!S.staff || !S.staff.length) await loadStaff();
  const byW = {}; att.forEach(a => { (byW[a.week_id] = byW[a.week_id] || {})[a.student_id] = a; });
  const ws = weeks.filter(w => started(w) || byW[w.id]).sort((a, b) => a.id - b.id);
  const has = new Set(att.map(a => a.student_id));
  const list = scoped(students).filter(s => s.status === 'active' || has.has(s.id));
  const ptsOf = a => a && a.status === 'present' ? Math.max(0, (a.points || 30) - (a.leave_penalty || 0)) : 0;
  const tot = s => { const t = { present: 0, absent: 0, excused: 0, none: 0, pts: 0, n: 0 };
    ws.forEach(w => { const a = (byW[w.id] || {})[s.id]; if (!inWeek(s.id, w, a)) return; t.n++; if (a && t[a.status] !== undefined) t[a.status]++; else t.none++; t.pts += ptsOf(a); });
    t.rate = t.n ? Math.round(t.present / t.n * 100) : 0; return t; };
  const pre = (s, w) => !inWeek(s.id, w, (byW[w.id] || {})[s.id]);
  const scope = S.me.role === 'specialist' && S.onlyMine ? 'طلاب ' + S.me.full_name : 'جميع الطلاب';
  return { ws, list, byW, ptsOf, tot, scope, pre };
}
const attMethod = a => !a ? '' : a.method === 'self' ? 'حضّر نفسه (الموقع)' : 'الأخصائي / المدير';
async function exportAttXlsx(btn) {
  await busy(btn, async () => {
    if (!window.XLSX) throw new Error('تعذّر تحميل مكتبة Excel، أعد تحميل الصفحة وحاول مجددًا.');
    const { ws, list, byW, ptsOf, tot, pre } = await attExportData();
    const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    const sum = [['م', 'الطالب', 'رقم الهوية', 'المدرسة', 'الصف', 'الأخصائي', 'تاريخ الانضمام', ...ws.map(w => `الأسبوع ${w.id}`), 'حضور', 'غياب', 'مستأذن', 'لم يُحضَّر', 'نسبة الحضور', 'درجات الحضور']];
    list.forEach((s, i) => { const t = tot(s);
      sum.push([i + 1, s.full_name, s.username || '', s.school || '', s.grade || '', staffName(s.specialist_id), s.joined_on ? fmtDate(s.joined_on) : '', ...ws.map(w => { const a = (byW[w.id] || {})[s.id]; return pre(s, w) ? 'قبل الانضمام' : a ? ATT[a.status] || a.status : '—'; }), t.present, t.absent, t.excused, t.none, t.rate + '%', t.pts]); });
    const sh = XLSX.utils.aoa_to_sheet(sum);
    sh['!cols'] = [{ wch: 5 }, { wch: 30 }, { wch: 13 }, { wch: 24 }, { wch: 10 }, { wch: 22 }, { wch: 14 }, ...ws.map(() => ({ wch: 11 })), { wch: 7 }, { wch: 7 }, { wch: 8 }, { wch: 10 }, { wch: 11 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, sh, 'ملخص كل الأسابيع');
    ws.forEach(w => {
      const m = byW[w.id] || {}, c = { present: 0, absent: 0, excused: 0 };
      const rows = [['م', 'الطالب', 'رقم الهوية', 'المدرسة', 'الصف', 'الحالة', 'وقت الحضور', 'مبكر', 'الدرجة', 'وقت الانصراف', 'خصم الانصراف', 'طريقة التحضير']];
      list.filter(s => !pre(s, w)).forEach((s, i) => { const a = m[s.id], pres = a && a.status === 'present'; if (a && c[a.status] !== undefined) c[a.status]++;
        rows.push([i + 1, s.full_name, s.username || '', s.school || '', s.grade || '', a ? ATT[a.status] || a.status : 'لم يُحضَّر',
          pres && a.marked_at ? fmtTime(a.marked_at) : '', pres && a.early ? 'نعم' : '', pres ? ptsOf(a) : '', pres && a.checkout_at ? fmtTime(a.checkout_at) : '', pres && a.leave_penalty ? -a.leave_penalty : '', attMethod(a)]); });
      const nw = list.filter(s => !pre(s, w)).length;
      rows.push([], ['', `الأسبوع ${w.id} — ${w.title || ''} — ${fmtDate(w.meeting_date)}`], ['', `حاضر: ${c.present}`, `غائب: ${c.absent}`, `مستأذن: ${c.excused}`, `لم يُحضَّر: ${nw - c.present - c.absent - c.excused}`]);
      const x = XLSX.utils.aoa_to_sheet(rows);
      x['!cols'] = [{ wch: 5 }, { wch: 30 }, { wch: 13 }, { wch: 24 }, { wch: 10 }, { wch: 11 }, { wch: 11 }, { wch: 6 }, { wch: 7 }, { wch: 12 }, { wch: 12 }, { wch: 20 }];
      XLSX.utils.book_append_sheet(wb, x, `الأسبوع ${w.id}`);
    });
    XLSX.writeFile(wb, `كشوف-الحضور-${C.PROGRAM_NAME}-كل-الأسابيع.xlsx`.replace(/\s+/g, '-'));
  }, 'تم تنزيل ملف Excel.');
}
async function printAttAll(btn) {
  let html = '';
  await busy(btn, async () => {
    const { ws, list, byW, ptsOf, tot, scope, pre } = await attExportData();
    const mark = (a, s, w) => pre(s, w) ? '<span class="ap-n">·</span>' : !a ? '<span class="ap-n">—</span>' : a.status === 'present' ? '<span class="ap-p">✓</span>' : a.status === 'absent' ? '<span class="ap-a">غ</span>' : '<span class="ap-e">م</span>';
    const head = (t, sub) => `<div class="ap-head"><img src="assets/program-logo-color.png" alt=""><div class="grow"><h2>${h(t)}</h2><p>${h(sub)}</p></div><img src="assets/association-logo.png" alt=""></div>`;
    const made = `${scope} · ${n(list.length)} طالب · صدر في ${fmtDate(todayStr())}`;
    html = `<section class="ap-page ap-land">${head('كشوف الحضور — ملخص كل الأسابيع', made)}
      <p class="ap-leg"><span class="ap-p">✓</span> حاضر · <span class="ap-a">غ</span> غائب · <span class="ap-e">م</span> مستأذن · <span class="ap-n">—</span> لم يُحضَّر · <span class="ap-n">·</span> قبل انضمام الطالب (لا يُحتسب)</p>
      <table class="ap-t"><thead><tr><th>م</th><th>الطالب</th><th>المدرسة</th>${ws.map(w => `<th class="ap-c">أ${w.id}</th>`).join('')}<th class="ap-c">حضور</th><th class="ap-c">غياب</th><th class="ap-c">نسبة</th><th class="ap-c">الدرجات</th></tr></thead><tbody>
      ${list.map((s, i) => { const t = tot(s); return `<tr><td class="ap-c">${n(i + 1)}</td><td><b>${h(s.full_name)}</b></td><td>${h(s.school || '')}</td>${ws.map(w => `<td class="ap-c">${mark((byW[w.id] || {})[s.id], s, w)}</td>`).join('')}<td class="ap-c">${n(t.present)}</td><td class="ap-c">${n(t.absent)}</td><td class="ap-c">${n(t.rate)}%</td><td class="ap-c">${n(t.pts)}</td></tr>`; }).join('')}
      </tbody></table></section>`
    + ws.map(w => { const m = byW[w.id] || {}, c = { present: 0, absent: 0, excused: 0 }, wl = list.filter(s => !pre(s, w)); wl.forEach(s => { const a = m[s.id]; if (a && c[a.status] !== undefined) c[a.status]++; });
      return `<section class="ap-page">${head(`كشف حضور الأسبوع ${w.id}${w.title ? ' — ' + w.title : ''}`, `لقاء ${fmtDate(w.meeting_date)} · ${scope}`)}
      <div class="ap-sum"><span>حاضر <b>${n(c.present)}</b></span><span>غائب <b>${n(c.absent)}</b></span><span>مستأذن <b>${n(c.excused)}</b></span><span>لم يُحضَّر <b>${n(wl.length - c.present - c.absent - c.excused)}</b></span></div>
      <table class="ap-t"><thead><tr><th>م</th><th>الطالب</th><th>المدرسة</th><th class="ap-c">الحالة</th><th class="ap-c">وقت الحضور</th><th class="ap-c">الدرجة</th><th class="ap-c">الانصراف</th></tr></thead><tbody>
      ${wl.map((s, i) => { const a = m[s.id], pres = a && a.status === 'present';
        return `<tr><td class="ap-c">${n(i + 1)}</td><td><b>${h(s.full_name)}</b></td><td>${h(s.school || '')}</td><td class="ap-c">${a ? `<span class="${pres ? 'ap-p' : a.status === 'absent' ? 'ap-a' : 'ap-e'}">${ATT[a.status] || ''}</span>` : '<span class="ap-n">لم يُحضَّر</span>'}</td>
        <td class="ap-c">${pres && a.marked_at ? fmtTime(a.marked_at) + (a.early ? ' ⭐' : '') : ''}</td><td class="ap-c">${pres ? n(ptsOf(a)) : ''}</td><td class="ap-c">${pres && a.checkout_at ? fmtTime(a.checkout_at) + (a.leave_penalty ? ` (−${n(a.leave_penalty)})` : '') : ''}</td></tr>`; }).join('')}
      </tbody></table>
      <div class="ap-sign"><span>اسم الأخصائي: ............................................</span><span>التوقيع: ............................</span></div></section>`; }).join('');
  });
  if (!html) return;
  let box = $('att-print'); if (box) box.remove();
  box = document.createElement('div'); box.id = 'att-print'; box.dir = 'rtl'; box.innerHTML = html; document.body.appendChild(box);
  document.body.classList.add('att-printing');
  const imgs = [...box.querySelectorAll('img')];
  await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 5000); })));
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const done = () => { document.body.classList.remove('att-printing'); const b = $('att-print'); if (b) b.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}
/* فترة الحضور المختارة في التحضير اليدوي (فارغة = تلقائي من الوقت) */
const modePts = st => st === 'present' && S.attMode ? { points: +S.attMode, early: +S.attMode === 30 } : { points: null };
async function markAttendance(btn) {
  const sid = btn.dataset.sid, st = btn.dataset.st;
  if (PG.att[sid] === st) return;
  await busy(btn, async () => {
    const r = await q(sb.from('attendance').upsert({ week_id: PG.w.id, student_id: sid, status: st, method: 'staff', distance_m: null, ...modePts(st), marked_by: S.me.id, marked_at: new Date().toISOString() }).select(ATT_SEL));
    PG.att[sid] = st; PG.meth[sid] = (r && r[0]) || { method: 'staff' }; PG.sel.delete(sid); drawAttendance($('main'), S.weeks);
  });
}
async function markAllPresent(btn) {
  const rows = PG.list.filter(s => !PG.att[s.id]).map(s => ({ week_id: PG.w.id, student_id: s.id, status: 'present', method: 'staff', ...modePts('present'), marked_by: S.me.id, marked_at: new Date().toISOString() }));
  if (!rows.length) return;
  await busy(btn, async () => { const r = await q(sb.from('attendance').upsert(rows).select(ATT_SEL)); (r || []).forEach(x => { PG.att[x.student_id] = 'present'; PG.meth[x.student_id] = x; }); drawAttendance($('main'), S.weeks); }, 'سُجّل الحضور.');
}
async function checkoutSelected(btn) {
  const ids = [...PG.sel]; if (!ids.length) return;
  const tm = val('co-time') || nowHM();
  PG.coTime = tm;
  const at = new Date(`${PG.w.meeting_date}T${tm}:00+03:00`).toISOString();
  await busy(btn, async () => {
    await q(sb.rpc('admin_checkout', { p_week: PG.w.id, p_students: ids, p_at: at }));
    PG.sel.clear(); await PG.reload();
  }, `سُجّل انصراف ${n(ids.length)} طالب.`);
}
async function uploadSheet(btn) {
  const file = $('sheet-file').files[0];
  if (!file) return toast('اختر صورة الكشف أو ملف PDF أولًا.', true);
  if (file.size > 10 * 1024 * 1024) return toast('الملف أكبر من 10 ميجابايت.', true);
  await busy(btn, async () => {
    const path = `w${PG.w.id}/${Date.now()}.${safeExt(file.name)}`;
    await q(sb.storage.from('sheets').upload(path, file, { contentType: file.type || undefined }));
    await q(sb.from('attendance_sheets').insert({ week_id: PG.w.id, file_path: path, file_name: file.name.slice(0, 120), uploaded_by: S.me.id }));
    await PG.reload();
  }, 'رُفع كشف التحضير.');
}

/* ---------- لوحة المتابعة والطلاب ---------- */
async function staffData() {
  const [weeks, students, subs, att] = await Promise.all([loadWeeks(), loadStudents(), loadSubsMeta(), loadAtt()]);
  if (!S.staff.length) await loadStaff();
  const ix = indexData(subs, att);
  const list = scoped(students);
  const rows = list.map(s => ({ s, pr: progress(s.id, weeks, ix) }));
  return { weeks, students, subs, att, ix, list, rows };
}
async function renderStaffHome() {
  const main = shell('home');
  try {
    const d = await staffData(); const cw = currentWeek(d.weeks);
    const ids = new Set(d.list.map(s => s.id));
    const pending = d.subs.filter(s => s.status === 'pending' && ids.has(s.student_id)).length;
    const active = d.list.filter(s => s.status === 'active');
    const marked = active.filter(s => d.ix.at.has(s.id + '|' + cw.id)).length;
    const flagged = d.rows.filter(r => r.pr.flag !== 'ok' && r.s.status === 'active').sort((a, b) => (b.pr.flag === 'exclude') - (a.pr.flag === 'exclude'));
    const cwSubs = d.subs.filter(s => s.week_id === cw.id && ids.has(s.student_id) && s.status !== 'rejected').length;
    main.innerHTML = `
    ${pwBanner()}
    <div ${heroAttr(dayIdx() + 4)}><div class="grow"><h1>لوحة المتابعة</h1><p>الأسبوع ${cw.id}: ${h(cw.title)} — ${fmtDate(cw.meeting_date)}</p></div>${S.me.role === 'specialist' ? scopeToggle() : ''}</div>
    <div class="kpis">
      <div class="kpi hero"><b>${n(active.length)}</b><span>طالب مفعّل</span></div>
      <div class="kpi"><b>${n(marked)}/${n(active.length)}</b><span>محضَّر في الأسبوع ${cw.id}</span></div>
      <div class="kpi"><b>${n(cwSubs)}/${n(active.length * 3)}</b><span>ممارسات الأسبوع ${cw.id}</span></div>
      <div class="kpi"><b>${n(pending)}</b><span>بانتظار المراجعة</span></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>مهام سريعة</h2><div class="actions">
        ${S.me.role === 'observer' ? `<a class="btn" href="#/specialists">متابعة الأخصائيين</a>
        <a class="btn gold" href="#/students">الطلاب</a>
        <a class="btn ghost" href="#/reports">التقارير</a>` : `<a class="btn" href="#/attendance/${cw.id}">تحضير لقاء الأسبوع ${cw.id}</a>
        <a class="btn gold" href="#/review">مراجعة ${n(pending)} ممارسة</a>
        <a class="btn ghost" href="#/reports">التقارير</a>`}</div></div>
      <div class="card"><h2>طلاب يحتاجون متابعة</h2>
        ${flagged.length ? flagged.slice(0, 8).map(r => `<div class="row-line"><div class="grow"><a href="#/student/${r.s.id}"><b>${h(r.s.full_name)}</b></a><div class="hint">غياب ${n(r.pr.absences)} — ممارسات غير منفّذة ${n(r.pr.missing)}</div></div><span class="chip ${r.pr.flag}">${FLAG[r.pr.flag]}</span></div>`).join('') : '<div class="empty">جميع الطلاب منتظمون.</div>'}
      </div>
    </div>`;
  } catch (e) { fail(main, e); }
}
async function renderStudents() {
  const main = shell('students');
  try {
    const d = await staffData();
    PG = { rows: d.rows.sort((a, b) => b.pr.total - a.pr.total), term: PG.term || '' };
    const draw = () => {
      const rows = PG.rows.filter(r => matchName(r.s, PG.term));
      $('st-body').innerHTML = rows.length ? rows.map(r => `<tr class="click" data-go="#/student/${r.s.id}"><td><b>${h(r.s.full_name)}</b><div class="hint">${h(r.s.school || '')}</div></td>
        <td>${h(staffName(r.s.specialist_id) || '—')}</td><td>${n(r.pr.presents)}/${n(r.pr.startedWeeks)}</td><td>${n(r.pr.approved)}</td><td>${n(r.pr.missing)}</td>
        <td class="num">${n(r.pr.total)}</td><td>${r.s.status === 'excluded' ? '<span class="chip exclude">مستبعد</span>' : `<span class="chip ${r.pr.flag}">${FLAG[r.pr.flag]}</span>`}</td></tr>`).join('')
        : `<tr><td colspan="7" class="empty">لا يوجد طلاب.</td></tr>`;
    };
    main.innerHTML = `<div class="head"><div class="grow"><h1>الطلاب</h1><p>${n(d.rows.length)} طالب</p></div>
      <input type="search" id="st-q" placeholder="ابحث بالاسم أو الجوال" value="${h(PG.term)}" style="max-width:260px">${S.me.role === 'specialist' ? scopeToggle() : ''}</div>
      <div class="card"><div class="scroll"><table><thead><tr><th>الطالب</th><th>الأخصائي</th><th>الحضور</th><th>ممارسات مقبولة</th><th>غير منفّذة</th><th>المجموع</th><th>الحالة</th></tr></thead><tbody id="st-body"></tbody></table></div></div>`;
    draw();
    $('st-q').addEventListener('input', e => { PG.term = e.target.value; draw(); });
  } catch (e) { fail(main, e); }
}
async function renderStudentAsStaff(sid, wid) {
  const main = shell('students');
  try {
    const st = await q(sb.from('profiles').select('*').eq('id', sid).single());
    if (wid) await weekPage(main, st, wid, false); else await studentDashboard(main, st, false);
    if (!wid) PG = { reload: () => renderStudentAsStaff(sid) };
  } catch (e) { fail(main, e); }
}

/* ---------- التقارير ---------- */
const REP_TABS = [['week', '🗓️ التقرير الأسبوعي'], ['period', '📈 تقرير الفترة'], ['practices', '📋 تقرير الممارسات'], ['school', '🏫 تقرير المدرسة']];
const repTabs = () => `<div class="rep-tabs no-print" role="tablist">${REP_TABS.map(([k, t]) => `<button role="tab" aria-selected="${S.repTab === k}" class="${S.repTab === k ? 'on' : ''}" data-act="rep-tab" data-t="${k}">${t}</button>`).join('')}</div>`;
async function renderReports() {
  S.repTab = S.repTab || 'week';
  if (S.repTab === 'practices') return renderPracticeReport();
  if (S.repTab === 'week') return renderWeeklyReport();
  if (S.repTab === 'school') return renderSchoolReport();
  return renderPeriodReport();
}
const schoolKey = s => { const v = String(s.school || '').trim(); return !v ? 'غير محددة' : v === OTHER ? 'أخرى (لم يُكتب اسمها)' : v; };
async function renderSchoolReport() {
  const main = shell('reports');
  try {
    const d = await staffData();
    const startedW = d.weeks.filter(started);
    PG.from = PG.from || 1; PG.to = PG.to || (startedW.length ? startedW[startedW.length - 1].id : 1);
    const range = d.weeks.filter(w => w.id >= PG.from && w.id <= PG.to);
    const dueN = range.filter(practicesDue).length;
    const active = d.list.filter(s => s.status === 'active');
    const stat = list => {
      const rows = list.map(s => ({ s, pr: progress(s.id, range, d.ix), all: progress(s.id, d.weeks, d.ix) }));
      const pres = rows.reduce((a, r) => a + r.pr.presents, 0), abs = rows.reduce((a, r) => a + r.pr.absences, 0);
      const sub = rows.reduce((a, r) => a + r.pr.submitted, 0), ok = rows.reduce((a, r) => a + r.pr.approved, 0);
      const tot = rows.reduce((a, r) => a + r.pr.total, 0);
      return { rows, pres, abs, sub, ok, expected: rows.reduce((a, r) => a + r.pr.due, 0) * KINDS.length, avg: list.length ? tot / list.length : 0, flags: rows.filter(r => r.all.flag !== 'ok').length };
    };
    const groups = {}; active.forEach(s => (groups[schoolKey(s)] = groups[schoolKey(s)] || []).push(s));
    const names = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || a.localeCompare(b, 'ar'));
    if (PG.school && !groups[PG.school]) PG.school = '';
    const cur = PG.school || '';
    const opt = c => d.weeks.map(w => `<option value="${w.id}" ${w.id === c ? 'selected' : ''}>الأسبوع ${w.id}</option>`).join('');
    const rangeTxt = PG.from === PG.to ? `الأسبوع ${PG.from}` : `من الأسبوع ${PG.from} إلى الأسبوع ${PG.to}`;
    const ctrls = `<label class="no-print">المدرسة <select data-act-change="sr-school" style="min-width:180px"><option value="">🏫 كل المدارس (مقارنة)</option>${names.map(k => `<option value="${h(k)}" ${k === cur ? 'selected' : ''}>${h(k)} (${n(groups[k].length)})</option>`).join('')}</select></label>
      <label class="no-print">من <select data-act-change="rep-from">${opt(PG.from)}</select></label>
      <label class="no-print">إلى <select data-act-change="rep-to">${opt(PG.to)}</select></label>
      ${S.me.role === 'specialist' ? `<span class="no-print">${scopeToggle()}</span>` : ''}
      <button class="btn ghost sm no-print" data-act="csv">تصدير Excel</button><button class="btn sm no-print" data-act="print">طباعة / PDF</button>`;
    const brand = title => `<div class="print-only sr-brand"><img src="assets/association-logo.png" alt=""><div class="grow"><b>${h(title)}</b><div class="hint">برنامج ${h(C.PROGRAM_NAME)} — ${h(C.ORG_NAME)} — ${rangeTxt} — صدر في ${fmtDate(new Date().toISOString().slice(0, 10))}</div></div></div>`;
    const fname = t => `تقرير-${t}-${C.PROGRAM_NAME}-الأسابيع-${PG.from}-${PG.to}`.replace(/\s+/g, '-') + '.csv';

    if (!cur) {
      const all = names.map(k => ({ k, n: groups[k].length, ...stat(groups[k]) })).sort((a, b) => b.avg - a.avg);
      PG.csv = () => downloadCSV(fname('المدارس'), [['المدرسة', 'عدد الطلاب', 'نسبة الحضور', 'ممارسات منفّذة', 'المطلوب', 'نسبة التنفيذ', 'مقبولة', 'متوسط النقاط', 'عليهم إنذار'],
        ...all.map(x => [x.k, x.n, pct(x.pres, x.pres + x.abs) + '%', x.sub, x.expected, pct(x.sub, x.expected) + '%', x.ok, Math.round(x.avg), x.flags])]);
      main.innerHTML = repTabs() + brand('تقرير المدارس — مقارنة') + `
      <div class="head"><div class="grow"><h1>تقرير المدرسة</h1><p>${rangeTxt} — عدد المدارس ${n(names.length)}، عدد الطلاب ${n(active.length)}. اختر مدرسة لعرض تقرير طلابها.</p></div>${ctrls}</div>
      ${names.length ? `<div class="card"><h2>مقارنة المدارس</h2><div class="scroll"><table class="sr-table"><thead><tr><th>المدرسة</th><th>الطلاب</th><th>الحضور</th><th>تنفيذ الممارسات</th><th>متوسط النقاط</th><th>عليهم إنذار</th><th class="no-print"></th></tr></thead><tbody>
        ${all.map(x => `<tr class="click" data-act="sr-pick" data-k="${h(x.k)}"><td><b>${h(x.k)}</b></td><td class="num">${n(x.n)}</td>
          <td><div class="sr-m"><span class="meter"><i style="width:${pct(x.pres, x.pres + x.abs)}%"></i></span><b>${x.pres + x.abs ? pct(x.pres, x.pres + x.abs) + '٪' : '—'}</b></div></td>
          <td><div class="sr-m"><span class="meter"><i class="gold" style="width:${pct(x.sub, x.expected)}%"></i></span><b>${x.expected ? pct(x.sub, x.expected) + '٪' : '—'}</b></div></td>
          <td class="num">${n(Math.round(x.avg))}</td><td>${x.flags ? `<span class="chip warn">${n(x.flags)}</span>` : '<span class="chip ok">لا يوجد</span>'}</td><td class="no-print"><span class="btn ghost sm">عرض الطلاب ←</span></td></tr>`).join('')}
      </tbody></table></div></div>` : '<div class="card"><div class="empty">لا يوجد طلاب مفعّلون بعد.</div></div>'}`;
      return;
    }

    const st = stat(groups[cur]);
    const rows = st.rows.sort((a, b) => b.pr.total - a.pr.total);
    const marked = st.pres + st.abs;
    PG.csv = () => downloadCSV(fname(cur), [['الترتيب', 'الطالب', 'الصف', 'الجوال', 'الأخصائي', 'الحضور', 'الغياب', 'ممارسات منفّذة', 'مقبولة', 'غير منفّذة', 'النقاط', 'الحالة'],
      ...rows.map((r, i) => [i + 1, r.s.full_name, r.s.grade || '', r.s.phone || '', staffName(r.s.specialist_id), r.pr.presents, r.pr.absences, r.pr.submitted, r.pr.approved, r.pr.missing, r.pr.total, FLAG[r.all.flag]])]);
    const perWeek = range.map(w => { const a = groups[cur].map(s => d.ix.at.get(s.id + '|' + w.id)); return { w, p: a.filter(x => x === 'present').length, m: a.filter(Boolean).length }; });
    const missing = rows.filter(r => r.pr.missing > 0).sort((a, b) => b.pr.missing - a.pr.missing);
    main.innerHTML = repTabs() + brand('تقرير طلاب ' + cur) + `
    <div class="head"><div class="grow"><h1>🏫 ${h(cur)}</h1><p>${rangeTxt} — ${n(rows.length)} طالب</p></div>${ctrls}</div>
    <div class="kpis">
      <div class="kpi hero"><b>${marked ? pct(st.pres, marked) + '٪' : '—'}</b><span>نسبة الحضور</span></div>
      <div class="kpi"><b>${n(st.sub)}/${n(st.expected)}</b><span>ممارسات منفّذة من المطلوب</span></div>
      <div class="kpi"><b>${n(Math.round(st.avg))}</b><span>متوسط نقاط الطالب</span></div>
      <div class="kpi"><b>${n(st.flags)}</b><span>طلاب عليهم إنذار</span></div>
    </div>
    <div class="card"><h2>طلاب المدرسة</h2><div class="scroll"><table class="sr-table"><thead><tr><th>#</th><th>الطالب</th><th>الحضور</th><th>الغياب</th><th>الممارسات</th><th>غير منفّذة</th><th>النقاط</th><th>الحالة</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr class="click" data-go="#/student/${r.s.id}"><td class="num">${n(i + 1)}</td><td><b>${h(r.s.full_name)}</b><div class="hint">${h([r.s.grade, staffName(r.s.specialist_id)].filter(Boolean).join(' — '))}</div></td>
        <td class="num">${n(r.pr.presents)}</td><td class="num">${r.pr.absences ? `<b class="bad-t">${n(r.pr.absences)}</b>` : '0'}</td>
        <td class="num">${n(r.pr.submitted)}<small class="hint"> / ${n(KINDS.length * r.pr.due)}</small>${r.pr.approved ? `<div class="hint">مقبولة ${n(r.pr.approved)}</div>` : ''}</td>
        <td class="num">${r.pr.missing ? `<b class="bad-t">${n(r.pr.missing)}</b>` : '0'}</td><td class="num"><b>${n(r.pr.total)}</b></td><td><span class="chip ${r.all.flag}">${FLAG[r.all.flag]}</span></td></tr>`).join('')}
    </tbody></table></div></div>
    <div class="grid g2">
      <div class="card"><h2>الحضور لكل أسبوع</h2><div class="bars">${perWeek.map(x => `<div class="bar-row"><span>الأسبوع ${x.w.id}</span><span class="meter"><i style="width:${pct(x.p, x.m)}%"></i></span><b>${x.m ? n(x.p) + '/' + n(x.m) : '—'}</b></div>`).join('') || '<div class="empty">لا توجد أسابيع.</div>'}</div></div>
      <div class="card"><h2>لم يكملوا ممارساتهم</h2>${missing.length ? missing.map(r => `<div class="row-line"><div class="grow"><b>${h(r.s.full_name)}</b></div><span class="chip warn">${n(r.pr.missing)} غير منفّذة</span></div>`).join('') : '<div class="empty">جميع الطلاب أكملوا ممارساتهم 👏</div>'}</div>
    </div>`;
  } catch (e) { fail(main, e); }
}
async function renderPeriodReport() {
  const main = shell('reports');
  try {
    const d = await staffData();
    const startedW = d.weeks.filter(started);
    PG.from = PG.from || 1; PG.to = PG.to || (startedW.length ? startedW[startedW.length - 1].id : 1);
    const range = d.weeks.filter(w => w.id >= PG.from && w.id <= PG.to);
    const active = d.list.filter(s => s.status === 'active'); const ids = new Set(active.map(s => s.id));
    const subs = d.subs.filter(s => ids.has(s.student_id) && s.week_id >= PG.from && s.week_id <= PG.to);
    const elig = w => active.filter(s => inWeek(s.id, w, d.ix.at.has(s.id + '|' + w.id) || KINDS.some(k => d.ix.sub.has(s.id + '|' + w.id + '|' + k.id))));
    const perWeek = range.map(w => {
      const act = elig(w);
      const att = act.map(s => d.ix.at.get(s.id + '|' + w.id));
      const present = att.filter(a => a === 'present').length, marked = att.filter(Boolean).length;
      const ws = subs.filter(s => s.week_id === w.id);
      const approved = ws.filter(s => s.status === 'approved');
      const scoreSum = act.reduce((a, s) => a + (progress(s.id, [w], d.ix).total), 0);
      return { w, n: act.length, present, marked, submitted: ws.filter(s => s.status !== 'rejected').length, approved: approved.length, avg: act.length ? scoreSum / act.length : 0 };
    });
    const totPresent = perWeek.reduce((a, x) => a + x.present, 0), totMarked = perWeek.reduce((a, x) => a + x.marked, 0);
    const expected = perWeek.filter(x => started(x.w)).reduce((a, x) => a + x.n * 3, 0);
    const submitted = subs.filter(s => s.status !== 'rejected').length, approved = subs.filter(s => s.status === 'approved').length;
    const ranked = active.map(s => ({ s, pr: progress(s.id, range, d.ix) })).sort((a, b) => b.pr.total - a.pr.total);
    const allFlags = active.map(s => ({ s, pr: progress(s.id, d.weeks, d.ix) })).filter(r => r.pr.flag !== 'ok');
    const byKind = KINDS.map(k => ({ k, sub: subs.filter(s => s.kind === k.id && s.status !== 'rejected').length, ok: subs.filter(s => s.kind === k.id && s.status === 'approved').length }));
    const opt = (cur) => d.weeks.map(w => `<option value="${w.id}" ${w.id === cur ? 'selected' : ''}>الأسبوع ${w.id}</option>`).join('');
    PG.csv = () => downloadCSV(`تقرير-${C.PROGRAM_NAME.replace(/\s+/g, '-')}-الأسابيع-${PG.from}-${PG.to}.csv`, [
      ['الترتيب', 'الطالب', 'المدرسة', 'الأخصائي', 'الحضور', 'الغياب', 'ممارسات مرفوعة', 'ممارسات مقبولة', 'غير منفّذة', 'المجموع', 'الحالة'],
      ...ranked.map((r, i) => [i + 1, r.s.full_name, r.s.school, staffName(r.s.specialist_id), r.pr.presents, r.pr.absences, r.pr.submitted, r.pr.approved, r.pr.missing, r.pr.total, FLAG[r.pr.flag]])
    ]);
    main.innerHTML = repTabs() + `
    <div class="print-only" style="align-items:center;gap:16px;margin-bottom:16px"><img src="assets/association-logo.png" alt="" style="height:50px"><div><b>تقرير برنامج ${h(C.PROGRAM_NAME)}</b><div class="hint">${h(C.ORG_NAME)} — ${fmtDate(new Date().toISOString().slice(0, 10))}</div></div></div>
    <div class="head"><div class="grow"><h1>تقرير الفترة</h1><p>من الأسبوع ${PG.from} إلى الأسبوع ${PG.to} — ${n(active.length)} طالب</p></div>
      <label class="no-print">من <select data-act-change="rep-from">${opt(PG.from)}</select></label>
      <label class="no-print">إلى <select data-act-change="rep-to">${opt(PG.to)}</select></label>
      ${S.me.role === 'specialist' ? `<span class="no-print">${scopeToggle()}</span>` : ''}
      <button class="btn ghost sm no-print" data-act="csv">تصدير Excel</button><button class="btn sm no-print" data-act="print">طباعة / PDF</button></div>
    <div class="kpis">
      <div class="kpi hero"><b>${pct(totPresent, totMarked)}٪</b><span>نسبة الحضور</span></div>
      <div class="kpi"><b>${n(submitted)}/${n(expected)}</b><span>ممارسات منفّذة من المطلوب</span></div>
      <div class="kpi"><b>${pct(approved, submitted)}٪</b><span>نسبة القبول</span></div>
      <div class="kpi"><b>${n(allFlags.length)}</b><span>طلاب عليهم إنذار</span></div>
    </div>
    <div class="grid g2">
      <div class="card"><h2>نسبة الحضور لكل أسبوع</h2><div class="bars">${perWeek.map(x => `<div class="bar-row"><span>الأسبوع ${x.w.id}</span><span class="meter"><i style="width:${pct(x.present, x.marked)}%"></i></span><b>${x.marked ? pct(x.present, x.marked) + '٪' : '—'}</b></div>`).join('')}</div></div>
      <div class="card"><h2>تنفيذ الممارسات لكل أسبوع</h2><div class="bars">${perWeek.map(x => `<div class="bar-row"><span>الأسبوع ${x.w.id}</span><span class="meter"><i class="gold" style="width:${pct(x.submitted, x.n * 3)}%"></i></span><b>${pct(x.submitted, x.n * 3)}٪</b></div>`).join('')}</div></div>
    </div>
    <div class="card"><h2>ملخص الأسابيع</h2><div class="scroll"><table><thead><tr><th>الأسبوع</th><th>الموضوع</th><th>الحضور</th><th>ممارسات منفّذة</th><th>مقبولة</th><th>متوسط الدرجة</th></tr></thead><tbody>
      ${perWeek.map(x => `<tr><td>${x.w.id}</td><td>${h(x.w.title)}<div class="hint">${fmtDate(x.w.meeting_date)}</div></td><td>${n(x.present)}/${n(x.marked)}</td><td>${n(x.submitted)}</td><td>${n(x.approved)}</td><td class="num">${n(x.avg)} من ${WEEK_MAX}</td></tr>`).join('')}
    </tbody></table></div></div>
    <div class="grid g2">
      <div class="card"><h2>الممارسات حسب النوع</h2>${byKind.map(b => `<div class="row-line"><div class="grow"><b>${b.k.name}</b><div class="hint">${b.k.day}</div></div><span class="chip">${n(b.sub)} منفّذة</span><span class="chip ok">${n(b.ok)} مقبولة</span></div>`).join('')}</div>
      <div class="card"><h2>الأعلى إنجازًا</h2>${ranked.slice(0, 10).map((r, i) => `<div class="row-line"><span class="chip">${n(i + 1)}</span><div class="grow"><b>${h(r.s.full_name)}</b><div class="hint">${h(r.s.school || '')}</div></div><b>${n(r.pr.total)}</b></div>`).join('') || '<div class="empty">لا توجد بيانات بعد.</div>'}</div>
    </div>
    <div class="card"><h2>طلاب عليهم إنذار أو مستحقون للاستبعاد</h2>
      ${allFlags.length ? `<div class="scroll"><table><thead><tr><th>الطالب</th><th>الغياب</th><th>ممارسات غير منفّذة</th><th>الحالة</th></tr></thead><tbody>${allFlags.map(r => `<tr><td>${h(r.s.full_name)}</td><td>${n(r.pr.absences)}</td><td>${n(r.pr.missing)}</td><td><span class="chip ${r.pr.flag}">${FLAG[r.pr.flag]}</span></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">لا يوجد طلاب عليهم إنذار.</div>'}
    </div>`;
  } catch (e) { fail(main, e); }
}

/* ---------- التقرير الأسبوعي ---------- */
async function renderWeeklyReport() {
  const main = shell('reports');
  try {
    const [weeks, students] = await Promise.all([loadWeeks(), loadStudents()]);
    if (!S.staff.length) await loadStaff();
    const startedW = weeks.filter(started);
    PG.wr = PG.wr || String((startedW[startedW.length - 1] || weeks[0]).id);
    const w = weeks.find(x => String(x.id) === PG.wr) || weeks[0];
    const [att, subs, fb, media, posts, sheets] = await Promise.all([
      q(sb.from('attendance').select('student_id,status,method,marked_at,early,points,leave_penalty,checkout_at').eq('week_id', w.id)),
      q(sb.from('submissions').select('student_id,kind,status,score').eq('week_id', w.id).range(0, 9999)),
      q(sb.from('feedback').select('student_id,answers').eq('type', 'day').eq('ref', String(w.id))).catch(() => []),
      q(sb.from('media_items').select('*').eq('week_id', w.id).order('created_at')).catch(() => []),
      q(sb.from('media_posts').select('*').eq('week_id', w.id).order('posted_on')).catch(() => []),
      q(sb.from('attendance_sheets').select('id').eq('week_id', w.id)).catch(() => [])
    ]);
    const recs = new Set([...att.map(a => a.student_id), ...subs.map(x => x.student_id)]);
    const list = scoped(students).filter(s => s.status === 'active' && inWeek(s.id, w, recs.has(s.id))), ids = new Set(list.map(s => s.id)), N = list.length;
    const A = new Map(att.filter(a => ids.has(a.student_id)).map(a => [a.student_id, a]));
    const Sx = new Map(subs.filter(x => ids.has(x.student_id)).map(x => [x.student_id + '|' + x.kind, x]));
    const by = st => list.filter(s => (A.get(s.id) || {}).status === st);
    const present = by('present'), absent = by('absent'), excused = by('excused'), unmarked = list.filter(s => !A.has(s.id));
    const per = v => present.filter(s => (A.get(s.id).points || 30) === v).length;
    const early = present.filter(s => A.get(s.id).early).length, leftEarly = present.filter(s => A.get(s.id).leave_penalty > 0);
    const done = st => st === 'approved' || st === 'pending';
    const kindRows = KINDS.map(k => { const st = list.map(s => (Sx.get(s.id + '|' + k.id) || {}).status || 'none');
      return { k, done: st.filter(done).length, approved: st.filter(x => x === 'approved').length, pending: st.filter(x => x === 'pending').length, redo: st.filter(x => x === 'rejected').length, none: st.filter(x => !done(x) && x !== 'rejected').length }; });
    const allDone = list.filter(s => KINDS.every(k => done((Sx.get(s.id + '|' + k.id) || {}).status))).length;
    const missing = list.map(s => ({ s, ks: KINDS.filter(k => !done((Sx.get(s.id + '|' + k.id) || {}).status)) })).filter(r => r.ks.length);
    const ratings = fb.filter(f => ids.has(f.student_id)).map(f => +(f.answers || {}).q1).filter(Boolean);
    const rAvg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    const wScore = s => { const a = A.get(s.id); let t = a && a.status === 'present' ? Math.max((a.points || 30) - (a.leave_penalty || 0), 0) : 0;
      KINDS.forEach(k => { const x = Sx.get(s.id + '|' + k.id); if (x && x.status === 'approved') t += +(x.score ?? P[k.id]); }); return t; };
    const top = list.map(s => ({ s, t: wScore(s) })).filter(r => r.t > 0).sort((a, b) => b.t - a.t).slice(0, 5);
    const photos = media.filter(m => m.kind === 'photo'), vids = media.filter(m => m.kind !== 'photo');
    const urls = {};
    if (photos.length) { try { const r = await q(sb.storage.from('media').createSignedUrls(photos.slice(0, 12).map(p => p.file_path), 3600)); (r || []).forEach(o => { if (o.signedUrl) urls[o.path] = o.signedUrl; }); } catch (e) { console.error(e); } }
    const attRate = pct(present.length, N - unmarked.length), pracRate = pct(kindRows.reduce((a, r) => a + r.done, 0), N * KINDS.length);
    const names = arr => arr.length ? arr.map(s => `<span class="wr-name">${h(s.full_name)}</span>`).join('') : '<span class="hint">لا أحد</span>';
    const kpi = (v, t, cls = '') => `<div class="wr-kpi ${cls}"><b>${v}</b><span>${t}</span></div>`;
    const bar = (v, max, cls) => `<span class="wr-bar"><i class="${cls || ''}" style="width:${max ? Math.round(v / max * 100) : 0}%"></i></span>`;
    const scopeNote = S.me.role === 'specialist' && S.onlyMine ? ' — طلابي فقط' : '';
    PG.csv = () => downloadCSV(`التقرير-الأسبوعي-الأسبوع-${w.id}.csv`, [
      ['الطالب', 'المدرسة', 'الحضور', 'وقت التحضير', 'درجة الحضور', 'الانصراف', ...KINDS.map(k => k.name), 'درجة الأسبوع'],
      ...list.map(s => { const a = A.get(s.id) || {}; return [s.full_name, s.school || '', a.status ? ATT[a.status] : 'لم يُحضَّر', a.marked_at && a.status === 'present' ? fmtTime(a.marked_at) : '', a.status === 'present' ? Math.max((a.points || 30) - (a.leave_penalty || 0), 0) : 0, a.checkout_at ? fmtTime(a.checkout_at) : '',
        ...KINDS.map(k => PST[(Sx.get(s.id + '|' + k.id) || {}).status || 'none'].t), wScore(s)]; })
    ]);
    main.innerHTML = repTabs() + `
    <div class="head no-print"><div class="grow"><h1>🗓️ التقرير الأسبوعي</h1><p>كل بيانات الأسبوع في تقرير واحد، جاهز للطباعة أو الحفظ PDF</p></div>
      <label>الأسبوع <select data-act-change="wr-week">${weeks.map(x => `<option value="${x.id}" ${x.id === w.id ? 'selected' : ''}>الأسبوع ${x.id}: ${h(x.title)}${started(x) ? '' : ' (لم يبدأ)'}</option>`).join('')}</select></label>
      ${S.me.role === 'specialist' ? scopeToggle() : ''}
      <button class="btn ghost sm" data-act="csv">تصدير Excel</button><button class="btn gold sm" data-act="wr-print">🖨️ طباعة / حفظ PDF</button></div>
    <p class="hint no-print" style="margin:-10px 0 16px">لحفظه PDF: اضغط «طباعة / حفظ PDF»، ثم اختر من «الوجهة»: <b>حفظ بتنسيق PDF</b>.</p>
    <article class="wr">
      <header class="wr-cover">
        <div class="wr-logos"><img src="assets/program-logo.png" alt="${h(C.PROGRAM_NAME)}"><img src="assets/association-logo-light.png" alt="${h(C.ORG_NAME)}"></div>
        <p class="wr-kicker">التقرير الأسبوعي${scopeNote}</p>
        <h1>الأسبوع ${n(w.id)}: ${h(w.title)}</h1>
        <p class="wr-meta">${h(w.competency || '')}${w.competency ? ' · ' : ''}لقاء الاثنين ${fmtDate(w.meeting_date)}${w.hijri_date ? ' (' + h(w.hijri_date) + ')' : ''}${w.note ? ' · ' + h(w.note) : ''}</p>
        <p class="wr-date">تاريخ الإصدار: ${fmtDate(todayStr())} · عدد الطلاب: ${n(N)}</p>
      </header>

      <section class="wr-sec"><h2><span>1</span>مؤشرات الأسبوع</h2>
        <div class="wr-kpis">
          ${kpi(N - unmarked.length ? attRate + '٪' : '—', 'نسبة الحضور', 'hero')}
          ${kpi(`${n(present.length)}/${n(N)}`, 'الحاضرون')}
          ${kpi(n(early), '⭐ حضور مبكر')}
          ${kpi(n(absent.length + excused.length), 'غائب أو مستأذن')}
          ${kpi(pracRate + '٪', 'تنفيذ الممارسات', 'hero gold')}
          ${kpi(`${n(allDone)}/${n(N)}`, 'أنجزوا الممارسات الثلاث')}
          ${kpi(rAvg ? n(Math.round(rAvg * 10) / 10) + ' من 5' : '—', `تقييم الطلاب للقاء${ratings.length ? ' (' + n(ratings.length) + ')' : ''}`)}
          ${kpi(n(photos.length + vids.length) + ' · ' + n(posts.length), 'وسائط · منشورات')}
        </div></section>

      <section class="wr-sec"><h2><span>2</span>الحضور والانصراف</h2>
        <div class="wr-grid2">
          <div class="wr-box"><h3>الحاضرون حسب وقت الوصول</h3>
            <div class="wr-row"><span>⭐ مبكر (30)</span>${bar(per(30), present.length, 'gold')}<b>${n(per(30))}</b></div>
            <div class="wr-row"><span>فترة العصر (20)</span>${bar(per(20), present.length)}<b>${n(per(20))}</b></div>
            <div class="wr-row"><span>فترة المغرب (10)</span>${bar(per(10), present.length, 'gray')}<b>${n(per(10))}</b></div>
            <p class="hint" style="margin:8px 0 0">انصراف قبل نهاية اللقاء: ${n(leftEarly.length)} · كشف ورقي مرفوع: ${sheets.length ? 'نعم' : 'لا'}</p></div>
          <div class="wr-box"><h3>الغائبون (${n(absent.length)})</h3><div class="wr-names">${names(absent)}</div>
            <h3 style="margin-top:12px">المستأذنون (${n(excused.length)})</h3><div class="wr-names">${names(excused)}</div>
            ${unmarked.length ? `<h3 style="margin-top:12px">لم يُحضَّروا (${n(unmarked.length)})</h3><div class="wr-names">${names(unmarked)}</div>` : ''}</div>
        </div></section>

      <section class="wr-sec"><h2><span>3</span>الممارسات القيادية</h2>
        <div class="scroll"><table class="wr-table"><thead><tr><th>الممارسة</th><th>نفّذوا</th><th>مقبولة</th><th>بانتظار المراجعة</th><th>مطلوب إعادتها</th><th>لم ينفّذوا</th></tr></thead><tbody>
        ${kindRows.map(r => `<tr><td><b>${r.k.name}</b><div class="hint">${r.k.day}</div></td><td><div class="wr-cell">${bar(r.done, N, 'gold')}<b>${n(r.done)}/${n(N)}</b></div></td><td>${n(r.approved)}</td><td>${n(r.pending)}</td><td>${n(r.redo)}</td><td>${n(r.none)}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="wr-box" style="margin-top:12px"><h3>لم يُكملوا ممارسات الأسبوع (${n(missing.length)})</h3>
          ${missing.length ? `<div class="wr-miss">${missing.map(r => `<div><b>${h(r.s.full_name)}</b><span>${r.ks.length === KINDS.length ? 'الممارسات الثلاث' : r.ks.map(k => k.name).join('، ')}</span></div>`).join('')}</div>` : '<p class="hint" style="margin:0">الجميع أكمل ممارسات الأسبوع ✅</p>'}</div></section>

      <section class="wr-sec"><h2><span>4</span>الأعلى إنجازًا هذا الأسبوع</h2>
        ${top.length ? `<div class="wr-top">${top.map((r, i) => `<div class="wr-top-i ${i === 0 ? 'first' : ''}"><span>${n(i + 1)}</span><div><b>${h(r.s.full_name)}</b><small>${h(r.s.school || '')}</small></div><em>${n(r.t)}<small> من ${WEEK_MAX}</small></em></div>`).join('')}</div>` : '<p class="hint">لا توجد درجات لهذا الأسبوع بعد.</p>'}</section>

      <section class="wr-sec"><h2><span>5</span>صور اللقاء</h2>
        ${photos.length ? `<div class="wr-photos">${photos.slice(0, 12).map(p => urls[p.file_path] ? `<figure><img src="${h(urls[p.file_path])}" alt="${h(p.title || 'صورة من اللقاء')}" loading="eager" onerror="this.closest('figure').remove()">${p.title ? `<figcaption>${h(p.title)}</figcaption>` : ''}</figure>` : '').join('')}</div>
          ${photos.length > 12 ? `<p class="hint">وأكثر: ${n(photos.length - 12)} صورة أخرى في صفحة الوسائط.</p>` : ''}` : '<p class="hint">لم تُرفع صور لهذا الأسبوع. ارفعها من صفحة 📷 الوسائط، واختر الأسبوع.</p>'}
        ${vids.length ? `<p class="hint" style="margin-top:8px">🎬 مقاطع: ${n(vids.length)}${vids.filter(v => v.title).length ? ' — ' + vids.filter(v => v.title).map(v => h(v.title)).join('، ') : ''}</p>` : ''}</section>

      <section class="wr-sec"><h2><span>6</span>النشر الإعلامي</h2>
        ${posts.length ? `<div class="wr-posts">${posts.map(p => `<a class="wr-post" href="${h(p.url)}" target="_blank" rel="noopener"><span class="plat ${p.platform}">${PLAT[p.platform].ico}</span><div><b>${h(p.title || 'منشور على ' + PLAT[p.platform].name)}</b><small>${PLAT[p.platform].name} · ${fmtDate(p.posted_on)}</small><small class="wr-url" dir="ltr">${h(p.url)}</small></div></a>`).join('')}</div>` : '<p class="hint">لا توجد منشورات لهذا الأسبوع. أضفها من صفحة 📣 النشر الإعلامي.</p>'}</section>

      <footer class="wr-foot"><div class="wr-flogos"><img src="assets/association-logo.png" alt="${h(C.ORG_NAME)}"><img src="assets/supporter-logo.png" alt="الشريك الداعم"><img src="assets/center-logo.png" alt="مركز دراسات القيادة" onerror="this.remove()"></div>
        <p>صدر هذا التقرير من منصة ${h(C.PROGRAM_NAME)} — ${h(C.ORG_NAME)}</p></footer>
    </article>`;
  } catch (e) { fail(main, e); }
}

/* ---------- إدارة المستخدمين والأسابيع ---------- */
function parseBulk(text) {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map((line, i) => {
    const f = line.split(/\t|,|،|;/).map(x => x.trim()).filter(Boolean);
    const id = f.map(digits).find(x => /^[12]\d{9}$/.test(x));
    const phone = f.map(digits).find(x => /^05\d{8}$/.test(x));
    const texts = f.filter(x => digits(x).length < 5);
    const school = texts.find(t => C.SCHOOLS.includes(t)) || texts.find(t => /ثانوية|مدرسة|متوسطة/.test(t));
    const grade = texts.find(t => t !== school && /الأول|الثاني|الثالث|أول|ثاني|ثالث/.test(t));
    const name = texts.find(t => t !== school && t !== grade);
    return { line: i + 1, raw: line, id, phone, school, grade, name };
  });
}
/* ---------- Excel ---------- */
const XL_HEAD = ['الاسم الرباعي', 'رقم الهوية', 'رقم الجوال', 'المدرسة', 'الصف'];
function xlTemplate() {
  const a = document.createElement('a');
  a.href = 'assets/students-template.xlsx'; a.download = 'نموذج-استيراد-الطلاب.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  toast('حُمّل النموذج. احذف صف المثال الرمادي ثم أضف بيانات الطلاب.');
}
async function readExcel(file) {
  if (!window.XLSX) throw new Error('xlsx not loaded');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  const cell = v => typeof v === 'number' ? String(Math.round(v)) : String(v ?? '').trim();
  const hi = rows.findIndex(r => r.some(c => /اسم/.test(cell(c))) && r.some(c => /هوي|سجل/.test(cell(c))));
  let map = { name: 0, id: 1, phone: 2, school: 3, grade: 4 };
  if (hi >= 0) { const hr = rows[hi].map(cell), f = re => hr.findIndex(c => re.test(c)); map = { name: f(/اسم/), id: f(/هوي|سجل/), phone: f(/جوال|هاتف|جول/), school: f(/مدرس/), grade: f(/صف|مرحل/) }; }
  const existing = new Set((PG.all || []).map(u => u.username));
  const seen = new Set();
  return rows.slice(hi + 1).map((r, i) => ({ r, line: i + hi + 2 })).filter(x => x.r.some(c => cell(c))).map(({ r, line }) => {
    const g = k => map[k] >= 0 ? cell(r[map[k]]) : '';
    const id = digits(g('id')); let phone = digits(g('phone'));
    if (/^5\d{8}$/.test(phone)) phone = '0' + phone;
    if (/^9665\d{8}$/.test(phone)) phone = '0' + phone.slice(3);
    const name = g('name').replace(/\s+/g, ' ');
    let err = null;
    if (!name || name.split(' ').length < 2) err = 'الاسم ناقص';
    else if (!/^[12]\d{9}$/.test(id)) err = 'رقم الهوية غير صحيح';
    else if (phone && !/^05\d{8}$/.test(phone)) err = 'رقم الجوال غير صحيح';
    else if (existing.has(id)) err = 'مسجّل مسبقًا في المنصة';
    else if (seen.has(id)) err = 'مكرر في الملف';
    seen.add(id);
    return { line, name, id, phone, school: g('school'), grade: g('grade'), err };
  });
}
function xlPreview(rows) {
  const ok = rows.filter(r => !r.err).length, bad = rows.length - ok;
  return `<div class="card" id="xl-prev"><div class="prac-h"><h2 style="flex:1">مراجعة الملف قبل الإنشاء</h2><span class="chip ok">${n(ok)} صالح</span>${bad ? `<span class="chip bad">${n(bad)} فيه خطأ</span>` : ''}</div>
    <p class="sub">${bad ? 'الصفوف التي فيها خطأ لن تُنشأ. صحّحها في الملف وارفعه مرة أخرى، أو أكمل بالصفوف الصالحة.' : 'كل الصفوف سليمة.'}</p>
    <div class="scroll"><table><thead><tr><th>السطر</th><th>الاسم</th><th>رقم الهوية</th><th>الجوال</th><th>المدرسة</th><th>الصف</th><th>الحالة</th></tr></thead><tbody>
    ${rows.map(r => `<tr${r.err ? ' class="xl-bad"' : ''}><td>${n(r.line)}</td><td><b>${h(r.name || '—')}</b></td><td dir="ltr" style="text-align:right">${h(r.id || '—')}</td><td dir="ltr" style="text-align:right">${h(r.phone || '')}</td><td>${h(r.school)}</td><td>${h(r.grade)}</td><td>${r.err ? `<span class="chip bad">${h(r.err)}</span>` : '<span class="chip ok">جاهز</span>'}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="actions">${ok ? `<button class="btn gold" data-act="xl-import">إنشاء ${n(ok)} حساب</button>` : ''}<button class="btn ghost" data-act="xl-cancel">إلغاء</button></div></div>`;
}
async function renderUsers() {
  const main = shell('users');
  try {
    const [all, logins] = await Promise.all([q(sb.from('profiles').select('*').order('full_name')), sb.rpc('admin_last_logins').then(r => r.data || [], () => [])]);
    const lastIn = {}; logins.forEach(r => { lastIn[r.id] = r.last_sign_in_at; });
    await loadStaff();
    const specs = S.staff.filter(s => s.role === 'specialist');
    PG = { all, reload: renderUsers, tab: PG.tab || 'student', term: PG.term || '', sort: PG.sort || 'name', st: PG.st || 'all', bulk: PG.bulk || null, preview: PG.preview || null, xlSpec: PG.xlSpec || null };
    const specOpts = (cur, empty = 'بدون أخصائي') => `<option value="">${empty}</option>${specs.map(s => `<option value="${s.id}" ${s.id === cur ? 'selected' : ''}>${h(s.full_name)}</option>`).join('')}`;
    const cnt = r => all.filter(u => u.role === r && u.status !== 'pending').length;
    main.innerHTML = `
    <div class="head"><div class="grow"><h1>المستخدمون</h1><p>${n(cnt('student'))} مستفيد، ${n(cnt('specialist'))} أخصائي، ${n(cnt('admin'))} مدير</p></div></div>
    <div class="grid g2">
      <div class="card"><h2>إضافة حساب</h2><p class="sub">اسم الدخول رقم الهوية، وكلمة المرور الافتراضية <b>123456</b>.</p>
        <div class="grid">
          <div class="grid g2">
            <label class="field"><span>نوع الحساب</span><select id="nu-role" data-act-change="nu-role"><option value="student">مستفيد</option><option value="specialist">أخصائي</option><option value="observer">الشريك الاستشاري</option><option value="admin">مدير النظام</option></select></label>
            <label class="field"><span>رقم الهوية*</span><input type="text" id="nu-id" inputmode="numeric" dir="ltr" maxlength="10"></label>
          </div>
          <label class="field"><span>الاسم الرباعي*</span><input type="text" id="nu-name" maxlength="80"></label>
          <label class="field"><span>رقم الجوال</span><input type="tel" id="nu-phone" inputmode="numeric" dir="ltr" maxlength="10" placeholder="05xxxxxxxx"></label>
          <div class="grid g2" id="nu-st">
            <label class="field"><span>المدرسة</span><select id="nu-school" data-act-change="nu-school">${schoolOpts(null, all.map(u => u.school))}</select>
              <input type="text" id="nu-school-o" maxlength="80" placeholder="اكتب اسم المدرسة" style="margin-top:6px;display:none"></label>
            <label class="field"><span>الصف</span><select id="nu-grade">${C.GRADES.map(x => `<option>${h(x)}</option>`).join('')}</select></label>
            <label class="field"><span>تاريخ الانضمام</span><input type="date" id="nu-join" value="${todayStr()}"><small class="hint">لا يُحتسب عليه حضور ولا ممارسات قبله.</small></label>
            <label class="field" style="grid-column:1/-1"><span>الأخصائي</span><select id="nu-spec">${specOpts(null)}</select></label>
          </div>
          <div class="actions" style="margin-top:0"><button class="btn" data-act="u-create">إنشاء الحساب</button></div>
        </div></div>
      <div class="card"><h2>استيراد الطلاب من ملف Excel</h2><p class="sub">حمّل النموذج، واكتب فيه بيانات الطلاب، ثم ارفعه هنا. تُنشأ الحسابات كلها دفعة واحدة بكلمة المرور 123456.</p>
        <div class="grid">
          <div class="xl-step"><span class="xl-n">1</span><div class="grow"><b>حمّل النموذج واملأه</b><div class="hint">الأعمدة: الاسم الرباعي، رقم الهوية، رقم الجوال، المدرسة، الصف.</div></div><button class="btn ghost sm" data-act="xl-template">⬇ تحميل النموذج</button></div>
          <div class="xl-step"><span class="xl-n">2</span><div class="grow"><b>اختر الأخصائي لهذه المجموعة</b><select id="nu-bulk-spec" style="margin-top:6px">${specOpts(PG.xlSpec || null)}</select></div></div>
          <div class="xl-step"><span class="xl-n">3</span><div class="grow"><b>ارفع الملف بعد تعبئته</b><input type="file" id="xl-file" data-act-change="xl-file" accept=".xlsx,.xls,.csv" style="margin-top:6px"></div></div>
          ${PG.bulk ? `<div class="sub-box"><b>${n(PG.bulk.ok)} حساب أُنشئ${PG.bulk.fail.length ? `، و${n(PG.bulk.fail.length)} لم يُنشأ` : ''}</b>${PG.bulk.fail.map(f => `<div class="hint">سطر ${f.line}: ${h(f.reason)}</div>`).join('')}</div>` : ''}
        </div></div>
    </div>
    ${PG.preview ? xlPreview(PG.preview) : ''}
    <div class="card"><div class="prac-h"><h2 style="flex:1">الحسابات</h2>
        <select data-act-change="u-tab" style="width:auto"><option value="student" ${PG.tab === 'student' ? 'selected' : ''}>المستفيدون</option><option value="specialist" ${PG.tab === 'specialist' ? 'selected' : ''}>الأخصائيون</option><option value="observer" ${PG.tab === 'observer' ? 'selected' : ''}>الشريك الاستشاري</option><option value="admin" ${PG.tab === 'admin' ? 'selected' : ''}>مديرو النظام</option></select>
        <select data-act-change="u-st" style="width:auto"><option value="all" ${PG.st === 'all' ? 'selected' : ''}>كل الحالات</option><option value="active" ${PG.st === 'active' ? 'selected' : ''}>المفعّلون</option><option value="excluded" ${PG.st === 'excluded' ? 'selected' : ''}>${PG.tab === 'student' ? 'المستبعدون' : 'الموقوفون'}</option></select>
        <select data-act-change="u-sort" style="width:auto"><option value="name" ${PG.sort === 'name' ? 'selected' : ''}>ترتيب بالاسم</option><option value="recent" ${PG.sort === 'recent' ? 'selected' : ''}>الأحدث دخولًا</option><option value="oldest" ${PG.sort === 'oldest' ? 'selected' : ''}>الأقدم دخولًا أولًا</option></select>
        <input type="search" id="u-q" placeholder="ابحث بالاسم أو الهوية" value="${h(PG.term)}" style="max-width:220px"></div>
      <div class="scroll"><table><thead><tr><th>الاسم</th><th>رقم الهوية</th><th>الجوال</th>${PG.tab === 'student' ? '<th>المدرسة</th><th>الأخصائي</th><th title="لا يُحتسب على الطالب حضور ولا ممارسات قبل هذا التاريخ">تاريخ الانضمام</th>' : ''}<th>الحالة</th><th>آخر دخول</th><th>كلمة المرور</th><th></th></tr></thead><tbody id="u-body"></tbody></table></div></div>`;
    const draw = () => {
      const t = PG.term.trim(), td = digits(t);
      const rows = all.filter(u => u.role === PG.tab && u.status !== 'pending' && (PG.st === 'all' || u.status === PG.st) && (!t || u.full_name.includes(t) || (td && (u.username || '').includes(td))));
      if (PG.sort !== 'name') { const tv = u => lastIn[u.id] ? Date.parse(lastIn[u.id]) : 0; rows.sort((a, b) => PG.sort === 'recent' ? tv(b) - tv(a) : tv(a) - tv(b)); }
      $('u-body').innerHTML = rows.length ? rows.map(u => `<tr><td><b>${h(u.full_name)}</b>${u.grade && u.role === 'student' ? `<div class="hint">${h(u.grade)}</div>` : ''}</td>
        <td dir="ltr" style="text-align:right">${h(u.username || '')}</td><td dir="ltr" style="text-align:right">${h(u.phone || '')}</td>
        ${PG.tab === 'student' ? `<td class="u-school-cell"><select data-act-change="u-school" data-id="${u.id}" style="min-width:125px">${schoolOpts(u.school === OTHER ? null : u.school, all.map(x => x.school))}</select>${u.school === OTHER ? '<div class="hint warn-t">⚠ مسجّلة «أخرى» — اختر المدرسة أو اكتبها</div>' : ''}</td><td><select data-act-change="u-field" data-f="specialist_id" data-id="${u.id}">${specOpts(u.specialist_id)}</select></td><td><input type="date" data-act-change="u-join" data-id="${u.id}" value="${h(u.joined_on || '')}" aria-label="تاريخ انضمام ${h(u.full_name)}" style="width:150px"></td>` : ''}
        <td><select data-act-change="u-field" data-f="status" data-id="${u.id}" ${u.id === S.me.id ? 'disabled' : ''}><option value="active" ${u.status === 'active' ? 'selected' : ''}>مفعّل</option><option value="excluded" ${u.status === 'excluded' ? 'selected' : ''}>${u.role === 'student' ? 'مستبعد' : 'موقوف'}</option></select></td>
        <td style="white-space:nowrap">${lastLogin(lastIn[u.id])}</td>
        <td>${u.must_change_password ? '<span class="chip warn">افتراضية</span>' : '<span class="chip ok">غيّرها</span>'}</td>
        <td style="white-space:nowrap">${u.id === S.me.id ? '' : `<button class="btn ghost sm" data-act="u-reset" data-id="${u.id}">إعادة تعيين</button> <button class="btn no sm" data-act="u-delete" data-id="${u.id}">حذف</button>`}</td></tr>`).join('')
        : `<tr><td colspan="${PG.tab === 'student' ? 10 : 7}" class="empty">لا توجد حسابات.</td></tr>`;
    };
    draw();
    $('u-q').addEventListener('input', e => { PG.term = e.target.value; draw(); });
    PG.draw = draw;
  } catch (e) { fail(main, e); }
}
function lastLogin(ts) {
  if (!ts) return '<span class="chip warn">لم يدخل بعد</span>';
  const d = new Date(ts), ymd = x => x.toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
  const days = Math.round((Date.parse(ymd(new Date())) - Date.parse(ymd(d))) / 864e5);
  const full = `${fmtDate(ymd(d))} — ${fmtTime(ts)}`;
  const rel = days <= 0 ? `اليوم ${fmtTime(ts)}` : days === 1 ? `أمس ${fmtTime(ts)}` : days === 2 ? 'قبل يومين' : days <= 10 ? `قبل ${n(days)} أيام` : fmtDate(ymd(d));
  return `<span title="${h(full)}">${h(rel)}</span>${days > 1 && days <= 10 ? `<div class="hint">${h(fmtDate(ymd(d)))}</div>` : ''}`;
}
function saveSchool(el, id, v, redraw) {
  busy(el, async () => {
    await q(sb.from('profiles').update({ school: v }).eq('id', id));
    const u = PG.all && PG.all.find(x => x.id === id); if (u) u.school = v;
    if (redraw || !PG.draw) await renderUsers(); else PG.draw();
  }, 'حُفظت المدرسة.');
}
function armed(b, label) {
  if (b.dataset.armed) return true;
  const t = b.textContent; b.dataset.armed = 1; b.textContent = label || 'اضغط للتأكيد';
  setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; } }, 3000);
  return false;
}
async function renderWeeksAdmin() {
  const main = shell('weeks');
  try {
    const weeks = await loadWeeks(true);
    const st = await loadSettings() || {};
    main.innerHTML = `<div class="head"><div class="grow"><h1>أسابيع البرنامج</h1><p>عدّل المواضيع والتواريخ إذا تغيّر الجدول.</p></div></div>
    ${settingsCard(st)}
    ${weeks.map(w => `<div class="card"><div class="grid g4">
      <label class="field"><span>الأسبوع ${w.id} — الموضوع</span><input type="text" id="wt-${w.id}" value="${h(w.title)}"></label>
      <label class="field"><span>الجدارة</span><input type="text" id="wc-${w.id}" value="${h(w.competency)}"></label>
      <label class="field"><span>تاريخ اللقاء (ميلادي)</span><input type="date" id="wd-${w.id}" value="${h(w.meeting_date)}"></label>
      <label class="field"><span>التاريخ الهجري</span><input type="text" id="wh-${w.id}" value="${h(w.hijri_date || '')}"></label></div>
      <label class="field" style="margin-top:12px"><span>📖 محتوى المعرفة لهذا الأسبوع <small class="hint">(سطر يبدأ بـ ## عنوان فرعي، وسطر يبدأ بـ - نقطة)</small></span><textarea id="wk-${w.id}" rows="8" maxlength="8000">${h(w.knowledge || '')}</textarea></label>
      <div class="actions" style="margin-top:6px"><span class="hint">إدراج صورة أو شكل في المحتوى:</span><input type="file" id="wki-${w.id}" accept="image/*"><button class="btn ghost sm" data-act="wk-img" data-id="${w.id}">إدراج الصورة</button>
      <span class="hint">· الجدول: اكتب الصفوف بفاصل | وأول صف هو العناوين</span></div>
      <div class="actions"><input type="text" id="wn-${w.id}" value="${h(w.note || '')}" placeholder="ملاحظة (مثل: زيارة ميدانية)" style="flex:1;min-width:200px"><button class="btn sm" data-act="w-save" data-id="${w.id}">حفظ</button></div>
      <div class="actions wb-row"><span class="hint">📘 كراسة الأسبوع (PDF):</span>${w.workbook_path ? `<button class="linkish" data-act="file" data-b="workbooks" data-p="${h(w.workbook_path)}">فتح الكراسة الحالية</button>` : '<span class="hint">لم تُرفع</span>'}
        <input type="file" id="wb-${w.id}" accept="application/pdf"><button class="btn ghost sm" data-act="wb-up" data-id="${w.id}">رفع الكراسة</button></div></div>`).join('')}`;
  } catch (e) { fail(main, e); }
}

/* ---------- لوحة الأوائل ---------- */
async function renderLeaders() {
  const main = shell('leaders');
  try {
    const rows = await q(sb.rpc('leaderboard'));
    let rank = 0, prev = null;
    rows.forEach((r, i) => { r.total = +r.total || 0; if (r.total !== prev) { rank = i + 1; prev = r.total; } r.rank = rank; });
    const isStudent = S.me.role === 'student';
    const me = rows.find(r => r.student_id === S.me.id);
    const any = rows.some(r => r.total > 0);
    const avg = rows.length ? rows.reduce((a, r) => a + r.total, 0) / rows.length : 0;
    const sumP = rows.reduce((a, r) => a + r.practices, 0), sumA = rows.reduce((a, r) => a + r.attended, 0);
    const bySchool = {};
    rows.forEach(r => { const k = r.school || 'غير محدد'; (bySchool[k] = bySchool[k] || { n: 0, t: 0 }); bySchool[k].n++; bySchool[k].t += r.total; });
    const schools = Object.entries(bySchool).map(([k, v]) => ({ k, n: v.n, avg: v.t / v.n })).sort((a, b) => b.avg - a.avg);
    const maxS = Math.max(1, ...schools.map(x => x.avg));
    const medal = ['🥇', '🥈', '🥉'];
    const top = rows.slice(0, 3);
    const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
    const list = isStudent ? rows.slice(3, 10) : rows.slice(3);
    const mine = r => r.student_id === S.me.id ? ' me' : '';
    main.innerHTML = `
    <div ${heroAttr(12)}><div class="grow"><h1>لوحة الأوائل</h1><p>ترتيب جميع المشاركين حسب مجموع الدرجات: الحضور والممارسات المقبولة</p></div></div>
    <div class="kpis">
      <div class="kpi hero"><b>${n(rows.length)}</b><span>مشارك في البرنامج</span></div>
      <div class="kpi"><b>${n(rows[0] ? rows[0].total : 0)}</b><span>أعلى مجموع</span></div>
      <div class="kpi"><b>${n(avg)}</b><span>متوسط المجموع</span></div>
      <div class="kpi"><b>${n(sumP)}</b><span>ممارسة مقبولة</span></div>
      <div class="kpi"><b>${n(sumA)}</b><span>حضور مسجّل</span></div>
    </div>
    ${isStudent && me ? `<div class="card myrank"><div class="rank-big">${n(me.rank)}</div><div class="grow"><h2>ترتيبك من ${n(rows.length)} مشاركًا</h2><p class="sub" style="margin:0">مجموعك ${n(me.total)} درجة — حضرت ${n(me.attended)} ${me.attended === 1 ? 'لقاءً' : 'لقاءات'}، ولك ${n(me.practices)} ممارسة مقبولة.${(() => { const up = rows.filter(r => r.total > me.total); return up.length ? ` يفصلك عن المركز ${n(up[up.length - 1].rank)} ${n(up[up.length - 1].total - me.total)} درجة.` : ' أنت في الصدارة، حافظ عليها!'; })()}</p></div></div>` : ''}
    ${!any ? `<div class="card empty">ستظهر لوحة الأوائل بعد أول لقاء واعتماد أول ممارسات.</div>` : `
    <div class="podium">${order.map(r => { const i = top.indexOf(r); return `<div class="pod p${i + 1}${mine(r)}"><div class="medal">${medal[i]}</div><b>${h(r.full_name)}</b><span class="hint">${h(r.school || '')}</span><div class="pod-score">${n(r.total)}<small> درجة</small></div><div class="pod-bar">${n(r.rank)}</div></div>`; }).join('')}</div>
    ${list.length ? `<div class="card"><h2>${isStudent ? 'المراكز من الرابع إلى العاشر' : 'بقية الترتيب'}</h2><div class="scroll"><table><thead><tr><th>المركز</th><th>المشارك</th><th>الحضور</th><th>⭐ مبكر</th><th>ممارسات مقبولة</th><th>المجموع</th></tr></thead><tbody>
      ${list.map(r => `<tr class="${mine(r).trim()}"><td><span class="rank-chip">${n(r.rank)}</span></td><td><b>${h(r.full_name)}</b><div class="hint">${h(r.school || '')}</div></td><td>${n(r.attended)}</td><td>${n(r.early || 0)}</td><td>${n(r.practices)}</td><td class="num">${n(r.total)}</td></tr>`).join('')}
    </tbody></table></div></div>` : ''}
    <div class="card"><h2>ترتيب المدارس</h2><p class="sub">متوسط مجموع طلاب كل مدرسة.</p><div class="bars">
      ${schools.map(x => `<div class="bar-row school"><span>${h(x.k)} <small class="hint">(${n(x.n)})</small></span><span class="meter"><i class="gold" style="width:${pct(x.avg, maxS)}%"></i></span><b>${n(x.avg)}</b></div>`).join('')}
    </div></div>`}`;
  } catch (e) { fail(main, e); }
}

/* ---------- إعدادات موقع التحضير ---------- */
function settingsCard(st) {
  const t = v => (v || '').slice(0, 5);
  return `<div class="card"><h2>⚙️ إعدادات التحضير والرفع</h2><h3 class="set-h" style="margin-top:10px">📍 موقع التحضير الذاتي</h3><p class="sub">يسجّل الطالب حضوره يوم اللقاء إذا كان داخل هذا النطاق. أدق طريقة لضبطه: افتح هذه الصفحة من جوالك وأنت داخل المقر، ثم اضغط «استخدم موقعي الحالي» ثم «حفظ».</p>
    <div class="grid g3">
      <label class="field"><span>اسم المقر</span><input type="text" id="set-name" value="${h(st.place_name || '')}"></label>
      <label class="field"><span>خط العرض</span><input type="text" id="set-lat" dir="ltr" inputmode="decimal" value="${st.checkin_lat ?? ''}"></label>
      <label class="field"><span>خط الطول</span><input type="text" id="set-lng" dir="ltr" inputmode="decimal" value="${st.checkin_lng ?? ''}"></label>
      <label class="field"><span>نطاق السماح (متر)</span><input type="number" id="set-r" min="30" max="2000" value="${st.checkin_radius_m ?? 200}"></label>
      <label class="field"><span>التحضير متاح من الساعة</span><input type="time" id="set-from" value="${t(st.checkin_from) || '00:00'}"></label>
      <label class="field"><span>إلى الساعة</span><input type="time" id="set-to" value="${t(st.checkin_to) || '23:59'}"></label>
    </div>
    <h3 class="set-h">⭐ فترات الحضور ودرجاتها</h3><p class="sub">تُحسب درجة الحضور تلقائيًا من وقت التحضير: <b>مبكر 30</b>، ثم <b>فترة العصر 20</b>، ثم <b>فترة المغرب 10</b>. حدّث نهاية فترة العصر مع تغيّر وقت أذان المغرب.</p>
    <div class="grid g3">
      <label class="field"><span>المبكر (30) من الساعة</span><input type="time" id="set-efrom" value="${t(st.early_from) || '15:30'}"></label>
      <label class="field"><span>المبكر (30) حتى الساعة</span><input type="time" id="set-euntil" value="${t(st.early_until) || '16:30'}"></label>
      <label class="field"><span>العصر (20) حتى الساعة، وبعدها المغرب (10)</span><input type="time" id="set-asr" value="${t(st.asr_until) || '17:20'}"></label>
    </div>
    <h3 class="set-h">📤 رفع الممارسات</h3>
    <label class="check"><input type="checkbox" id="set-limit" ${st.limit_submission_window ? 'checked' : ''}> تقييد الرفع من يوم اللقاء حتى الأحد التالي فقط <span class="hint">(عند إلغاء التحديد يبقى الرفع مفتوحًا للطالب في أي وقت)</span></label>
    <div class="actions"><button class="btn ghost sm" data-act="set-here">📍 استخدم موقعي الحالي</button>
      ${st.checkin_lat ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${+st.checkin_lat},${+st.checkin_lng}">عرض على الخريطة</a>` : ''}
      <button class="btn sm" data-act="set-save">حفظ الإعدادات</button></div></div>`;
}
async function setHere(btn) {
  if (!navigator.geolocation) return toast('جهازك لا يدعم تحديد الموقع.', true);
  btn.disabled = true;
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }));
    $('set-lat').value = pos.coords.latitude.toFixed(7); $('set-lng').value = pos.coords.longitude.toFixed(7);
    toast(`حُدّد موقعك بدقة ${n(Math.round(pos.coords.accuracy))} متر تقريبًا. اضغط «حفظ الإعدادات».`);
  } catch (e) { toast(geoError(e), true); }
  finally { btn.disabled = false; }
}
function saveSettings(btn) {
  const lat = parseFloat(toLatin(val('set-lat'))), lng = parseFloat(toLatin(val('set-lng'))), r = +val('set-r');
  if (!(lat > -90 && lat < 90) || !(lng > -180 && lng < 180)) return toast('الإحداثيات غير صحيحة.', true);
  if (!(r >= 30 && r <= 2000)) return toast('نطاق السماح بين 30 و2000 متر.', true);
  const from = val('set-from') || '00:00', to = val('set-to') || '23:59';
  if (from >= to) return toast('وقت البداية يجب أن يكون قبل وقت النهاية.', true);
  if (val('set-efrom') && val('set-euntil') && val('set-efrom') >= val('set-euntil')) return toast('بداية الحضور المبكر يجب أن تكون قبل نهايته.', true);
  if (val('set-euntil') && val('set-asr') && val('set-euntil') >= val('set-asr')) return toast('نهاية فترة العصر يجب أن تكون بعد نهاية الحضور المبكر.', true);
  busy(btn, async () => {
    await q(sb.from('settings').update({ place_name: val('set-name') || 'مقر البرنامج', checkin_lat: lat, checkin_lng: lng, checkin_radius_m: r, checkin_from: from, checkin_to: to, early_from: val('set-efrom') || null, early_until: val('set-euntil') || null, asr_until: val('set-asr') || null, limit_submission_window: $('set-limit').checked }).eq('id', 1));
    await renderWeeksAdmin();
  }, 'حُفظت إعدادات التحضير.');
}

/* ---------- متابعة الأخصائيين ---------- */
function fmtHours(x) {
  if (x == null) return '—';
  return x < 24 ? `${n(Math.max(1, Math.round(x)))} ساعة` : `${n(Math.round(x / 24 * 10) / 10)} يوم`;
}
async function renderSpecialists() {
  const main = shell('specialists');
  try {
    const d = await staffData();
    const sheets = await q(sb.from('attendance_sheets').select('week_id,uploaded_by').range(0, 9999)).catch(() => []);
    const specs = S.staff.filter(x => x.role === 'specialist');
    const startedW = d.weeks.filter(started);
    const now = Date.now();
    const rows = specs.map(sp => {
      const st = d.students.filter(x => x.specialist_id === sp.id && x.status === 'active');
      const ids = new Set(st.map(x => x.id));
      const subs = d.subs.filter(x => ids.has(x.student_id));
      const reviewed = subs.filter(x => x.status !== 'pending');
      const pending = subs.filter(x => x.status === 'pending');
      const late = pending.filter(x => now - new Date(x.created_at) > 3 * 864e5).length;
      const times = reviewed.filter(x => x.reviewed_at).map(x => (new Date(x.reviewed_at) - new Date(x.created_at)) / 36e5).filter(x => x >= 0);
      const avgH = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
      const weeksMarked = startedW.filter(w => st.some(x => d.ix.at.has(x.id + '|' + w.id))).length;
      const sheetsN = new Set(sheets.filter(x => x.uploaded_by === sp.id).map(x => x.week_id)).size;
      const prs = st.map(x => ({ s: x, pr: progress(x.id, d.weeks, d.ix) })).sort((a, b) => b.pr.total - a.pr.total);
      const presents = prs.reduce((a, r) => a + r.pr.presents, 0);
      const avgTotal = prs.length ? prs.reduce((a, r) => a + r.pr.total, 0) / prs.length : 0;
      return { sp, st, prs, reviewed: reviewed.length, pending: pending.length, late, avgH, weeksMarked, sheetsN, avgTotal,
        attRate: pct(presents, st.length * startedW.length), flagged: prs.filter(r => r.pr.flag !== 'ok').length };
    });
    const unassigned = d.students.filter(x => x.status === 'active' && !x.specialist_id).length;
    const allTimes = rows.filter(r => r.avgH != null);
    const avgAll = allTimes.length ? allTimes.reduce((a, r) => a + r.avgH, 0) / allTimes.length : null;
    main.innerHTML = `
    <div class="head"><div class="grow"><h1>متابعة الأخصائيين</h1><p>التحضير، ومراجعة الممارسات، وأداء طلاب كل أخصائي</p></div></div>
    <div class="kpis">
      <div class="kpi hero"><b>${n(specs.length)}</b><span>أخصائي</span></div>
      <div class="kpi"><b>${n(rows.reduce((a, r) => a + r.pending, 0))}</b><span>ممارسة بانتظار المراجعة</span></div>
      <div class="kpi"><b>${n(rows.reduce((a, r) => a + r.late, 0))}</b><span>متأخرة أكثر من 3 أيام</span></div>
      <div class="kpi"><b>${fmtHours(avgAll)}</b><span>متوسط سرعة المراجعة</span></div>
    </div>
    ${unassigned ? `<div class="banner warn"><b>${n(unassigned)} طالب بدون أخصائي</b>يربطهم مدير النظام بأخصائي من صفحة المستخدمين.</div>` : ''}
    <div class="card"><h2>مقارنة الأخصائيين</h2><div class="scroll"><table><thead><tr>
      <th>الأخصائي</th><th>الطلاب</th><th>الأسابيع المحضّرة</th><th>كشوف مرفوعة</th><th>ممارسات روجعت</th><th>بانتظار المراجعة</th><th>سرعة المراجعة</th><th>نسبة الحضور</th><th>متوسط درجات طلابه</th><th>عليهم إنذار</th></tr></thead><tbody>
      ${rows.length ? rows.map(r => `<tr><td><b>${h(r.sp.full_name)}</b></td><td>${n(r.st.length)}</td>
        <td><span class="chip ${r.weeksMarked < startedW.length ? 'warn' : 'ok'}">${n(r.weeksMarked)}/${n(startedW.length)}</span></td>
        <td>${n(r.sheetsN)}</td><td>${n(r.reviewed)}</td>
        <td>${n(r.pending)}${r.late ? ` <span class="chip bad">${n(r.late)} متأخرة</span>` : ''}</td>
        <td>${fmtHours(r.avgH)}</td><td>${r.st.length && startedW.length ? r.attRate + '٪' : '—'}</td>
        <td class="num">${n(r.avgTotal)}</td><td>${r.flagged ? `<span class="chip warn">${n(r.flagged)}</span>` : '0'}</td></tr>`).join('')
        : '<tr><td colspan="10" class="empty">لا يوجد أخصائيون بعد.</td></tr>'}
    </tbody></table></div></div>
    ${rows.map(r => `<details class="card spec"><summary><b>${h(r.sp.full_name)}</b><span class="chip">${n(r.st.length)} طالب</span>${r.pending ? `<span class="chip warn">${n(r.pending)} بانتظار المراجعة</span>` : ''}</summary>
      ${r.prs.length ? `<div class="scroll" style="margin-top:12px"><table><thead><tr><th>الطالب</th><th>الحضور</th><th>ممارسات مقبولة</th><th>غير منفّذة</th><th>المجموع</th><th>الحالة</th></tr></thead><tbody>
      ${r.prs.map(x => `<tr class="click" data-go="#/student/${x.s.id}"><td><b>${h(x.s.full_name)}</b><div class="hint">${h(x.s.school || '')}</div></td><td>${n(x.pr.presents)}/${n(x.pr.startedWeeks)}</td><td>${n(x.pr.approved)}</td><td>${n(x.pr.missing)}</td><td class="num">${n(x.pr.total)}</td><td><span class="chip ${x.pr.flag}">${FLAG[x.pr.flag]}</span></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">لا يوجد طلاب مرتبطون بهذا الأخصائي.</div>'}</details>`).join('')}`;
  } catch (e) { fail(main, e); }
}

/* ---------- الوسائط ---------- */
const isHeic = f => /image\/hei[cf]/i.test(f.type || '') || /\.(heic|heif)$/i.test(f.name || '');
const WEB_IMG = /^image\/(jpeg|png|webp|gif|avif|bmp)$/i;
let heicLib = null;
async function heicToJpeg(file) {
  const base = String(file.name || 'photo').replace(/\.\w+$/, '');
  if (window.createImageBitmap) {
    try {
      const bmp = await createImageBitmap(file);
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
      if (b) return new File([b], base + '.jpg', { type: 'image/jpeg' });
    } catch { /* المتصفح لا يقرأ HEIC، نستخدم المحوّل */ }
  }
  heicLib = heicLib || new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js'; sc.onload = () => res(window.heic2any); sc.onerror = () => { heicLib = null; rej(new Error('heic lib')); }; document.head.appendChild(sc); });
  const out = await (await heicLib)({ blob: file, toType: 'image/jpeg', quality: 0.88 });
  return new File([Array.isArray(out) ? out[0] : out], base + '.jpg', { type: 'image/jpeg' });
}
const RAW_EXT = /\.(cr2|cr3|crw|nef|nrw|arw|srf|sr2|dng|orf|rw2|raf|pef|srw|3fr|erf|kdc|mrw|x3f)$/i;
const isRaw = f => RAW_EXT.test(f.name || '') || /image\/x-(canon|nikon|sony|adobe|olympus|panasonic|fuji|pentax|samsung)/i.test(f.type || '');
function rawPreviews(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf), out = [];
  const isJpg = (o, l) => l > 1000 && o > 0 && o + l <= u.length && u[o] === 0xFF && u[o + 1] === 0xD8;
  let orient = 1;
  const bo = v.getUint16(0);
  if (bo === 0x4949 || bo === 0x4D4D) {
    const le = bo === 0x4949, g16 = o => v.getUint16(o, le), g32 = o => v.getUint32(o, le);
    const seen = new Set(), queue = [g32(4)];
    while (queue.length && seen.size < 40) {
      const ifd = queue.shift(); if (!ifd || ifd + 2 > u.length || seen.has(ifd)) continue; seen.add(ifd);
      const cnt = g16(ifd); if (cnt > 500) continue;
      const t = {};
      for (let i = 0; i < cnt; i++) {
        const e = ifd + 2 + i * 12; if (e + 12 > u.length) break;
        const tag = g16(e), type = g16(e + 2), num = g32(e + 4);
        const val = type === 3 && num === 1 ? g16(e + 8) : g32(e + 8);
        t[tag] = { val, num, type, at: e + 8 };
      }
      if (seen.size === 1 && t[0x0112]) orient = t[0x0112].val;
      if (t[0x0201] && t[0x0202]) { const o = t[0x0201].val, l = t[0x0202].val; if (isJpg(o, l)) out.push([o, l]); }
      if (t[0x0111] && t[0x0117] && t[0x0111].num === 1) { const o = t[0x0111].val, l = t[0x0117].val; if (isJpg(o, l)) out.push([o, l]); }
      if (t[0x014A]) { const n = t[0x014A].num; if (n === 1) queue.push(t[0x014A].val); else for (let k = 0; k < Math.min(n, 8); k++) queue.push(g32(t[0x014A].val + k * 4)); }
      const nx = ifd + 2 + cnt * 12; if (nx + 4 <= u.length) queue.push(g32(nx));
    }
  }
  if (!out.length) { // ملفات ليست بصيغة TIFF (مثل CR3): نبحث عن بداية صور JPEG داخل الملف
    for (let i = 0; i < u.length - 3 && out.length < 12; i++) if (u[i] === 0xFF && u[i + 1] === 0xD8 && u[i + 2] === 0xFF && (u[i + 3] & 0xF0) === 0xE0 || (u[i] === 0xFF && u[i + 1] === 0xD8 && u[i + 2] === 0xFF && u[i + 3] === 0xDB)) out.push([i, u.length - i]);
  }
  return { list: out, orient };
}
async function rawToJpeg(file) {
  const base = String(file.name || 'photo').replace(/\.\w+$/, '').replace(/\s*\(\d+\)$/, '');
  const buf = await file.arrayBuffer();
  const { list, orient } = rawPreviews(buf);
  let best = null;
  for (const [o, l] of list.sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    try { const bmp = await createImageBitmap(new Blob([new Uint8Array(buf, o, l)], { type: 'image/jpeg' }), { imageOrientation: 'none' });
      if (!best || bmp.width * bmp.height > best.width * best.height) best = bmp;
      if (best.width >= 1600) break; } catch { /* نجرّب الصورة التالية */ }
  }
  if (!best) throw new Error('no preview');
  const max = 2000, k = Math.min(1, max / Math.max(best.width, best.height));
  const w = Math.round(best.width * k), hh = Math.round(best.height * k), rot = orient === 6 || orient === 8;
  const c = document.createElement('canvas'); c.width = rot ? hh : w; c.height = rot ? w : hh;
  const x = c.getContext('2d');
  if (orient === 3) { x.translate(w, hh); x.rotate(Math.PI); }
  else if (orient === 6) { x.translate(hh, 0); x.rotate(Math.PI / 2); }
  else if (orient === 8) { x.translate(0, w); x.rotate(-Math.PI / 2); }
  x.drawImage(best, 0, 0, w, hh);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
  if (!b) throw new Error('encode');
  return new File([b], base + '.jpg', { type: 'image/jpeg' });
}
async function toBrowserImage(file) {
  if (isRaw(file)) return rawToJpeg(file);
  return heicToJpeg(file);
}
async function prepareImage(file, max, quality) {
  let f = file;
  if (isRaw(f)) { try { f = await rawToJpeg(f); } catch { throw new Error(`تعذّر استخراج الصورة من ملف الكاميرا «${file.name}». صدّرها بصيغة JPG ثم ارفعها.`); } }
  else if (isHeic(f)) { try { f = await heicToJpeg(f); } catch { throw new Error(`تعذّر تحويل الصورة «${file.name}» من صيغة HEIC. حوّلها إلى JPG ثم ارفعها.`); } }
  if (!WEB_IMG.test(f.type || '')) throw new Error(`صيغة الصورة «${file.name}» لا تعرضها المتصفحات. ارفعها بصيغة JPG أو PNG.`);
  return compressImage(f, max, quality);
}
async function compressImage(file, max = 1600, quality = 0.82) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type) || !window.createImageBitmap) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', quality));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
function mediaImgFail(img, id) {
  const btn = img.closest('.m-thumb'); if (!btn || btn.classList.contains('bad')) return;
  btn.classList.add('bad');
  const it = (PG.items || []).find(x => x.id === id);
  const ext = it ? safeExt(it.file_name || it.file_path).toUpperCase() : '';
  img.remove();
  btn.insertAdjacentHTML('beforeend', `<span class="m-bad"><b>⚠️ لا يمكن عرض الصورة</b><small>${ext ? 'الصيغة: ' + h(ext) : ''}</small></span>`);
  PG.bad = PG.bad || new Set(); PG.bad.add(id);
  const box = $('media-bad'); if (!box) return;
  box.hidden = false;
  box.innerHTML = `<b>${n(PG.bad.size)} ${PG.bad.size === 1 ? 'صورة لا تظهر' : 'صور لا تظهر'}</b>لأن صيغتها لا تعرضها المتصفحات، مثل صور الكاميرا الاحترافية (CR2) أو صور الآيفون (HEIC).${isStaff() ? ` <button class="btn gold sm" data-act="media-fix" style="margin-inline-start:8px">🔧 إصلاحها الآن</button>` : ''}`;
}
async function fixMediaItem(it) {
  const url = PG.urls[it.file_path]; if (!url) throw new Error('no url');
  const res = await fetch(url); if (!res.ok) throw new Error('download');
  const blob = await res.blob();
  const src = new File([blob], it.file_name || it.file_path.split('/').pop(), { type: blob.type || '' });
  const jpg = await compressImage(await toBrowserImage(src));
  const path = `${it.week_id || 'general'}/${Date.now()}-fix.jpg`;
  await q(sb.storage.from('media').upload(path, jpg, { contentType: 'image/jpeg' }));
  await q(sb.from('media_items').insert({ week_id: it.week_id, title: it.title, kind: 'photo', file_path: path, file_name: jpg.name.slice(0, 120), uploaded_by: S.me.id }));
  try { await q(sb.from('media_items').delete().eq('id', it.id)); await sb.storage.from('media').remove([it.file_path]); } catch (e) { console.warn('old item kept', e); }
}

async function renderMedia() {
  const main = shell('media');
  try {
    const weeks = await loadWeeks();
    PG.mw = PG.mw || 'all';
    let x = sb.from('media_items').select('*').order('created_at', { ascending: false }).range(0, 499);
    if (PG.mw !== 'all') x = x.eq('week_id', +PG.mw);
    const items = await q(x);
    const paths = items.filter(i => i.file_path).map(i => i.file_path);
    const urls = {};
    if (paths.length) { const r = await q(sb.storage.from('media').createSignedUrls(paths, 3600)); (r || []).forEach(o => { if (o.signedUrl) urls[o.path] = o.signedUrl; }); }
    PG = { ...PG, bad: new Set(), items, urls, photoList: items.filter(i => i.kind === 'photo' && urls[i.file_path]).map(i => urls[i.file_path]), reload: renderMedia };
    const canAdd = isStaff();
    const wName = id => { const w = weeks.find(z => z.id === id); return w ? `الأسبوع ${w.id}` : 'عام'; };
    const nP = items.filter(i => i.kind === 'photo').length, nV = items.length - nP;
    main.innerHTML = `
    <div class="head"><div class="grow"><h1>📷 الوسائط</h1><p>صور ومقاطع لقاءات البرنامج وزياراته</p></div>
      <label>الأسبوع <select data-act-change="media-week"><option value="all">الكل</option>${weeks.map(w => `<option value="${w.id}" ${String(w.id) === PG.mw ? 'selected' : ''}>الأسبوع ${w.id}</option>`).join('')}</select></label></div>
    <div class="kpis"><div class="kpi hero"><b>${n(nP)}</b><span>صورة</span></div><div class="kpi"><b>${n(nV)}</b><span>مقطع</span></div></div>
    <div id="media-bad" class="banner warn" hidden></div>
    ${canAdd ? `<div class="card"><h2>إضافة وسائط</h2><p class="sub">الصور تُصغَّر تلقائيًا قبل الرفع لتوفير المساحة. المقاطع حتى 50 ميجابايت، والأفضل رفع المقاطع الطويلة على يوتيوب ووضع رابطها هنا.</p>
      <div class="grid g3">
        <label class="field"><span>الأسبوع</span><select id="m-week"><option value="">عام</option>${weeks.map(w => `<option value="${w.id}" ${String(w.id) === PG.mw ? 'selected' : ''}>الأسبوع ${w.id}: ${h(w.title)}</option>`).join('')}</select></label>
        <label class="field"><span>العنوان (اختياري)</span><input type="text" id="m-title" maxlength="120" placeholder="مثال: زيارة قيادة الذات"></label>
        <label class="field"><span>صور أو مقاطع</span><input type="file" id="m-files" multiple accept="image/*,.heic,.heif,.cr2,.cr3,.nef,.arw,.dng,video/*"></label>
      </div>
      <div class="actions"><input type="url" id="m-url" dir="ltr" placeholder="أو رابط مقطع (يوتيوب / درايف)" style="flex:1;min-width:220px"><button class="btn" data-act="media-up">رفع</button></div></div>` : ''}
    ${items.length ? `<div class="media-grid">${items.map((it, i) => `<figure class="m-item">
        <button class="m-thumb ${it.kind}" data-act="media-open" data-i="${i}" aria-label="عرض">${it.kind === 'photo' && urls[it.file_path] ? `<img src="${h(urls[it.file_path])}" alt="" loading="lazy" onerror="mediaImgFail(this, '${it.id}')">` : `<span class="m-ico">${it.kind === 'video' ? '▶' : '🔗'}</span>`}</button>
        <figcaption><b>${h(it.title || (it.kind === 'photo' ? 'صورة' : it.kind === 'video' ? 'مقطع' : 'رابط مقطع'))}</b><span class="hint">${wName(it.week_id)}</span>
        ${canAdd && (S.me.role === 'admin' || it.uploaded_by === S.me.id) ? `<button class="linkish m-del" data-act="media-del" data-id="${it.id}">حذف</button>` : ''}</figcaption></figure>`).join('')}</div>`
      : `<div class="card empty">لا توجد وسائط ${PG.mw === 'all' ? 'بعد' : 'لهذا الأسبوع'}.</div>`}`;
  } catch (e) { fail(main, e); }
}
async function mediaUpload(btn) {
  const files = [...($('m-files').files || [])], link = val('m-url'), week = val('m-week') ? +val('m-week') : null, title = val('m-title') || null;
  if (!files.length && !link) return toast('اختر صورًا أو مقاطع، أو ضع رابط مقطع.', true);
  if (link && !/^https?:\/\//i.test(link)) return toast('يجب أن يبدأ الرابط بـ https://', true);
  const big = files.find(f => /^video\//.test(f.type) && f.size > 50 * 1024 * 1024);
  if (big) return toast(`المقطع «${big.name}» أكبر من 50 ميجابايت. ارفعه على يوتيوب وضع رابطه.`, true);
  await busy(btn, async () => {
    let i = 0;
    for (const f0 of files) {
      i++; btn.textContent = `جارٍ الرفع ${n(i)} من ${n(files.length)}…`;
      const isVid = /^video\//.test(f0.type) && !isRaw(f0);
      const f = isVid ? f0 : await prepareImage(f0);
      const path = `${week || 'general'}/${Date.now()}-${i}.${safeExt(f.name)}`;
      await q(sb.storage.from('media').upload(path, f, { contentType: f.type || undefined }));
      await q(sb.from('media_items').insert({ week_id: week, title, kind: isVid ? 'video' : 'photo', file_path: path, file_name: f0.name.slice(0, 120), uploaded_by: S.me.id }));
    }
    if (link) await q(sb.from('media_items').insert({ week_id: week, title, kind: 'link', url: link, uploaded_by: S.me.id }));
    await renderMedia();
  }, 'تم الرفع.');
}

/* ---------- النشر الإعلامي ---------- */
const PLAT = { x: { name: 'إكس', ico: '𝕏' }, youtube: { name: 'يوتيوب', ico: '▶' } };
function platformOf(url) {
  if (/^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\//i.test(url)) return 'x';
  if (/^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) return 'youtube';
  return null;
}
async function renderPosts() {
  const main = shell('posts');
  try {
    const weeks = await loadWeeks();
    const all = await q(sb.from('media_posts').select('*').order('posted_on', { ascending: false }).range(0, 999));
    PG.pw = PG.pw || 'all';
    const list = PG.pw === 'all' ? all : all.filter(p => String(p.week_id) === PG.pw);
    const canAdd = isStaff(), cw = currentWeek(weeks);
    const cnt = (arr, pl) => arr.filter(p => p.platform === pl).length;
    main.innerHTML = `
    <div class="head"><div class="grow"><h1>📣 النشر الإعلامي الأسبوعي</h1><p>روابط ما نُشر عن البرنامج في منصتي إكس ويوتيوب</p></div>
      <label>الأسبوع <select data-act-change="post-week"><option value="all">الكل</option>${weeks.map(w => `<option value="${w.id}" ${String(w.id) === PG.pw ? 'selected' : ''}>الأسبوع ${w.id}</option>`).join('')}</select></label></div>
    <div class="kpis">
      <div class="kpi hero"><b>${n(all.length)}</b><span>منشور إجمالًا</span></div>
      <div class="kpi"><b>${n(cnt(all, 'x'))}</b><span>على إكس</span></div>
      <div class="kpi"><b>${n(cnt(all, 'youtube'))}</b><span>على يوتيوب</span></div>
      <div class="kpi"><b>${n(weeks.filter(started).filter(w => !all.some(p => p.week_id === w.id)).length)}</b><span>أسبوع بدأ بلا نشر</span></div>
    </div>
    ${canAdd ? `<div class="card"><h2>إضافة منشور</h2><p class="sub">الصق رابط المنشور من إكس أو يوتيوب، وتُحدَّد المنصة تلقائيًا من الرابط.</p>
      <div class="grid g3">
        <label class="field"><span>رابط المنشور*</span><input type="url" id="p-url" dir="ltr" placeholder="https://x.com/... أو https://youtu.be/..."></label>
        <label class="field"><span>الأسبوع</span><select id="p-week">${weeks.map(w => `<option value="${w.id}" ${w.id === cw.id ? 'selected' : ''}>الأسبوع ${w.id}: ${h(w.title)}</option>`).join('')}</select></label>
        <label class="field"><span>تاريخ النشر</span><input type="date" id="p-date" value="${todayStr()}"></label>
      </div>
      <div class="actions"><input type="text" id="p-title" maxlength="140" placeholder="وصف مختصر للمنشور (اختياري)" style="flex:1;min-width:220px"><button class="btn" data-act="post-add">إضافة</button></div></div>` : ''}
    <div class="card"><h2>المنشورات حسب الأسابيع</h2><div class="scroll"><table><thead><tr><th>الأسبوع</th><th>𝕏 إكس</th><th>▶ يوتيوب</th><th>الحالة</th></tr></thead><tbody>
      ${weeks.map(w => { const ps = all.filter(p => p.week_id === w.id); return `<tr><td><b>الأسبوع ${w.id}</b><div class="hint">${h(w.title)}</div></td><td>${n(cnt(ps, 'x'))}</td><td>${n(cnt(ps, 'youtube'))}</td><td>${!started(w) ? '<span class="chip none">لم يبدأ</span>' : ps.length ? '<span class="chip ok">تم النشر</span>' : '<span class="chip warn">لا يوجد نشر</span>'}</td></tr>`; }).join('')}
    </tbody></table></div></div>
    <div class="card"><h2>${PG.pw === 'all' ? 'كل المنشورات' : 'منشورات الأسبوع ' + PG.pw}</h2>
      ${list.length ? list.map(p => `<div class="row-line"><span class="plat ${p.platform}">${PLAT[p.platform].ico}</span><div class="grow"><a href="${h(p.url)}" target="_blank" rel="noopener"><b>${h(p.title || 'منشور على ' + PLAT[p.platform].name)}</b></a><div class="hint">${PLAT[p.platform].name} — الأسبوع ${p.week_id || '—'} — ${fmtDate(p.posted_on)}</div></div>
        ${canAdd && (S.me.role === 'admin' || p.created_by === S.me.id) ? `<button class="btn no sm" data-act="post-del" data-id="${p.id}">حذف</button>` : ''}</div>`).join('') : '<div class="empty">لا توجد منشورات بعد.</div>'}</div>`;
  } catch (e) { fail(main, e); }
}
function postAdd(btn) {
  const url = val('p-url'), pl = platformOf(url);
  if (!pl) return toast('الرابط يجب أن يكون من إكس (x.com) أو يوتيوب (youtube.com / youtu.be).', true);
  busy(btn, async () => {
    await q(sb.from('media_posts').insert({ url, platform: pl, week_id: +val('p-week'), posted_on: val('p-date') || todayStr(), title: val('p-title') || null, created_by: S.me.id }));
    await renderPosts();
  }, 'أُضيف المنشور.');
}

/* ---------- التقييمات ---------- */
function scale(name, val, labels) {
  return `<div class="scale" role="radiogroup">${[1, 2, 3, 4, 5].map(v => `<label${labels ? ` title="${h(labels[v - 1])}"` : ''}><input type="radio" name="${name}" value="${v}" ${+val === v ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>`;
}
const stars = v => `<span class="stars">${'★'.repeat(v)}<i>${'★'.repeat(5 - v)}</i></span>`;
function dayRatingCard(w) {
  const v = PG.dayFb && PG.dayFb.answers && +PG.dayFb.answers.q1;
  return `<div class="card rate-card" id="day-card"><h2>⭐ قيّم لقاء الأسبوع ${w.id}</h2><p class="sub">${h(C.DAY_QUESTION)} <span class="hint">(1 منخفض، 5 مرتفع)</span></p>
    <div class="scale big">${[1, 2, 3, 4, 5].map(x => `<button class="${v === x ? 'on' : ''}" data-act="rate-day" data-w="${w.id}" data-v="${x}">${x}</button>`).join('')}</div>
    ${v ? `<p class="hint" style="margin:8px 0 0">قيّمته ${v} من 5، ويمكنك تغيير تقييمك.</p>` : ''}</div>`;
}
function surveyCards(weeks, st, fbs) {
  const done = (t, r) => (fbs || []).some(f => f.type === t && f.ref === r);
  const cards = [];
  if (st && st.pre_open && !done('pre', 'main')) cards.push(['📝 القياس القبلي', 'قبل أن تبدأ رحلتك في البرنامج، أجب عن عبارات قصيرة تقيس جداراتك القيادية الآن.', '#/survey/pre/main', 'ابدأ القياس']);
  if (st && st.post_open && !done('post', 'main')) cards.push(['🏁 القياس البعدي', 'في ختام البرنامج، أجب عن نفس العبارات لنقيس أثر البرنامج عليك.', '#/survey/post/main', 'ابدأ القياس']);
  (C.COMPETENCIES || []).forEach(c => {
    const last = weeks.find(w => w.id === c.weeks[c.weeks.length - 1]);
    if (last && started(last) && !done('competency', c.key)) cards.push([`⭐ تقييم ${c.name}`, 'انتهت هذه الجدارة. شاركنا رأيك في المدرب والمحتوى وبيئة التدريب.', `#/survey/competency/${c.key}`, 'قيّم الجدارة']);
  });
  return cards.map(([t, p, href, btn]) => `<div class="card survey-card"><div class="grow"><h2>${t}</h2><p class="sub" style="margin:0">${p}</p></div><a class="btn gold" href="${href}">${btn}</a></div>`).join('');
}
function surveyDef(type, ref) {
  if (type === 'pre' || type === 'post') return {
    title: type === 'pre' ? '📝 القياس القبلي' : '🏁 القياس البعدي',
    intro: 'اقرأ كل عبارة، واختر مدى انطباقها عليك الآن بصدق. لا توجد إجابة صحيحة أو خاطئة، والهدف قياس أثر البرنامج.',
    labels: C.PREPOST_SCALE, comment: false,
    groups: C.PREPOST.map(g => ({ name: g.name, items: g.items.map((t, i) => ({ id: g.key + (i + 1), t })) }))
  };
  const c = (C.COMPETENCIES || []).find(x => x.key === ref);
  if (type === 'competency' && c) return {
    title: `⭐ تقييم ${c.name}`, intro: 'قيّم كل عبارة من 1 (منخفض) إلى 5 (مرتفع).', labels: null, comment: true,
    groups: C.COMPETENCY_EVAL.map((g, gi) => ({ name: g.group, items: g.items.map((t, i) => ({ id: 'g' + gi + '_' + i, t })) }))
  };
  return null;
}
async function renderSurvey(main, type, ref) {
  const d = surveyDef(type, ref);
  if (!d) { location.hash = '#/home'; return; }
  const [st, ex] = await Promise.all([loadSettings(), q(sb.from('feedback').select('id').eq('student_id', S.me.id).eq('type', type).eq('ref', ref))]);
  const back = `<div class="actions"><a class="btn" href="#/home">الرجوع إلى إنجازي</a></div>`;
  if (ex.length) { main.innerHTML = `<div class="card empty"><h2>شكرًا لك 🌟</h2><p>أرسلت هذا التقييم من قبل.</p>${back}</div>`; return; }
  if ((type === 'pre' || type === 'post') && !(st && st[type + '_open'])) { main.innerHTML = `<div class="card empty"><h2>${d.title}</h2><p>هذا القياس غير متاح حاليًا.</p>${back}</div>`; return; }
  PG = { survey: { type, ref, ids: d.groups.flatMap(g => g.items.map(i => i.id)) } };
  let k = 0;
  main.innerHTML = `
  <div class="head"><div class="grow"><h1>${d.title}</h1><p>${h(d.intro)}</p></div></div>
  ${d.labels ? `<div class="sv-legend">${d.labels.map((l, i) => `<span><b>${i + 1}</b> ${h(l)}</span>`).join('')}</div>` : ''}
  <div class="card">${d.groups.map(g => `<h3 class="sv-group">${h(g.name)}</h3>${g.items.map(it => `<div class="sv-item" id="sv-row-${it.id}"><p><span class="sv-n">${n(++k)}</span>${h(it.t)}</p>${scale('sv-' + it.id, null, d.labels)}</div>`).join('')}`).join('')}
    ${d.comment ? `<label class="field" style="margin-top:16px"><span>ما أبرز ما استفدته؟ وما مقترحاتك للتحسين؟ (اختياري)</span><textarea id="sv-comment" maxlength="1500"></textarea></label>` : ''}
    <div class="actions"><button class="btn gold" data-act="survey-send">إرسال</button><a class="btn ghost" href="#/home">لاحقًا</a></div></div>`;
}
function surveySend(btn) {
  const sv = PG.survey; if (!sv) return;
  const answers = {}, missing = [];
  sv.ids.forEach(id => { const r = document.querySelector(`input[name="sv-${id}"]:checked`); if (r) answers[id] = +r.value; else missing.push(id); });
  document.querySelectorAll('.sv-item.miss').forEach(e => e.classList.remove('miss'));
  if (missing.length) {
    missing.forEach(id => { const e = $('sv-row-' + id); if (e) e.classList.add('miss'); });
    $('sv-row-' + missing[0]).scrollIntoView({ behavior: 'smooth', block: 'center' });
    return toast(`بقيت ${n(missing.length)} ${missing.length === 1 ? 'عبارة' : 'عبارات'} دون إجابة.`, true);
  }
  busy(btn, async () => {
    await q(sb.from('feedback').insert({ student_id: S.me.id, type: sv.type, ref: sv.ref, answers, comment: val('sv-comment') || null }));
    location.hash = '#/home';
  }, 'شكرًا لك، وصل تقييمك 🌟');
}

/* ---------- قياس الأثر ---------- */
async function renderImpact() {
  const main = shell('impact');
  try {
    const [weeks, students, fb, subs, st] = await Promise.all([loadWeeks(), loadStudents(), q(sb.from('feedback').select('*').range(0, 9999)), loadSubsMeta(), loadSettings()]);
    const act = students.filter(x => x.status === 'active'), ids = new Set(act.map(x => x.id));
    const F = fb.filter(f => ids.has(f.student_id));
    const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    const vals = (rows, keys) => rows.flatMap(r => keys.map(k => +(r.answers || {})[k]).filter(Boolean));
    const pre = F.filter(f => f.type === 'pre'), post = F.filter(f => f.type === 'post');
    const allKeys = C.PREPOST.flatMap(g => g.items.map((_, i) => g.key + (i + 1)));
    const preAll = avg(vals(pre, allKeys)), postAll = avg(vals(post, allKeys));
    const change = preAll && postAll ? (postAll - preAll) / preAll * 100 : null;
    const comp = C.PREPOST.map(g => { const ks = g.items.map((_, i) => g.key + (i + 1)); const a = avg(vals(pre, ks)), b = avg(vals(post, ks)); return { g, a, b, d: a && b ? (b - a) / a * 100 : null, items: g.items.map((t, i) => ({ t, a: avg(vals(pre, [ks[i]])), b: avg(vals(post, [ks[i]])) })) }; });
    const day = weeks.map(w => { const r = F.filter(f => f.type === 'day' && f.ref === String(w.id)).map(f => +f.answers.q1).filter(Boolean); return { w, n: r.length, a: avg(r) }; });
    const pr = KINDS.map(k => { const r = subs.filter(x => ids.has(x.student_id) && x.kind === k.id && x.self_rating).map(x => +x.self_rating); return { k, n: r.length, a: avg(r) }; });
    const ce = (C.COMPETENCIES || []).map(c => { const rows = F.filter(f => f.type === 'competency' && f.ref === c.key); return { c, n: rows.length, groups: C.COMPETENCY_EVAL.map((g, gi) => ({ g, a: avg(vals(rows, g.items.map((_, i) => 'g' + gi + '_' + i))) })), comments: rows.filter(r => r.comment).map(r => r.comment) }; });
    const pctBar = (a, cls = '') => `<span class="meter"><i class="${cls}" style="width:${a ? a / 5 * 100 : 0}%"></i></span><b>${a ? n(a) : '—'}</b>`;
    const chg = d => d == null ? '' : `<span class="chip ${d >= 0 ? 'ok' : 'bad'}">${d >= 0 ? '▲' : '▼'} ${n(Math.abs(d))}٪</span>`;
    const admin = S.me.role === 'admin';
    const tog = (f, label) => `<button class="btn ${st && st[f] ? 'no' : 'gold'} sm" data-act="pp-toggle" data-f="${f}" data-v="${st && st[f] ? 0 : 1}">${st && st[f] ? 'إغلاق ' : 'فتح '}${label}</button>`;
    main.innerHTML = `
    <div class="head"><div class="grow"><h1>📊 قياس الأثر والرضا</h1><p>القياس القبلي والبعدي، وتقييمات الطلاب للقاءات والممارسات والجدارات</p></div>
      <button class="btn ghost sm no-print" data-act="print">طباعة / PDF</button></div>
    ${admin ? `<div class="card no-print"><h2>التحكم في القياس</h2><p class="sub">عند الفتح تظهر للطلاب بطاقة القياس في صفحتهم الرئيسية.</p>
      <div class="actions" style="margin-top:0">${tog('pre_open', 'القياس القبلي')}${tog('post_open', 'القياس البعدي')}
      <span class="hint">القبلي: ${st && st.pre_open ? 'مفتوح' : 'مغلق'} — البعدي: ${st && st.post_open ? 'مفتوح' : 'مغلق'}</span></div></div>` : ''}
    <div class="kpis">
      <div class="kpi"><b>${n(pre.length)}/${n(act.length)}</b><span>أجابوا القياس القبلي</span></div>
      <div class="kpi"><b>${n(post.length)}/${n(act.length)}</b><span>أجابوا القياس البعدي</span></div>
      <div class="kpi"><b>${preAll ? n(preAll) : '—'}</b><span>متوسط القبلي من 5</span></div>
      <div class="kpi"><b>${postAll ? n(postAll) : '—'}</b><span>متوسط البعدي من 5</span></div>
      <div class="kpi hero"><b>${change == null ? '—' : (change >= 0 ? '▲ ' : '▼ ') + n(Math.abs(change)) + '٪'}</b><span>${change != null && change < 0 ? 'نسبة التراجع' : 'نسبة التحسن'}</span></div>
    </div>
    <div class="card"><h2>أثر البرنامج: القبلي مقابل البعدي</h2><p class="sub">متوسط إجابات الطلاب لكل جدارة من 5. الرمادي قبل البرنامج، والكحلي بعده.</p>
      ${comp.map(x => `<div class="pp"><div class="pp-h"><b>${h(x.g.name)}</b>${chg(x.d)}</div>
        <div class="bar-row"><span>قبلي</span>${pctBar(x.a, 'gray')}</div><div class="bar-row"><span>بعدي</span>${pctBar(x.b)}</div></div>`).join('')}
      <details class="spec" style="margin-top:12px"><summary><b>تفاصيل كل عبارة</b></summary><div class="scroll" style="margin-top:10px"><table><thead><tr><th>العبارة</th><th>قبلي</th><th>بعدي</th><th>التغير</th></tr></thead><tbody>
        ${comp.flatMap(x => x.items.map(i => `<tr><td>${h(i.t)}<div class="hint">${h(x.g.name)}</div></td><td>${i.a ? n(i.a) : '—'}</td><td>${i.b ? n(i.b) : '—'}</td><td>${chg(i.a && i.b ? (i.b - i.a) / i.a * 100 : null)}</td></tr>`)).join('')}
      </tbody></table></div></details></div>
    <div class="grid g2">
      <div class="card"><h2>الفائدة من اللقاءات التدريبية</h2><p class="sub">${h(C.DAY_QUESTION)}</p><div class="bars">
        ${day.map(x => `<div class="bar-row"><span>الأسبوع ${x.w.id} <small class="hint">(${n(x.n)})</small></span>${pctBar(x.a, 'gold')}</div>`).join('')}</div></div>
      <div class="card"><h2>الاستفادة من الممارسات</h2><p class="sub">تقييم الطالب لاستفادته عند رفع كل ممارسة.</p><div class="bars">
        ${pr.map(x => `<div class="bar-row"><span>${x.k.name} <small class="hint">(${n(x.n)})</small></span>${pctBar(x.a, 'gold')}</div>`).join('')}</div></div>
    </div>
    <div class="card"><h2>تقييم الجدارات (المدرب والمحتوى وبيئة التدريب)</h2><div class="scroll"><table><thead><tr><th>الجدارة</th><th>المقيّمون</th>${C.COMPETENCY_EVAL.map(g => `<th>${h(g.group)}</th>`).join('')}</tr></thead><tbody>
      ${ce.map(x => `<tr><td><b>${h(x.c.name)}</b></td><td>${n(x.n)}</td>${x.groups.map(g => `<td class="num">${g.a ? n(g.a) : '—'}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    ${ce.some(x => x.comments.length) ? ce.filter(x => x.comments.length).map(x => `<details class="spec" style="margin-top:12px"><summary><b>آراء الطلاب في ${h(x.c.name)}</b><span class="chip">${n(x.comments.length)}</span></summary>${x.comments.map(cm => `<div class="sub-box"><p>${h(cm)}</p></div>`).join('')}</details>`).join('') : ''}</div>`;
  } catch (e) { fail(main, e); }
}

/* ---------- نظام البرنامج ---------- */
async function renderSystem() {
  const main = shell('system');
  try {
    const [weeks, st] = await Promise.all([loadWeeks(), loadSettings()]);
    const t = v => v ? fmtTime('2000-01-01T' + v.slice(0, 5) + ':00+03:00') : '';
    const first = weeks[0], last = weeks[weeks.length - 1];
    main.innerHTML = `
    <div ${heroAttr(7)}><div class="grow"><h1>📘 نظام البرنامج</h1><p>كل ما تحتاج معرفته عن ${h(C.PROGRAM_NAME)}: الجدول، والدرجات، والحضور، والتحفيز، والاستبعاد</p></div></div>
    <div class="sys-grid">
      <section class="card"><h2>🗓️ نظام البرنامج</h2>
        <ul class="sys-list">
          <li><b>المدة:</b> ${n(weeks.length)} أسابيع${first && last ? `، من ${fmtDate(first.meeting_date)} إلى ${fmtDate(last.meeting_date)}` : ''}.</li>
          <li><b>اللقاء الحضوري:</b> كل يوم اثنين، ويُشترط حضوره كاملًا.</li>
          <li><b>الجدارات:</b> ${(C.COMPETENCIES || []).map(c => h(c.name)).join('، ')}.</li>
          <li><b>متوافق مع الجدول الدراسي:</b> يتوقف في الإجازات وأسابيع الاختبارات، مع استمرار المتابعة عبر المنصة.</li>
        </ul>
        <div class="scroll"><table class="sys-table"><thead><tr><th>اليوم</th><th>المطلوب</th><th>المدة</th></tr></thead><tbody>
          <tr><td>الاثنين</td><td>اللقاء التدريبي الحضوري</td><td>3 ساعات</td></tr>
          ${KINDS.map(k => `<tr><td>${k.day}</td><td>${k.name}</td><td>${k.mins} دقيقة</td></tr>`).join('')}
        </tbody></table></div></section>
      <section class="card"><h2>💯 الدرجة الأسبوعية (${n(WEEK_MAX)} درجة)</h2>
        <div class="score-bars">
          <div style="flex:${P.attendance}"><b>${n(P.attendance)}</b><span>حضور اللقاء</span></div>
          ${KINDS.map(k => `<div style="flex:${P[k.id]}"><b>${n(P[k.id])}</b><span>${k.name}</span></div>`).join('')}
        </div>
        <ul class="sys-list" style="margin-top:14px">
          <li>الممارسات تُنفَّذ <b>حتى لو غاب الطالب</b> عن اللقاء.</li>
          <li>يرفع الطالب كل ممارسة نصًا أو ملف Word أو PDF، ويقيّم استفادته منها.</li>
          <li>${st && st.limit_submission_window ? 'الرفع متاح من يوم اللقاء حتى نهاية يوم الأحد التالي.' : 'رفع الممارسات مفتوح في أي وقت.'}</li>
          <li>يراجع الأخصائي كل ممارسة: يقبلها مع درجة، أو يطلب إعادتها مع ملاحظة.</li>
        </ul></section>
      <section class="card"><h2>📍 التحضير والحضور المبكر</h2>
        <ul class="sys-list">
          <li>يسجّل الطالب حضوره بنفسه من المنصة عند وصوله إلى ${h((st && st.place_name) || 'مقر البرنامج')}، ويُحفظ <b>وقت التحضير</b>.</li>
          <li><b>درجة الحضور حسب وقت التحضير:</b></li></ul>
        <div class="period-row">
          <div class="period p30"><b>30</b><span>⭐ مبكر</span><small>${st && st.early_until ? `حتى ${t(st.early_until)}` : ''}</small></div>
          <div class="period p20"><b>20</b><span>فترة العصر</span><small>${st && st.asr_until ? `حتى ${t(st.asr_until)}` : ''}</small></div>
          <div class="period p10"><b>10</b><span>فترة المغرب</span><small>بعد ذلك</small></div>
        </div>
        <ul class="sys-list" style="margin-top:14px">
          <li>يسجّل مدير النظام <b>وقت الانصراف</b>، و<b>من ينصرف قبل نهاية اللقاء يخسر درجة الفترات التي لم يحضرها</b>: قبل فترة المغرب −10، وقبل فترة العصر −20.</li>
          <li>يمكن للأخصائي تعديل حالة الحضور (حاضر، غائب، مستأذن).</li>
        </ul></section>
      <section class="card sys-warn"><h2>⚠️ الإنذار والاستبعاد</h2>
        <div class="rules">
          <div class="rule warn"><h3>إنذار بالاستبعاد</h3><p>الغياب <b>${R.absenceWarning === 2 ? 'مرتين' : n(R.absenceWarning) + ' مرات'}</b>، أو عدم تنفيذ <b>${n(R.practiceWarning)}</b> ممارسات.</p></div>
          <div class="rule exclude"><h3>الاستبعاد من البرنامج</h3><p>الغياب <b>${n(R.absenceExclusion)} مرات</b>، أو عدم تنفيذ <b>${n(R.practiceExclusion)}</b> ممارسة.</p></div>
        </div>
        <p class="hint" style="margin:12px 0 0">الممارسات غير المنفّذة تتراكم عبر الأسابيع، ولا يلزم أن تكون في أسبوع واحد. وتظهر للطالب في صفحته رسالة تنبيه فور وصوله إلى حد الإنذار.</p></section>
    </div>
    <section class="card"><h2>🏅 آلية التحفيز</h2>
      <div class="incent">${(C.INCENTIVES || []).map(x => `<div class="inc"><span class="inc-ico">${x.icon}</span><h3>${h(x.title)}</h3><p>${h(x.text)}</p></div>`).join('')}</div></section>`;
  } catch (e) { fail(main, e); }
}

/* ---------- تقرير الممارسات ---------- */
const PST = {
  approved: { t: 'مقبولة', c: 'approved', done: 1 },
  pending: { t: 'بانتظار المراجعة', c: 'pending', done: 1 },
  rejected: { t: 'مطلوب إعادتها', c: 'rejected', done: 0 },
  draft: { t: 'مسودة لم تُرسل', c: 'draft', done: 0 },
  none: { t: 'لم تُنفَّذ', c: 'none', done: 0 }
};
async function renderPracticeReport() {
  const main = shell('reports');
  try {
    const [weeks, students] = await Promise.all([loadWeeks(), loadStudents()]);
    if (!S.staff.length) await loadStaff();
    PG.pw = PG.pw || String(currentWeek(weeks).id); PG.pk = PG.pk || 'all'; PG.pv = PG.pv || 'missing'; PG.term = PG.term || '';
    let x = sb.from('submissions').select('student_id,week_id,kind,status').range(0, 9999);
    if (PG.pw !== 'all') x = x.eq('week_id', +PG.pw);
    PG.prData = { weeks, students, subs: await q(x) };
    drawPracticeReport(main);
  } catch (e) { fail(main, e); }
}
function drawPracticeReport(main) {
    const { weeks, students, subs } = PG.prData;
    const startedW = weeks.filter(started);
    const map = new Map(subs.map(r => [r.student_id + '|' + r.week_id + '|' + r.kind, r.status]));
    const list = scoped(students).filter(s => s.status === 'active');
    const wks = PG.pw === 'all' ? startedW : weeks.filter(w => w.id === +PG.pw);
    const kinds = PG.pk === 'all' ? KINDS : KINDS.filter(k => k.id === PG.pk);
    const rows = list.map(s => {
      const cells = wks.filter(w => inWeek(s.id, w, KINDS.some(k => map.has(s.id + '|' + w.id + '|' + k.id)))).flatMap(w => kinds.map(k => ({ w, k, st: map.get(s.id + '|' + w.id + '|' + k.id) || 'none' })));
      const done = cells.filter(c => PST[c.st].done).length;
      return { s, cells, done, req: cells.length, missing: cells.filter(c => !PST[c.st].done) };
    });
    const complete = rows.filter(r => r.req && r.done === r.req), incomplete = rows.filter(r => r.done < r.req);
    const shown = (PG.pv === 'missing' ? incomplete : PG.pv === 'done' ? complete : rows).filter(r => matchName(r.s, PG.term));
    const single = PG.pw !== 'all', wk = single ? wks[0] : null;
    const scopeTxt = single ? `الأسبوع ${wk.id}: ${wk.title}` : `كل الأسابيع حتى الآن (${n(startedW.length)})`;
    const kindTxt = PG.pk === 'all' ? 'كل الممارسات' : kinds[0].name;
    const missTxt = r => {
      if (single) return r.missing.map(c => c.k.name).join('، ');
      const byW = new Map(); r.missing.forEach(c => { if (!byW.has(c.w.id)) byW.set(c.w.id, []); byW.get(c.w.id).push(c.k.name); });
      return [...byW].map(([wid, ks]) => `الأسبوع ${wid}: ${ks.length === kinds.length && kinds.length > 1 ? 'كل الممارسات' : ks.join('، ')}`).join(' · ');
    };
    const perKind = kinds.map(k => ({ k, done: rows.filter(r => r.cells.filter(c => c.k.id === k.id).every(c => PST[c.st].done) && r.cells.some(c => c.k.id === k.id)).length }));
    PG.copy = () => {
      const lines = incomplete.map((r, i) => `${i + 1}. ${r.s.full_name}${kinds.length > 1 || !single ? ' — ' + missTxt(r) : ''}`);
      return `لم ينفّذوا ${kindTxt} — ${scopeTxt}:\n` + (lines.join('\n') || 'لا أحد، الجميع أنجز ✅');
    };
    PG.csv = () => downloadCSV(`تقرير-الممارسات-${single ? 'الأسبوع-' + wk.id : 'كل-الأسابيع'}.csv`, [
      ['الطالب', 'المدرسة', 'الأخصائي', 'رقم الجوال', ...(single ? kinds.map(k => k.name) : []), 'المنفّذ', 'المطلوب', 'لم يُنفَّذ'],
      ...rows.map(r => [r.s.full_name, r.s.school || '', staffName(r.s.specialist_id), r.s.phone || '', ...(single ? r.cells.map(c => PST[c.st].t) : []), r.done, r.req, missTxt(r)])
    ]);
    const tab = (v, t, c) => `<button class="${PG.pv === v ? 'on' : ''}" data-act="pr-view" data-v="${v}">${t} <b>${n(c)}</b></button>`;
    main.innerHTML = repTabs() + `
    <div class="print-only" style="align-items:center;gap:16px;margin-bottom:16px"><img src="assets/association-logo.png" alt="" style="height:50px"><div><b>تقرير تنفيذ الممارسات — ${h(C.PROGRAM_NAME)}</b><div class="hint">${h(scopeTxt)} — ${h(kindTxt)} — ${fmtDate(todayStr())}</div></div></div>
    <div class="head"><div class="grow"><h1>📋 تقرير تنفيذ الممارسات</h1><p>من نفّذ ومن لم ينفّذ، بالأسماء</p></div>
      <label class="no-print">الأسبوع <select data-act-change="pr-week">${weeks.map(w => `<option value="${w.id}" ${String(w.id) === PG.pw ? 'selected' : ''}>الأسبوع ${w.id}${started(w) ? '' : ' (لم يبدأ)'}</option>`).join('')}<option value="all" ${PG.pw === 'all' ? 'selected' : ''}>كل الأسابيع حتى الآن</option></select></label>
      <label class="no-print">الممارسة <select data-act-change="pr-kind"><option value="all">كل الممارسات</option>${KINDS.map(k => `<option value="${k.id}" ${k.id === PG.pk ? 'selected' : ''}>${k.name}</option>`).join('')}</select></label>
      ${S.me.role === 'specialist' ? `<span class="no-print">${scopeToggle()}</span>` : ''}</div>
    ${!wks.length ? `<div class="card empty">لم يبدأ أي أسبوع بعد.</div>` : `
    ${single && !started(wk) ? `<div class="banner warn no-print"><b>هذا الأسبوع لم يبدأ بعد</b>لقاؤه يوم ${fmtDate(wk.meeting_date)}، والتقرير سيمتلئ بعد بدء الطلاب في الرفع.</div>` : ''}
    <div class="kpis">
      <div class="kpi hero"><b>${n(complete.length)}/${n(rows.length)}</b><span>أنجزوا ${PG.pk === 'all' ? 'كل الممارسات' : kinds[0].name}</span></div>
      ${perKind.map(p => `<div class="kpi"><b>${n(p.done)}/${n(rows.length)}</b><span>${p.k.name}</span></div>`).join('')}
    </div>
    <div class="card">
      <div class="pr-bar no-print"><div class="seg-tabs">${tab('missing', 'لم ينفّذوا', incomplete.length)}${tab('done', 'نفّذوا', complete.length)}${tab('all', 'الكل', rows.length)}</div>
        <input type="search" id="pr-q" placeholder="🔍 ابحث بالاسم" value="${h(PG.term)}" autocomplete="off">
        <div class="actions" style="margin:0"><button class="btn gold sm" data-act="pr-copy">📋 نسخ أسماء من لم ينفّذ</button><button class="btn ghost sm" data-act="csv">تصدير Excel</button><button class="btn ghost sm" data-act="print">طباعة / PDF</button></div></div>
      <h2 class="print-only">${PG.pv === 'missing' ? 'لم ينفّذوا' : PG.pv === 'done' ? 'نفّذوا' : 'كل الطلاب'} (${n(shown.length)})</h2>
      <div class="scroll"><table class="pr-table"><thead><tr><th>#</th><th>الطالب</th>${single ? kinds.map(k => `<th>${k.name}</th>`).join('') : '<th>المنفّذ</th><th>لم يُنفَّذ</th>'}${S.me.role !== 'specialist' || !S.onlyMine ? '<th>الأخصائي</th>' : ''}</tr></thead><tbody>
      ${shown.length ? shown.map((r, i) => `<tr class="click" data-go="#/student/${r.s.id}${single ? '/' + wk.id : ''}"><td class="num">${n(i + 1)}</td><td><b>${h(r.s.full_name)}</b><div class="hint">${h(r.s.school || '')}${r.s.phone ? ' · ' + h(r.s.phone) : ''}</div></td>
        ${single ? r.cells.map(c => `<td><span class="chip ${PST[c.st].c}">${PST[c.st].t}</span></td>`).join('') : `<td><span class="chip ${r.done === r.req ? 'approved' : 'none'}">${n(r.done)} من ${n(r.req)}</span></td><td class="miss-list">${h(missTxt(r)) || '<span class="hint">—</span>'}</td>`}
        ${S.me.role !== 'specialist' || !S.onlyMine ? `<td>${h(staffName(r.s.specialist_id) || '—')}</td>` : ''}</tr>`).join('')
        : `<tr><td colspan="6" class="empty">${PG.term ? 'لا يوجد طالب بهذا الاسم.' : PG.pv === 'missing' ? 'الجميع نفّذ ✅' : 'لا يوجد طلاب في هذه القائمة.'}</td></tr>`}
      </tbody></table></div>
      <p class="hint" style="margin:10px 0 0">«نفّذ» = أرسل الممارسة (مقبولة أو بانتظار المراجعة). أما «مطلوب إعادتها» و«مسودة لم تُرسل» فتُحسب ضمن «لم ينفّذ» حتى يُرسلها الطالب.</p>
    </div>`}`;
    const qi = $('pr-q');
    if (qi) qi.addEventListener('input', e => { PG.term = e.target.value; const pos = e.target.selectionStart; drawPracticeReport(main); const n2 = $('pr-q'); if (n2) { n2.focus(); n2.setSelectionRange(pos, pos); } });
}

/* ---------- الأحداث ---------- */
const ACTIONS = {
  notif: b => openNotif(b),
  'notif-compose': () => { NOTIF.compose = !NOTIF.compose; drawNotif(); if (NOTIF.compose) $('np-title').focus(); },
  'notif-send': b => {
    const title = val('np-title').trim(), body = val('np-body').trim(), aud = val('np-aud');
    if (!title) { $('np-title').focus(); return toast('اكتب عنوان الإشعار.', true); }
    busy(b, async () => {
      const c = await q(sb.rpc('send_announcement', { p_title: title, p_body: body, p_audience: aud }));
      NOTIF.compose = false;
      NOTIF.list = await q(sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50));
      drawNotif(); refreshBell();
      toast(`أُرسل الإشعار إلى ${n(c)} حساب.`);
    });
  },
  'notif-clear': b => {
    if (!confirm('مسح كل الإشعارات من قائمتك؟')) return;
    busy(b, async () => { await q(sb.from('notifications').delete().eq('user_id', S.me.id)); NOTIF.list = []; NOTIF.unread = 0; drawNotif(); paintBell(); });
  },
  'notif-go': b => {
    const x = NOTIF.list.find(y => String(y.id) === b.dataset.id); if (!x || !x.link) return;
    closeNotif();
    if (x.link.startsWith('#')) { if (location.hash === x.link) route(); else location.hash = x.link; }
    else if (/^https?:\/\//.test(x.link)) window.open(x.link, '_blank', 'noopener');
  },
  logout: async () => { closeNotif(); await sb.auth.signOut(); S.me = null; S.session = null; location.hash = '#/login'; route(); },
  reload: () => { S.me = null; route(); },
  submit: submitPractice,
  'ph-rm': b => { const arr = PG.ph[b.dataset.key] || []; const ix = arr.findIndex(x => x.path === b.dataset.path); if (ix >= 0) arr.splice(ix, 1); const box = b.closest('.ph-item'); if (box) box.remove(); toast('ستُحذف الصورة عند الحفظ.'); },
  'ph-open': b => { const imgs = [...b.closest('.fv-photos').querySelectorAll('img[src]')].map(i => i.src); const me = b.querySelector('img'); if (imgs.length) openPhoto(Math.max(imgs.indexOf(me.src), 0), imgs); },
  checkin: selfCheckIn,
  'rate-day': b => busy(b, async () => {
    const wid = b.dataset.w, v = +b.dataset.v;
    await q(sb.from('feedback').upsert({ student_id: S.me.id, type: 'day', ref: wid, answers: { q1: v } }, { onConflict: 'student_id,type,ref' }));
    PG.dayFb = { answers: { q1: v } }; const c = $('day-card'); if (c) c.outerHTML = dayRatingCard({ id: +wid });
  }, 'شكرًا لتقييمك 🌟'),
  'survey-send': surveySend,
  'pp-toggle': b => busy(b, async () => { const f = b.dataset.f; await q(sb.from('settings').update({ [f]: b.dataset.v === '1' }).eq('id', 1)); await renderImpact(); }, 'تم التحديث.'),
  'media-up': mediaUpload,
  'media-del': b => { if (!armed(b, 'تأكيد الحذف')) return; busy(b, async () => { const it = (PG.items || []).find(x => x.id === b.dataset.id); await q(sb.from('media_items').delete().eq('id', b.dataset.id)); if (it && it.file_path) await sb.storage.from('media').remove([it.file_path]); await renderMedia(); }, 'حُذف.'); },
  'media-fix': async b => {
    const ids = [...(PG.bad || [])]; if (!ids.length) return;
    let ok = 0, bad = 0;
    await busy(b, async () => {
      for (const id of ids) { const it = PG.items.find(x => x.id === id); if (!it) continue; b.textContent = `جارٍ الإصلاح ${n(ok + bad + 1)} من ${n(ids.length)}…`; try { await fixMediaItem(it); ok++; } catch (e) { console.error(e); bad++; } }
      PG.bad = new Set(); await renderMedia();
    });
    toast(bad ? `أُصلحت ${n(ok)} صورة، وتعذّر إصلاح ${n(bad)}. احذفها وارفعها بصيغة JPG.` : `أُصلحت ${n(ok)} صورة ✅`, !!bad);
  },
  'media-open': b => { if (b.classList.contains('bad')) return; const it = PG.items[+b.dataset.i]; if (it.kind === 'photo') openPhoto(PG.photoList.indexOf(PG.urls[it.file_path]), PG.photoList); else window.open(it.kind === 'link' ? it.url : PG.urls[it.file_path], '_blank', 'noopener'); },
  'post-add': postAdd,
  'post-del': b => { if (!armed(b, 'تأكيد الحذف')) return; busy(b, async () => { await q(sb.from('media_posts').delete().eq('id', b.dataset.id)); await renderPosts(); }, 'حُذف.'); },
  'set-here': setHere,
  'set-save': saveSettings,
  rv: reviewAction,
  file: b => openFile(b.dataset.b, b.dataset.p),
  att: markAttendance,
  checkout: checkoutSelected,
  'co-clear': b => busy(b, async () => { await q(sb.rpc('admin_clear_checkout', { p_week: PG.w.id, p_student: b.dataset.sid })); await PG.reload(); }, 'أُلغي الانصراف.'),
  'att-all': markAllPresent,
  'att-xlsx': exportAttXlsx,
  'att-pdf': printAttAll,
  'sheet-up': uploadSheet,
  csv: () => PG.csv && PG.csv(),
  'rep-tab': b => { S.repTab = b.dataset.t; renderReports(); },
  'sr-pick': b => { PG.school = b.dataset.k; renderReports(); },
  'wr-print': async b => { await busy(b, async () => { const imgs = [...document.querySelectorAll('.wr img')]; await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 6000); }))); }); window.print(); },
  'pr-view': b => { PG.pv = b.dataset.v; drawPracticeReport($('main')); },
  'pr-copy': async () => { const txt = PG.copy && PG.copy(); if (!txt) return; try { await navigator.clipboard.writeText(txt); toast('نُسخت الأسماء، الصقها في واتساب.'); } catch { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('نُسخت الأسماء، الصقها في واتساب.'); } catch { toast('تعذّر النسخ.', true); } t.remove(); } },
  print: () => window.print(),
  photo: b => openPhoto(+b.dataset.i),
  'lb-close': closePhoto,
  'lb-prev': () => openPhoto(lbIndex - 1),
  'lb-next': () => openPhoto(lbIndex + 1),
  'u-create': b => {
    const role = val('nu-role'), id = digits(val('nu-id')), name = val('nu-name'), phone = digits(val('nu-phone'));
    if (!/^\d{10}$/.test(id)) return toast('رقم الهوية يجب أن يكون 10 أرقام.', true);
    if (name.split(/\s+/).length < 2) return toast('اكتب الاسم الكامل.', true);
    if (phone && !/^05\d{8}$/.test(phone)) return toast('رقم الجوال يجب أن يبدأ بـ 05 ويتكون من 10 أرقام.', true);
    const st = role === 'student';
    let school = val('nu-school');
    if (st && school === OTHER) { school = val('nu-school-o').trim(); if (!school) { $('nu-school-o').focus(); return toast('اكتب اسم المدرسة.', true); } }
    school = school || null;
    busy(b, async () => {
      await q(sb.rpc('admin_create_user', { p_national_id: id, p_full_name: name, p_role: role, p_phone: phone || null,
        p_school: st ? school : null, p_grade: st ? val('nu-grade') : null, p_specialist: st ? (val('nu-spec') || null) : null }));
      if (st && val('nu-join')) await q(sb.from('profiles').update({ joined_on: val('nu-join') }).eq('username', id).eq('role', 'student'));
      PG.bulk = null; await renderUsers();
    }, `أُنشئ الحساب. اسم الدخول ${id} وكلمة المرور 123456`);
  },
  'u-school-save': b => { const v = val('us-' + b.dataset.id).trim(); if (!v) return toast('اكتب اسم المدرسة.', true); saveSchool(b, b.dataset.id, v, true); },
  'xl-template': () => xlTemplate(),
  'xl-cancel': () => { PG.preview = null; renderUsers(); },
  'xl-import': b => {
    const rows = (PG.preview || []).filter(r => !r.err), spec = val('nu-bulk-spec') || null;
    if (!rows.length) return toast('لا توجد صفوف صالحة للاستيراد.', true);
    busy(b, async () => {
      const res = { ok: 0, fail: (PG.preview || []).filter(r => r.err).map(r => ({ line: r.line, reason: r.err + (r.name ? ' — ' + r.name : '') })) };
      for (const r of rows) {
        b.textContent = `جارٍ الإنشاء ${n(res.ok + 1)} من ${n(rows.length)}…`;
        const { error } = await sb.rpc('admin_create_user', { p_national_id: r.id, p_full_name: r.name, p_role: 'student', p_phone: r.phone || null, p_school: r.school || null, p_grade: r.grade || null, p_specialist: spec });
        if (error) res.fail.push({ line: r.line, reason: errMsg(error) + ' — ' + r.name }); else res.ok++;
      }
      res.fail.sort((x, y) => x.line - y.line);
      PG.bulk = res; PG.preview = null; await renderUsers();
      const st = document.querySelector('.xl-step'); if (st) st.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, null);
  },
  'u-reset': b => {
    if (!armed(b, 'تأكيد: 123456')) return;
    busy(b, async () => { await q(sb.rpc('admin_reset_password', { p_user: b.dataset.id })); await renderUsers(); }, 'أُعيدت كلمة المرور إلى 123456.');
  },
  'u-delete': b => {
    if (!armed(b, 'تأكيد الحذف النهائي')) return;
    busy(b, async () => { await q(sb.rpc('admin_delete_user', { p_user: b.dataset.id })); await renderUsers(); }, 'حُذف الحساب.');
  },
  'wk-img': b => {
    const id = +b.dataset.id, f = $('wki-' + id).files[0];
    if (!f) return toast('اختر صورة أولًا.', true);
    busy(b, async () => {
      const img = await compressImage(f, 1800, 0.88);
      const path = `knowledge-${id}-${Date.now()}.${safeExt(img.name)}`;
      await q(sb.storage.from('workbooks').upload(path, img, { contentType: img.type || undefined }));
      const ta = $('wk-' + id); ta.value = (ta.value ? ta.value.trim() + '\n' : '') + `![شكل توضيحي](wb:${path})`;
    }, 'أُدرجت الصورة. اضغط «حفظ» لحفظ المحتوى.');
  },
  'wb-up': b => {
    const id = +b.dataset.id, f = $('wb-' + id).files[0];
    if (!f) return toast('اختر ملف PDF للكراسة أولًا.', true);
    if (safeExt(f.name) !== 'pdf') return toast('الكراسة يجب أن تكون PDF.', true);
    if (f.size > 20 * 1024 * 1024) return toast('الملف أكبر من 20 ميجابايت.', true);
    busy(b, async () => {
      const path = `week-${id}-${Date.now()}.pdf`;
      await q(sb.storage.from('workbooks').upload(path, f, { contentType: 'application/pdf' }));
      await q(sb.from('weeks').update({ workbook_path: path }).eq('id', id)); await loadWeeks(true); await renderWeeksAdmin();
    }, 'رُفعت كراسة الأسبوع.');
  },
  'w-save': b => {
    const id = +b.dataset.id, row = { title: val('wt-' + id), competency: val('wc-' + id), meeting_date: val('wd-' + id), hijri_date: val('wh-' + id) || null, note: val('wn-' + id) || null, knowledge: val('wk-' + id) || null };
    if (!row.title || !row.meeting_date) return toast('الموضوع والتاريخ مطلوبان.', true);
    busy(b, async () => { await q(sb.from('weeks').update(row).eq('id', id)); await loadWeeks(true); }, 'حُفظ الأسبوع.');
  }
};
document.addEventListener('click', e => {
  const nm = document.querySelector('.nav-more[open]'); if (nm && !e.target.closest('.nav-more')) nm.removeAttribute('open');
  if ($('notif-panel') && !e.target.closest('#notif-panel,.bell')) closeNotif();
  const go = e.target.closest('[data-go]'); if (go && !e.target.closest('a,button')) { location.hash = go.dataset.go; return; }
  const b = e.target.closest('[data-act]'); if (!b || !ACTIONS[b.dataset.act]) return;
  e.preventDefault(); ACTIONS[b.dataset.act](b);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.f && el.closest('.head') && PG.f && ['week', 'kind', 'status'].includes(el.dataset.f) && !el.dataset.actChange) { PG.f[el.dataset.f] = el.value; renderReview(); return; }
  const a = el.dataset.actChange; if (!a) return;
  if (a === 'scope') { S.onlyMine = el.checked; route(); }
  else if (a === 'wr-week') { PG.wr = el.value; renderWeeklyReport(); }
  else if (a === 'pr-week') { PG.pw = el.value; renderPracticeReport(); }
  else if (a === 'pr-kind') { PG.pk = el.value; drawPracticeReport($('main')); }
  else if (a === 'att-week') location.hash = '#/attendance/' + el.value;
  else if (a === 'mode') { const f = el.value === 'file'; $('pt-' + el.dataset.k).hidden = f; $('pf-' + el.dataset.k).hidden = !f; }
  else if (a === 'xl-file') { const f = el.files[0]; if (f) { PG.xlSpec = val('nu-bulk-spec') || null; readExcel(f).then(rows => { PG.preview = rows; PG.bulk = null; renderUsers().then(() => { const c = $('xl-prev'); if (c) c.scrollIntoView({ behavior: 'smooth' }); }); }).catch(e => { console.error(e); toast('تعذّرت قراءة الملف. تأكد أنه ملف Excel صحيح.', true); }); } }
  else if (a === 'sel') { el.checked ? PG.sel.add(el.dataset.sid) : PG.sel.delete(el.dataset.sid); PG.coTime = val('co-time'); drawAttendance($('main'), S.weeks); }
  else if (a === 'sel-all') { PG.coTime = val('co-time'); PG.sel = new Set(el.checked ? PG.list.filter(x => PG.att[x.id] === 'present' && matchName(x, PG.q)).map(x => x.id) : []); drawAttendance($('main'), S.weeks); }
  else if (a === 'att-mode') { S.attMode = el.value ? +el.value : null; drawAttendance($('main'), S.weeks); }
  else if (a === 'att-pts') { const v = +el.value, sid = el.dataset.sid; busy(el, async () => { await q(sb.from('attendance').update({ points: v, early: v === 30 }).eq('week_id', PG.w.id).eq('student_id', sid)); Object.assign(PG.meth[sid], { points: v, early: v === 30 }); drawAttendance($('main'), S.weeks); }, 'عُدّلت درجة الحضور.'); }
  else if (a === 'media-week') { PG.mw = el.value; renderMedia(); }
  else if (a === 'post-week') { PG.pw = el.value; renderPosts(); }
  else if (a === 'nu-role') { $('nu-st').style.display = el.value === 'student' ? '' : 'none'; }
  else if (a === 'u-st') { PG.st = el.value; PG.draw && PG.draw(); }
  else if (a === 'u-sort') { PG.sort = el.value; PG.draw && PG.draw(); }
  else if (a === 'u-tab') { PG.tab = el.value; PG.draw && PG.draw(); renderUsers(); }
  else if (a === 'sr-school') { PG.school = el.value; renderReports(); }
  else if (a === 'rep-from') { PG.from = +el.value; if (PG.to < PG.from) PG.to = PG.from; renderReports(); }
  else if (a === 'rep-to') { PG.to = +el.value; if (PG.from > PG.to) PG.from = PG.to; renderReports(); }
  else if (a === 'nu-school') { const o = $('nu-school-o'); o.style.display = el.value === OTHER ? '' : 'none'; if (el.value === OTHER) o.focus(); }
  else if (a === 'u-join') {
    const id = el.dataset.id, v = el.value || null;
    if (!v) { toast('اختر تاريخ الانضمام.', true); return; }
    busy(el, async () => { await q(sb.from('profiles').update({ joined_on: v }).eq('id', id)); const u = PG.all && PG.all.find(x => x.id === id); if (u) u.joined_on = v; JOIN[id] = v; }, 'حُفظ تاريخ الانضمام، ولن يُحتسب على الطالب ما قبله.');
  }
  else if (a === 'u-school') {
    const td = el.closest('td'), id = el.dataset.id;
    if (el.value === OTHER) {
      td.innerHTML = `<div class="row-mini"><input type="text" id="us-${id}" maxlength="80" placeholder="اسم المدرسة" style="min-width:140px"><button class="btn sm" data-act="u-school-save" data-id="${id}">حفظ</button></div>`;
      $('us-' + id).focus(); return;
    }
    saveSchool(el, id, el.value || null);
  }
  else if (a === 'u-field') {
    const v = el.value || null;
    busy(el, async () => { await q(sb.from('profiles').update({ [el.dataset.f]: v }).eq('id', el.dataset.id)); const u = PG.all && PG.all.find(x => x.id === el.dataset.id); if (u) u[el.dataset.f] = v; }, 'حُفظ التغيير.');
  }
});

/* ---------- التوجيه ---------- */
let lastRoute = '';
async function route() {
  if (!sb) return renderSetup();
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = parts[0] || 'home';
  if (!S.session) return renderLogin();
  if (!S.me) {
    try { S.me = await q(sb.from('profiles').select('*').eq('id', S.session.user.id).single()); }
    catch (e) { console.error(e); authLayout(`<h1>تعذّر تحميل حسابك</h1><p>${h(errMsg(e))}</p><div class="actions"><button class="btn" data-act="reload">إعادة المحاولة</button><button class="btn ghost" data-act="logout">خروج</button></div>`); return; }
  }
  if (S.me.status === 'pending') return renderPending();
  if (S.me.role !== 'student' && S.me.status !== 'active') { authLayout(`<h1>الحساب موقوف</h1><p>تواصل مع مدير النظام.</p><div class="actions"><button class="btn ghost" data-act="logout">خروج</button></div>`); return; }
  if (name !== lastRoute.split('/')[0] && !(name === 'review' && lastRoute.startsWith('review'))) PG = {};
  lastRoute = parts.join('/');
  const role = S.me.role;
  if (name === 'profile') return renderProfile();
  if (name === 'leaders') return renderLeaders();
  if (name === 'media') return renderMedia();
  if (name === 'system') return renderSystem();
  if (name === 'survey' && role === 'student') { const m = shell('home'); return renderSurvey(m, parts[1], parts[2]).catch(e => fail(m, e)); }
  if (name === 'impact' && role !== 'student') return renderImpact();
  if (name === 'posts' && role !== 'student') return renderPosts();
  if (role === 'student') {
    if (name === 'week' && parts[1]) { const m = shell('home'); return weekPage(m, S.me, parts[1], true).catch(e => fail(m, e)); }
    const m = shell('home'); return studentDashboard(m, S.me, true).catch(e => fail(m, e));
  }
  if (role === 'observer' && ['attendance', 'review', 'users', 'weeks'].includes(name)) return renderStaffHome();
  switch (name) {
    case 'specialists': return renderSpecialists();
    case 'attendance': return renderAttendance(parts[1]);
    case 'review': return renderReview();
    case 'students': return renderStudents();
    case 'student': return parts[1] ? renderStudentAsStaff(parts[1], parts[2]) : renderStudents();
    case 'reports': return renderReports();
    case 'practices': S.repTab = 'practices'; location.replace('#/reports'); return;
    case 'leaders': return renderLeaders();
    case 'users': return role === 'admin' ? renderUsers() : renderStaffHome();
    case 'weeks': return role === 'admin' ? renderWeeksAdmin() : renderStaffHome();
    default: return renderStaffHome();
  }
}
window.addEventListener('hashchange', route);
window.addEventListener('resize', placeNotif);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('notif-panel')) closeNotif(); });

(async () => {
  if (!sb) return renderSetup();
  const { data } = await sb.auth.getSession();
  S.session = data.session;
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'SIGNED_OUT') { S.session = null; S.me = null; route(); }
    else if (ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_IN') S.session = session;
  });
  route();
})();
