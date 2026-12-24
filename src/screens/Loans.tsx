import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, Text, View } from 'react-native';
import { api } from '../api';
import { daysLate, isLate, type Loan, type Member } from '../types';
import { Btn, Chips, DatePick, Due, Empty, Err, PersonPick, Photo, Search, Sheet, Stepper, Tag, c, fmt, fmtDate, fmtDay, s, useWide } from '../ui';
import { Icon } from '../icons';

type P = { token: string; me: Member; people: Member[]; version: number; onDone: (msg: string) => void; onError: (e: Error) => void };
type F = 'open' | 'late' | 'custody' | 'all';

// Админд бүх гаралт, ажилтанд зөвхөн өөрийнх нь хариуцсан зүйл харагдана (сервер талдаа шүүнэ).
export function Loans({ token, me, people, version, onDone, onError }: P) {
  const wide = useWide();
  const mine = me.role !== 'admin';
  const issuer = !!me.can_issue;
  const [rows, setRows] = useState<Loan[] | null>(null);
  const [filter, setFilter] = useState<F>('open');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [sel, setSel] = useState<Loan | null>(null);
  const [many, setMany] = useState<Loan[] | null>(null);
  const [move, setMove] = useState<Loan[] | null>(null);
  const [swap, setSwap] = useState<Loan[] | null>(null);
  const [who, setWho] = useState('');
  const [day, setDay] = useState('');
  const [qty, setQty] = useState(0);
  const [broken, setBroken] = useState(0);
  const [err, setErr] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const [busy, setBusy] = useState(false);
  const open = filter !== 'all';

  const load = useCallback(async () => {
    try { setRows(await api.loans(token, open, mine)); setLoadErr(''); }
    catch (e) { setLoadErr((e as Error).message); onError(e as Error); }
  }, [token, open, mine]);
  useEffect(() => { setRows(null); }, [open]);
  useEffect(() => { load(); }, [load, version]);

  const run = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const give = () => run(async () => { await api.giveBack(token, sel!.id, qty, broken); setSel(null); onDone(`${sel!.name}: ${fmt(qty)} ${sel!.unit} буцааж авлаа`); });
  const giveAll = () => run(async () => {
    let n = 0;
    try { for (const l of many!) { await api.giveBack(token, l.id, l.qty, 0); n++; } setMany(null); onDone(`${n} төрлийн төхөөрөмж буцааж авлаа`); }
    catch (e) { setMany(many!.slice(n)); load(); throw new Error(`${n} төрлийг авсан. Үлдсэн нь болсонгүй: ${(e as Error).message}`); }
  });
  const extend = () => run(async () => { await api.setDue(token, move!.map((l) => l.id), day); setMove(null); onDone(`Буцаах өдөр ${fmtDay(day)} боллоо`); });
  const change = () => run(async () => {
    const n = await api.changeHolder(token, swap!.map((l) => l.id), who);
    setSwap(null); onDone(`${n} төрлийг ${people.find((m) => m.id === who)?.name} хариуцлаа`);
  });

  const t = q.trim().toLowerCase();
  const list = (rows ?? []).filter((l) => (filter === 'late' ? isLate(l) : filter === 'custody' ? l.custody : true) && (!t || `${l.name} ${l.code} ${l.member} ${l.event}`.toLowerCase().includes(t)));
  // Нэг удаад гарсан зүйлс ижил хүн, ижил цагтай байдаг тул нэг бүлэг болно.
  const map = new Map<string, Loan[]>();
  for (const l of list) { const k = `${l.member_id}|${l.taken_at}`; map.set(k, [...(map.get(k) ?? []), l]); }
  const late = (d: Loan[]) => Math.max(0, ...d.filter(isLate).map((l) => daysLate(l.due_on!)));
  // Жагсаалт анхандаа хаалттай. Хайж байхад олдсон зүйл нь шууд харагдана.
  const sections = [...map].map(([key, all]) => { const on = shown[key] ?? !!t; return { key, all, on, data: on ? all : [] }; });
  if (open) sections.sort((a, b) => late(b.all) - late(a.all));
  const myLate = mine ? (rows ?? []).filter(isLate) : [];

  const filters: { key: F; label: string }[] = mine ? [{ key: 'open', label: 'Одоо надад байгаа' }, { key: 'all', label: 'Бүх түүх' }]
    : [{ key: 'open', label: 'Одоо гадуур' }, { key: 'late', label: 'Хугацаа хэтэрсэн' }, { key: 'custody', label: 'Байнга хариуцсан' }, { key: 'all', label: 'Бүх түүх' }];
  const nothing = t ? 'Хайлтад тохирох бүртгэл алга.' : mine ? (open ? 'Таны нэр дээр одоогоор төхөөрөмж алга.' : 'Түүх хоосон байна.')
    : { open: 'Одоогоор бүх төхөөрөмж агуулахдаа байна.', late: 'Хугацаа хэтэрсэн зүйл алга.', custody: 'Байнга хариуцуулсан багаж алга.', all: 'Түүх хоосон байна.' }[filter];
  const status = (l: Loan) => <>
    {l.returned_at ? <Text style={[s.sub, { color: c.ok }]}>Буцаасан: {fmtDate(l.returned_at)}</Text> : <Due l={l} />}
    {l.broken_qty ? <Tag tone="bad" text={`Эвдэрсэн ${fmt(l.broken_qty)}`} /> : null}
  </>;
  const back = (l: Loan) => issuer && !l.returned_at ? <Btn kind="soft" title="Буцааж авах" onPress={() => { setSel(l); setQty(l.qty); setBroken(0); setErr(''); }} /> : null;

  return (
    <View style={{ flex: 1 }}>
      {!mine ? <View style={[{ paddingHorizontal: 16, paddingBottom: 14 }, !wide && { backgroundColor: c.main }]}><Search onMain={!wide} label="Хүн, төхөөрөмж, арга хэмжээ" value={q} onChange={setQ} /></View> : null}
      <View style={{ paddingTop: wide ? 0 : 12, paddingBottom: 4 }}><Chips items={filters} value={filter} onChange={setFilter} /></View>
      {myLate.length ? <View accessibilityRole="alert" style={{ margin: 16, marginBottom: 0, padding: 14, borderRadius: 12, backgroundColor: c.badSoft, gap: 2 }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: c.bad }}>Буцаах хугацаа {late(myLate)} хоног хэтэрсэн</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: c.bad }}>{myLate.length} төрлийн төхөөрөмжийг няравт буцааж өгнө үү. Ажил сунгарсан бол няравт хэлж өдрөө солиулаарай.</Text>
      </View> : null}
      {loadErr ? <View style={{ padding: 16, gap: 8 }}><Err text={loadErr} /><Btn kind="soft" title="Дахин оролдох" onPress={load} /></View> : !rows ? <ActivityIndicator color={c.main} style={{ margin: 32 }} /> : (
        <SectionList sections={sections} keyExtractor={(l) => l.id} stickySectionHeadersEnabled={false} contentContainerStyle={{ paddingBottom: 24 }} ListEmptyComponent={<Empty text={nothing} />}
          renderSectionHeader={({ section: { key, all, on } }) => {
            const out = all.filter((x) => !x.returned_at); const dated = out.filter((x) => !x.custody);
            return <>
              <GroupHead all={all} on={on} mine={mine} wide={wide} onPress={() => setShown((v) => ({ ...v, [key]: !on }))} />
              {on && issuer && out.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingVertical: 10, justifyContent: wide ? 'flex-end' : 'flex-start' }}>
                {dated.length ? <Btn kind="soft" title="Өдөр солих" onPress={() => { setErr(''); setDay(''); setMove(dated); }} /> : null}
                <Btn kind="soft" title="Хүн солих" onPress={() => { setErr(''); setWho(''); setSwap(out); }} />
                {out.length > 1 ? <Btn kind="soft" title="Бүгдийг авах" onPress={() => { setErr(''); setMany(out); }} /> : null}
              </View> : null}
            </>;
          }}
          renderItem={({ item: l }) => wide ? (
            <View style={[s.row, { paddingHorizontal: 16, minHeight: 64, borderBottomWidth: 1, borderColor: c.line }]}>
              <Photo code={l.code} name={l.name} size={48} />
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={s.name}>{l.name}</Text><Text style={s.sub}>{l.code}</Text></View>
              <Text style={[s.name, { width: 110, textAlign: 'right' }]}>{fmt(l.qty)} {l.unit}</Text>
              <View style={{ width: 240, paddingLeft: 16, gap: 3 }}>{status(l)}</View>
              {issuer ? <View style={{ width: 150 }}>{back(l)}</View> : null}
            </View>
          ) : (
            <View style={[s.row, { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }]}>
              <Photo code={l.code} name={l.name} size={60} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={s.name}>{l.name}</Text>
                <Text style={[s.sub, { fontWeight: '700', color: c.ink }]}>{fmt(l.qty)} {l.unit}</Text>
                {status(l)}
              </View>
              {back(l)}
            </View>
          )} />
      )}
      <Sheet open={!!sel} title="Буцааж авах" onClose={() => setSel(null)} footer={<><Err text={err} /><Btn title="Буцааж авлаа" onPress={give} busy={busy} disabled={qty <= 0} /></>}>
        {sel ? <>
          <View style={s.row}><Photo code={sel.code} name={sel.name} size={72} /><View style={{ flex: 1 }}><Text style={s.name}>{sel.name}</Text><Text style={s.sub}>{sel.member} · {fmt(sel.qty)} {sel.unit} хариуцсан</Text></View></View>
          <View style={s.row}><Text style={[s.name, { flex: 1 }]}>Буцаж ирсэн тоо</Text><Stepper label="Буцаах" value={qty} max={sel.qty} onChange={(n) => { setQty(n); setBroken(Math.min(broken, n)); }} /></View>
          <View style={s.row}><Text style={[s.name, { flex: 1 }]}>Үүнээс эвдэрсэн</Text><Stepper label="Эвдэрсэн" value={broken} max={qty} onChange={setBroken} /></View>
          {qty < sel.qty ? <Text style={s.sub}>Үлдсэн {fmt(sel.qty - qty)} {sel.unit} нь {sel.member} дээр хэвээр үлдэнэ.</Text> : null}
        </> : null}
      </Sheet>
      <Sheet open={!!many} title="Бүгдийг буцааж авах" onClose={() => setMany(null)} footer={<><Err text={err} /><Btn title={`${many?.length ?? 0} төрлийг буцааж авлаа`} onPress={giveAll} busy={busy} /></>}>
        <Text style={s.sub}>Бүгд бүрэн бүтэн ирсэн бол батална уу. Эвдэрсэн эсвэл дутуу зүйлийг эхлээд тус тусад нь буцааж аваарай.</Text>
        {many?.map((l) => <View key={l.id} style={s.row}><Photo code={l.code} name={l.name} size={44} /><Text style={[s.name, { flex: 1 }]}>{l.name}</Text><Text style={s.name}>{fmt(l.qty)} {l.unit}</Text></View>)}
      </Sheet>
      <Sheet open={!!swap} title="Хариуцагч солих" onClose={() => setSwap(null)} footer={<><Err text={err} /><Btn title="Хариуцагчийг солих" onPress={change} busy={busy} disabled={!who} /></>}>
        {swap ? <>
          <Text style={s.sub}>Одоо {swap[0].member} хариуцаж байна. Гадуур байгаа {swap.length} төрөл бүгд шинэ хүнд шилжинэ. Гарсан, буцаах өдөр хэвээр үлдэнэ.</Text>
          <PersonPick key={who ? 'set' : 'none'} label="Шинэ хариуцагч" people={people.filter((m) => m.active && m.id !== swap[0].member_id)} value={who} onChange={setWho} />
        </> : null}
      </Sheet>
      <Sheet open={!!move} title="Буцаах өдөр солих" onClose={() => setMove(null)} footer={<><Err text={err} /><Btn title="Хадгалах" onPress={extend} busy={busy} disabled={!day} /></>}>
        {move ? <><Text style={s.sub}>{move[0].member}, {move.length} төрөл. {move[0].due_on ? `Одоогийн өдөр ${fmtDay(move[0].due_on)}.` : 'Одоо буцаах өдөргүй байна.'}</Text><DatePick label="Шинэ өдөр" value={day} onChange={setDay} /></> : null}
      </Sheet>
    </View>
  );
}

const When = ({ label, day, note, tone = c.ink, wide }: { label: string; day: string; note?: string; tone?: string; wide: boolean }) => (
  <View style={wide ? { width: 160 } : { flex: 1, minWidth: 0 }}>
    <Text style={[s.sub, { fontWeight: '600' }]}>{label}</Text>
    <Text style={{ fontSize: wide ? 24 : 21, lineHeight: 30, fontWeight: '800', color: tone, fontVariant: ['tabular-nums'] }}>{day}</Text>
    {note ? <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: tone === c.ink ? c.sub : tone }}>{note}</Text> : null}
  </View>
);

// Нэг гаралтын толгой: ямар ажилд, хэн, хэзээ гарч, хэзээ буцах. Дарахад зүйлсийн жагсаалт нээгдэнэ.
function GroupHead({ all, on, mine, wide, onPress }: { all: Loan[]; on: boolean; mine: boolean; wide: boolean; onPress: () => void }) {
  const l = all[0];
  const out = all.filter((x) => !x.returned_at);
  const due = out.map((x) => x.due_on).filter((d): d is string => !!d).sort()[0];
  const n = due ? daysLate(due) : 0;
  const job = l.event || (l.custody ? 'Байнга хариуцсан багаж' : 'Ажлын нэр бичээгүй');
  const [day, time] = fmtDate(l.taken_at).split(' ');
  const last = all.map((x) => x.returned_at ?? '').sort().at(-1)!;
  const [backDay, backTime] = last ? fmtDate(last).split(' ') : ['', ''];
  const back = !out.length ? <When wide={wide} label="Буцаасан" day={backDay} note={backTime} tone={c.ok} />
    : due ? <When wide={wide} label="Буцаах" day={fmtDay(due)} note={n > 0 ? `${n} хоног хэтэрсэн` : n === 0 ? 'Өнөөдөр буцаана' : `${-n} хоног үлдсэн`} tone={n > 0 ? c.bad : n === 0 ? c.out : c.ink} />
    : <When wide={wide} label="Буцаах" day={l.custody ? 'Байнга' : 'Өдөргүй'} tone={l.custody ? c.ink : c.out} />;
  return (
    <Pressable accessibilityRole="button" aria-expanded={on} accessibilityLabel={`${job}, ${l.member}, ${all.length} төрөл`} onPress={onPress}
      style={({ pressed }) => [{ marginHorizontal: 16, marginTop: 14, padding: wide ? 18 : 14, gap: 14, borderRadius: 14, borderWidth: 1, borderColor: n > 0 ? c.bad : c.line, backgroundColor: pressed ? c.mainSoft : c.soft }, wide && { flexDirection: 'row', alignItems: 'center', gap: 20 }]}>
      <View style={{ flex: wide ? 1 : undefined, minWidth: 0, gap: 4 }}>
        <Text style={{ fontSize: wide ? 24 : 22, lineHeight: 29, fontWeight: '800', color: l.event ? c.main : l.custody ? c.ink : c.out }}>{job}</Text>
        {mine ? null : <Text style={{ fontSize: 17, lineHeight: 23, fontWeight: '600', color: c.ink }}>{l.member}</Text>}
        {!mine && l.moved_from ? <Text style={s.sub}>Өмнө нь {l.moved_from} дээр бүртгэгдсэн</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}><When wide={wide} label="Гарсан" day={day} note={time} />{back}</View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[s.name, { color: c.main }]}>{all.length} төрөл{wide ? '' : on ? ', хаах' : ', жагсаалт харах'}</Text>
        <Icon name={on ? 'up' : 'down'} size={24} color={c.main} />
      </View>
    </Pressable>
  );
}
