import React, { useMemo, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { free, type Equipment } from '../types';
import { Btn, Chips, Empty, Err, Field, Sheet, Stepper, c, fmt, s } from '../ui';

export function Take({ token, equipment, onDone }: { token: string; equipment: Equipment[]; onDone: (msg: string) => void }) {
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const [event, setEvent] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => equipment.filter((e) => e.active && e.loanable), [equipment]);
  const groups = useMemo(() => [{ key: '', label: 'Бүгд' }, ...[...new Set(all.map((e) => e.grp))].map((g) => ({ key: g, label: g }))], [all]);
  const t = q.trim().toLowerCase();
  const list = all.filter((e) => (!grp || e.grp === grp) && (!t || `${e.name} ${e.code}`.toLowerCase().includes(t))).sort((a, b) => Number(free(b) > 0) - Number(free(a) > 0));
  const picked = all.filter((e) => cart[e.id] > 0);
  const set = (id: string, n: number) => setCart((k) => ({ ...k, [id]: n }));

  const go = async () => {
    setBusy(true); setErr('');
    try {
      const n = await api.take(token, picked.map((e) => ({ id: e.id, qty: cart[e.id] })), event.trim());
      setCart({}); setOpen(false); setEvent('');
      onDone(`${n} төрлийн төхөөрөмж таны нэр дээр бүртгэгдлээ`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingVertical: 12, gap: 10 }}>
        <TextInput accessibilityLabel="Төхөөрөмж хайх" placeholder="Нэр эсвэл кодоор хайх" placeholderTextColor="#75828E" value={q} onChangeText={setQ} style={[s.input, { marginHorizontal: 16 }]} />
        <Chips items={groups} value={grp} onChange={setGrp} />
      </View>
      <FlatList data={list} keyExtractor={(e) => e.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
        ListEmptyComponent={<Empty text="Ийм төхөөрөмж олдсонгүй. Хайлтаа өөрчлөөд үзээрэй." />}
        renderItem={({ item: e }) => {
          const f = free(e);
          return (
            <View style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }, cart[e.id] > 0 && { borderColor: c.main, borderWidth: 2, padding: 13 }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.name}>{e.name}</Text>
                <Text style={s.sub}>{e.code}{e.note ? ` · ${e.note}` : ''}</Text>
                <Text style={[s.sub, { fontWeight: '600', color: f ? c.ok : c.sub }]}>{f ? `Боломжит ${fmt(f)} ${e.unit}` : 'Үлдэгдэлгүй'}{e.out ? ` · гадуур ${fmt(e.out)}` : ''}</Text>
              </View>
              {f >= 1 ? <Stepper label={e.name} value={cart[e.id] ?? 0} max={Math.floor(f)} onChange={(n) => set(e.id, n)} /> : null}
            </View>
          );
        }} />
      {picked.length ? <View style={{ padding: 12, paddingHorizontal: 16, backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}><Btn title={`Сонгосон ${picked.length} төрлийг авах`} onPress={() => { setErr(''); setOpen(true); }} /></View> : null}
      <Sheet open={open} title="Авах зүйлсээ шалгана уу" onClose={() => setOpen(false)} footer={<><Err text={err} /><Btn title="Авч явлаа" onPress={go} busy={busy} disabled={!picked.length} /></>}>
        {picked.map((e) => (
          <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}><Text style={s.name}>{e.name}</Text><Text style={s.sub}>{e.code} · {e.unit}</Text></View>
            <Stepper label={e.name} value={cart[e.id]} max={Math.floor(free(e))} onChange={(n) => set(e.id, n)} />
          </View>
        ))}
        <Field label="Арга хэмжээ, зориулалт (заавал биш)" value={event} onChangeText={setEvent} maxLength={120} />
      </Sheet>
    </View>
  );
}
