import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, SectionList, Text, View } from 'react-native';
import { api } from '../api';
import type { Loan, Member } from '../types';
import { Btn, Chips, Empty, Err, Photo, Search, Sheet, Stepper, Tag, c, fmt, fmtDate, s } from '../ui';

type P = { token: string; me: Member; mine: boolean; version: number; onDone: (msg: string) => void; onError: (e: Error) => void };

export function Loans({ token, me, mine, version, onDone, onError }: P) {
  const [rows, setRows] = useState<Loan[] | null>(null);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Loan | null>(null);
  const [many, setMany] = useState<Loan[] | null>(null);
  const [qty, setQty] = useState(0);
  const [broken, setBroken] = useState(0);
  const [err, setErr] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const [busy, setBusy] = useState(false);
  const open = mine || filter === 'open';

  const load = useCallback(async () => {
    try { setRows(await api.loans(token, open, mine)); setLoadErr(''); }
    catch (e) { setLoadErr((e as Error).message); onError(e as Error); }
  }, [token, open, mine]);
  useEffect(() => { setRows(null); }, [open]);
  useEffect(() => { load(); }, [load, version]);

  const give = async () => {
    setBusy(true); setErr('');
    try { await api.giveBack(token, sel!.id, qty, broken); setSel(null); onDone(`${sel!.name}: ${fmt(qty)} ${sel!.unit} буцаагдлаа`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const giveAll = async () => {
    setBusy(true); setErr('');
    let n = 0;
    try { for (const l of many!) { await api.giveBack(token, l.id, l.qty, 0); n++; } setMany(null); onDone(`${n} төрлийн төхөөрөмж буцаагдлаа`); }
    catch (e) { setErr(`${n} төрөл буцаагдсан. Үлдсэн нь болсонгүй: ${(e as Error).message}`); setMany(many!.slice(n)); load(); }
    finally { setBusy(false); }
  };

  const t = q.trim().toLowerCase();
  const list = (rows ?? []).filter((l) => !t || `${l.name} ${l.code} ${l.member} ${l.event}`.toLowerCase().includes(t));
  // Нэг удаад авсан зүйлс ижил хүн, ижил цагтай байдаг тул нэг бүлэг болно.
  const map = new Map<string, Loan[]>();
  for (const l of list) { const k = `${l.member_id}|${l.taken_at}`; map.set(k, [...(map.get(k) ?? []), l]); }
  const sections = [...map].map(([key, data]) => ({ key, data }));
  const can = (l: Loan) => !l.returned_at && (l.member_id === me.id || me.role === 'admin');

  return (
    <View style={{ flex: 1 }}>
      {!mine ? (
        <>
          <View style={{ backgroundColor: c.main, paddingHorizontal: 16, paddingBottom: 14 }}><Search onMain label="Хүн, төхөөрөмж, арга хэмжээ" value={q} onChange={setQ} /></View>
          <View style={{ paddingTop: 12 }}><Chips items={[{ key: 'open', label: 'Одоо гадуур' }, { key: 'all', label: 'Бүх түүх' }]} value={filter} onChange={setFilter} /></View>
        </>
      ) : null}
      {loadErr ? <View style={{ padding: 16, gap: 8 }}><Err text={loadErr} /><Btn kind="soft" title="Дахин оролдох" onPress={load} /></View> : !rows ? <ActivityIndicator color={c.main} style={{ margin: 32 }} /> : (
        <SectionList sections={sections} keyExtractor={(l) => l.id} stickySectionHeadersEnabled={false} contentContainerStyle={{ paddingBottom: 24 }}
          ListEmptyComponent={<Empty text={t ? 'Хайлтад тохирох бүртгэл алга.' : mine ? 'Танд одоогоор авсан төхөөрөмж алга. «Авах» хэсгээс сонгоно уу.' : open ? 'Одоогоор бүх төхөөрөмж агуулахдаа байна.' : 'Түүх хоосон байна.'} />}
          renderSectionHeader={({ section: { data } }) => {
            const l = data[0]; const back = data.filter(can);
            return (
              <View style={[s.row, { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 }]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.h2}>{mine ? l.event || 'Зориулалт бичээгүй' : l.member}</Text>
                  <Text style={s.sub}>Авсан: {fmtDate(l.taken_at)}{!mine && l.event ? ` · ${l.event}` : ''}</Text>
                </View>
                {back.length > 1 ? <Btn kind="soft" title="Бүгдийг буцаах" onPress={() => { setErr(''); setMany(back); }} /> : null}
              </View>
            );
          }}
          renderItem={({ item: l }) => (
            <View style={[s.row, { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }]}>
              <Photo code={l.code} name={l.name} size={60} />
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={s.name}>{l.name}</Text>
                <Text style={[s.sub, { fontWeight: '700', color: c.ink }]}>{fmt(l.qty)} {l.unit}</Text>
                {l.returned_at ? <Text style={[s.sub, { color: c.ok }]}>Буцаасан: {fmtDate(l.returned_at)}{l.returned_by && l.returned_by !== l.member ? ` (${l.returned_by})` : ''}</Text> : !mine ? <Tag tone="out" text="Буцаагаагүй" /> : null}
                {l.broken_qty ? <Tag tone="bad" text={`Эвдэрсэн ${fmt(l.broken_qty)}`} /> : null}
              </View>
              {can(l) ? <Btn kind="soft" title="Буцаах" onPress={() => { setSel(l); setQty(l.qty); setBroken(0); setErr(''); }} /> : null}
            </View>
          )} />
      )}
      <Sheet open={!!sel} title="Буцаах" onClose={() => setSel(null)} footer={<><Err text={err} /><Btn title="Буцааж өглөө" onPress={give} busy={busy} disabled={qty <= 0} /></>}>
        {sel ? <>
          <View style={s.row}><Photo code={sel.code} name={sel.name} size={72} /><View style={{ flex: 1 }}><Text style={s.name}>{sel.name}</Text><Text style={s.sub}>{sel.member} · авсан {fmt(sel.qty)} {sel.unit}</Text></View></View>
          <View style={s.row}><Text style={[s.name, { flex: 1 }]}>Буцааж байгаа тоо</Text><Stepper label="Буцаах" value={qty} max={sel.qty} onChange={(n) => { setQty(n); setBroken(Math.min(broken, n)); }} /></View>
          <View style={s.row}><Text style={[s.name, { flex: 1 }]}>Үүнээс эвдэрсэн</Text><Stepper label="Эвдэрсэн" value={broken} max={qty} onChange={setBroken} /></View>
          {qty < sel.qty ? <Text style={s.sub}>Үлдсэн {fmt(sel.qty - qty)} {sel.unit} нь {sel.member} дээр хэвээр үлдэнэ.</Text> : null}
        </> : null}
      </Sheet>
      <Sheet open={!!many} title="Бүгдийг буцаах" onClose={() => setMany(null)} footer={<><Err text={err} /><Btn title={`${many?.length ?? 0} төрлийг буцааж өглөө`} onPress={giveAll} busy={busy} /></>}>
        <Text style={s.sub}>Бүгд бүрэн бүтэн буцаж байвал батална уу. Эвдэрсэн эсвэл дутуу зүйлийг эхлээд тус тусад нь буцаагаарай.</Text>
        {many?.map((l) => <View key={l.id} style={s.row}><Photo code={l.code} name={l.name} size={44} /><Text style={[s.name, { flex: 1 }]}>{l.name}</Text><Text style={s.name}>{fmt(l.qty)} {l.unit}</Text></View>)}
      </Sheet>
    </View>
  );
}
