-- Агуулахыг нярав ажиллуулна: can_issue эрхтэй хүн л гаргаж, буцааж авна. Ажилтан зөвхөн өөрийн авснаа харна.
alter table members add column can_issue boolean not null default false,
  add constraint issue_admin check (not can_issue or role = 'admin');
-- rent = түрээслэх, ажилд гардаг; fixed = агуулахаас ихэнхдээ гардаггүй үндсэн хөрөнгө.
alter table equipment add column kind text not null default 'rent' check (kind in ('rent', 'fixed'));
-- custody = багажийг байнга хариуцуулсан, буцаах өдөргүй.
alter table loans add column due_on date, add column custody boolean not null default false,
  add column issued_by uuid references members;
create index loans_due on loans (due_on) where returned_at is null;

create function _today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'Asia/Ulaanbaatar')::date $$;

create or replace function snapshot(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  return jsonb_build_object(
    'me', jsonb_build_object('id', m.id, 'name', m.name, 'role', m.role, 'can_issue', m.can_issue),
    'overdue', (select count(*) from public.loans where returned_at is null and due_on < public._today() and (m.role = 'admin' or member_id = m.id)),
    'equipment', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'code', e.code, 'name', e.name, 'grp', e.grp, 'unit', e.unit, 'total', e.total,
        'broken', e.broken, 'loanable', e.loanable, 'active', e.active, 'note', e.note, 'kind', e.kind,
        'out', coalesce(o.q, 0)) order by e.code), '[]')
      from public.equipment e
      left join (select equipment_id, sum(qty) q from public.loans where returned_at is null group by 1) o on o.equipment_id = e.id
      where m.role = 'admin'),
    'members', case when m.role = 'admin' then
      (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'active', active, 'can_issue', can_issue) order by name) from public.members) end);
end $$;

create or replace function list_loans(p_token text, p_open boolean default false, p_mine boolean default false, p_limit int default 300) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
    select l.id, l.equipment_id, e.code, e.name, e.unit, l.member_id, mm.name as member, l.qty, l.event,
           l.taken_at, l.returned_at, l.broken_qty, rb.name as returned_by,
           l.due_on, l.custody, ib.name as issued_by
      from public.loans l join public.equipment e on e.id = l.equipment_id
      join public.members mm on mm.id = l.member_id left join public.members rb on rb.id = l.returned_by
      left join public.members ib on ib.id = l.issued_by
     where (not p_open or l.returned_at is null) and ((not p_mine and m.role = 'admin') or l.member_id = m.id)
     order by coalesce(l.returned_at, l.taken_at) desc, e.code limit least(p_limit, 1000)) x);
end $$;

create function issue(p_token text, p_items jsonb, p_member uuid, p_event text default '', p_due date default null, p_custody boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); r record; e public.equipment; free numeric; n int := 0; c boolean := coalesce(p_custody, false);
begin
  if not m.can_issue then raise exception 'Төхөөрөмжийг зөвхөн нярав гаргана'; end if;
  if not exists (select 1 from public.members where id = p_member and active) then raise exception 'Хариуцах хүнээ сонгоно уу'; end if;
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

-- Хуучин хувилбарын апп дууддаг. Шинэ апп issue ашиглана.
create or replace function take(p_token text, p_items jsonb, p_event text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); r record; e public.equipment; free numeric; n int := 0;
begin
  if not m.can_issue then raise exception 'Төхөөрөмжийг зөвхөн нярав гаргана. Шинэ хувилбарыг нээхийн тулд хуудсаа дахин ачаална уу'; end if;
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
    insert into public.loans (equipment_id, member_id, qty, event, taken_at, returned_at, returned_by, broken_qty, due_on, custody, issued_by)
      values (l.equipment_id, l.member_id, p_qty, l.event, l.taken_at, now(), m.id, p_broken, l.due_on, l.custody, l.issued_by);
  else
    update public.loans set returned_at = now(), returned_by = m.id, broken_qty = p_broken where id = l.id;
  end if;
  update public.equipment set broken = broken + p_broken where id = l.equipment_id;
end $$;

-- Ажил сунгарсан үед нээлттэй бүртгэлийн буцаах өдрийг солино.
create function set_due(p_token text, p_loans jsonb, p_due date) returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); n int;
begin
  if not m.can_issue then raise exception 'Буцаах өдрийг зөвхөн нярав солино'; end if;
  if p_due is null or p_due < public._today() then raise exception 'Буцаах өдөр өнгөрсөн байна'; end if;
  update public.loans set due_on = p_due where id in (select v::uuid from jsonb_array_elements_text(p_loans) v) and returned_at is null and not custody;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Бүртгэл олдсонгүй'; end if;
  return n;
end $$;

create or replace function save_equipment(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token, true); v uuid := nullif(p->>'id', '')::uuid; c text; used numeric;
  t numeric := (p->>'total')::numeric; b numeric := coalesce((p->>'broken')::numeric, 0); k text := p->>'kind';
begin
  if trim(coalesce(p->>'name', '')) = '' then raise exception 'Нэрээ оруулна уу'; end if;
  if trim(coalesce(p->>'grp', '')) = '' then raise exception 'Бүлгээ сонгоно уу'; end if;
  if t is null or t < 0 or b < 0 or b > t then raise exception 'Тоо буруу байна'; end if;
  if k is not null and k not in ('rent', 'fixed') then raise exception 'Ангилал буруу байна'; end if;
  if v is null then
    lock table public.equipment in share row exclusive mode;
    select 'LED-' || lpad((coalesce(max(substring(code from '^LED-(\d+)$')::int), 0) + 1)::text, 3, '0') into c from public.equipment;
    insert into public.equipment (code, name, grp, unit, total, broken, loanable, note, kind)
      values (c, trim(p->>'name'), trim(p->>'grp'), coalesce(nullif(trim(p->>'unit'), ''), 'ш'), t, b,
              coalesce((p->>'loanable')::boolean, true), coalesce(p->>'note', ''), coalesce(k, 'rent')) returning id into v;
  else
    perform 1 from public.equipment where id = v for update;
    used := public._out(v);
    if t - b < used then raise exception 'Одоо % нь гадуур байгаа тул тоог үүнээс багасгах боломжгүй', used; end if;
    if used > 0 and not coalesce((p->>'active')::boolean, true) then raise exception 'Гадуур байгаа төхөөрөмжийг хасах боломжгүй'; end if;
    update public.equipment set name = trim(p->>'name'), grp = trim(p->>'grp'), unit = coalesce(nullif(trim(p->>'unit'), ''), 'ш'),
      total = t, broken = b, loanable = coalesce((p->>'loanable')::boolean, true),
      active = coalesce((p->>'active')::boolean, true), note = coalesce(p->>'note', ''), kind = coalesce(k, kind) where id = v;
  end if;
  return v;
end $$;

create or replace function save_member(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token, true); v uuid := nullif(p->>'id', '')::uuid; pin text := coalesce(p->>'pin', '');
  r text := coalesce(p->>'role', 'user'); a boolean := coalesce((p->>'active')::boolean, true);
  i boolean := (p->>'can_issue')::boolean;
begin
  if trim(coalesce(p->>'name', '')) = '' then raise exception 'Нэрээ оруулна уу'; end if;
  if r not in ('admin', 'user') then raise exception 'Эрх буруу байна'; end if;
  if (v is null or pin <> '') and pin !~ '^\d{4,8}$' then raise exception 'ПИН код 4-8 оронтой тоо байна'; end if;
  if exists (select 1 from public.members where lower(name) = lower(trim(p->>'name')) and id is distinct from v) then
    raise exception 'Ийм нэртэй хүн бүртгэлтэй байна'; end if;
  if v = m.id and (r <> 'admin' or not a) then raise exception 'Өөрийнхөө админ эрхийг хасах боломжгүй'; end if;
  if i and r <> 'admin' then raise exception 'Гаргах эрхийг зөвхөн админд өгнө'; end if;
  if v is null then
    insert into public.members (name, role, can_issue, pin_hash) values (trim(p->>'name'), r, coalesce(i, false), extensions.crypt(pin, extensions.gen_salt('bf', 8))) returning id into v;
  else
    update public.members set name = trim(p->>'name'), role = r, active = a,
      can_issue = r = 'admin' and coalesce(i, can_issue),
      pin_hash = case when pin <> '' then extensions.crypt(pin, extensions.gen_salt('bf', 8)) else pin_hash end,
      failed = 0, locked_until = null where id = v;
    if (pin <> '' and v <> m.id) or not a then delete from public.sessions where member_id = v; end if;
  end if;
  return v;
end $$;

revoke execute on function _today(), issue(text, jsonb, uuid, text, date, boolean), set_due(text, jsonb, date) from public, anon, authenticated;
grant execute on function issue(text, jsonb, uuid, text, date, boolean), set_due(text, jsonb, date) to anon;
