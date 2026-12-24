// DATABASE_URL нь шинэ туршилтын сан байна (supabase/migrations, seed.sql ажилласан, өөр өгөгдөлгүй).
import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const rpc = async (fn, args) => {
  const k = Object.keys(args);
  const c = await db.connect();
  try {
    await c.query('set role anon');
    const r = await c.query(`select ${fn}(${k.map((x, i) => `${x} => $${i + 1}`)}) v`, k.map((x) => (typeof args[x] === 'object' && args[x] ? JSON.stringify(args[x]) : args[x])));
    return r.rows[0].v;
  } finally { await c.query('reset role'); c.release(); }
};
const id = {}; let A, B, C, D;
const day = (n) => new Date(Date.now() + 8 * 36e5 + n * 864e5).toISOString().slice(0, 10); // Улаанбаатарын өдөр
const eq = async (code) => (await rpc('snapshot', { p_token: A })).equipment.find((e) => e.code === code);

test.before(async () => {
  await db.query(`insert into org values (true, 'ТЕСТ', _hash('kod123'))`);
  for (const [n, r, p] of [['Нярав', 'admin', '111111'], ['Бат', 'user', '2222'], ['Сараа', 'user', '3333'], ['Захирал', 'admin', '4444']])
    id[n] = (await db.query(`insert into members(name,role,pin_hash) values($1,$2,extensions.crypt($3,extensions.gen_salt('bf',4))) returning id`, [n, r, p])).rows[0].id;
  await db.query(`update members set can_issue = true where name = 'Нярав'`);
  const log = async (n, p) => (await rpc('login', { p_code: 'KOD123 ', p_member: id[n], p_pin: p })).token;
  A = await log('Нярав', '111111'); B = await log('Бат', '2222'); C = await log('Сараа', '3333'); D = await log('Захирал', '4444');
  assert.ok(A && B && C && D);
});
test.after(() => db.end());

test('anon cannot touch tables or internal functions', async () => {
  const c = await db.connect();
  await c.query('set role anon');
  for (const q of ['select * from members', 'select * from equipment', 'select * from jobs', 'select * from job_steps', 'delete from loans', `select _me('x')`, `select _hash('x')`, `select _needs_pin('user')`, `select _today()`])
    await assert.rejects(c.query(q), /permission denied/);
  await c.query('reset role'); c.release();
});
test('bad code, bad token, lockout', async () => {
  await assert.rejects(rpc('list_names', { p_code: 'x' }), /код буруу/);
  await assert.rejects(rpc('snapshot', { p_token: 'x' }), /SESSION/);
  for (let i = 0; i < 5; i++) assert.match((await rpc('login', { p_code: 'kod123', p_member: id['Сараа'], p_pin: '0000' })).error, /ПИН/);
  assert.match((await rpc('login', { p_code: 'kod123', p_member: id['Сараа'], p_pin: '3333' })).error, /15 минут/);
});
test('pin mode: all, admins, none', async () => {
  const mode = (m) => db.query('update org set pin_mode = $1', [m]);
  const go = async (n, p) => !!(await rpc('login', { p_code: 'kod123', p_member: id[n], p_pin: p })).token;
  const flags = async () => Object.fromEntries((await rpc('list_names', { p_code: 'kod123' })).members.map((m) => [m.role, m.pin]));
  assert.equal(await go('Бат', ''), false);
  await mode('admins');
  assert.deepEqual(await flags(), { admin: true, user: false });
  assert.deepEqual([await go('Бат', ''), await go('Нярав', ''), await go('Нярав', '111111')], [true, false, true]);
  await mode('none');
  assert.equal(await go('Нярав', ''), true);
  assert.match((await rpc('login', { p_code: 'buruu', p_member: id['Бат'], p_pin: '' })).error, /код буруу/);
  await mode('all');
  assert.equal(await go('Бат', ''), false);
});
const issue = (t, code, qty, x = {}) => eq(code).then((e) => rpc('issue', { p_token: t, p_items: [{ id: e.id, qty }], p_member: id['Бат'], p_event: 'Ажил', p_due: day(2), ...x }));
test('only the storekeeper issues, returns and moves dates', async () => {
  for (const t of [B, D]) await assert.rejects(issue(t, 'LED-020', 1), /зөвхөн нярав/);
  const e = await eq('LED-020');
  for (const t of [B, D]) await assert.rejects(rpc('take', { p_token: t, p_items: [{ id: e.id, qty: 1 }] }), /зөвхөн нярав/);
  await issue(A, 'LED-012', 1);
  const [l] = await rpc('list_loans', { p_token: A, p_open: true });
  for (const t of [B, D]) {
    await assert.rejects(rpc('give_back', { p_token: t, p_loan: l.id, p_qty: 1 }), /зөвхөн нярав/);
    await assert.rejects(rpc('set_due', { p_token: t, p_loans: [l.id], p_due: day(3) }), /зөвхөн нярав/);
  }
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 1 });
});
test('issue, partial return with broken, history', async () => {
  const e = await eq('LED-020'); // BSW400: 24, 7 эвдэрсэн
  assert.deepEqual([e.total, e.broken, e.out, e.kind], [24, 7, 0, 'rent']);
  await assert.rejects(issue(A, 'LED-020', 18), /хүрэлцэхгүй.*17/);
  await assert.rejects(rpc('issue', { p_token: A, p_items: [], p_member: id['Бат'], p_event: 'Ажил', p_due: day(1) }), /сонгоогүй/);
  await assert.rejects(issue(A, 'LED-020', 1, { p_member: null }), /хүнээ/);
  await assert.rejects(issue(A, 'LED-020', 1, { p_due: null }), /өдрөө/);
  await assert.rejects(issue(A, 'LED-020', 1, { p_event: '  ' }), /Ажлын нэр/);
  await assert.rejects(issue(A, 'LED-020', 1, { p_due: day(-1) }), /өнгөрсөн/);
  await issue(A, 'LED-020', 10, { p_event: 'Наадам' });
  const [l] = await rpc('list_loans', { p_token: B, p_open: true });
  assert.deepEqual([l.member, l.event, l.due_on, l.issued_by, l.returned_at, l.custody], ['Бат', 'Наадам', day(2), 'Нярав', null, false]);
  await assert.rejects(rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 11 }), /буруу/);
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 4, p_broken: 1 });
  let n = await eq('LED-020'); assert.deepEqual([n.out, n.broken], [6, 8]);
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 6 });
  await assert.rejects(rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 6 }), /Аль хэдийн/);
  const h = (await rpc('list_loans', { p_token: D })).filter((x) => x.code === 'LED-020');
  assert.equal(h.length, 2); assert.ok(h.every((x) => x.returned_at && x.due_on === day(2) && x.issued_by === 'Нярав'));
  assert.equal(h.reduce((s, x) => s + x.qty, 0), 10);
});
test('a user sees only own loans and no stock', async () => {
  await issue(A, 'LED-016', 1);
  assert.deepEqual([(await rpc('list_loans', { p_token: C })).length, (await rpc('list_loans', { p_token: C, p_mine: false })).length], [0, 0]);
  assert.ok((await rpc('list_loans', { p_token: B })).every((x) => x.member === 'Бат'));
  const s = await rpc('snapshot', { p_token: C });
  assert.deepEqual([s.equipment, s.members, s.me.can_issue], [[], null, false]);
});
test('overdue count, moving the date, permanent custody', async () => {
  const over = async (t) => (await rpc('snapshot', { p_token: t })).overdue;
  const [l] = await rpc('list_loans', { p_token: B, p_open: true });
  await rpc('set_due', { p_token: A, p_loans: [l.id], p_due: day(0) });
  assert.deepEqual([await over(A), await over(B)], [0, 0]); // өнөөдөр хугацаа хэтрээгүй
  await db.query('update loans set due_on = $1 where id = $2', [day(-1), l.id]);
  assert.deepEqual([await over(A), await over(D), await over(B), await over(C)], [1, 1, 1, 0]);
  await assert.rejects(rpc('set_due', { p_token: A, p_loans: [l.id], p_due: day(-1) }), /өнгөрсөн/);
  await rpc('set_due', { p_token: A, p_loans: [l.id], p_due: day(5) });
  assert.equal(await over(A), 0);
  await issue(A, 'LED-148', 1, { p_custody: true, p_event: '', p_due: day(1) });
  const c = (await rpc('list_loans', { p_token: B, p_open: true })).find((x) => x.custody);
  assert.equal(c.due_on, null);
  await assert.rejects(rpc('set_due', { p_token: A, p_loans: [c.id], p_due: day(1) }), /олдсонгүй/);
});
test('changing the responsible person', async () => {
  const mine = async (t) => (await rpc('list_loans', { p_token: t, p_open: true, p_mine: true })).map((l) => l.code);
  await issue(A, 'LED-019', 2);
  const l = (await rpc('list_loans', { p_token: B, p_open: true })).find((x) => x.code === 'LED-019');
  for (const t of [B, D]) await assert.rejects(rpc('change_holder', { p_token: t, p_loans: [l.id], p_member: id['Сараа'] }), /зөвхөн нярав/);
  await assert.rejects(rpc('change_holder', { p_token: A, p_loans: [l.id], p_member: null }), /хүнээ/);
  await assert.rejects(rpc('change_holder', { p_token: A, p_loans: [l.id], p_member: id['Бат'] }), /олдсонгүй/);
  assert.equal(await rpc('change_holder', { p_token: A, p_loans: [l.id], p_member: id['Сараа'] }), 1);
  assert.deepEqual([(await mine(B)).includes('LED-019'), (await mine(C)).includes('LED-019')], [false, true]);
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 1 });
  const h = (await rpc('list_loans', { p_token: A })).filter((x) => x.code === 'LED-019');
  assert.equal(h.length, 2);
  assert.ok(h.every((x) => x.member === 'Сараа' && x.moved_from === 'Бат' && x.due_on === l.due_on && x.taken_at === l.taken_at));
  assert.ok((await rpc('list_loans', { p_token: C })).every((x) => x.moved_from === null));
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 1 });
  await assert.rejects(rpc('change_holder', { p_token: A, p_loans: [l.id], p_member: id['Бат'] }), /олдсонгүй/);
});
test('jobs: admins edit, everyone sees and ticks, only sent fields change', async () => {
  const list = async (t, d = false) => (await rpc('list_jobs', { p_token: t, p_done: d })).jobs;
  const save = (t, p) => rpc('save_job', { p_token: t, p });
  await assert.rejects(rpc('list_jobs', { p_token: 'x' }), /SESSION/);
  await assert.rejects(save(A, { title: '  ' }), /нэрээ/);
  await assert.rejects(save(A, { title: 'x'.repeat(121) }), /урт/);
  const j = await save(A, { title: ' Танхим ', day: day(1) });
  await save(A, { id: j, note: '4.5x3', assignee_id: id['Сараа'] });
  await save(D, { id: j, starred: true });
  let [x] = await list(C);
  assert.deepEqual([x.title, x.day, x.note, x.assignee, x.starred, x.created_by], ['Танхим', day(1), '4.5x3', 'Сараа', true, 'Нярав']);
  for (const p of [{ title: 'Шинэ' }, { id: j, title: 'x' }, { id: j, day: null }, { id: j, note: '' }, { id: j, starred: false }, { id: j, assignee_id: id['Бат'], done: true }])
    await assert.rejects(save(B, p), /зөвхөн админ/);
  await assert.rejects(save(A, { id: j, title: '' }), /нэрээ/);
  await assert.rejects(save(A, { id: j, assignee_id: j }), /олдсонгүй/);
  await save(A, { id: j, day: null, assignee_id: null });
  [x] = await list(B);
  assert.deepEqual([x.day, x.assignee, x.note], [null, null, '4.5x3']);
  const s1 = await rpc('save_step', { p_token: A, p: { job_id: j, title: 'Угсрах' } });
  const s2 = await rpc('save_step', { p_token: D, p: { job_id: j, title: 'Буулгах' } });
  for (const p of [{ job_id: j, title: 'x' }, { id: s1, title: 'x' }]) await assert.rejects(rpc('save_step', { p_token: C, p }), /зөвхөн админ/);
  await assert.rejects(rpc('delete_step', { p_token: C, p_step: s1 }), /зөвхөн админ/);
  await rpc('save_step', { p_token: C, p: { id: s1, done: true } });
  assert.deepEqual((await list(B))[0].steps.map((s) => [s.title, s.done]), [['Угсрах', true], ['Буулгах', false]]);
  await rpc('delete_step', { p_token: A, p_step: s2 });
  assert.equal((await list(B))[0].steps.length, 1);
  await save(C, { id: j, done: true });
  assert.deepEqual([(await list(B)).length, (await list(B, true))[0].done_by], [0, 'Сараа']);
  await save(C, { id: j, done: false });
  assert.equal((await list(B))[0].done_by, null);
  await assert.rejects(rpc('delete_job', { p_token: B, p_job: j }), /зөвхөн админ/);
  await rpc('delete_job', { p_token: A, p_job: j });
  assert.equal((await list(B)).length, 0);
});
test('jobs: equipment link survives a partial return and job deletion', async () => {
  const j = await rpc('save_job', { p_token: D, p: { title: 'Тайзны ажил' } });
  await issue(A, 'LED-019', 2, { p_event: '', p_job: j, p_member: id['Бат'] });
  await assert.rejects(issue(A, 'LED-019', 1, { p_job: id['Бат'] }), /Ажил олдсонгүй/);
  const of = async (t) => (await rpc('list_jobs', { p_token: t })).jobs.find((x) => x.id === j).loans;
  assert.deepEqual([(await of(A)).length, (await of(B)).length, (await of(C)).length], [1, 1, 0]); // Сараа бусдын хариуцсаныг харахгүй
  const l = (await rpc('list_loans', { p_token: A, p_open: true })).find((x) => x.code === 'LED-019');
  assert.equal(l.event, 'Тайзны ажил');
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 1 });
  assert.deepEqual((await of(A)).map((x) => x.returned).sort(), [false, true]);
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 1 });
  await rpc('delete_job', { p_token: D, p_job: j });
  assert.equal((await rpc('list_loans', { p_token: A })).filter((x) => x.event === 'Тайзны ажил').length, 2);
});
test('two issues cannot take the last items at once', async () => {
  const r = await Promise.allSettled([1, 2].map(() => issue(A, 'LED-009', 3))); // 4 ширхэг
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
});
test('admin rules', async () => {
  const p = { name: 'Шинэ гэрэл', grp: 'Гэрэл', total: 3 };
  await assert.rejects(rpc('save_equipment', { p_token: B, p }), /админ/);
  await rpc('save_equipment', { p_token: A, p });
  assert.equal((await eq('LED-195')).name, 'Шинэ гэрэл');
  await rpc('save_equipment', { p_token: D, p: { ...(await eq('LED-195')), kind: 'fixed' } });
  assert.equal((await eq('LED-195')).kind, 'fixed');
  const { kind, ...old } = await eq('LED-195');
  await rpc('save_equipment', { p_token: A, p: old });
  assert.equal((await eq('LED-195')).kind, 'fixed'); // хуучин апп ангиллыг өөрчлөхгүй
  await assert.rejects(rpc('save_equipment', { p_token: A, p: { ...old, kind: 'x' } }), /Ангилал/);
  const e = await eq('LED-009');
  await assert.rejects(rpc('save_equipment', { p_token: A, p: { ...e, total: 1 } }), /гадуур/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { name: 'бат', pin: '1234' } }), /бүртгэлтэй/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { name: 'Дорж', pin: '12' } }), /ПИН/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { id: id['Нярав'], name: 'Нярав', role: 'user' } }), /Өөрийн/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { id: id['Бат'], name: 'Бат', role: 'user', can_issue: true } }), /Гаргах эрх/);
  await rpc('save_member', { p_token: A, p: { id: id['Нярав'], name: 'Нярав', role: 'admin' } });
  assert.equal((await rpc('snapshot', { p_token: A })).me.can_issue, true);
  await rpc('save_member', { p_token: A, p: { id: id['Бат'], name: 'Бат', role: 'user', active: false } });
  await assert.rejects(rpc('snapshot', { p_token: B }), /SESSION/);
});
