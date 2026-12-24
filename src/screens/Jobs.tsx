import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, SectionList, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { Icon } from '../icons';
import { daysLate, type Job, type JobPatch, type Member, type Step } from '../types';
import { Btn, Chips, DatePick, Empty, Err, Field, PersonPick, Photo, Search, Sheet, Tag, c, fmt, fmtDate, fmtDay, s, useWide } from '../ui';

type P = { token: string; me: Member; version: number; onDone: (msg: string) => void; onError: (e: Error) => void; onIssue: (j: Job) => void };
type V = 'plan' | 'mine' | 'star' | 'done';

const groups = ['Хугацаа хэтэрсэн', 'Өнөөдөр', 'Маргааш', 'Ойрын 7 хоног', 'Дараа', 'Өдөргүй'];
const groupOf = (j: Job) => {
  if (!j.day) return 5;
  const n = daysLate(j.day);
  return n > 0 ? 0 : n === 0 ? 1 : n === -1 ? 2 : n >= -7 ? 3 : 4;
};

const Check = ({ on, label, onPress, small }: { on: boolean; label: string; onPress: () => void; small?: boolean }) => {
  const d = small ? 22 : 26;
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={s.icon}>
      <View style={{ width: d, height: d, borderRadius: d / 2, borderWidth: on ? 0 : 2, borderColor: c.main, backgroundColor: on ? c.main : '#fff', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="check" size={d - 6} color="#fff" /> : null}</View>
    </Pressable>
  );
};
const Star = ({ on, title, onPress, view }: { on: boolean; title: string; onPress: () => void; view?: boolean }) => view ? (on ? <View accessible accessibilityLabel="Чухал" style={s.icon}><Icon name="star" size={22} color={c.main} fill /></View> : null) : (
  <Pressable accessibilityRole="button" accessibilityLabel={`${title}, чухал`} accessibilityState={{ selected: on }} onPress={onPress} style={s.icon}><Icon name="star" size={22} color={on ? c.main : c.edge} fill={on} /></Pressable>
);

// Ажлын жагсаалт. Админ нэмж, засна. Ажилтан харж, ажил ба алхмыг дууссан гэж тэмдэглэнэ (сервер талдаа шалгана).
export function Jobs({ token, me, version, onDone, onError, onIssue }: P) {
  const wide = useWide();
  const [rows, setRows] = useState<Job[] | null>(null);
  const [people, setPeople] = useState<Member[]>([]);
  const [view, setView] = useState<V>('plan');
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [sel, setSel] = useState('');
  const [err, setErr] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);
  const done = view === 'done';
  const admin = me.role === 'admin';

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const r = await api.jobs(token, done);
      if (n !== seq.current) return; // энэ хооронд шинэ өөрчлөлт хийсэн бол хуучин хариуг хэрэглэхгүй
      setRows(r.jobs); setPeople(r.people); setLoadErr('');
    } catch (e) { if (n === seq.current) setLoadErr((e as Error).message); onError(e as Error); }
  }, [token, done]);
  useEffect(() => { setRows(null); setSel(''); }, [done]);
  useEffect(() => { load(); }, [load, version]);

  // Дэлгэц дээр шууд өөрчилж, дараа нь серверт хадгална. Болохгүй бол серверийн утга буцаж ирнэ.
  const run = async (local: ((j: Job) => Job) | null, id: string, f: () => Promise<unknown>) => {
    seq.current++; setErr('');
    if (local) setRows((r) => r && r.map((j) => (j.id === id ? local(j) : j)));
    try { await f(); return true; } catch (e) { setErr((e as Error).message); onError(e as Error); return false; } finally { await load(); }
  };
  const patch = (j: Job, p: JobPatch) => run((x) => ({ ...x, ...p, ...('assignee_id' in p ? { assignee: people.find((m) => m.id === p.assignee_id)?.name ?? null } : null) }), j.id, () => api.saveJob(token, { id: j.id, ...p }));
  const toggle = async (j: Job) => {
    if (await run(null, j.id, () => api.saveJob(token, { id: j.id, done: !j.done_at }))) { if (sel === j.id) setSel(''); onDone(j.done_at ? `${j.title}: дахин нээлээ` : `${j.title}: дууслаа`); }
  };
  const add = async () => {
    const x = title.trim();
    if (!x || adding) return;
    setAdding(true); setErr(''); seq.current++;
    try {
      const id = await api.saveJob(token, { title: x, ...(view === 'mine' ? { assignee_id: me.id } : view === 'star' ? { starred: true } : null) });
      setTitle(''); setQ(''); await load(); setSel(id);
    } catch (e) { setErr((e as Error).message); onError(e as Error); } finally { setAdding(false); }
  };
  const remove = async (j: Job) => { if (await run(null, j.id, () => api.deleteJob(token, j.id))) { setSel(''); onDone(`${j.title}: устгалаа`); } };

  const t = q.trim().toLowerCase();
  const all = rows ?? [];
  const inView = (j: Job, v: V) => (v === 'mine' ? j.assignee_id === me.id : v === 'star' ? j.starred : true);
  const list = all.filter((j) => inView(j, view) && (!t || `${j.title} ${j.note} ${j.assignee ?? ''}`.toLowerCase().includes(t)));
  const sections = done ? (list.length ? [{ title: '', data: list }] : [])
    : groups.map((g, i) => ({ title: g, data: list.filter((j) => groupOf(j) === i) })).filter((x) => x.data.length);
  const cur = all.find((j) => j.id === sel);
  const n = (v: V) => (rows && !done ? ` ${all.filter((j) => inView(j, v)).length}` : '');
  const views: { key: V; label: string }[] = [{ key: 'plan', label: `Төлөвлөсөн${n('plan')}` }, { key: 'mine', label: `Надад оноосон${n('mine')}` }, { key: 'star', label: `Чухал${n('star')}` }, { key: 'done', label: 'Дууссан' }];
  const nothing = t ? 'Хайлтад тохирох ажил алга.' : { plan: admin ? 'Төлөвлөсөн ажил алга. Дээрх мөрөнд нэрийг нь бичиж нэмнэ үү.' : 'Төлөвлөсөн ажил алга.', mine: 'Танд оноосон ажил алга.', star: 'Чухал гэж тэмдэглэсэн ажил алга.', done: 'Дууссан ажил алга.' }[view];

  const detail = cur ? (
    <Detail key={cur.id} job={cur} people={people} me={me} onPatch={(p) => patch(cur, p)} onToggle={() => toggle(cur)} onDelete={() => remove(cur)} onIssue={() => onIssue(cur)}
      onAddStep={(x) => run(null, cur.id, () => api.saveStep(token, { job_id: cur.id, title: x }))}
      onStep={(st) => run((j) => ({ ...j, steps: j.steps.map((y) => (y.id === st.id ? { ...y, done: !st.done } : y)) }), cur.id, () => api.saveStep(token, { id: st.id, done: !st.done }))}
      onDelStep={(st) => run((j) => ({ ...j, steps: j.steps.filter((y) => y.id !== st.id) }), cur.id, () => api.deleteStep(token, st.id))} />
  ) : null;

  const row = (j: Job) => {
    const late = !j.done_at && !!j.day && daysLate(j.day) > 0;
    const steps = j.steps.length ? `${j.steps.filter((x) => x.done).length}/${j.steps.length} алхам` : '';
    const out = j.loans.filter((l) => !l.returned).length;
    const bits = [wide ? '' : j.day ? fmtDay(j.day) : '', wide ? '' : j.assignee ?? '', steps, out ? `${out} төрөл гадуур` : ''].filter(Boolean).join(' · ');
    return (
      <View style={[s.row, { gap: 4, paddingHorizontal: 8, minHeight: 60, borderBottomWidth: 1, borderColor: c.line, backgroundColor: j.id === sel ? c.mainSoft : c.bg }]}>
        <Check on={!!j.done_at} label={`${j.title} дууссан`} onPress={() => toggle(j)} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${j.title} дэлгэрэнгүй`} onPress={() => { setErr(''); setSel(j.id); }} style={[s.row, { flex: 1, minWidth: 0, minHeight: 60 }]}>
          <View style={{ flex: 1, minWidth: 0, paddingVertical: 8 }}>
            <Text numberOfLines={2} style={[s.name, j.done_at ? { color: c.sub, textDecorationLine: 'line-through' } : null]}>{j.title}</Text>
            {bits ? <Text numberOfLines={1} style={[s.sub, late && !wide && { color: c.bad }]}>{bits}</Text> : null}
          </View>
          {wide ? <><Text numberOfLines={1} style={[s.sub, { width: 150 }]}>{j.assignee ?? ''}</Text><Text style={{ width: 96, fontSize: 15, fontWeight: '600', color: late ? c.bad : c.ink }}>{j.day ? fmtDay(j.day) : ''}</Text></> : null}
        </Pressable>
        <Star view={!admin} on={j.starred} title={j.title} onPress={() => patch(j, { starred: !j.starred })} />
      </View>
    );
  };

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={[{ paddingHorizontal: 16, paddingBottom: 14 }, !wide && { backgroundColor: c.main }]}><Search onMain={!wide} label="Ажил, тэмдэглэл, хүн" value={q} onChange={setQ} /></View>
        <View style={{ paddingTop: wide ? 0 : 12, paddingBottom: 8 }}><Chips items={views} value={view} onChange={setView} /></View>
        {done || !admin ? null : (
          <View style={[s.row, { marginHorizontal: 16, marginBottom: 8, paddingLeft: 12, gap: 8, borderWidth: 1, borderColor: c.edge, borderRadius: 12, minHeight: 50 }]}>
            <Icon name="plus" color={c.main} />
            <TextInput accessibilityLabel="Ажил нэмэх" placeholder="Ажил нэмэх" placeholderTextColor="#6C7078" value={title} onChangeText={setTitle} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" maxLength={120} style={s.searchI} />
            {title.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Нэмэх" disabled={adding} onPress={add} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, opacity: adding ? 0.5 : 1 }}><Text style={{ fontSize: 16, fontWeight: '700', color: c.main }}>Нэмэх</Text></Pressable> : null}
          </View>
        )}
        {err ? <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}><Err text={err} /></View> : null}
        {loadErr ? <View style={{ padding: 16, gap: 8 }}><Err text={loadErr} /><Btn kind="soft" title="Дахин оролдох" onPress={load} /></View> : !rows ? <ActivityIndicator color={c.main} style={{ margin: 32 }} /> : (
          <SectionList sections={sections} keyExtractor={(j) => j.id} stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }} ListEmptyComponent={<Empty text={nothing} />}
            renderSectionHeader={({ section }) => section.title ? (
              <View style={[s.row, { paddingHorizontal: 16, paddingVertical: 8, gap: 8, backgroundColor: c.soft }]}>
                <Text accessibilityRole="header" style={{ fontSize: 15, fontWeight: '700', color: section.title === groups[0] ? c.bad : c.ink }}>{section.title}</Text><Text style={s.sub}>{section.data.length}</Text>
              </View>
            ) : null}
            renderItem={({ item }) => row(item)} />
        )}
      </View>
      {wide ? (
        <View style={{ width: 380, borderLeftWidth: 1, borderColor: c.line }}>
          {detail ? <>
            <View style={[s.sheetH, { paddingVertical: 4 }]}><Text style={[s.label, { flex: 1 }]}>Дэлгэрэнгүй</Text><Pressable accessibilityRole="button" accessibilityLabel="Дэлгэрэнгүйг хаах" onPress={() => setSel('')} style={s.icon}><Icon name="close" color={c.ink} /></Pressable></View>
            <ScrollView key={sel} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 18 }}>{detail}</ScrollView>
          </> : <Text style={[s.sub, { padding: 16 }]}>Ажил дээр дарахад өдөр, хариуцагч, алхам, тэмдэглэл, гарсан төхөөрөмж нь энд харагдана.</Text>}
        </View>
      ) : <Sheet open={!!cur} title="Ажил" onClose={() => setSel('')}>{err ? <Err text={err} /> : null}{detail}</Sheet>}
    </View>
  );
}

// Бичиж дуусаад 0.8 секундийн дараа, эсвэл талбараас гарах, цонх хаагдахад хадгална.
function useDraft(value: string, save: (v: string) => void) {
  const [text, setText] = useState(value);
  const r = useRef({ text: value, dirty: false, save, timer: undefined as ReturnType<typeof setTimeout> | undefined });
  r.current.save = save;
  const flush = useCallback(() => {
    clearTimeout(r.current.timer);
    if (r.current.dirty) { r.current.dirty = false; r.current.save(r.current.text); }
  }, []);
  useEffect(() => { if (!r.current.dirty) { r.current.text = value; setText(value); } }, [value]); // өөр хүний засвар
  useEffect(() => flush, [flush]);
  const change = (v: string) => { setText(v); r.current.text = v; r.current.dirty = true; clearTimeout(r.current.timer); r.current.timer = setTimeout(flush, 800); };
  return { value: text, onChangeText: change, onBlur: flush };
}

type D = { job: Job; people: Member[]; me: Member; onPatch: (p: JobPatch) => void; onToggle: () => void; onDelete: () => void; onIssue: () => void; onAddStep: (t: string) => Promise<boolean>; onStep: (x: Step) => void; onDelStep: (x: Step) => void };
function Detail({ job: j, people, me, onPatch, onToggle, onDelete, onIssue, onAddStep, onStep, onDelStep }: D) {
  // Нэрийг хоосон болговол хадгалахгүй, хуучин нэр нь үлдэнэ.
  const name = useDraft(j.title, (v) => { if (v.trim()) onPatch({ title: v.trim() }); });
  const note = useDraft(j.note, (v) => onPatch({ note: v }));
  const admin = me.role === 'admin';
  const [step, setStep] = useState('');
  const [edit, setEdit] = useState<'' | 'day' | 'who'>('');
  const [sure, setSure] = useState(false);
  const busy = useRef(false);
  const late = !j.done_at && !!j.day && daysLate(j.day) > 0;
  const addStep = async () => {
    const x = step.trim();
    if (!x || busy.current) return;
    busy.current = true;
    if (await onAddStep(x)) setStep('');
    busy.current = false;
  };
  const line = (key: 'day' | 'who', icon: 'calendar' | 'person', label: string, value: string, bad?: boolean) => (
    <Pressable disabled={!admin} accessibilityRole={admin ? 'button' : undefined} aria-expanded={admin ? edit === key : undefined} accessibilityLabel={`${label}: ${value || 'сонгоогүй'}`} onPress={() => setEdit(edit === key ? '' : key)} style={[s.row, { minHeight: 52 }]}>
      <Icon name={icon} size={22} color={bad ? c.bad : value ? c.main : c.sub} />
      <View style={{ flex: 1, minWidth: 0 }}><Text style={s.sub}>{label}</Text><Text style={[s.name, { color: bad ? c.bad : value ? c.ink : c.sub }]}>{value || (admin ? 'Сонгох' : 'Тодорхойгүй')}</Text></View>
      {admin ? <Icon name={edit === key ? 'up' : 'down'} size={20} color={c.sub} /> : null}
    </Pressable>
  );
  return (
    <>
      <View style={[s.row, { gap: 4 }]}>
        <Check on={!!j.done_at} label="Ажил дууссан" onPress={onToggle} />
        {admin ? <TextInput accessibilityLabel="Ажлын нэр" {...name} maxLength={120} style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 19, fontWeight: '700', color: c.ink, paddingHorizontal: 6 }} />
          : <Text style={{ flex: 1, minWidth: 0, fontSize: 19, lineHeight: 25, fontWeight: '700', color: c.ink, paddingHorizontal: 6 }}>{j.title}</Text>}
        <Star view={!admin} on={j.starred} title={j.title} onPress={() => onPatch({ starred: !j.starred })} />
      </View>
      {j.done_at ? <Tag tone="ok" text={`Дууссан ${fmtDate(j.done_at)}${j.done_by ? `, ${j.done_by}` : ''}`} /> : null}
      <View>
        {j.steps.map((x) => (
          <View key={x.id} style={[s.row, { gap: 4, minHeight: 46, borderBottomWidth: 1, borderColor: c.line }]}>
            <Check small on={x.done} label={x.title} onPress={() => onStep(x)} />
            <Text style={[{ flex: 1, minWidth: 0, fontSize: 16, lineHeight: 21, color: c.ink }, x.done && { color: c.sub, textDecorationLine: 'line-through' }]}>{x.title}</Text>
            {admin ? <Pressable accessibilityRole="button" accessibilityLabel={`${x.title} алхмыг хасах`} onPress={() => onDelStep(x)} style={s.icon}><Icon name="close" size={18} color={c.sub} /></Pressable> : null}
          </View>
        ))}
        {admin ? <View style={[s.row, { gap: 4 }]}>
          <View style={s.icon}><Icon name="plus" size={20} color={c.main} /></View>
          <TextInput accessibilityLabel="Алхам нэмэх" placeholder="Алхам нэмэх" placeholderTextColor="#6C7078" value={step} onChangeText={setStep} onSubmitEditing={addStep} submitBehavior="submit" maxLength={200} style={s.searchI} />
          {step.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Алхмыг нэмэх" onPress={addStep} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}><Text style={{ fontSize: 15, fontWeight: '700', color: c.main }}>Нэмэх</Text></Pressable> : null}
        </View> : null}
      </View>
      <View style={[s.card, { paddingVertical: 4 }]}>
        {line('day', 'calendar', late ? `${daysLate(j.day!)} хоног хэтэрсэн` : 'Өдөр', j.day ? fmtDay(j.day) : '', late)}
        {edit === 'day' ? <View style={{ gap: 8, paddingBottom: 10 }}><DatePick label="Ажлын өдөр" value={j.day ?? ''} onChange={(day) => { onPatch({ day }); setEdit(''); }} />{j.day ? <Btn kind="soft" title="Өдрийг арилгах" onPress={() => { onPatch({ day: null }); setEdit(''); }} /> : null}</View> : null}
        <View style={{ height: 1, backgroundColor: c.line }} />
        {line('who', 'person', 'Хариуцагч', j.assignee ?? '')}
        {edit === 'who' ? <View style={{ gap: 8, paddingBottom: 10 }}><PersonPick label="Хэнд оноох вэ?" people={people.filter((m) => m.id !== j.assignee_id)} value="" onChange={(id) => { onPatch({ assignee_id: id }); setEdit(''); }} />{j.assignee_id ? <Btn kind="soft" title="Хариуцагчийг арилгах" onPress={() => { onPatch({ assignee_id: null }); setEdit(''); }} /> : null}</View> : null}
      </View>
      {admin ? <Field label="Тэмдэглэл" placeholder="Дэлгэцийн хэмжээ, тоо, байршил" multiline {...note} maxLength={4000} />
        : j.note ? <View style={{ gap: 6 }}><Text style={s.label}>Тэмдэглэл</Text><Text selectable style={{ fontSize: 16, lineHeight: 23, color: c.ink }}>{j.note}</Text></View> : null}
      {j.loans.length || (me.can_issue && !j.done_at) ? (
        <View style={{ gap: 10 }}>
          <Text style={s.label}>Гарсан төхөөрөмж</Text>
          {j.loans.map((l) => (
            <View key={l.id} style={s.row}>
              <Photo code={l.code} name={l.name} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={s.name}>{l.name}</Text><Text style={s.sub}>{fmt(l.qty)} {l.unit} · {l.member}</Text></View>
              <Tag tone={l.returned ? 'ok' : 'out'} text={l.returned ? 'Буцаасан' : 'Гадуур'} />
            </View>
          ))}
          {me.can_issue && !j.done_at ? <Btn kind="soft" title="Төхөөрөмж гаргах" onPress={onIssue} /> : null}
        </View>
      ) : null}
      <View style={{ gap: 10, borderTopWidth: 1, borderColor: c.line, paddingTop: 12 }}>
        <Text style={s.sub}>{j.created_by} {fmtDate(j.created_at)}-д нэмсэн</Text>
        {admin ? sure ? <>
          <Text style={s.sub}>Алхам, тэмдэглэл нь хамт устаж, буцаах боломжгүй. Төхөөрөмжийн түүх үлдэнэ.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}><View style={{ flex: 1 }}><Btn kind="soft" title="Болих" onPress={() => setSure(false)} /></View><View style={{ flex: 1 }}><Btn kind="bad" title="Устгах" onPress={onDelete} /></View></View>
        </> : <Btn kind="bad" title="Ажлыг устгах" onPress={() => setSure(true)} /> : null}
      </View>
    </>
  );
}
