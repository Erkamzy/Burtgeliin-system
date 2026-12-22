export type Role = 'admin' | 'user';
// pin: false бол энэ хүн ПИН-гүй нэвтэрнэ.
export type Member = { id: string; name: string; role: Role; active?: boolean; pin?: boolean };
export type Equipment = {
  id: string; code: string; name: string; grp: string; unit: string;
  total: number; broken: number; out: number; loanable: boolean; active: boolean; note: string;
};
export type Loan = {
  id: string; equipment_id: string; code: string; name: string; unit: string;
  member_id: string; member: string; qty: number; event: string;
  taken_at: string; returned_at: string | null; broken_qty: number; returned_by: string | null;
};
export type Snapshot = { me: Member; equipment: Equipment[]; members: Member[] | null };
export const free = (e: Equipment) => Math.max(0, e.total - e.broken - e.out);
