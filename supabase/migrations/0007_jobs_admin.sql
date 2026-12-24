-- Ажил, алхмыг зөвхөн админ нэмж, засаж, устгана. Ажилтан харж, дууссаныг нь тэмдэглэнэ.
create or replace function save_job(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); v uuid := nullif(p->>'id', '')::uuid;
  who uuid := nullif(p->>'assignee_id', '')::uuid; d boolean := coalesce((p->>'done')::boolean, false);
begin
  if m.role <> 'admin' and (v is null or p - 'id' - 'done' <> '{}'::jsonb) then raise exception 'Ажлыг зөвхөн админ нэмж, засна'; end if;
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

create or replace function save_step(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); v uuid := nullif(p->>'id', '')::uuid; jb uuid := nullif(p->>'job_id', '')::uuid;
begin
  if m.role <> 'admin' and (v is null or p - 'id' - 'done' <> '{}'::jsonb) then raise exception 'Алхмыг зөвхөн админ нэмж, засна'; end if;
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

create or replace function delete_job(p_token text, p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token); j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if j.id is null then raise exception 'Ажил олдсонгүй'; end if;
  if m.role <> 'admin' then raise exception 'Ажлыг зөвхөн админ устгана'; end if;
  delete from public.jobs where id = p_job;
end $$;

create or replace function delete_step(p_token text, p_step uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.members := public._me(p_token);
begin
  if m.role <> 'admin' then raise exception 'Алхмыг зөвхөн админ хасна'; end if;
  delete from public.job_steps where id = p_step;
end $$;
