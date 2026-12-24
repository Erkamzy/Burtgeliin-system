import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { demoRpc } from './demo';
import type { Job, JobPatch, Loan, Member, Snapshot } from './types';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY;
export const isDemo = !URL || !KEY;

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (isDemo) return demoRpc(fn, args) as T;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  let res: Response;
  let body: any = null;
  try {
    res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: ctl.signal,
    });
    const text = await res.text();
    try { body = text ? JSON.parse(text) : null; } catch { /* JSON биш хариу */ }
  } catch {
    throw new Error('Сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(body?.message ?? 'Серверийн алдаа гарлаа. Дахин оролдоно уу.');
  return body as T;
}

export const api = {
  names: (code: string) => rpc<{ org: string; members: Member[] }>('list_names', { p_code: code }),
  login: async (code: string, member: string, pin: string) => {
    const r = await rpc<{ token?: string; error?: string }>('login', { p_code: code, p_member: member, p_pin: pin });
    if (!r.token) throw new Error(r.error ?? 'Нэвтэрч чадсангүй');
    return r.token;
  },
  logout: (t: string) => rpc<null>('logout', { p_token: t }),
  snapshot: (t: string) => rpc<Snapshot>('snapshot', { p_token: t }),
  loans: (t: string, open: boolean, mine: boolean) => rpc<Loan[]>('list_loans', { p_token: t, p_open: open, p_mine: mine }),
  issue: (t: string, items: { id: string; qty: number }[], member: string, event: string, due: string | null, custody: boolean, job?: string) =>
    rpc<number>('issue', { p_token: t, p_items: items, p_member: member, p_event: event, p_due: due, p_custody: custody, ...(job ? { p_job: job } : null) }),
  setDue: (t: string, loans: string[], due: string) => rpc<number>('set_due', { p_token: t, p_loans: loans, p_due: due }),
  changeHolder: (t: string, loans: string[], member: string) => rpc<number>('change_holder', { p_token: t, p_loans: loans, p_member: member }),
  giveBack: (t: string, loan: string, qty: number, broken: number) =>
    rpc<null>('give_back', { p_token: t, p_loan: loan, p_qty: qty, p_broken: broken }),
  jobs: (t: string, done: boolean) => rpc<{ people: Member[]; jobs: Job[] }>('list_jobs', { p_token: t, p_done: done }),
  saveJob: (t: string, p: JobPatch & { id?: string; done?: boolean }) => rpc<string>('save_job', { p_token: t, p }),
  deleteJob: (t: string, job: string) => rpc<null>('delete_job', { p_token: t, p_job: job }),
  saveStep: (t: string, p: { id?: string; job_id?: string; title?: string; done?: boolean }) => rpc<string>('save_step', { p_token: t, p }),
  deleteStep: (t: string, step: string) => rpc<null>('delete_step', { p_token: t, p_step: step }),
  saveEquipment: (t: string, p: object) => rpc<string>('save_equipment', { p_token: t, p }),
  saveMember: (t: string, p: object) => rpc<string>('save_member', { p_token: t, p }),
};

// Нэвтрэлтийг утсанд хадгална. Веб дээр SecureStore байхгүй тул localStorage ашиглана.
const web = Platform.OS === 'web';
export const store = {
  get: async (k: string) => { try { return web ? localStorage.getItem(k) : await SecureStore.getItemAsync(k); } catch { return null; } },
  set: async (k: string, v: string) => { try { if (web) localStorage.setItem(k, v); else await SecureStore.setItemAsync(k, v); } catch { /* дараа дахин нэвтэрнэ */ } },
  del: async (k: string) => { try { if (web) localStorage.removeItem(k); else await SecureStore.deleteItemAsync(k); } catch { /* */ } },
};
