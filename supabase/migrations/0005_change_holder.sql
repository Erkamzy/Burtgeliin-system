-- Буруу хүн сонгосон үед нээлттэй гаралтын хариуцагчийг солино. Өмнөх хариуцагч, хэн, хэзээ сольсон нь үлдэнэ.
alter table loans add column moved_from uuid references members, add column moved_by uuid references members, add column moved_at timestamptz;

create function change_holder(p_token text, p_loans jsonb, p_member uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); n int;
begin
  if not m.can_issue then raise exception 'Хариуцагчийг зөвхөн нярав солино'; end if;
  if not exists (select 1 from public.members where id = p_member and active) then raise exception 'Хариуцах хүнээ сонгоно уу'; end if;
  update public.loans set moved_from = member_id, moved_by = m.id, moved_at = now(), member_id = p_member
   where id in (select v::uuid from jsonb_array_elements_text(p_loans) v) and returned_at is null and member_id <> p_member;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Солих бүртгэл олдсонгүй'; end if;
  return n;
end $$;

create or replace function list_loans(p_token text, p_open boolean default false, p_mine boolean default false, p_limit int default 300) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
    select l.id, l.equipment_id, e.code, e.name, e.unit, l.member_id, mm.name as member, l.qty, l.event,
           l.taken_at, l.returned_at, l.broken_qty, rb.name as returned_by,
           l.due_on, l.custody, ib.name as issued_by,
           case when m.role = 'admin' then mf.name end as moved_from
      from public.loans l join public.equipment e on e.id = l.equipment_id
      join public.members mm on mm.id = l.member_id left join public.members rb on rb.id = l.returned_by
      left join public.members ib on ib.id = l.issued_by
      left join public.members mf on mf.id = l.moved_from
     where (not p_open or l.returned_at is null) and ((not p_mine and m.role = 'admin') or l.member_id = m.id)
     order by coalesce(l.returned_at, l.taken_at) desc, e.code limit least(p_limit, 1000)) x);
end $$;

create or replace function give_back(p_token text, p_loan uuid, p_qty numeric, p_broken numeric default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); l public.loans; eq uuid;
begin
  if not m.can_issue then raise exception 'Буцаалтыг зөвхөн нярав бүртгэнэ'; end if;
  select equipment_id into eq from public.loans where id = p_loan;
  perform 1 from public.equipment where id = eq for update;
  select * into l from public.loans where id = p_loan for update;
  if l.id is null then raise exception 'Бүртгэл олдсонгүй'; end if;
  if l.returned_at is not null then raise exception 'Аль хэдийн буцаасан байна'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > l.qty then raise exception 'Буцаах тоо буруу байна'; end if;
  if p_broken is null or p_broken < 0 or p_broken > p_qty then raise exception 'Эвдэрсэн тоо буруу байна'; end if;
  if p_qty < l.qty then
    update public.loans set qty = qty - p_qty where id = l.id;
    insert into public.loans (equipment_id, member_id, qty, event, taken_at, returned_at, returned_by, broken_qty, due_on, custody, issued_by, moved_from, moved_by, moved_at)
      values (l.equipment_id, l.member_id, p_qty, l.event, l.taken_at, now(), m.id, p_broken, l.due_on, l.custody, l.issued_by, l.moved_from, l.moved_by, l.moved_at);
  else
    update public.loans set returned_at = now(), returned_by = m.id, broken_qty = p_broken where id = l.id;
  end if;
  update public.equipment set broken = broken + p_broken where id = l.equipment_id;
end $$;

revoke execute on function change_holder(text, jsonb, uuid) from public, anon, authenticated;
grant execute on function change_holder(text, jsonb, uuid) to anon;
