import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import type { Loan, Member } from '../types';
import { Btn, Chips, Empty, Err, Sheet, Stepper, Tag, c, fmt, fmtDate, s } from '../ui';

export function Loans({ token, me, mine, version, onDone, onError }: { token: string; me: Member; mine: boolean; version: number; onDone: (msg: string) => void; onError: (e: Error) => void }) {
  const [rows, setRows] = useState<Loan[] | null>(null);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Loan | null>(null);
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
  useEffect(() => { setRows(null); load(); }, [load, version]);

  const give = async () => {
    setBusy(true); setErr('');
    try { await api.giveBack(token, sel!.id, qty, broken); setSel(null); onDone(`${sel!.name}: ${fmt(qty)} ${sel!.unit} буцаагдлаа`); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const t = q.trim().toLowerCase();
  const list = (rows ?? []).filter((l) => !t || `${l.name} ${l.code} ${l.member} ${l.event}`.toLowerCase().includes(t));

  return (
    <View style={{ flex: 1 }}>
      {!mine ? (
        <View style={{ paddingVertical: 12, gap: 10 }}>
          <TextInput accessibilityLabel="Түүхээс хайх" placeholder="Хүн, төхөөрөмж, арга хэмжээгээр хайх" placeholderTextColor="#75828E" value={q} onChangeText={setQ} style={[s.input, { marginHorizontal: 16 }]} />
          <Chips items={[{ key: 'open', label: 'Одоо гадуур' }, { key: 'all', label: 'Бүх түүх' }]} value={filter} onChange={setFilter} />
        </View>
      ) : null}
      {loadErr ? <View style={{ padding: 16, gap: 8 }}><Err text={loadErr} /><Btn kind="soft" title="Дахин оролдох" onPress={load} /></View> : !rows ? <ActivityIndicator color={c.main} style={{ margin: 32 }} /> : (
        <FlatList data={list} keyExtractor={(l) => l.id} contentContainerStyle={{ padding: 16, paddingTop: mine ? 16 : 0, gap: 8 }}
          ListEmptyComponent={<Empty text={t ? 'Хайлтад тохирох бүртгэл алга.' : mine ? 'Танд одоогоор авсан төхөөрөмж алга. «Авах» хэсгээс сонгоно уу.' : open ? 'Одоогоор бүх төхөөрөмж агуулахдаа байна.' : 'Түүх хоосон байна.'} />}
          renderItem={({ item: l }) => (
            <View style={[s.card, { gap: 8 }]}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}><Text style={s.name}>{l.name}</Text><Text style={s.sub}>{l.code}{mine ? '' : ` · ${l.member}`}{l.event ? ` · ${l.event}` : ''}</Text></View>
                <Text style={[s.name, { fontSize: 18 }]}>{fmt(l.qty)} {l.unit}</Text>
              </View>
              <View><Text style={s.sub}>Авсан: {fmtDate(l.taken_at)}</Text>{l.returned_at ? <Text style={s.sub}>Буцаасан: {fmtDate(l.returned_at)}{l.returned_by && l.returned_by !== l.member ? ` (${l.returned_by})` : ''}</Text> : null}</View>
              {l.broken_qty ? <Tag tone="bad" text={`Эвдэрсэн ${fmt(l.broken_qty)}`} /> : null}
              {!l.returned_at && !mine ? <Tag tone="out" text="Буцаагаагүй" /> : null}
              {!l.returned_at && (l.member_id === me.id || me.role === 'admin') ? <Btn kind="soft" title="Буцаах" onPress={() => { setSel(l); setQty(l.qty); setBroken(0); setErr(''); }} /> : null}
            </View>
          )} />
      )}
      <Sheet open={!!sel} title="Буцаах" onClose={() => setSel(null)} footer={<><Err text={err} /><Btn title="Буцааж өглөө" onPress={give} busy={busy} disabled={qty <= 0} /></>}>
        {sel ? <>
          <View><Text style={s.name}>{sel.name}</Text><Text style={s.sub}>{sel.member} · авсан {fmt(sel.qty)} {sel.unit}</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[s.name, { flex: 1 }]}>Буцааж байгаа тоо</Text><Stepper label="Буцаах" value={qty} max={sel.qty} onChange={(n) => { setQty(n); setBroken(Math.min(broken, n)); }} /></View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={[s.name, { flex: 1 }]}>Үүнээс эвдэрсэн</Text><Stepper label="Эвдэрсэн" value={broken} max={qty} onChange={setBroken} /></View>
          {qty < sel.qty ? <Text style={s.sub}>Үлдсэн {fmt(sel.qty - qty)} {sel.unit} нь {sel.member} дээр хэвээр үлдэнэ.</Text> : null}
        </> : null}
      </Sheet>
    </View>
  );
}
