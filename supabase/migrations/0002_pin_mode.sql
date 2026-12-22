-- ПИН хэнээс шаардах: all = бүгдээс, admins = зөвхөн админаас, none = хэнээс ч үгүй.
alter table org add column pin_mode text not null default 'all' check (pin_mode in ('all', 'admins', 'none'));

create function _needs_pin(p_role text) returns boolean
language sql stable security definer set search_path = '' as
$$ select pin_mode = 'all' or (pin_mode = 'admins' and p_role = 'admin') from public.org $$;

create or replace function list_names(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public._code_ok(p_code) then
    perform pg_sleep(0.5);
    raise exception 'Байгууллагын код буруу байна';
  end if;
  return jsonb_build_object(
    'org', (select name from public.org),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'pin', public._needs_pin(role)) order by name), '[]')
                  from public.members where active));
end $$;

create or replace function login(p_code text, p_member uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members; t text;
begin
  if not public._code_ok(p_code) then return jsonb_build_object('error', 'Байгууллагын код буруу байна'); end if;
  select * into m from public.members where id = p_member and active for update;
  if m.id is null then return jsonb_build_object('error', 'Хэрэглэгч олдсонгүй'); end if;
  if public._needs_pin(m.role) then
    if m.locked_until > now() then
      return jsonb_build_object('error', 'Олон удаа буруу оруулсан тул 15 минут хүлээнэ үү');
    end if;
    if m.pin_hash <> extensions.crypt(coalesce(p_pin, ''), m.pin_hash) then
      update public.members set failed = case when failed >= 4 then 0 else failed + 1 end,
        locked_until = case when failed >= 4 then now() + interval '15 minutes' end where id = m.id;
      return jsonb_build_object('error', 'ПИН код буруу байна');
    end if;
  end if;
  update public.members set failed = 0, locked_until = null where id = m.id;
  delete from public.sessions where expires_at < now();
  t := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.sessions values (public._hash(t), m.id, now() + interval '90 days');
  return jsonb_build_object('token', t);
end $$;

revoke execute on function _needs_pin(text) from public, anon, authenticated;
