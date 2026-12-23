import React, { useState } from 'react';
import { FlatList, Pressable, Switch, Text, View } from 'react-native';
import { api } from '../api';
import { Icon } from '../icons';
import { free, kinds, type Equipment, type Kind, type Member, type Role, type Snapshot } from '../types';
import { Btn, Chips, Empty, Err, Field, Photo, Search, Sheet, Tag, c, fmt, num, s, useWide } from '../ui';

type P = { token: string; snap: Snapshot; onDone: (msg: string) => void };
const Toggle = ({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}><Text style={[s.label, { flex: 1 }]}>{label}</Text><Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.main, false: '#9AA6B1' }} /></View>
);

export function Admin(p: P) {
  const [tab, setTab] = useState<'eq' | 'people'>('eq');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: 12 }}><Chips items={[{ key: 'eq', label: 'Төхөөрөмж' }, { key: 'people', label: 'Ажилтнууд' }]} value={tab} onChange={setTab} /></View>
      {tab === 'eq' ? <Items {...p} /> : <People {...p} />}
    </View>
  );
}

function Items({ token, snap, onDone }: P) {
  const wide = useWide();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [ed, setEd] = useState<Partial<Equipment> | null>(null);
  const t = q.trim().toLowerCase();
  const list = snap.equipment.filter((e) => (!kind || e.kind === kind) && (!t || `${e.name} ${e.code}`.toLowerCase().includes(t)));
  return (
    <>
      <View style={{ padding: 16, paddingBottom: 12, gap: 10, flexDirection: wide ? 'row-reverse' : 'column' }}>
        <Btn title="Төхөөрөмж нэмэх" onPress={() => setEd({ kind: kind || 'rent' })} />
        <View style={wide ? { flex: 1 } : null}><Search label="Нэр эсвэл кодоор хайх" value={q} onChange={setQ} /></View>
      </View>
      <View style={{ paddingBottom: 8 }}><Chips items={[{ key: '' as const, label: 'Бүгд' }, { key: 'rent' as const, label: kinds.rent }, { key: 'fixed' as const, label: kinds.fixed }]} value={kind} onChange={setKind} /></View>
      <FlatList data={list} keyExtractor={(e) => e.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }} ListEmptyComponent={<Empty text="Ийм төхөөрөмж олдсонгүй." />}
        renderItem={({ item: e }) => (
          <Pressable accessibilityRole="button" onPress={() => setEd(e)} style={({ pressed }) => [s.row, { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line, opacity: e.active ? 1 : 0.6, backgroundColor: pressed ? c.soft : c.bg }]}>
            <Photo code={e.code} name={e.name} size={60} />
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text style={s.name}>{e.name}</Text>
            <Text style={s.sub}>{e.code} · {e.grp} · {kinds[e.kind]}</Text>
            <Text style={s.sub}>Нийт {fmt(e.total)} {e.unit} · боломжит {fmt(free(e))}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {e.out ? <Tag tone="out" text={`Гадуур ${fmt(e.out)}`} /> : null}
              {e.broken ? <Tag tone="bad" text={`Эвдэрсэн ${fmt(e.broken)}`} /> : null}
              {!e.active ? <Tag tone="bad" text="Хасагдсан" /> : null}
            </View>
            </View>
            <Icon name="next" size={20} color={c.sub} />
          </Pressable>
        )} />
      {ed ? <ItemForm key={ed.id ?? 'new'} e={ed} groups={[...new Set(snap.equipment.map((x) => x.grp))]} token={token} onClose={() => setEd(null)} onDone={onDone} /> : null}
    </>
  );
}

function ItemForm({ e, groups, token, onClose, onDone }: { e: Partial<Equipment>; groups: string[]; token: string; onClose: () => void; onDone: (m: string) => void }) {
  const [name, setName] = useState(e.name ?? '');
  const [grp, setGrp] = useState(e.grp ?? '');
  const [kind, setKind] = useState<Kind>(e.kind ?? 'rent');
  const [unit, setUnit] = useState(e.unit ?? 'ш');
  const [total, setTotal] = useState(e.total != null ? String(e.total) : '');
  const [broken, setBroken] = useState(String(e.broken ?? 0));
  const [note, setNote] = useState(e.note ?? '');
  const [loanable, setLoanable] = useState(e.loanable ?? true);
  const [active, setActive] = useState(e.active ?? true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const T = num(total), B = num(broken || '0');
    if (!name.trim()) return setErr('Нэрээ оруулна уу');
    if (!grp) return setErr('Бүлгээ сонгоно уу');
    if (!(T >= 0) || !(B >= 0) || B > T) return setErr('Тоогоо шалгана уу. Эвдэрсэн тоо нийт тооноос их байж болохгүй.');
    setBusy(true); setErr('');
    try { await api.saveEquipment(token, { id: e.id, name: name.trim(), grp, kind, unit, total: T, broken: B, note, loanable, active }); onClose(); onDone(e.id ? 'Өөрчлөлт хадгалагдлаа' : `${name.trim()} нэмэгдлээ`); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Sheet open title={e.id ? `${e.code} засах` : 'Шинэ төхөөрөмж'} onClose={onClose} footer={<><Err text={err} /><Btn title="Хадгалах" onPress={save} busy={busy} /></>}>
      <Field label="Нэр" value={name} onChangeText={setName} maxLength={120} />
      <View style={{ gap: 6 }}><Text style={s.label}>Ангилал</Text><Chips wrap items={[{ key: 'rent' as Kind, label: kinds.rent }, { key: 'fixed' as Kind, label: kinds.fixed }]} value={kind} onChange={setKind} /><Text style={s.sub}>{kind === 'rent' ? 'Ажилд гардаг, түрээслэдэг төхөөрөмж.' : 'Агуулахаас ихэнхдээ гардаггүй зүйл.'}</Text></View>
      <View style={{ gap: 6 }}><Text style={s.label}>Бүлэг</Text><Chips wrap items={groups.map((g) => ({ key: g, label: g }))} value={grp} onChange={setGrp} /></View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Field label="Нийт тоо" value={total} onChangeText={setTotal} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Эвдэрсэн" value={broken} onChangeText={setBroken} keyboardType="decimal-pad" /></View>
        <View style={{ width: 84 }}><Field label="Нэгж" value={unit} onChangeText={setUnit} maxLength={10} /></View>
      </View>
      <Field label="Тэмдэглэл" value={note} onChangeText={setNote} multiline maxLength={300} />
      <Toggle label="Агуулахаас гаргаж болно" value={loanable} onChange={setLoanable} />
      {e.id ? <Toggle label="Жагсаалтад идэвхтэй" value={active} onChange={setActive} /> : null}
    </Sheet>
  );
}

function People({ token, snap, onDone }: P) {
  const [ed, setEd] = useState<Partial<Member> | null>(null);
  return (
    <>
      <View style={{ padding: 16, paddingBottom: 12 }}><Btn title="Ажилтан нэмэх" onPress={() => setEd({})} /></View>
      <FlatList data={snap.members ?? []} keyExtractor={(m) => m.id} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
        renderItem={({ item: m }) => (
          <Pressable accessibilityRole="button" onPress={() => setEd(m)} style={[s.card, { flexDirection: 'row', alignItems: 'center', minHeight: 54, opacity: m.active ? 1 : 0.6 }]}>
            <Text style={[s.name, { flex: 1 }]}>{m.name}</Text><Text style={s.sub}>{!m.active ? 'Хаагдсан' : m.can_issue ? 'Нярав, админ' : m.role === 'admin' ? 'Админ' : 'Ажилтан'}</Text>
          </Pressable>
        )} />
      {ed ? <MemberForm key={ed.id ?? 'new'} m={ed} token={token} onClose={() => setEd(null)} onDone={onDone} /> : null}
    </>
  );
}

function MemberForm({ m, token, onClose, onDone }: { m: Partial<Member>; token: string; onClose: () => void; onDone: (m: string) => void }) {
  const [name, setName] = useState(m.name ?? '');
  const [role, setRole] = useState<Role>(m.role ?? 'user');
  const [issue, setIssue] = useState(m.can_issue ?? false);
  const [pin, setPin] = useState('');
  const [active, setActive] = useState(m.active ?? true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return setErr('Нэрээ оруулна уу');
    if ((!m.id || pin) && !/^\d{4,8}$/.test(pin)) return setErr('ПИН код 4-8 оронтой тоо байна');
    setBusy(true); setErr('');
    try { await api.saveMember(token, { id: m.id, name: name.trim(), role, pin, active, can_issue: role === 'admin' && issue }); onClose(); onDone(m.id ? 'Өөрчлөлт хадгалагдлаа' : `${name.trim()} нэмэгдлээ`); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Sheet open title={m.id ? 'Ажилтан засах' : 'Шинэ ажилтан'} onClose={onClose} footer={<><Err text={err} /><Btn title="Хадгалах" onPress={save} busy={busy} /></>}>
      <Field label="Нэр" value={name} onChangeText={setName} maxLength={60} />
      <View style={{ gap: 6 }}><Text style={s.label}>Эрх</Text><Chips wrap items={[{ key: 'user' as Role, label: 'Ажилтан' }, { key: 'admin' as Role, label: 'Админ' }]} value={role} onChange={setRole} /></View>
      {role === 'admin' ? <Toggle label="Агуулахаас гаргах, буцааж авах эрхтэй (нярав)" value={issue} onChange={setIssue} /> : null}
      <Field label={m.id ? 'Шинэ ПИН код' : 'ПИН код'} value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={8} hint={m.id ? 'Солихгүй бол хоосон үлдээнэ.' : '4-8 оронтой тоо. Ажилтандаа хэлж өгнө.'} />
      {m.id ? <Toggle label="Нэвтэрч болно" value={active} onChange={setActive} /> : null}
    </Sheet>
  );
}
