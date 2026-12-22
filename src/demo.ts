// Сервергүй үзүүлэнгийн горим. Өгөгдөл санах ойд байх тул хуудсыг дахин ачаалахад анхны байдалдаа орно.
// Жинхэнэ дүрэм нь supabase/migrations дотор байгаа.
import data from './demo-data.json';
import type { Equipment, Loan, Member } from './types';
import { free } from './types';

type M = Omit<Member, 'pin'> & { pin: string };
let seq = 0;
const uid = () => `d${++seq}`;
const eqs: Equipment[] = (data as unknown as [string, string, string, string, number, number, boolean, string][]).map(
  ([code, name, grp, unit, total, broken, loanable, note]) => ({ id: uid(), code, name, grp, unit, total, broken, loanable, note, out: 0, active: true }));
const members: M[] = [
  { id: uid(), name: 'Нярав (жишээ)', role: 'admin', active: true, pin: '1234' },
  { id: uid(), name: 'Ажилтан 1 (жишээ)', role: 'user', active: true, pin: '1234' },
  { id: uid(), name: 'Ажилтан 2 (жишээ)', role: 'user', active: true, pin: '1234' },
];
const loans: Loan[] = [];
const fail = (m: string): never => { throw new Error(m); };
const day = 864e5;

function add(e: Equipment, m: { id: string; name: string }, qty: number, event: string, taken: number, returned?: number) {
  loans.push({ id: uid(), equipment_id: e.id, code: e.code, name: e.name, unit: e.unit, member_id: m.id, member: m.name, qty, event,
    taken_at: new Date(taken).toISOString(), returned_at: returned ? new Date(returned).toISOString() : null, broken_qty: 0, returned_by: returned ? m.name : null });
}
const at = (c: string) => eqs.find((e) => e.code === c)!;
add(at('LED-001'), members[1], 120, 'Жишээ арга хэмжээ', Date.now() - 9 * day, Date.now() - 7 * day);
add(at('LED-023'), members[2], 12, 'Жишээ арга хэмжээ', Date.now() - day);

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
      return JSON.parse(JSON.stringify({ me: pub(me), equipment: eqs.filter((e) => e.active || admin), members: admin ? members.map(pub) : null }));
    case 'list_loans':
      return loans.filter((l) => (!a.p_open || !l.returned_at) && (!a.p_mine || l.member_id === me.id)).map((l) => ({ ...l }))
        .sort((x, y) => (y.returned_at ?? y.taken_at).localeCompare(x.returned_at ?? x.taken_at));
    case 'take':
      for (const i of a.p_items) { const e = eqs.find((x) => x.id === i.id)!; if (i.qty > free(e)) fail(`${e.name} үлдэгдэл хүрэлцэхгүй байна`); }
      for (const i of a.p_items) add(eqs.find((x) => x.id === i.id)!, me, i.qty, a.p_event, Date.now());
      recount();
      return a.p_items.length;
    case 'give_back': {
      const l = loans.find((x) => x.id === a.p_loan && !x.returned_at) ?? fail('Аль хэдийн буцаасан байна');
      const done = { returned_at: new Date().toISOString(), returned_by: me.name, broken_qty: a.p_broken };
      if (a.p_qty < l.qty) { l.qty -= a.p_qty; loans.push({ ...l, id: uid(), qty: a.p_qty, ...done }); } else Object.assign(l, done);
      eqs.find((e) => e.id === l.equipment_id)!.broken += a.p_broken;
      recount();
      return null;
    }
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
      if (m) { Object.assign(m, { name: a.p.name, role: a.p.role, active: a.p.active }); if (a.p.pin) m.pin = a.p.pin; return m.id; }
      const n: M = { id: uid(), name: a.p.name, role: a.p.role, active: true, pin: a.p.pin };
      members.push(n);
      return n.id;
    }
  }
  return fail('Тодорхойгүй үйлдэл');
}
