import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, isDemo, store } from './src/api';
import { Admin } from './src/screens/Admin';
import { Loans } from './src/screens/Loans';
import { Login } from './src/screens/Login';
import { Take } from './src/screens/Take';
import type { Snapshot } from './src/types';
import { Icon } from './src/icons';
import { credits } from './src/photos';
import { Avatar, Btn, Err, Sheet, c, s } from './src/ui';

type Tab = 'take' | 'mine' | 'history' | 'admin';
const titles: Record<Tab, string> = { take: 'Төхөөрөмж авах', mine: 'Надад байгаа', history: 'Түүх', admin: 'Админ' };

function Main() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState<Tab>('take');
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState('');
  const [err, setErr] = useState('');
  const [menu, setMenu] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => { if (isDemo) setToken(null); else store.get('token').then(setToken); }, []);
  const out = useCallback(async () => { await store.del('token'); setSnap(null); setToken(null); setTab('take'); setErr(''); }, []);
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
  const go = (t: Tab) => { setTab(t); refresh(); };

  if (token === undefined) return <ActivityIndicator style={{ flex: 1 }} color={c.main} />;
  if (!token) return <Login onDone={async (t) => { if (!isDemo) await store.set('token', t); setToken(t); }} />;
  if (!snap) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12 }}>{err ? <><Err text={err} /><Btn title="Дахин оролдох" onPress={load} /></> : <ActivityIndicator color={c.main} />}</View>;

  const tabs: { key: Tab; label: string }[] = [{ key: 'take', label: 'Авах' }, { key: 'mine', label: 'Надад байгаа' }, { key: 'history', label: 'Түүх' }];
  if (snap.me.role === 'admin') tabs.push({ key: 'admin', label: 'Админ' });
  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
      <View style={{ backgroundColor: c.main, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8, minHeight: 64, gap: 12 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, fontSize: 26, fontWeight: '800', color: c.onMain, letterSpacing: -0.3 }}>{titles[tab]}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${snap.me.name}, бүртгэл`} onPress={() => setMenu(true)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Avatar name={snap.me.name} onMain /></Pressable>
      </View>
      {err ? <View style={{ paddingHorizontal: 16 }}><Err text={err} /></View> : null}
      <View style={{ flex: 1 }}>
        {tab === 'take' ? <Take token={token} equipment={snap.equipment} onDone={done} /> : null}
        {tab === 'mine' ? <Loans key="mine" mine token={token} me={snap.me} version={version} onDone={done} onError={onError} /> : null}
        {tab === 'history' ? <Loans key="history" mine={false} token={token} me={snap.me} version={version} onDone={done} onError={onError} /> : null}
        {tab === 'admin' ? <Admin token={token} snap={snap} onDone={done} /> : null}
        {toast ? <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 16, right: 16, bottom: 12, backgroundColor: c.ink, borderRadius: 10, padding: 14 }}><Text style={{ color: '#fff', fontSize: 15 }}>{toast}</Text></View> : null}
      </View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line }}>
        {tabs.map((t) => (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} onPress={() => go(t.key)} style={{ flexGrow: 1, paddingHorizontal: 6, minHeight: 62, gap: 2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={t.key} size={24} color={tab === t.key ? c.main : c.sub} />
            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: tab === t.key ? '700' : '500', color: tab === t.key ? c.main : c.sub }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      <Sheet open={menu} title={snap.me.name} onClose={() => setMenu(false)}>
        <Text style={s.sub}>{snap.me.role === 'admin' ? 'Админ эрхтэй' : 'Ажилтан эрхтэй'}</Text>
        <Btn kind="soft" title="Гарах" onPress={() => { setMenu(false); api.logout(token).catch(() => {}); out(); }} />
        {credits.length ? <>
          <Text style={[s.label, { marginTop: 8 }]}>Зургийн эх сурвалж</Text>
          <Text style={{ fontSize: 13, color: c.sub }}>Доорх зургуудыг Wikimedia Commons-оос авч, хэмжээг нь багасгаж тайрсан.</Text>
          {credits.map((x) => <Text key={x.key} accessibilityRole="link" onPress={() => Linking.openURL(x.page)} style={{ fontSize: 13, lineHeight: 18, color: c.main }}>{x.title}. {x.by}, {x.lic}</Text>)}
        </> : null}
      </Sheet>
    </View>
  );
}

export default function App() {
  return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: c.main }}><View style={{ flex: 1, backgroundColor: c.bg }}><Main /></View><StatusBar style="light" /></SafeAreaView></SafeAreaProvider>;
}
