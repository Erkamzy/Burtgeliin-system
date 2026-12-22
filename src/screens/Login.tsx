import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { api, isDemo, store } from '../api';
import type { Member } from '../types';
import { Icon } from '../icons';
import { Avatar, Btn, Err, Field, c, s } from '../ui';

export function Login({ onDone }: { onDone: (token: string) => void }) {
  const [code, setCode] = useState('');
  const [org, setOrg] = useState<{ org: string; members: Member[] } | null>(null);
  const [who, setWho] = useState<Member | null>(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const open = async (k: string) => {
    setBusy(true); setErr('');
    try { setOrg(await api.names(k)); setCode(k); await store.set('code', k); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => { if (isDemo) { open('demo'); return; } store.get('code').then((k) => { if (k) { setCode(k); open(k); } }); }, []);
  const enter = async (m: Member) => {
    setBusy(true); setErr('');
    try { onDone(await api.login(code, m.id, pin)); } catch (e) { setErr((e as Error).message); setPin(''); setBusy(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 48, gap: 14, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        {!who ? <View style={{ backgroundColor: c.main, marginHorizontal: -20, marginTop: -48, paddingHorizontal: 20, paddingTop: 56, paddingBottom: 28, gap: 8 }}>
          <Text accessibilityRole="header" style={[s.h1, { color: c.onMain }]}>Тоног төхөөрөмжийн бүртгэл</Text>
          <Text style={{ fontSize: 16, color: c.onMainSub }}>{org ? org.org : 'Юу хэнд байгааг нэг дороос хараарай.'}</Text>
        </View> : null}
        {isDemo ? <Text style={[s.sub, { backgroundColor: c.outSoft, color: c.out, padding: 12, borderRadius: 8 }]}>Туршилтын хувилбар. ПИН код бүгд 1234. Оруулсан зүйл хадгалагдахгүй.</Text> : null}
        <Err text={err} />
        {!org ? (
          <>
            <Field label="Байгууллагын код" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => open(code)} hint="Кодоо няраваас аваарай. Энэ утсан дээр нэг л удаа оруулна." />
            <Btn title="Үргэлжлүүлэх" onPress={() => open(code)} busy={busy} disabled={!code.trim()} />
          </>
        ) : !who ? (
          <>
            <Text style={s.h2}>Нэрээ сонгоно уу</Text>
            {org.members.map((m) => (
              <Pressable key={m.id} accessibilityRole="button" disabled={busy} onPress={() => { if (m.pin === false) enter(m); else { setWho(m); setErr(''); } }} style={({ pressed }) => [s.row, { minHeight: 60, borderBottomWidth: 1, borderColor: c.line }, pressed && { backgroundColor: c.mainSoft }]}>
                <Avatar name={m.name} />
                <Text style={[s.name, { flex: 1 }]}>{m.name}</Text>
                {m.role === 'admin' ? <Text style={s.sub}>Админ</Text> : null}
                <Icon name="next" size={20} color={c.sub} />
              </Pressable>
            ))}
            {!isDemo ? <Btn kind="soft" title="Өөр код оруулах" onPress={() => { setOrg(null); setCode(''); store.del('code'); }} /> : null}
          </>
        ) : (
          <>
            <Text style={s.h2}>{who.name}</Text>
            <Field label="ПИН код" value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, ''))} secureTextEntry keyboardType="number-pad" maxLength={8} autoFocus onSubmitEditing={() => pin.length >= 4 && enter(who)} />
            <Btn title="Нэвтрэх" onPress={() => enter(who)} busy={busy} disabled={pin.length < 4} />
            <Btn kind="soft" title="Өөр нэр сонгох" onPress={() => { setWho(null); setPin(''); setErr(''); }} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
