import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, SectionList, Text, View } from 'react-native';
import { api } from '../api';
import { daysLate, isLate, type Loan, type Member } from '../types';
import { Btn, Chips, DatePick, Due, Empty, Err, Photo, Search, Sheet, Stepper, Tag, c, fmt, fmtDate, fmtDay, s, useWide } from '../ui';

type P = { token: string; me: Member; version: number; onDone: (msg: string) => void; onError: (e: Error) => void };
type F = 'open' | 'late' | 'custody' | 'all';

// Админд бүх гаралт, ажилтанд зөвхөн өөрийнх нь хариуцсан зүйл харагдана (сервер талдаа шүүнэ).
export function Loans({ token, me, version, onDone, onError }: P) {
  const wide = useWide();
  const mine = me.role !== 'admin';
  const issuer = !!me.can_issue;
  const [rows, setRows] = useState<Loan[] | null>(null);
  const [filter, setFilter] = useState<F>('open');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Loan | null>(null);
  const [many, setMany] = useState<Loan[] | null>(null);
  const [move, setMove] = useState<Loan[] | null>(null);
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

  const t = q.trim().toLowerCase();
  const list = (rows ?? []).filter((l) => (filter === 'late' ? isLate(l) : filter === 'custody' ? l.custody : true) && (!t || `${l.name} ${l.code} ${l.member} ${l.event}`.toLowerCase().includes(t)));
  // Нэг удаад гарсан зүйлс ижил хүн, ижил цагтай байдаг тул нэг бүлэг болно.
  const map = new Map<string, Loan[]>();
  for (const l of list) { const k = `${l.member_id}|${l.taken_at}`; map.set(k, [...(map.get(k) ?? []), l]); }
  const late = (d: Loan[]) => Math.max(0, ...d.filter(isLate).map((l) => daysLate(l.due_on!)));
  const sections = [...map].map(([key, data]) => ({ key, data }));
  if (open) sections.sort((a, b) => late(b.data) - late(a.data));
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
          renderSectionHeader={({ section: { data } }) => {
            const l = data[0]; const out = issuer ? data.filter((x) => !x.returned_at) : []; const dated = out.filter((x) => !x.custody);
            const acts = <>
              {dated.length ? <Btn kind="soft" title="Өдөр солих" onPress={() => { setErr(''); setDay(''); setMove(dated); }} /> : null}
              {out.length > 1 ? <Btn kind="soft" title="Бүгдийг авах" onPress={() => { setErr(''); setMany(out); }} /> : null}
            </>;
            return (
              <View style={[{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 10, gap: 10 }, wide && { flexDirection: 'row', alignItems: 'center', backgroundColor: c.soft, paddingTop: 12, marginTop: 12 }]}>
                <View style={{ flex: wide ? 1 : undefined, minWidth: 0 }}>
                  <Text style={s.h2}>{mine ? l.event || (l.custody ? 'Байнга хариуцсан багаж' : 'Ажлын нэр бичээгүй') : l.member}{!mine && l.event ? <Text style={{ fontWeight: '500', color: c.sub }}>  {l.event}</Text> : null}</Text>
                  <Text style={s.sub}>Гарсан: {fmtDate(l.taken_at)}{l.due_on ? ` · Буцаах: ${fmtDay(l.due_on)}` : ''}</Text>
                </View>
                {out.length ? <View style={{ flexDirection: 'row', gap: 8 }}>{acts}</View> : null}
              </View>
            );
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
      <Sheet open={!!move} title="Буцаах өдөр солих" onClose={() => setMove(null)} footer={<><Err text={err} /><Btn title="Хадгалах" onPress={extend} busy={busy} disabled={!day} /></>}>
        {move ? <><Text style={s.sub}>{move[0].member}, {move.length} төрөл. {move[0].due_on ? `Одоогийн өдөр ${fmtDay(move[0].due_on)}.` : 'Одоо буцаах өдөргүй байна.'}</Text><DatePick label="Шинэ өдөр" value={day} onChange={setDay} /></> : null}
      </Sheet>
    </View>
  );
}
