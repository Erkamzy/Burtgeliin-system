-- Ажилд гаргахад ажлын нэр заавал байна. Байнга хариуцуулах багажид шаардахгүй.
create or replace function issue(p_token text, p_items jsonb, p_member uuid, p_event text default '', p_due date default null, p_custody boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); r record; e public.equipment; free numeric; n int := 0; c boolean := coalesce(p_custody, false);
begin
  if not m.can_issue then raise exception 'Төхөөрөмжийг зөвхөн нярав гаргана'; end if;
  if not exists (select 1 from public.members where id = p_member and active) then raise exception 'Хариуцах хүнээ сонгоно уу'; end if;
  if not c and trim(coalesce(p_event, '')) = '' then raise exception 'Ажлын нэрээ бичнэ үү'; end if;
  if not c and p_due is null then raise exception 'Буцаах өдрөө сонгоно уу'; end if;
  if not c and p_due < public._today() then raise exception 'Буцаах өдөр өнгөрсөн байна'; end if;
  for r in select (i->>'id')::uuid as id, sum((i->>'qty')::numeric) as qty
             from jsonb_array_elements(p_items) i group by 1 order by 1 loop
    select * into e from public.equipment where id = r.id for update;
    if e.id is null or not e.active or not e.loanable then raise exception 'Энэ төхөөрөмжийг авах боломжгүй'; end if;
    if r.qty is null or r.qty <= 0 then raise exception 'Тоо буруу байна: %', e.name; end if;
    free := e.total - e.broken - public._out(e.id);
    if r.qty > free then raise exception '% үлдэгдэл хүрэлцэхгүй байна. Боломжит: % %', e.name, greatest(free, 0), e.unit; end if;
    insert into public.loans (equipment_id, member_id, qty, event, due_on, custody, issued_by)
      values (e.id, p_member, r.qty, trim(coalesce(p_event, '')), case when not c then p_due end, c, m.id);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Төхөөрөмж сонгоогүй байна'; end if;
  return n;
end $$;

create or replace function take(p_token text, p_items jsonb, p_event text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); r record; e public.equipment; free numeric; n int := 0;
begin
  if not m.can_issue then raise exception 'Төхөөрөмжийг зөвхөн нярав гаргана. Шинэ хувилбарыг нээхийн тулд хуудсаа дахин ачаална уу'; end if;
  if trim(coalesce(p_event, '')) = '' then raise exception 'Ажлын нэрээ бичнэ үү'; end if;
  for r in select (i->>'id')::uuid as id, sum((i->>'qty')::numeric) as qty
             from jsonb_array_elements(p_items) i group by 1 order by 1 loop
    select * into e from public.equipment where id = r.id for update;
    if e.id is null or not e.active or not e.loanable then raise exception 'Энэ төхөөрөмжийг авах боломжгүй'; end if;
    if r.qty is null or r.qty <= 0 then raise exception 'Тоо буруу байна: %', e.name; end if;
    free := e.total - e.broken - public._out(e.id);
    if r.qty > free then raise exception '% үлдэгдэл хүрэлцэхгүй байна. Боломжит: % %', e.name, greatest(free, 0), e.unit; end if;
    insert into public.loans (equipment_id, member_id, qty, event) values (e.id, m.id, r.qty, trim(coalesce(p_event, '')));
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Төхөөрөмж сонгоогүй байна'; end if;
  return n;
end $$;
