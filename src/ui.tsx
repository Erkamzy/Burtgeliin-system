import React, { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './icons';
import { byCode, src } from './photos';
import { daysLate, iso, plusDays, type Loan, type Member } from './types';

// Компьютерийн өргөн дэлгэц: хажуугийн цэс, хүснэгт. Нарийн дэлгэц: доод цэс, жагсаалт.
export const useWide = () => useWindowDimensions().width >= 1000;

export const c = {
  bg: '#FFFFFF', soft: '#F2F2EE', card: '#FFFFFF', ink: '#17181C', sub: '#5B5E66', line: '#DEDED8', edge: '#8A8D94',
  main: '#2340C8', mainSoft: '#E6EAFB', onMain: '#FFFFFF', onMainSub: '#CDD5FA',
  out: '#8F3D00', outSoft: '#FFE8D6', bad: '#AE1C1C', badSoft: '#FCE5E3', ok: '#17663A', okSoft: '#DFF3E6',
};

export const fmt = (n: number) => String(+n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const fmtDate = (iso: string) => {
  const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fmtDay = (d: string) => d.replace(/-/g, '.');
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
      <TextInput accessibilityLabel={label} placeholderTextColor="#6C7078" {...p} style={[s.input, p.multiline && { minHeight: 76, textAlignVertical: 'top' }]} />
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

export function Photo({ code, name, size, radius = 10, dim }: { code: string; name: string; size: number | '100%'; radius?: number; dim?: boolean }) {
  const img = src[byCode[code]];
  const box = { width: size, height: size === '100%' ? 220 : size, borderRadius: radius, backgroundColor: c.soft, overflow: 'hidden' as const, opacity: dim ? 0.45 : 1 };
  if (img) return <Image source={img} style={box} resizeMode={size === '100%' ? 'contain' : 'cover'} accessibilityIgnoresInvertColors alt="" />;
  return <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontSize: size === '100%' ? 56 : size * 0.4, fontWeight: '700', color: c.edge }}>{name.trim().charAt(0).toUpperCase()}</Text></View>;
}

// Г.Зоригтмандах -> З
export const Avatar = ({ name, onMain }: { name: string; onMain?: boolean }) => (
  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: onMain ? '#fff' : c.mainSoft, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontSize: 17, fontWeight: '700', color: c.main }}>{(name.split('.').pop() || name).trim().charAt(0).toUpperCase()}</Text>
  </View>
);

export function Search({ label, value, onChange, onMain }: { label: string; value: string; onChange: (t: string) => void; onMain?: boolean }) {
  return (
    <View style={[s.search, !onMain && { borderColor: c.edge }]}>
      <Icon name="search" size={20} color={c.sub} />
      <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor="#6C7078" value={value} onChangeText={onChange} autoCorrect={false} style={s.searchI} />
      {value ? <Pressable accessibilityRole="button" accessibilityLabel="Хайлтыг арилгах" onPress={() => onChange('')} style={s.icon}><Icon name="close" size={18} color={c.sub} /></Pressable> : null}
    </View>
  );
}

export function Stepper({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(0, n)));
  return (
    <View style={s.step}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} хасах`} onPress={() => set(value - 1)} style={s.stepB}><Icon name="minus" size={20} color={c.main} /></Pressable>
      <TextInput accessibilityLabel={`${label} тоо`} keyboardType="number-pad" selectTextOnFocus value={String(value)}
        onChangeText={(t) => set(Number(t.replace(/\D/g, '')) || 0)} style={s.stepI} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} нэмэх`} onPress={() => set(value + 1)} style={s.stepB}><Icon name="plus" size={20} color={c.main} /></Pressable>
    </View>
  );
}

// page солигдоход агуулгыг дээрээс нь эхлүүлж харуулна.
export function Sheet({ open, title, onClose, children, footer, page }: { page?: number; open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const ins = useSafeAreaInsets();
  const wide = useWide();
  return (
    <Modal visible={open} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.back}>
        <Pressable accessibilityLabel="Хаах" style={{ flex: 1, minHeight: 40 }} onPress={onClose} />
        <View style={[s.sheet, wide && s.dialog]}>
          <View style={s.sheetH}>
            <Text accessibilityRole="header" style={[s.h2, { flex: 1 }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Хаах" onPress={onClose} style={s.icon}><Icon name="close" color={c.ink} /></Pressable>
          </View>
          <ScrollView key={page} keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 14 }}>{children}</ScrollView>
          {footer ? <View style={{ padding: 16, paddingBottom: 16 + ins.bottom, gap: 8, borderTopWidth: 1, borderColor: c.line }}>{footer}</View> : null}
        </View>
        {wide ? <Pressable accessibilityLabel="Хаах" style={{ flex: 1, minHeight: 40 }} onPress={onClose} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const Err = ({ text }: { text: string }) => text ? <Text accessibilityRole="alert" style={{ color: c.bad, backgroundColor: c.badSoft, padding: 12, borderRadius: 8, fontSize: 15 }}>{text}</Text> : null;
export const Tag = ({ text, tone }: { text: string; tone: 'out' | 'bad' | 'ok' }) =>
  <Text style={{ color: c[tone], backgroundColor: c[`${tone}Soft`], fontSize: 13, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', alignSelf: 'flex-start' }}>{text}</Text>;
// Буцаах хугацааны төлөв.
export function Due({ l }: { l: Loan }) {
  if (l.returned_at) return null;
  if (l.custody) return <Tag tone="ok" text="Байнга хариуцсан" />;
  if (!l.due_on) return <Tag tone="out" text="Буцаах өдөргүй" />;
  const n = daysLate(l.due_on);
  return n > 0 ? <Tag tone="bad" text={`${n} хоног хэтэрсэн`} /> : <Tag tone="out" text={n === 0 ? 'Өнөөдөр буцаана' : `${-n} хоног үлдсэн`} />;
}

const months = (y: number, m: number) => {
  const lead = (new Date(y, m, 1).getDay() + 6) % 7; const len = new Date(y, m + 1, 0).getDate();
  return [...Array(lead).fill(0), ...Array.from({ length: len }, (_, i) => i + 1), ...Array((7 - ((lead + len) % 7)) % 7).fill(0)] as number[];
};
export function DatePick({ label, value, onChange }: { label: string; value: string; onChange: (d: string) => void }) {
  const [at, setAt] = useState(() => { const d = value ? new Date(`${value}T12:00:00`) : new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const today = plusDays(0);
  const move = (n: number) => setAt(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const set = (d: string) => { onChange(d); setAt({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) - 1 }); };
  const past = iso(new Date(at.y, at.m, 1)) <= today;
  const cells = months(at.y, at.m);
  const quick: [string, number][] = [['Өнөөдөр', 0], ['Маргааш', 1], ['3 хоног', 3], ['7 хоног', 7]];
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}{value ? `: ${fmtDay(value)}` : ''}</Text>
      <Chips wrap items={quick.map(([t, n]) => ({ key: plusDays(n), label: t }))} value={value} onChange={set} />
      <View style={[s.card, { padding: 8 }]}>
        <View style={s.row}>
          <Pressable accessibilityRole="button" accessibilityLabel="Өмнөх сар" disabled={past} onPress={() => move(-1)} style={[s.icon, past && { opacity: 0.25 }]}><Icon name="back" size={20} color={c.ink} /></Pressable>
          <Text style={[s.name, { flex: 1, textAlign: 'center' }]}>{at.y} оны {at.m + 1}-р сар</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Дараа сар" onPress={() => move(1)} style={s.icon}><Icon name="next" size={20} color={c.ink} /></Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>{['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'].map((d) => <Text key={d} style={[s.sub, { flex: 1, textAlign: 'center', fontSize: 13 }]}>{d}</Text>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {cells.slice(r * 7, r * 7 + 7).map((n, i) => {
              if (!n) return <View key={i} style={{ flex: 1 }} />;
              const d = iso(new Date(at.y, at.m, n)); const on = d === value; const off = d < today;
              return (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={fmtDay(d)} accessibilityState={{ selected: on, disabled: off }} disabled={off} onPress={() => set(d)}
                  style={{ flex: 1, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.main : 'transparent', borderWidth: d === today && !on ? 1 : 0, borderColor: c.edge }}>
                  <Text style={{ fontSize: 15, fontWeight: on ? '700' : '500', color: on ? '#fff' : off ? '#B9BBC0' : c.ink }}>{n}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

// Нэг хариуцагчийг жагсаалтаас чагталж сонгоно. Сонгосны дараа жагсаалт хураагдана.
export function PersonPick({ label, people, value, onChange }: { label: string; people: Member[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(!value);
  const list = open || !value ? people : people.filter((m) => m.id === value);
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <View accessibilityRole="radiogroup" style={[s.card, { padding: 0, overflow: 'hidden' }]}>
        {list.map((m, i) => {
          const on = m.id === value;
          return (
            <Pressable key={m.id} accessibilityRole="radio" accessibilityLabel={m.name} accessibilityState={{ checked: on }} onPress={() => { if (on && !open) return setOpen(true); onChange(m.id); setOpen(false); }}
              style={[s.row, { minHeight: 48, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, backgroundColor: on ? c.mainSoft : c.card }]}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: on ? 0 : 1.5, borderColor: c.edge, backgroundColor: on ? c.main : '#fff', alignItems: 'center', justifyContent: 'center' }}>{on ? <Icon name="check" size={18} color="#fff" /> : null}</View>
              <Text style={[s.name, { flex: 1 }]}>{m.name}</Text>
              {on && !open ? <Text style={{ fontSize: 14, fontWeight: '600', color: c.main }}>Солих</Text> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
export const Empty = ({ text }: { text: string }) => <Text style={{ color: c.sub, fontSize: 16, textAlign: 'center', padding: 32, lineHeight: 23 }}>{text}</Text>;

export const s = StyleSheet.create({
  h1: { fontSize: 32, lineHeight: 36, fontWeight: '800', color: c.ink, letterSpacing: -0.5 }, h2: { fontSize: 20, fontWeight: '700', color: c.ink },
  name: { fontSize: 16, fontWeight: '600', color: c.ink, lineHeight: 21 }, sub: { fontSize: 14, color: c.sub, lineHeight: 20 }, label: { fontSize: 14, fontWeight: '600', color: c.ink },
  card: { backgroundColor: c.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: c.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', height: 48, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#fff', paddingLeft: 12, gap: 8 },
  searchI: { flex: 1, minWidth: 0, height: 46, fontSize: 16, color: c.ink, padding: 0 },
  btn: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }, btnT: { fontSize: 16, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#8A8D94', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: c.ink, backgroundColor: '#fff' },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: '#fff', justifyContent: 'center' }, chipT: { fontSize: 14, fontWeight: '600', color: c.ink },
  step: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#8A8D94', borderRadius: 8, overflow: 'hidden', backgroundColor: '#fff' },
  stepB: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.mainSoft },
  stepI: { width: 56, height: 44, textAlign: 'center', fontSize: 16, fontWeight: '700', color: c.ink, padding: 0 },
  back: { flex: 1, backgroundColor: 'rgba(15,16,22,0.55)' },
  sheet: { backgroundColor: c.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '90%', width: '100%', maxWidth: 640, alignSelf: 'center' },
  dialog: { maxWidth: 560, borderRadius: 16, maxHeight: '88%' },
  sheetH: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 12, borderBottomWidth: 1, borderColor: c.line },
});
