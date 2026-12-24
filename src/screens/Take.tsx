import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, Switch, Text, View, useWindowDimensions } from 'react-native';
import { api } from '../api';
import { Icon } from '../icons';
import { byCode, byGroup, src } from '../photos';
import { daysLate, free, kinds, type Equipment, type Job, type Kind, type Loan, type Snapshot } from '../types';
import { Btn, Chips, DatePick, Due, Empty, Err, Field, PersonPick, Photo, Search, Sheet, Stepper, c, fmt, fmtDate, fmtDay, s, useWide } from '../ui';

// Дэлгэц сонгоход дараалан санал болгох бүлгүүд. Алхам нэмэх, хасах бол эндээс засна.
const isScreen = (e: Equipment) => e.grp === 'Дэлгэц' && /дэлгэц|булан/i.test(e.name) && !/хайрцаг/i.test(e.name);
const steps = [
  { grp: 'Холболт угсралтын төхөөрөмж', ask: 'Ямар холболт, угсралтын төхөөрөмж авах вэ?' },
  { grp: 'Удирдлагын төхөөрөмж', ask: 'Ямар удирдлагын төхөөрөмж авах вэ?' },
  { grp: 'Дагалдах хэрэгсэл', ask: 'Ямар дагалдах хэрэгсэл авах вэ?' },
  { grp: 'Кабель', ask: 'Ямар кабель авах вэ?' },
];

// Өнгөрсөн өдрийг буцаах өдөр болгож болохгүй тул хоосон үлдээнэ.
const dueOf = (j: Job) => (j.day && daysLate(j.day) <= 0 ? j.day : '');

// Агуулахын үлдэгдэл. Нярав эндээс сонгож гаргана, бусад админ зөвхөн харна.
export function Take({ token, snap, job: from, onDone }: { token: string; snap: Snapshot; job?: Job | null; onDone: (msg: string) => void }) {
  const wide = useWide();
  const tight = useWindowDimensions().width < 1240;
  const issuer = !!snap.me.can_issue;
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('rent');
  const [grp, setGrp] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<Equipment | null>(null);
  const [who, setWho] = useState(from?.assignee_id ?? '');
  const [event, setEvent] = useState(from?.title ?? '');
  const [due, setDue] = useState(from ? dueOf(from) : '');
  const [job, setJob] = useState(from?.id ?? '');
  const [jobs, setJobs] = useState<Job[]>(from ? [from] : []);
  const [custody, setCustody] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(-1); // -1 = санал болгох цонх хаалттай
  const [asked, setAsked] = useState(false);

  // Жагсаалт ирэхгүй бол ажлын нэрийг гараар бичиж болно.
  useEffect(() => { if (issuer) api.jobs(token, false).then((r) => setJobs(r.jobs)).catch(() => {}); }, [token, issuer, snap]);
  // Дахин дарвал холбоосыг салгана.
  const pickJob = (id: string) => {
    if (id === job) { setJob(''); setEvent(''); return; }
    const j = jobs.find((x) => x.id === id)!;
    setJob(id); setEvent(j.title); setDue(dueOf(j)); if (j.assignee_id) setWho(j.assignee_id);
  };

  const all = useMemo(() => snap.equipment.filter((e) => e.active), [snap]);
  const ofKind = useMemo(() => all.filter((e) => e.kind === kind), [all, kind]);
  const groups = useMemo(() => [...new Set(ofKind.map((e) => e.grp))], [ofKind]);
  const people = useMemo(() => (snap.members ?? []).filter((m) => m.active), [snap]);
  const t = q.trim().toLowerCase();
  // Хайлт хоёр ангиллаас хоёулангаас нь хайна.
  const list = (t ? all : ofKind).filter((e) => (t ? `${e.name} ${e.code}`.toLowerCase().includes(t) : !grp || e.grp === grp)).sort((a, b) => Number(free(b) > 0) - Number(free(a) > 0));
  const picked = all.filter((e) => cart[e.id] > 0);
  const set = (id: string, n: number) => setCart((k) => ({ ...k, [id]: n }));
  const plan = steps.map((x) => ({ ...x, items: all.filter((e) => e.grp === x.grp && e.loanable && free(e) >= 1) })).filter((x) => x.items.length);
  const screens = picked.filter(isScreen);
  const add = (e: Equipment) => {
    set(e.id, 1);
    // Нэг гаралтад нэг л удаа өөрөө нээгдэнэ. Дараа нь товчоор дахин нээж болно.
    if (isScreen(e) && plan.length && !(asked && screens.length)) { setAsked(true); setInfo(null); setStep(0); }
  };
  const missing = !picked.length ? 'Төхөөрөмжөө сонгоно уу' : !who ? 'Хариуцах хүнээ сонгоно уу' : !custody && !event.trim() ? 'Ажлын нэрээ бичнэ үү' : !custody && !due ? 'Буцаах өдрөө сонгоно уу' : '';

  const go = async () => {
    setBusy(true); setErr('');
    try {
      const n = await api.issue(token, picked.map((e) => ({ id: e.id, qty: cart[e.id] })), who, event.trim(), custody ? null : due, custody, custody ? undefined : job);
      const name = people.find((m) => m.id === who)?.name;
      setCart({}); setOpen(false); setEvent(''); setJob(''); setWho(''); setDue(''); setCustody(false); setAsked(false);
      onDone(`${n} төрлийн төхөөрөмжийг ${name} хариуцлаа`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const pick = (e: Equipment) => {
    const f = Math.floor(free(e));
    if (!issuer || !e.loanable || f < 1) return null;
    return cart[e.id] > 0 ? <Stepper label={e.name} value={cart[e.id]} max={f} onChange={(n) => set(e.id, n)} /> : (
      <Pressable accessibilityRole="button" accessibilityLabel={`${e.name} сонгох`} onPress={() => add(e)} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: pressed ? c.line : c.mainSoft, alignItems: 'center', justifyContent: 'center' })}>
        <Icon name="plus" color={c.main} />
      </Pressable>
    );
  };

  const form = (
    <>
      <View style={{ gap: 10 }}>
        {picked.map((e) => (
          <View key={e.id} style={s.row}>
            <Photo code={e.code} name={e.name} size={48} />
            <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={s.name}>{e.name}</Text><Text style={s.sub}>{e.code}</Text></View>
            <Stepper label={e.name} value={cart[e.id]} max={Math.floor(free(e))} onChange={(n) => set(e.id, n)} />
          </View>
        ))}
      </View>
      {screens.length && plan.length ? <Btn kind="soft" title="Дэлгэцийн дагалдах зүйлс сонгох" onPress={() => { setOpen(false); setStep(0); }} /> : null}
      {!custody && jobs.length ? <View style={{ gap: 6 }}><Text style={s.label}>Аль ажилд гарах вэ?</Text><Chips wrap items={jobs.map((j) => ({ key: j.id, label: j.day ? `${j.title} · ${fmtDay(j.day).slice(5)}` : j.title }))} value={job} onChange={pickJob} /></View> : null}
      <PersonPick key={who ? 'set' : 'none'} label="Хариуцах хүн" people={people} value={who} onChange={setWho} />
      <Field label={custody ? 'Тайлбар (заавал биш)' : 'Ажлын нэр'} value={event} onChangeText={setEvent} maxLength={120} />
      {custody ? null : <DatePick key={job} label="Ажил дуусаж, буцаах өдөр" value={due} onChange={setDue} />}
      <View style={[s.row, { minHeight: 48 }]}>
        <View style={{ flex: 1 }}><Text style={s.label}>Байнга хариуцуулах</Text><Text style={s.sub}>Хуваарилсан багажид. Буцаах өдөргүй.</Text></View>
        <Switch accessibilityLabel="Байнга хариуцуулах" value={custody} onValueChange={setCustody} trackColor={{ true: c.main, false: '#9AA6B1' }} />
      </View>
    </>
  );
  const submit = <><Err text={err} />{missing ? <Text style={s.sub}>{missing}</Text> : null}<Btn title="Гаргаж, хариуцуулах" onPress={go} busy={busy} disabled={!!missing} /></>;

  const kindChips = <Chips items={(['rent', 'fixed'] as Kind[]).map((k) => ({ key: k, label: kinds[k] }))} value={kind} onChange={(k) => { setKind(k); setGrp(''); }} />;
  const circles = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 }}>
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
  );
  const empty = <Empty text="Ийм төхөөрөмж олдсонгүй. Хайлтаа өөрчлөөд үзээрэй." />;
  const at = plan[step];
  const chosen = at ? at.items.filter((e) => cart[e.id] > 0).length : 0;
  const last = step === plan.length - 1;
  const sheet = <>
    {info ? <Info token={token} e={info} onClose={() => setInfo(null)}>{pick(info)}</Info> : null}
    <Sheet open={!!at} page={step} title={at?.ask ?? ''} onClose={() => setStep(-1)} footer={
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {step > 0 ? <Btn kind="soft" title="Буцах" onPress={() => setStep(step - 1)} /> : null}
        <View style={{ flex: 1 }}><Btn title={!chosen ? 'Юу ч авахгүй' : `${last ? 'Дуусгах' : 'Дараах'} (${chosen} сонгосон)`} onPress={() => setStep(last ? -1 : step + 1)} /></View>
      </View>
    }>
      <Text style={s.sub}>{step + 1}-р алхам, нийт {plan.length}. Заавал сонгох шаардлагагүй.</Text>
      {step === 0 ? screens.map((e) => (
        <View key={e.id} style={[s.row, { padding: 10, borderRadius: 12, backgroundColor: c.mainSoft }]}>
          <Photo code={e.code} name={e.name} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}><Text style={s.name}>{e.name}</Text><Text style={s.sub}>{fmt(free(e))} {e.unit} байна</Text></View>
          <Stepper label={e.name} value={cart[e.id]} max={Math.floor(free(e))} onChange={(n) => set(e.id, Math.max(1, n))} />
        </View>
      )) : null}
      {at?.items.map((e) => (
        <View key={e.id} style={[s.row, { minHeight: 56 }]}>
          <Photo code={e.code} name={e.name} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={s.name}>{e.name}</Text><Text style={s.sub}>{fmt(free(e))} {e.unit} байна</Text></View>
          {pick(e)}
        </View>
      ))}
    </Sheet>
  </>;

  if (wide) {
    const n = (v: number, col: string, w: number) => <Text style={{ width: w, textAlign: 'right', fontSize: 15, fontWeight: '600', color: v ? col : c.edge }}>{fmt(v)}</Text>;
    const head = (x: string, w: number) => <Text style={[s.sub, { width: w, textAlign: 'right', fontWeight: '600' }]}>{x}</Text>;
    return (
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><Search label="Нэр эсвэл кодоор хайх" value={q} onChange={setQ} /></View>
          {t ? null : <View style={{ gap: 8, paddingBottom: 12 }}>{kindChips}<Chips items={['', ...groups].map((g) => ({ key: g, label: g || 'Бүх бүлэг' }))} value={grp} onChange={setGrp} /></View>}
          <View style={[s.row, { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: c.soft }]}>
            <Text style={[s.sub, { flex: 1, fontWeight: '600' }]}>Төхөөрөмж</Text>{head('Байгаа', 64)}{issuer && tight ? null : head('Гадуур', 64)}{issuer ? null : <>{head('Эвдэрсэн', 84)}{head('Нийт', 84)}</>}{issuer ? <View style={{ width: tight ? 48 : 146 }} /> : null}
          </View>
          <FlatList data={list} keyExtractor={(e) => e.id} contentContainerStyle={{ paddingBottom: 16 }} initialNumToRender={20} ListEmptyComponent={empty}
            renderItem={({ item: e }) => (
              <View style={[s.row, { paddingHorizontal: 16, minHeight: 64, borderBottomWidth: 1, borderColor: c.line, backgroundColor: cart[e.id] > 0 ? c.mainSoft : c.bg }]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${e.name} дэлгэрэнгүй`} onPress={() => setInfo(e)} style={[s.row, { flex: 1, minWidth: 0 }]}>
                  <Photo code={e.code} name={e.name} size={48} dim={!free(e)} />
                  <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={s.name}>{e.name}</Text><Text numberOfLines={1} style={s.sub}>{e.code} · {e.grp} · {e.unit}</Text></View>
                </Pressable>
                {n(free(e), c.ok, 64)}{issuer && tight ? null : n(e.out, c.out, 64)}{issuer ? null : <>{n(e.broken, c.bad, 84)}{n(e.total, c.ink, 84)}</>}
                {issuer ? <View style={{ width: tight ? 48 : 146, alignItems: 'flex-end' }}>{tight && cart[e.id] > 0 ? <View style={{ width: 48, alignItems: 'center' }}><Icon name="check" color={c.main} /></View> : pick(e)}</View> : null}
              </View>
            )} />
        </View>
        {issuer ? (
          <View style={{ width: 360, borderLeftWidth: 1, borderColor: c.line, backgroundColor: c.bg }}>
            <Text accessibilityRole="header" style={[s.h2, { padding: 16, paddingBottom: 0 }]}>{picked.length ? `${picked.length} төрөл гаргах` : 'Гаргах жагсаалт'}</Text>
            {picked.length ? <>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 18 }}>{form}</ScrollView>
              <View style={{ padding: 16, gap: 8, borderTopWidth: 1, borderColor: c.line }}>{submit}</View>
            </> : <Text style={[s.sub, { padding: 16 }]}>Зүүн талын жагсаалтаас ажилд гарах төхөөрөмжөө + товчоор сонгоно уу. Дараа нь хариуцах хүн, буцаах өдрөө энд тэмдэглэнэ.</Text>}
          </View>
        ) : null}
        {sheet}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: c.main, paddingHorizontal: 16, paddingBottom: 14 }}><Search onMain label="Нэр эсвэл кодоор хайх" value={q} onChange={setQ} /></View>
      <FlatList data={list} keyExtractor={(e) => e.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }} initialNumToRender={12}
        ListHeaderComponent={t ? undefined : <View style={{ paddingTop: 12 }}>{kindChips}{circles}</View>} ListEmptyComponent={empty}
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
          <View style={{ flex: 1 }}><Btn title={`${picked.length} төрлийг гаргах`} onPress={() => { setErr(''); setOpen(true); }} /></View>
        </View>
      ) : null}
      <Sheet open={open} title="Хэнд хариуцуулах вэ?" onClose={() => setOpen(false)} footer={submit}>{form}</Sheet>
      {sheet}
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
      <View style={{ gap: 6 }}><Photo code={e.code} name={e.name} size="100%" radius={14} />{src[byCode[e.code]] ? <Text style={{ fontSize: 13, color: c.sub }}>Зураг нь төрлийг харуулсан жишээ.</Text> : null}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {cells.map(([k, v, col]) => <View key={k} style={{ flex: 1 }}><Text style={{ fontSize: 22, fontWeight: '800', color: v ? col : c.edge }}>{fmt(v)}</Text><Text style={{ fontSize: 13, color: c.sub }}>{k}</Text></View>)}
      </View>
      <Text style={s.sub}>{e.code} · {kinds[e.kind]} · {e.grp} · {e.unit}{e.note ? ` · ${e.note}` : ''}</Text>
      {who?.length ? <View style={{ gap: 10 }}><Text style={s.label}>Одоо хэнд байгаа</Text>{who.map((l) => (
        <View key={l.id} style={{ gap: 3 }}><Text style={s.name}>{l.member}: {fmt(l.qty)} {l.unit}</Text><Text style={s.sub}>Гарсан {fmtDate(l.taken_at)}{l.due_on ? `, буцаах ${fmtDay(l.due_on)}` : ''}{l.event ? `, ${l.event}` : ''}</Text><Due l={l} /></View>
      ))}</View> : null}
      <View style={{ alignItems: 'flex-end' }}>{children}</View>
    </Sheet>
  );
}
