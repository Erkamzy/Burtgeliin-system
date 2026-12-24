-- Ажлууд: хаана, хэзээ, хэн, юу хийх. Бүх ажилтан харж, нэмж, засна. Устгахыг зөвхөн админ эсвэл нэмсэн хүн нь хийнэ.
create table jobs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  day date,
  note text not null default '' check (length(note) <= 4000),
  starred boolean not null default false,
  assignee_id uuid references members,
  done_at timestamptz,
  done_by uuid references members,
  created_by uuid not null references members,
  created_at timestamptz not null default now()
);
create index jobs_open on jobs (day) where done_at is null;

create table job_steps (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references jobs on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index job_steps_job on job_steps (job_id, created_at);

-- Ажлыг устгасан ч гаралтын түүх, ажлын нэр (event) үлдэнэ.
alter table loans add column job_id uuid references jobs on delete set null;
create index loans_job on loans (job_id) where job_id is not null;

alter table jobs enable row level security;
alter table job_steps enable row level security;
revoke all on jobs, job_steps from public, anon, authenticated;

-- Ажилтанд тухайн ажлын төхөөрөмжөөс зөвхөн өөрийн хариуцсан нь харагдана.
create function list_jobs(p_token text, p_done boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  return jsonb_build_object(
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by name), '[]') from public.members where active),
    'jobs', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
      select j.id, j.title, j.day, j.note, j.starred, j.assignee_id, a.name as assignee, j.done_at, d.name as done_by,
             j.created_at, j.created_by as created_by_id, cb.name as created_by,
             (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'done', s.done) order by s.created_at), '[]')
                from public.job_steps s where s.job_id = j.id) as steps,
             (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'code', e.code, 'name', e.name, 'unit', e.unit, 'qty', l.qty,
                       'member', lm.name, 'returned', l.returned_at is not null) order by e.code, l.taken_at), '[]')
                from public.loans l join public.equipment e on e.id = l.equipment_id join public.members lm on lm.id = l.member_id
               where l.job_id = j.id and (m.role = 'admin' or l.member_id = m.id)) as loans
        from public.jobs j join public.members cb on cb.id = j.created_by
        left join public.members a on a.id = j.assignee_id left join public.members d on d.id = j.done_by
       where (j.done_at is not null) = coalesce(p_done, false)
       order by j.done_at desc nulls last, j.day nulls last, j.created_at limit 500) x));
end $$;

-- p дотор ирсэн талбарыг л өөрчилнө: хоёр хүн зэрэг засахад бие биенийхээ өөрчлөлтийг дарахгүй.
create function save_job(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); v uuid := nullif(p->>'id', '')::uuid;
  who uuid := nullif(p->>'assignee_id', '')::uuid; d boolean := coalesce((p->>'done')::boolean, false);
begin
  if (v is null or p ? 'title') and trim(coalesce(p->>'title', '')) = '' then raise exception 'Ажлын нэрээ бичнэ үү'; end if;
  if length(trim(p->>'title')) > 120 then raise exception 'Ажлын нэр хэт урт байна'; end if;
  if length(p->>'note') > 4000 then raise exception 'Тэмдэглэл хэт урт байна'; end if;
  if who is not null and not exists (select 1 from public.members where id = who and active) then raise exception 'Хариуцах хүн олдсонгүй'; end if;
  if v is null then
    insert into public.jobs (title, day, note, starred, assignee_id, created_by)
      values (trim(p->>'title'), nullif(p->>'day', '')::date, coalesce(p->>'note', ''), coalesce((p->>'starred')::boolean, false), who, m.id)
      returning id into v;
  else
    update public.jobs j set
      title = case when p ? 'title' then trim(p->>'title') else j.title end,
      day = case when p ? 'day' then nullif(p->>'day', '')::date else j.day end,
      note = case when p ? 'note' then coalesce(p->>'note', '') else j.note end,
      starred = case when p ? 'starred' then coalesce((p->>'starred')::boolean, false) else j.starred end,
      assignee_id = case when p ? 'assignee_id' then who else j.assignee_id end,
      done_at = case when p ? 'done' then case when d then coalesce(j.done_at, now()) end else j.done_at end,
      done_by = case when p ? 'done' then case when d then coalesce(j.done_by, m.id) end else j.done_by end
     where j.id = v;
    if not found then raise exception 'Ажил олдсонгүй. Өөр хүн устгасан байж магадгүй'; end if;
  end if;
  return v;
end $$;

create function delete_job(p_token text, p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if j.id is null then raise exception 'Ажил олдсонгүй'; end if;
  if m.role <> 'admin' and j.created_by <> m.id then raise exception 'Ажлыг зөвхөн админ эсвэл нэмсэн хүн нь устгана'; end if;
  delete from public.jobs where id = p_job;
end $$;

create function save_step(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); v uuid := nullif(p->>'id', '')::uuid; jb uuid := nullif(p->>'job_id', '')::uuid;
begin
  if (v is null or p ? 'title') and trim(coalesce(p->>'title', '')) = '' then raise exception 'Алхмаа бичнэ үү'; end if;
  if length(trim(p->>'title')) > 200 then raise exception 'Алхам хэт урт байна'; end if;
  if v is null then
    if not exists (select 1 from public.jobs where id = jb) then raise exception 'Ажил олдсонгүй'; end if;
    insert into public.job_steps (job_id, title) values (jb, trim(p->>'title')) returning id into v;
  else
    update public.job_steps s set
      title = case when p ? 'title' then trim(p->>'title') else s.title end,
      done = case when p ? 'done' then coalesce((p->>'done')::boolean, false) else s.done end
     where s.id = v;
    if not found then raise exception 'Алхам олдсонгүй'; end if;
  end if;
  return v;
end $$;

create function delete_step(p_token text, p_step uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  delete from public.job_steps where id = p_step;
end $$;

-- issue: гаралтыг ажилтай холбоно. Хуучин апп p_job илгээхгүй тул хэвээр ажиллана.
drop function issue(text, jsonb, uuid, text, date, boolean);
create function issue(p_token text, p_items jsonb, p_member uuid, p_event text default '', p_due date default null, p_custody boolean default false, p_job uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); r record; e public.equipment; free numeric; n int := 0; c boolean := coalesce(p_custody, false);
  jb uuid := case when not coalesce(p_custody, false) then p_job end; ev text := trim(coalesce(p_event, ''));
begin
  if not m.can_issue then raise exception 'Төхөөрөмжийг зөвхөн нярав гаргана'; end if;
  if not exists (select 1 from public.members where id = p_member and active) then raise exception 'Хариуцах хүнээ сонгоно уу'; end if;
  if jb is not null then
    if not exists (select 1 from public.jobs where id = jb) then raise exception 'Ажил олдсонгүй. Дахин сонгоно уу'; end if;
    if ev = '' then select title into ev from public.jobs where id = jb; end if;
  end if;
  if not c and ev = '' then raise exception 'Ажлын нэрээ бичнэ үү'; end if;
  if not c and p_due is null then raise exception 'Буцаах өдрөө сонгоно уу'; end if;
  if not c and p_due < public._today() then raise exception 'Буцаах өдөр өнгөрсөн байна'; end if;
  for r in select (i->>'id')::uuid as id, sum((i->>'qty')::numeric) as qty
             from jsonb_array_elements(p_items) i group by 1 order by 1 loop
    select * into e from public.equipment where id = r.id for update;
    if e.id is null or not e.active or not e.loanable then raise exception 'Энэ төхөөрөмжийг авах боломжгүй'; end if;
    if r.qty is null or r.qty <= 0 then raise exception 'Тоо буруу байна: %', e.name; end if;
    free := e.total - e.broken - public._out(e.id);
    if r.qty > free then raise exception '% үлдэгдэл хүрэлцэхгүй байна. Боломжит: % %', e.name, greatest(free, 0), e.unit; end if;
    insert into public.loans (equipment_id, member_id, qty, event, due_on, custody, issued_by, job_id)
      values (e.id, p_member, r.qty, ev, case when not c then p_due end, c, m.id, jb);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Төхөөрөмж сонгоогүй байна'; end if;
  return n;
end $$;

-- give_back: хэсэгчлэн буцаахад хуваагдсан мөр ажлаа алдахгүй.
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
    insert into public.loans (equipment_id, member_id, qty, event, taken_at, returned_at, returned_by, broken_qty, due_on, custody, issued_by, moved_from, moved_by, moved_at, job_id)
      values (l.equipment_id, l.member_id, p_qty, l.event, l.taken_at, now(), m.id, p_broken, l.due_on, l.custody, l.issued_by, l.moved_from, l.moved_by, l.moved_at, l.job_id);
  else
    update public.loans set returned_at = now(), returned_by = m.id, broken_qty = p_broken where id = l.id;
  end if;
  update public.equipment set broken = broken + p_broken where id = l.equipment_id;
end $$;

revoke execute on function list_jobs(text, boolean), save_job(text, jsonb), delete_job(text, uuid), save_step(text, jsonb), delete_step(text, uuid),
  issue(text, jsonb, uuid, text, date, boolean, uuid) from public, anon, authenticated;
grant execute on function list_jobs(text, boolean), save_job(text, jsonb), delete_job(text, uuid), save_step(text, jsonb), delete_step(text, uuid),
  issue(text, jsonb, uuid, text, date, boolean, uuid) to anon;
