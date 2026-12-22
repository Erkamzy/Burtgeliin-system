-- Тоног төхөөрөмжийн бүртгэл.
-- Хүснэгтүүд бүгд хаалттай (RLS, бодлогогүй). Апп зөвхөн доорх функцуудыг дуудна.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table org (
  id boolean primary key default true check (id),
  name text not null,
  code_hash text not null
);

create table members (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  role text not null default 'user' check (role in ('admin', 'user')),
  pin_hash text not null,
  active boolean not null default true,
  failed int not null default 0,
  locked_until timestamptz
);

create table sessions (
  token_hash text primary key,
  member_id uuid not null references members on delete cascade,
  expires_at timestamptz not null
);

create table equipment (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (length(trim(name)) > 0),
  grp text not null,
  unit text not null default 'ш',
  total numeric not null default 0 check (total >= 0),
  broken numeric not null default 0 check (broken >= 0),
  loanable boolean not null default true,
  active boolean not null default true,
  note text not null default '',
  check (broken <= total)
);

-- Нэг мөр = нэг авалт. Хэсэгчлэн буцаавал мөр хоёр хуваагдана.
create table loans (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references equipment,
  member_id uuid not null references members,
  qty numeric not null check (qty > 0),
  event text not null default '',
  taken_at timestamptz not null default now(),
  returned_at timestamptz,
  returned_by uuid references members,
  broken_qty numeric not null default 0 check (broken_qty >= 0 and broken_qty <= qty)
);
create index loans_open on loans (equipment_id) where returned_at is null;
create index loans_taken on loans (taken_at desc);

alter table org enable row level security;
alter table members enable row level security;
alter table sessions enable row level security;
alter table equipment enable row level security;
alter table loans enable row level security;
revoke all on org, members, sessions, equipment, loans from public, anon, authenticated;

-- ---------- дотоод функц ----------
create function _hash(t text) returns text language sql immutable set search_path = '' as
$$ select encode(extensions.digest(t, 'sha256'), 'hex') $$;

create function _me(p_token text, p_admin boolean default false) returns public.members
language plpgsql security definer set search_path = '' as $$
declare m public.members;
begin
  select mm.* into m from public.sessions s join public.members mm on mm.id = s.member_id
   where s.token_hash = public._hash(p_token) and s.expires_at > now() and mm.active;
  if m.id is null then raise exception 'SESSION'; end if;
  if p_admin and m.role <> 'admin' then raise exception 'Энэ үйлдлийг зөвхөн админ хийнэ'; end if;
  return m;
end $$;

create function _code_ok(p_code text) returns boolean
language sql security definer set search_path = '' as
$$ select exists (select 1 from public.org where code_hash = public._hash(lower(trim(p_code)))) $$;

create function _out(p_equipment uuid) returns numeric
language sql stable security definer set search_path = '' as
$$ select coalesce(sum(qty), 0) from public.loans where equipment_id = p_equipment and returned_at is null $$;

-- ---------- нэвтрэх ----------
create function list_names(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public._code_ok(p_code) then
    perform pg_sleep(0.5);
    raise exception 'Байгууллагын код буруу байна';
  end if;
  return jsonb_build_object(
    'org', (select name from public.org),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by name), '[]')
                  from public.members where active));
end $$;

-- Алдааг exception биш утгаар буцаана: exception бол буруу оролдлогын тоо хадгалагдахгүй.
create function login(p_code text, p_member uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members; t text;
begin
  if not public._code_ok(p_code) then return jsonb_build_object('error', 'Байгууллагын код буруу байна'); end if;
  select * into m from public.members where id = p_member and active for update;
  if m.id is null then return jsonb_build_object('error', 'Хэрэглэгч олдсонгүй'); end if;
  if m.locked_until > now() then
    return jsonb_build_object('error', 'Олон удаа буруу оруулсан тул 15 минут хүлээнэ үү');
  end if;
  if m.pin_hash <> extensions.crypt(p_pin, m.pin_hash) then
    update public.members set failed = case when failed >= 4 then 0 else failed + 1 end,
      locked_until = case when failed >= 4 then now() + interval '15 minutes' end where id = m.id;
    return jsonb_build_object('error', 'ПИН код буруу байна');
  end if;
  update public.members set failed = 0, locked_until = null where id = m.id;
  delete from public.sessions where expires_at < now();
  t := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.sessions values (public._hash(t), m.id, now() + interval '90 days');
  return jsonb_build_object('token', t);
end $$;

create function logout(p_token text) returns void
language sql security definer set search_path = '' as
$$ delete from public.sessions where token_hash = public._hash(p_token) $$;

-- ---------- унших ----------
create function snapshot(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  return jsonb_build_object(
    'me', jsonb_build_object('id', m.id, 'name', m.name, 'role', m.role),
    'equipment', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'code', e.code, 'name', e.name, 'grp', e.grp, 'unit', e.unit, 'total', e.total,
        'broken', e.broken, 'loanable', e.loanable, 'active', e.active, 'note', e.note,
        'out', coalesce(o.q, 0)) order by e.code), '[]')
      from public.equipment e
      left join (select equipment_id, sum(qty) q from public.loans where returned_at is null group by 1) o on o.equipment_id = e.id
      where e.active or m.role = 'admin'),
    'members', case when m.role = 'admin' then
      (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'active', active) order by name) from public.members) end);
end $$;

create function list_loans(p_token text, p_open boolean default false, p_mine boolean default false, p_limit int default 300) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  return (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
    select l.id, l.equipment_id, e.code, e.name, e.unit, l.member_id, mm.name as member, l.qty, l.event,
           l.taken_at, l.returned_at, l.broken_qty, rb.name as returned_by
      from public.loans l join public.equipment e on e.id = l.equipment_id
      join public.members mm on mm.id = l.member_id left join public.members rb on rb.id = l.returned_by
     where (not p_open or l.returned_at is null) and (not p_mine or l.member_id = m.id)
     order by coalesce(l.returned_at, l.taken_at) desc, e.code limit least(p_limit, 1000)) x);
end $$;

-- ---------- авах, буцаах ----------
create function take(p_token text, p_items jsonb, p_event text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); r record; e public.equipment; free numeric; n int := 0;
begin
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

create function give_back(p_token text, p_loan uuid, p_qty numeric, p_broken numeric default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); l public.loans; eq uuid;
begin
  select equipment_id into eq from public.loans where id = p_loan;
  perform 1 from public.equipment where id = eq for update;
  select * into l from public.loans where id = p_loan for update;
  if l.id is null then raise exception 'Бүртгэл олдсонгүй'; end if;
  if l.member_id <> m.id and m.role <> 'admin' then raise exception 'Зөвхөн өөрийн авсныг буцаана'; end if;
  if l.returned_at is not null then raise exception 'Аль хэдийн буцаасан байна'; end if;
  if p_qty is null or p_qty <= 0 or p_qty > l.qty then raise exception 'Буцаах тоо буруу байна'; end if;
  if p_broken is null or p_broken < 0 or p_broken > p_qty then raise exception 'Эвдэрсэн тоо буруу байна'; end if;
  if p_qty < l.qty then
    update public.loans set qty = qty - p_qty where id = l.id;
    insert into public.loans (equipment_id, member_id, qty, event, taken_at, returned_at, returned_by, broken_qty)
      values (l.equipment_id, l.member_id, p_qty, l.event, l.taken_at, now(), m.id, p_broken);
  else
    update public.loans set returned_at = now(), returned_by = m.id, broken_qty = p_broken where id = l.id;
  end if;
  update public.equipment set broken = broken + p_broken where id = l.equipment_id;
end $$;

-- ---------- админ ----------
create function save_equipment(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token, true); v uuid := nullif(p->>'id', '')::uuid; c text; used numeric;
  t numeric := (p->>'total')::numeric; b numeric := coalesce((p->>'broken')::numeric, 0);
begin
  if trim(coalesce(p->>'name', '')) = '' then raise exception 'Нэрээ оруулна уу'; end if;
  if trim(coalesce(p->>'grp', '')) = '' then raise exception 'Бүлгээ сонгоно уу'; end if;
  if t is null or t < 0 or b < 0 or b > t then raise exception 'Тоо буруу байна'; end if;
  if v is null then
    lock table public.equipment in share row exclusive mode;
    select 'LED-' || lpad((coalesce(max(substring(code from '^LED-(\d+)$')::int), 0) + 1)::text, 3, '0') into c from public.equipment;
    insert into public.equipment (code, name, grp, unit, total, broken, loanable, note)
      values (c, trim(p->>'name'), trim(p->>'grp'), coalesce(nullif(trim(p->>'unit'), ''), 'ш'), t, b,
              coalesce((p->>'loanable')::boolean, true), coalesce(p->>'note', '')) returning id into v;
  else
    perform 1 from public.equipment where id = v for update;
    used := public._out(v);
    if t - b < used then raise exception 'Одоо % нь гадуур байгаа тул тоог үүнээс багасгах боломжгүй', used; end if;
    if used > 0 and not coalesce((p->>'active')::boolean, true) then raise exception 'Гадуур байгаа төхөөрөмжийг хасах боломжгүй'; end if;
    update public.equipment set name = trim(p->>'name'), grp = trim(p->>'grp'), unit = coalesce(nullif(trim(p->>'unit'), ''), 'ш'),
      total = t, broken = b, loanable = coalesce((p->>'loanable')::boolean, true),
      active = coalesce((p->>'active')::boolean, true), note = coalesce(p->>'note', '') where id = v;
  end if;
  return v;
end $$;

create function save_member(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token, true); v uuid := nullif(p->>'id', '')::uuid; pin text := coalesce(p->>'pin', '');
  r text := coalesce(p->>'role', 'user'); a boolean := coalesce((p->>'active')::boolean, true);
begin
  if trim(coalesce(p->>'name', '')) = '' then raise exception 'Нэрээ оруулна уу'; end if;
  if r not in ('admin', 'user') then raise exception 'Эрх буруу байна'; end if;
  if (v is null or pin <> '') and pin !~ '^\d{4,8}$' then raise exception 'ПИН код 4-8 оронтой тоо байна'; end if;
  if exists (select 1 from public.members where lower(name) = lower(trim(p->>'name')) and id is distinct from v) then
    raise exception 'Ийм нэртэй хүн бүртгэлтэй байна'; end if;
  if v = m.id and (r <> 'admin' or not a) then raise exception 'Өөрийнхөө админ эрхийг хасах боломжгүй'; end if;
  if v is null then
    insert into public.members (name, role, pin_hash) values (trim(p->>'name'), r, extensions.crypt(pin, extensions.gen_salt('bf', 8))) returning id into v;
  else
    update public.members set name = trim(p->>'name'), role = r, active = a,
      pin_hash = case when pin <> '' then extensions.crypt(pin, extensions.gen_salt('bf', 8)) else pin_hash end,
      failed = 0, locked_until = null where id = v;
    if (pin <> '' and v <> m.id) or not a then delete from public.sessions where member_id = v; end if;
  end if;
  return v;
end $$;

-- ---------- эрх ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function list_names(text), login(text, uuid, text), logout(text), snapshot(text),
  list_loans(text, boolean, boolean, int), take(text, jsonb, text), give_back(text, uuid, numeric, numeric),
  save_equipment(text, jsonb), save_member(text, jsonb) to anon;
