import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { Icon } from '../icons';
import { byCode, byGroup, src } from '../photos';
import { free, type Equipment, type Loan } from '../types';
import { Btn, Empty, Err, Field, Photo, Search, Sheet, Stepper, c, fmt, fmtDate, s } from '../ui';

export function Take({ token, equipment, onDone }: { token: string; equipment: Equipment[]; onDone: (msg: string) => void }) {
  const [q, setQ] = useState('');
  const [grp, setGrp] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<Equipment | null>(null);
  const [event, setEvent] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => equipment.filter((e) => e.active && e.loanable), [equipment]);
  const groups = useMemo(() => [...new Set(all.map((e) => e.grp))], [all]);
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
  const pick = (e: Equipment) => {
    const f = Math.floor(free(e));
    if (f < 1) return null;
    return cart[e.id] > 0 ? <Stepper label={e.name} value={cart[e.id]} max={f} onChange={(n) => set(e.id, n)} /> : (
      <Pressable accessibilityRole="button" accessibilityLabel={`${e.name} сонгох`} onPress={() => set(e.id, 1)} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: pressed ? c.main : c.mainSoft, alignItems: 'center', justifyContent: 'center' })}>
        <Icon name="plus" color={c.main} />
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: c.main, paddingHorizontal: 16, paddingBottom: 14 }}><Search onMain label="Нэр эсвэл кодоор хайх" value={q} onChange={setQ} /></View>
      <FlatList data={list} keyExtractor={(e) => e.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }} initialNumToRender={12}
        ListHeaderComponent={
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 8 }}>
            {['', ...groups].map((g) => {
              const on = g === grp; const img = src[byGroup[g]];
              return (
                <Pressable key={g} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setGrp(g)} style={{ width: 84, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: on ? c.main : 'transparent', padding: 2 }}>
                    <View style={{ flex: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
                      {img ? <Image source={img} style={{ width: '100%', height: '100%' }} resizeMode="cover" alt="" /> : <Icon name="take" color={c.sub} />}
                    </View>
                  </View>
                  <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 16, textAlign: 'center', color: on ? c.main : c.ink, fontWeight: on ? '700' : '500' }}>{g || 'Бүгд'}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        }
        ListEmptyComponent={<Empty text="Ийм төхөөрөмж олдсонгүй. Хайлтаа өөрчлөөд үзээрэй." />}
        renderItem={({ item: e }) => {
          const f = free(e);
          return (
            <View style={[s.row, { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line, backgroundColor: cart[e.id] > 0 ? c.mainSoft : c.bg }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${e.name} дэлгэрэнгүй`} onPress={() => setInfo(e)} style={[s.row, { flex: 1, minWidth: 0 }]}>
                <Photo code={e.code} name={e.name} size={cart[e.id] > 0 ? 56 : 72} dim={!f} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={2} style={[s.name, !f && { color: c.sub }]}>{e.name}</Text>
                  <Text style={[s.sub, { fontWeight: '600', color: f ? c.ok : c.sub }]}>{f ? `${fmt(f)} ${e.unit} байна` : 'Үлдэгдэлгүй'}</Text>
                  {e.out ? <Text style={[s.sub, { color: c.out }]}>{fmt(e.out)} {e.unit} гадуур</Text> : <Text style={s.sub}>{e.code}</Text>}
                </View>
              </Pressable>
              {pick(e)}
            </View>
          );
        }} />
      {picked.length ? (
        <View style={[s.row, { padding: 12, paddingHorizontal: 16, backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }]}>
          <View style={{ flexDirection: 'row' }}>{picked.slice(0, 3).map((e, i) => <View key={e.id} style={{ marginLeft: i ? -16 : 0, borderWidth: 2, borderColor: '#fff', borderRadius: 12 }}><Photo code={e.code} name={e.name} size={40} /></View>)}</View>
          <View style={{ flex: 1 }}><Btn title={`${picked.length} төрлийг авах`} onPress={() => { setErr(''); setOpen(true); }} /></View>
        </View>
      ) : null}
      <Sheet open={open} title="Авах зүйлсээ шалгана уу" onClose={() => setOpen(false)} footer={<><Err text={err} /><Btn title="Авч явлаа" onPress={go} busy={busy} disabled={!picked.length} /></>}>
        {picked.map((e) => (
          <View key={e.id} style={s.row}>
            <Photo code={e.code} name={e.name} size={52} />
            <View style={{ flex: 1, minWidth: 0 }}><Text style={s.name}>{e.name}</Text><Text style={s.sub}>{e.code}</Text></View>
            <Stepper label={e.name} value={cart[e.id]} max={Math.floor(free(e))} onChange={(n) => set(e.id, n)} />
          </View>
        ))}
        <Field label="Арга хэмжээ, зориулалт (заавал биш)" value={event} onChangeText={setEvent} maxLength={120} />
      </Sheet>
      {info ? <Info token={token} e={info} onClose={() => setInfo(null)}>{pick(info)}</Info> : null}
    </View>
  );
}

// Нэг төхөөрөмжийн дэлгэрэнгүй: том зураг, тоо, одоо хэнд байгаа.
function Info({ token, e, onClose, children }: { token: string; e: Equipment; onClose: () => void; children: React.ReactNode }) {
  const [who, setWho] = useState<Loan[] | null>(null);
  useEffect(() => { if (e.out) api.loans(token, true, false).then((r) => setWho(r.filter((l) => l.equipment_id === e.id))).catch(() => setWho([])); }, [token, e]);
  const cells: [string, number, string][] = [['Байгаа', free(e), c.ok], ['Гадуур', e.out, c.out], ['Эвдэрсэн', e.broken, c.bad], ['Нийт', e.total, c.ink]];
  return (
    <Sheet open title={e.name} onClose={onClose}>
      <View style={{ gap: 6 }}><Photo code={e.code} name={e.name} size="100%" radius={14} />{src[byCode[e.code]] ? <Text style={{ fontSize: 13, color: c.sub }}>Зураг нь төрлийг харуулсан жишээ, яг манай төхөөрөмж биш.</Text> : null}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {cells.map(([k, v, col]) => <View key={k} style={{ flex: 1 }}><Text style={{ fontSize: 22, fontWeight: '800', color: v ? col : c.edge }}>{fmt(v)}</Text><Text style={{ fontSize: 13, color: c.sub }}>{k}</Text></View>)}
      </View>
      <Text style={s.sub}>{e.code} · {e.grp} · {e.unit}{e.note ? ` · ${e.note}` : ''}</Text>
      {who?.length ? <View style={{ gap: 6 }}><Text style={s.label}>Одоо хэнд байгаа</Text>{who.map((l) => <Text key={l.id} style={s.sub}>{l.member}: {fmt(l.qty)} {l.unit}, {fmtDate(l.taken_at)}{l.event ? `, ${l.event}` : ''}</Text>)}</View> : null}
      <View style={{ alignItems: 'flex-end' }}>{children}</View>
    </Sheet>
  );
}
