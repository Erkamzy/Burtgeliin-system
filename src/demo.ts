// Сервергүй үзүүлэнгийн горим. Өгөгдөл санах ойд байх тул хуудсыг дахин ачаалахад анхны байдалдаа орно.
// Жинхэнэ дүрэм нь supabase/migrations дотор байгаа.
import data from './demo-data.json';
import type { Equipment, Job, Loan, Member } from './types';
import { free, isLate, plusDays } from './types';

const fixed = ['Тээврийн хэрэгсэл', 'Хяналтын систем', 'Тавилга эд хогшил', 'Засварын багаж', 'Сэлбэг', 'ЛЕД засварын сэлбэг', 'Үл хөдлөх, аж ахуйн хэрэгсэл', 'Программ хангамж'];
type M = Omit<Member, 'pin'> & { pin: string };
let seq = 0;
const uid = () => `d${++seq}`;
const eqs: Equipment[] = (data as unknown as [string, string, string, string, number, number, boolean, string][]).map(
  ([code, name, grp, unit, total, broken, loanable, note]) => ({ id: uid(), code, name, grp, unit, total, broken, loanable, note, out: 0, active: true, kind: fixed.includes(grp) ? 'fixed' : 'rent' }));
const members: M[] = [
  { id: uid(), name: 'Нярав (жишээ)', role: 'admin', active: true, can_issue: true, pin: '1234' },
  { id: uid(), name: 'Ажилтан 1 (жишээ)', role: 'user', active: true, pin: '1234' },
  { id: uid(), name: 'Ажилтан 2 (жишээ)', role: 'user', active: true, pin: '1234' },
  { id: uid(), name: 'Захирал (жишээ)', role: 'admin', active: true, can_issue: false, pin: '1234' },
];
const loans: (Loan & { job_id?: string })[] = [];
type J = Omit<Job, 'loans' | 'assignee' | 'created_by'>;
const jobs: J[] = [];
const fail = (m: string): never => { throw new Error(m); };
const day = 864e5;

function add(e: Equipment, m: { id: string; name: string }, qty: number, event: string, taken: number, returned?: number, due: string | null = null, custody = false, job_id?: string) {
  loans.push({ id: uid(), equipment_id: e.id, code: e.code, name: e.name, unit: e.unit, member_id: m.id, member: m.name, qty, event,
    taken_at: new Date(taken).toISOString(), returned_at: returned ? new Date(returned).toISOString() : null, broken_qty: 0, returned_by: returned ? members[0].name : null, due_on: due, custody, issued_by: members[0].name, job_id });
}
const at = (c: string) => eqs.find((e) => e.code === c)!;
add(at('LED-001'), members[1], 120, 'Жишээ арга хэмжээ', Date.now() - 9 * day, Date.now() - 7 * day, plusDays(-7));
add(at('LED-023'), members[2], 12, 'Шинэ жилийн арга хэмжээ', Date.now() - 4 * day, undefined, plusDays(-2));
add(at('LED-031'), members[1], 1, 'Нээлтийн ажиллагаа', Date.now() - day, undefined, plusDays(1));
add(at('LED-148'), members[1], 1, '', Date.now() - 20 * day, undefined, null, true);

const addJob = (title: string, n: number | null, x: Partial<J> = {}) => {
  const j: J = { id: uid(), title, day: n === null ? null : plusDays(n), note: '', starred: false, assignee_id: null, done_at: null, done_by: null, created_at: new Date().toISOString(), created_by_id: members[0].id, steps: [], ...x };
  jobs.push(j);
  return j;
};
const steps = (...t: string[]) => t.map((title, i) => ({ id: uid(), title, done: i === 0 }));
addJob('Номын баяр (жишээ)', -3, { assignee_id: members[1].id, note: '6x3 нэг дэлгэц' });
const party = addJob('Шинэ жилийн арга хэмжээ (жишээ)', 1, { starred: true, assignee_id: members[2].id, note: '4.5x3 хоёр ширхэг\nҮлдсэн нь арк', steps: steps('Байршил үзэх', 'Дэлгэц угсрах', 'Буулгах') });
addJob('Хурлын танхим (жишээ)', 1, { assignee_id: members[1].id });
addJob('Тайзны дэлгэц (жишээ)', 5);
addJob('Гадна самбарын үзлэг (жишээ)', null);
addJob('Нээлтийн ажиллагаа (жишээ)', -6, { done_at: new Date(Date.now() - 5 * day).toISOString(), done_by: members[1].name });
loans[1].job_id = party.id;

const recount = () => eqs.forEach((e) => { e.out = loans.filter((l) => l.equipment_id === e.id && !l.returned_at).reduce((s, l) => s + l.qty, 0); });
recount();

export async function demoRpc(fn: string, a: any): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 120));
  const pub = ({ pin, ...m }: M): Member => m;
  if (fn === 'list_names') return { org: 'ЭЛ И ДИ ЭН ХХК', members: members.filter((m) => m.active).map(pub) };
  if (fn === 'login') {
    const m = members.find((x) => x.id === a.p_member);
    return m?.pin === a.p_pin ? { token: m!.id } : { error: 'ПИН код буруу байна' };
  }
  if (fn === 'logout') return null;
  const me = members.find((m) => m.id === a.p_token && m.active) ?? fail('SESSION');
  const admin = me.role === 'admin';
  switch (fn) {
    case 'snapshot':
      return JSON.parse(JSON.stringify({ me: pub(me), overdue: loans.filter((l) => isLate(l) && (admin || l.member_id === me.id)).length, equipment: admin ? eqs : [], members: admin ? members.map(pub) : null }));
    case 'list_loans':
      return loans.filter((l) => (!a.p_open || !l.returned_at) && ((admin && !a.p_mine) || l.member_id === me.id)).map((l) => ({ ...l }))
        .sort((x, y) => (y.returned_at ?? y.taken_at).localeCompare(x.returned_at ?? x.taken_at));
    case 'issue': {
      if (!me.can_issue) fail('Төхөөрөмжийг зөвхөн нярав гаргана');
      if (!a.p_custody && !String(a.p_event ?? '').trim()) fail('Ажлын нэрээ бичнэ үү');
      const to = members.find((m) => m.id === a.p_member) ?? fail('Хариуцах хүнээ сонгоно уу');
      for (const i of a.p_items) { const e = eqs.find((x) => x.id === i.id)!; if (i.qty > free(e)) fail(`${e.name} үлдэгдэл хүрэлцэхгүй байна`); }
      for (const i of a.p_items) add(eqs.find((x) => x.id === i.id)!, to, i.qty, a.p_event, Date.now(), undefined, a.p_custody ? null : a.p_due, a.p_custody, a.p_custody ? undefined : a.p_job);
      recount();
      return a.p_items.length;
    }
    case 'set_due':
      if (!me.can_issue) fail('Буцаах өдрийг зөвхөн нярав солино');
      for (const l of loans) if (a.p_loans.includes(l.id)) l.due_on = a.p_due;
      return a.p_loans.length;
    case 'change_holder': {
      if (!me.can_issue) fail('Хариуцагчийг зөвхөн нярав солино');
      const to = members.find((m) => m.id === a.p_member) ?? fail('Хариуцах хүнээ сонгоно уу');
      for (const l of loans) if (a.p_loans.includes(l.id)) Object.assign(l, { moved_from: l.member, member_id: to.id, member: to.name });
      return a.p_loans.length;
    }
    case 'give_back': {
      if (!me.can_issue) fail('Буцаалтыг зөвхөн нярав бүртгэнэ');
      const l = loans.find((x) => x.id === a.p_loan && !x.returned_at) ?? fail('Аль хэдийн буцаасан байна');
      const done = { returned_at: new Date().toISOString(), returned_by: me.name, broken_qty: a.p_broken };
      if (a.p_qty < l.qty) { l.qty -= a.p_qty; loans.push({ ...l, id: uid(), qty: a.p_qty, ...done }); } else Object.assign(l, done);
      eqs.find((e) => e.id === l.equipment_id)!.broken += a.p_broken;
      recount();
      return null;
    }
    case 'list_jobs': {
      const name = (id: string | null) => members.find((m) => m.id === id)?.name ?? null;
      const rows = jobs.filter((j) => !!j.done_at === !!a.p_done).map((j) => ({ ...j, assignee: name(j.assignee_id), created_by: name(j.created_by_id),
        loans: loans.filter((l) => l.job_id === j.id && (admin || l.member_id === me.id)).map((l) => ({ id: l.id, code: l.code, name: l.name, unit: l.unit, qty: l.qty, member: l.member, returned: !!l.returned_at })) }));
      rows.sort((x, y) => (a.p_done ? y.done_at!.localeCompare(x.done_at!) : (x.day ?? '9').localeCompare(y.day ?? '9')));
      return JSON.parse(JSON.stringify({ people: members.filter((m) => m.active).map(pub), jobs: rows }));
    }
    case 'save_job': {
      const { id, done, ...p } = a.p;
      if (!admin && (!id || Object.keys(p).length)) fail('Ажлыг зөвхөн админ нэмж, засна');
      if ((!id || 'title' in p) && !p.title?.trim()) fail('Ажлын нэрээ бичнэ үү');
      if (!id) return addJob(p.title, null, { ...p, created_by_id: me.id }).id;
      const j = jobs.find((x) => x.id === id) ?? fail('Ажил олдсонгүй');
      Object.assign(j, p, done === undefined ? null : { done_at: done ? new Date().toISOString() : null, done_by: done ? me.name : null });
      return id;
    }
    case 'delete_job': {
      const i = jobs.findIndex((x) => x.id === a.p_job);
      if (i < 0) fail('Ажил олдсонгүй');
      if (!admin) fail('Ажлыг зөвхөн админ устгана');
      jobs.splice(i, 1);
      return null;
    }
    case 'save_step': {
      if (!admin && (!a.p.id || 'title' in a.p)) fail('Алхмыг зөвхөн админ нэмж, засна');
      if (a.p.id) { for (const j of jobs) for (const x of j.steps) if (x.id === a.p.id) Object.assign(x, a.p); return a.p.id; }
      const x = { id: uid(), title: a.p.title, done: false };
      (jobs.find((j) => j.id === a.p.job_id) ?? fail('Ажил олдсонгүй')).steps.push(x);
      return x.id;
    }
    case 'delete_step':
      if (!admin) fail('Алхмыг зөвхөн админ хасна');
      for (const j of jobs) j.steps = j.steps.filter((x) => x.id !== a.p_step);
      return null;
    case 'save_equipment': {
      if (!admin) fail('Энэ үйлдлийг зөвхөн админ хийнэ');
      const e = eqs.find((x) => x.id === a.p.id);
      if (e) {
        if (a.p.total - a.p.broken < e.out) fail(`Одоо ${e.out} нь гадуур байгаа тул тоог үүнээс багасгах боломжгүй`);
        if (e.out > 0 && !a.p.active) fail('Гадуур байгаа төхөөрөмжийг хасах боломжгүй');
        Object.assign(e, a.p, { out: e.out });
        return e.id;
      }
      const n = { ...a.p, id: uid(), out: 0, active: true, code: `LED-${String(eqs.length + 1).padStart(3, '0')}` };
      eqs.push(n);
      return n.id;
    }
    case 'save_member': {
      if (!admin) fail('Энэ үйлдлийг зөвхөн админ хийнэ');
      const m = members.find((x) => x.id === a.p.id);
      if (members.some((x) => x !== m && x.name.toLowerCase() === a.p.name.toLowerCase())) fail('Ийм нэртэй хүн бүртгэлтэй байна');
      if (m === me && (a.p.role !== 'admin' || !a.p.active)) fail('Өөрийнхөө админ эрхийг хасах боломжгүй');
      if (m) { Object.assign(m, { name: a.p.name, role: a.p.role, active: a.p.active, can_issue: a.p.can_issue }); if (a.p.pin) m.pin = a.p.pin; return m.id; }
      const n: M = { id: uid(), name: a.p.name, role: a.p.role, active: true, can_issue: a.p.can_issue, pin: a.p.pin };
      members.push(n);
      return n.id;
    }
  }
  return fail('Тодорхойгүй үйлдэл');
}
