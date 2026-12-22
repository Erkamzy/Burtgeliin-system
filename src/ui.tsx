import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const c = {
  bg: '#EEF1F4', card: '#FFFFFF', ink: '#13202C', sub: '#566573', line: '#D5DCE3',
  main: '#0B5C8A', mainSoft: '#DCEBF4', out: '#8A4B00', outSoft: '#FCEBD2', bad: '#A8261C', badSoft: '#FBE4E1', ok: '#1C6B41', okSoft: '#DDF1E5',
};

export const fmt = (n: number) => String(+n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const fmtDate = (iso: string) => {
  const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const num = (s: string) => { const n = Number(s.trim().replace(',', '.')); return s.trim() !== '' && Number.isFinite(n) ? n : NaN; };

export function Btn({ title, onPress, kind = 'main', busy, disabled }: { title: string; onPress: () => void; kind?: 'main' | 'soft' | 'bad'; busy?: boolean; disabled?: boolean }) {
  const off = busy || disabled;
  const fg = kind === 'main' ? '#fff' : kind === 'bad' ? c.bad : c.main;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: kind === 'main' ? c.main : kind === 'bad' ? c.badSoft : c.mainSoft, opacity: off ? 0.5 : pressed ? 0.8 : 1 }]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnT, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, ...p }: { label: string; hint?: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#75828E" {...p} style={[s.input, p.multiline && { minHeight: 76, textAlignVertical: 'top' }]} />
      {hint ? <Text style={s.sub}>{hint}</Text> : null}
    </View>
  );
}

export function Chips<T extends string>({ items, value, onChange, wrap }: { items: { key: T; label: string }[]; value: T; onChange: (v: T) => void; wrap?: boolean }) {
  const row = items.map((i) => (
    <Pressable key={i.key} accessibilityRole="button" accessibilityState={{ selected: value === i.key }} onPress={() => onChange(i.key)}
      style={[s.chip, value === i.key && { backgroundColor: c.main, borderColor: c.main }]}>
      <Text style={[s.chipT, value === i.key && { color: '#fff' }]}>{i.label}</Text>
    </Pressable>
  ));
  return wrap ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{row}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>{row}</ScrollView>;
}

export function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(0, n)));
  return (
    <View style={s.step}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} хасах`} onPress={() => set(value - 1)} style={s.stepB}><Text style={s.stepT}>−</Text></Pressable>
      <TextInput accessibilityLabel={`${label} тоо`} keyboardType="number-pad" selectTextOnFocus value={String(value)}
        onChangeText={(t) => set(Number(t.replace(/\D/g, '')) || 0)} style={s.stepI} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} нэмэх`} onPress={() => set(value + 1)} style={s.stepB}><Text style={s.stepT}>+</Text></Pressable>
    </View>
  );
}

export function Sheet({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.back}>
        <Pressable accessibilityLabel="Хаах" style={{ flex: 1, minHeight: 40 }} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.sheetH}>
            <Text accessibilityRole="header" style={[s.h2, { flex: 1 }]}>{title}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.main, fontSize: 16, fontWeight: '600' }}>Хаах</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }}>{children}</ScrollView>
          {footer ? <View style={{ padding: 16, paddingBottom: 16 + ins.bottom, gap: 8, borderTopWidth: 1, borderColor: c.line }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const Err = ({ text }: { text: string }) => text ? <Text accessibilityRole="alert" style={{ color: c.bad, backgroundColor: c.badSoft, padding: 12, borderRadius: 8, fontSize: 15 }}>{text}</Text> : null;
export const Tag = ({ text, tone }: { text: string; tone: 'out' | 'bad' | 'ok' }) =>
  <Text style={{ color: c[tone], backgroundColor: c[`${tone}Soft`], fontSize: 13, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', alignSelf: 'flex-start' }}>{text}</Text>;
export const Empty = ({ text }: { text: string }) => <Text style={{ color: c.sub, fontSize: 16, textAlign: 'center', padding: 32, lineHeight: 23 }}>{text}</Text>;

export const s = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '700', color: c.ink }, h2: { fontSize: 19, fontWeight: '700', color: c.ink },
  name: { fontSize: 16, fontWeight: '600', color: c.ink, lineHeight: 21 }, sub: { fontSize: 14, color: c.sub, lineHeight: 20 }, label: { fontSize: 14, fontWeight: '600', color: c.ink },
  card: { backgroundColor: c.card, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: c.line },
  btn: { minHeight: 50, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }, btnT: { fontSize: 16, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#8996A2', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: c.ink, backgroundColor: '#fff' },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: '#fff', justifyContent: 'center' }, chipT: { fontSize: 14, fontWeight: '600', color: c.ink },
  step: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#8996A2', borderRadius: 8, overflow: 'hidden', backgroundColor: '#fff' },
  stepB: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.mainSoft }, stepT: { fontSize: 22, color: c.main, fontWeight: '700' },
  stepI: { width: 56, height: 44, textAlign: 'center', fontSize: 16, fontWeight: '700', color: c.ink, padding: 0 },
  back: { flex: 1, backgroundColor: 'rgba(12,22,32,0.5)' },
  sheet: { backgroundColor: c.bg, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '90%', width: '100%', maxWidth: 640, alignSelf: 'center' },
  sheetH: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 12, borderBottomWidth: 1, borderColor: c.line },
});
