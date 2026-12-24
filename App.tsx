import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, isDemo, store } from './src/api';
import { Admin } from './src/screens/Admin';
import { Jobs } from './src/screens/Jobs';
import { Loans } from './src/screens/Loans';
import { Login } from './src/screens/Login';
import { Take } from './src/screens/Take';
import type { Job, Snapshot } from './src/types';
import { Icon } from './src/icons';
import { Avatar, Btn, Err, Sheet, c, s, useWide } from './src/ui';

type Tab = 'jobs' | 'take' | 'out' | 'admin';

function Main() {
  const wide = useWide();
  const { width } = useWindowDimensions();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState('');
  const [err, setErr] = useState('');
  const [forJob, setForJob] = useState<Job | null>(null); // Ажлаас шууд төхөөрөмж гаргахад
  const [menu, setMenu] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => { if (isDemo) setToken(null); else store.get('token').then(setToken); }, []);
  const out = useCallback(async () => { await store.del('token'); setSnap(null); setToken(null); setTab(null); setErr(''); }, []);
  const onError = useCallback((e: Error) => { if (e.message === 'SESSION') out(); }, [out]);
  const load = useCallback(async () => {
    if (!token) return;
    try { setSnap(await api.snapshot(token)); setErr(''); } catch (e) { if ((e as Error).message === 'SESSION') out(); else setErr((e as Error).message); }
  }, [token, out]);
  useEffect(() => { load(); }, [load]);
  const refresh = useCallback(() => { load(); setVersion((v) => v + 1); }, [load]);
  // Апп руу буцаж ороход бусдын хийсэн өөрчлөлтийг татна.
  useEffect(() => { const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); }); return () => sub.remove(); }, [refresh]);
  const done = (m: string) => { setToast(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 3500); refresh(); };
  const go = (t: Tab, job: Job | null = null) => { setForJob(job); setTab(t); refresh(); };

  if (token === undefined) return <ActivityIndicator style={{ flex: 1 }} color={c.main} />;
  if (!token) return <Login onDone={async (t) => { if (!isDemo) await store.set('token', t); setToken(t); }} />;
  if (!snap) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}>{err ? <><Err text={err} /><Btn title="Дахин оролдох" onPress={load} /></> : <ActivityIndicator color={c.main} />}</View>;

  const { me } = snap;
  // Нярав гаргалтаас, бусад админ гадуур байгаагаас эхэлнэ. Ажилтанд зөвхөн өөрийн хариуцсан зүйл байна.
  const tabs: { key: Tab; label: string; title: string }[] = me.role !== 'admin' ? [{ key: 'jobs', label: 'Ажлууд', title: 'Ажлууд' }, { key: 'out', label: 'Миний хариуцсан', title: 'Миний хариуцсан' }] : [
    { key: 'jobs', label: 'Ажлууд', title: 'Ажлууд' },
    { key: 'take', label: me.can_issue ? 'Гаргах' : 'Агуулах', title: me.can_issue ? 'Тоног төхөөрөмж гаргах' : 'Агуулах' },
    { key: 'out', label: 'Гадуур', title: 'Гадуур байгаа' },
    { key: 'admin', label: 'Админ', title: 'Админ' },
  ];
  const cur = tabs.find((t) => t.key === (tab ?? (me.can_issue ? 'take' : 'out'))) ?? tabs[0];
  const roleName = me.can_issue ? 'Нярав, админ' : me.role === 'admin' ? 'Админ' : 'Ажилтан';
  const badge = (k: Tab) => k === 'out' && snap.overdue ? <Text accessibilityLabel={`Хугацаа хэтэрсэн ${snap.overdue}`} style={{ minWidth: 22, paddingHorizontal: 6, borderRadius: 11, overflow: 'hidden', backgroundColor: c.bad, color: '#fff', fontSize: 13, lineHeight: 22, fontWeight: '700', textAlign: 'center' }}>{snap.overdue}</Text> : null;
  const signOut = () => { setMenu(false); api.logout(token).catch(() => {}); out(); };
  const body = (
    <View style={{ flex: 1, minWidth: 0 }}>
      {err ? <View style={{ paddingHorizontal: 16, paddingVertical: 8 }}><Err text={err} /></View> : null}
      {cur.key === 'jobs' ? <Jobs token={token} me={me} version={version} onDone={done} onError={onError} onIssue={(j) => go('take', j)} /> : null}
      {cur.key === 'take' ? <Take key={forJob?.id ?? ''} token={token} snap={snap} job={forJob} onDone={done} /> : null}
      {cur.key === 'out' ? <Loans token={token} me={me} people={snap.members ?? []} version={version} onDone={done} onError={onError} /> : null}
      {cur.key === 'admin' ? <Admin token={token} snap={snap} onDone={done} /> : null}
      {toast ? <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 16, right: 16, bottom: 12, backgroundColor: c.ink, borderRadius: 10, padding: 14 }}><Text style={{ color: '#fff', fontSize: 15 }}>{toast}</Text></View> : null}
    </View>
  );

  if (wide) return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: 232, backgroundColor: c.main, padding: 12, gap: 4 }}>
        <Text style={{ color: c.onMain, fontSize: 19, lineHeight: 24, fontWeight: '800', padding: 12, paddingBottom: 20 }}>Тоног төхөөрөмжийн бүртгэл</Text>
        <View accessibilityRole="tablist" style={{ gap: 4 }}>
          {tabs.map((t) => {
            const on = t.key === cur.key;
            return (
              <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => go(t.key)} style={[s.row, { minHeight: 48, paddingHorizontal: 12, borderRadius: 10, backgroundColor: on ? '#fff' : 'transparent' }]}>
                <Icon name={t.key} size={22} color={on ? c.main : c.onMain} />
                <Text style={{ flex: 1, fontSize: 16, fontWeight: on ? '700' : '500', color: on ? c.main : c.onMain }}>{t.label}</Text>{badge(t.key)}
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1 }} />
        <View style={[s.row, { padding: 12 }]}><Avatar name={me.name} onMain /><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={{ color: c.onMain, fontSize: 15, fontWeight: '700' }}>{me.name}</Text><Text style={{ color: c.onMainSub, fontSize: 13 }}>{roleName}</Text></View></View>
        <Btn kind="soft" title="Гарах" onPress={signOut} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" style={[s.h1, { fontSize: 28, padding: 16 }]}>{cur.title}</Text>
        {body}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <View style={{ backgroundColor: c.main, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8, minHeight: 64, gap: 12 }}>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontSize: cur.title.length > 18 ? (width < 360 ? 18 : 21) : width < 360 ? 22 : 26, fontWeight: '800', color: c.onMain, letterSpacing: -0.3 }}>{cur.title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${me.name}, бүртгэл`} onPress={() => setMenu(true)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Avatar name={me.name} onMain /></Pressable>
      </View>
      {body}
      {tabs.length > 1 ? <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}>
        {tabs.map((t) => {
          const on = t.key === cur.key;
          return (
            <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => go(t.key)} style={{ flex: 1, minHeight: 62, gap: 2, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ flexDirection: 'row', gap: 4 }}><Icon name={t.key} size={24} color={on ? c.main : c.sub} />{badge(t.key)}</View>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: on ? '700' : '500', color: on ? c.main : c.sub }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View> : null}
      <Sheet open={menu} title={me.name} onClose={() => setMenu(false)}>
        <Text style={s.sub}>{roleName}</Text>
        <Btn kind="soft" title="Гарах" onPress={signOut} />
      </Sheet>
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: c.main }}><View style={{ flex: 1, backgroundColor: c.bg }}><Main /></View><StatusBar style="light" /></SafeAreaView></SafeAreaProvider>;
}
