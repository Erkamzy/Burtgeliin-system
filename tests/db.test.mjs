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
const id = {}; let A, B, C;
const eq = async (code) => (await rpc('snapshot', { p_token: A })).equipment.find((e) => e.code === code);

test.before(async () => {
  await db.query(`insert into org values (true, 'ТЕСТ', _hash('kod123'))`);
  for (const [n, r, p] of [['Нярав', 'admin', '111111'], ['Бат', 'user', '2222'], ['Сараа', 'user', '3333']])
    id[n] = (await db.query(`insert into members(name,role,pin_hash) values($1,$2,extensions.crypt($3,extensions.gen_salt('bf',4))) returning id`, [n, r, p])).rows[0].id;
  const log = async (n, p) => (await rpc('login', { p_code: 'KOD123 ', p_member: id[n], p_pin: p })).token;
  A = await log('Нярав', '111111'); B = await log('Бат', '2222'); C = await log('Сараа', '3333');
  assert.ok(A && B && C);
});
test.after(() => db.end());

test('anon cannot touch tables or internal functions', async () => {
  const c = await db.connect();
  await c.query('set role anon');
  for (const q of ['select * from members', 'select * from equipment', 'delete from loans', `select _me('x')`, `select _hash('x')`, `select _needs_pin('user')`])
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
test('take, partial return with broken, history', async () => {
  const e = await eq('LED-020'); // BSW400: 24, 7 эвдэрсэн
  assert.deepEqual([e.total, e.broken, e.out], [24, 7, 0]);
  await assert.rejects(rpc('take', { p_token: B, p_items: [{ id: e.id, qty: 18 }] }), /хүрэлцэхгүй.*17/);
  await assert.rejects(rpc('take', { p_token: B, p_items: [] }), /сонгоогүй/);
  await rpc('take', { p_token: B, p_items: [{ id: e.id, qty: 10 }], p_event: 'Наадам' });
  const [l] = await rpc('list_loans', { p_token: B, p_open: true, p_mine: true });
  assert.equal(l.member, 'Бат'); assert.equal(l.event, 'Наадам'); assert.ok(l.taken_at); assert.equal(l.returned_at, null);
  await assert.rejects(rpc('give_back', { p_token: C, p_loan: l.id, p_qty: 1 }), /өөрийн/);
  await assert.rejects(rpc('give_back', { p_token: B, p_loan: l.id, p_qty: 11 }), /буруу/);
  await rpc('give_back', { p_token: B, p_loan: l.id, p_qty: 4, p_broken: 1 });
  let n = await eq('LED-020'); assert.deepEqual([n.out, n.broken], [6, 8]);
  await rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 6 });
  await assert.rejects(rpc('give_back', { p_token: A, p_loan: l.id, p_qty: 6 }), /Аль хэдийн/);
  const h = await rpc('list_loans', { p_token: C });
  assert.equal(h.length, 2); assert.ok(h.every((x) => x.returned_at)); assert.equal(h.reduce((s, x) => s + x.qty, 0), 10);
});
test('two people cannot take the last items at once', async () => {
  const e = await eq('LED-009'); // 4 ширхэг
  const r = await Promise.allSettled([B, C].map((t) => rpc('take', { p_token: t, p_items: [{ id: e.id, qty: 3 }] })));
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 1);
});
test('admin rules', async () => {
  const p = { name: 'Шинэ гэрэл', grp: 'Гэрэл', total: 3 };
  await assert.rejects(rpc('save_equipment', { p_token: B, p }), /админ/);
  await rpc('save_equipment', { p_token: A, p });
  assert.equal((await eq('LED-195')).name, 'Шинэ гэрэл');
  const e = await eq('LED-009');
  await assert.rejects(rpc('save_equipment', { p_token: A, p: { ...e, total: 1 } }), /гадуур/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { name: 'бат', pin: '1234' } }), /бүртгэлтэй/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { name: 'Дорж', pin: '12' } }), /ПИН/);
  await assert.rejects(rpc('save_member', { p_token: A, p: { id: id['Нярав'], name: 'Нярав', role: 'user' } }), /Өөрийн/);
  await rpc('save_member', { p_token: A, p: { id: id['Бат'], name: 'Бат', role: 'user', active: false } });
  await assert.rejects(rpc('snapshot', { p_token: B }), /SESSION/);
});
