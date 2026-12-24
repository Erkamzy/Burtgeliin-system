export type Role = 'admin' | 'user';
// can_issue: агуулахаас гаргаж, буцааж авдаг хүн (нярав). pin: false бол энэ хүн ПИН-гүй нэвтэрнэ.
export type Member = { id: string; name: string; role: Role; active?: boolean; can_issue?: boolean; pin?: boolean };
export type Kind = 'rent' | 'fixed';
export const kinds: Record<Kind, string> = { rent: 'Түрээслэх төхөөрөмж', fixed: 'Үндсэн хөрөнгө' };
export type Equipment = {
  id: string; code: string; name: string; grp: string; unit: string; kind: Kind;
  total: number; broken: number; out: number; loanable: boolean; active: boolean; note: string;
};
// due_on: буцаах өдөр (YYYY-MM-DD). custody: багажийг байнга хариуцсан, буцаах өдөргүй.
export type Loan = {
  id: string; equipment_id: string; code: string; name: string; unit: string;
  member_id: string; member: string; qty: number; event: string;
  taken_at: string; returned_at: string | null; broken_qty: number; returned_by: string | null;
  due_on: string | null; custody: boolean; issued_by: string | null;
  moved_from?: string | null; // өмнө нь буруу бүртгэгдсэн хүн, зөвхөн админд ирнэ
};
export type Step = { id: string; title: string; done: boolean };
export type JobLoan = { id: string; code: string; name: string; unit: string; qty: number; member: string; returned: boolean };
// day: ажлын өдөр (YYYY-MM-DD). loans: энэ ажилд гаргасан төхөөрөмж, ажилтанд зөвхөн өөрийнх нь ирнэ.
export type Job = {
  id: string; title: string; day: string | null; note: string; starred: boolean;
  assignee_id: string | null; assignee: string | null; done_at: string | null; done_by: string | null;
  created_at: string; created_by_id: string; created_by: string; steps: Step[]; loans: JobLoan[];
};
export type JobPatch = Partial<Pick<Job, 'title' | 'day' | 'note' | 'starred' | 'assignee_id'>>;
export type Snapshot = { me: Member; overdue: number; equipment: Equipment[]; members: Member[] | null };
export const free = (e: Equipment) => Math.max(0, e.total - e.broken - e.out);

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const plusDays = (n: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
// Буцаах өдрөөс хойш хэд хоног өнгөрсөн. 0 = өнөөдөр, сөрөг = хугацаа болоогүй.
export const daysLate = (due: string) => Math.round((Date.parse(iso(new Date())) - Date.parse(due)) / 864e5);
export const isLate = (l: Loan) => !l.returned_at && !!l.due_on && daysLate(l.due_on) > 0;
