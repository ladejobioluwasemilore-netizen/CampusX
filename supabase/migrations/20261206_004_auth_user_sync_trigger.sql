-- ============================================================================
-- CAMPUS X 2.0 — AUTOMATIC AUTH -> PROFILE / WALLET / ADMIN ROLE SYNC TRIGGER
-- ============================================================================

-- Ensure both platform owner emails are allowlisted as SUPER_ADMIN
insert into public.admin_allowlist (handle, title, assigned_role, verified_email, is_active)
values
  ('Jossy08', 'CEO & Front-end Developer', 'SUPER_ADMIN', 'progjossytech@gmail.com', true),
  ('AdekunleAdmin', 'Platform Administrator', 'SUPER_ADMIN', 'adekunlemichael2008@gmail.com', true)
on conflict (handle) do update set
  assigned_role = excluded.assigned_role,
  verified_email = excluded.verified_email,
  is_active = true;

create or replace function public.handle_auth_user_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_full_name text;
  v_username text;
  v_avatar text;
  v_campus text;
  v_allow record;
  v_role_id uuid;
  v_perm text;
  v_all_perms text[] := array[
    'MANAGE_ADMINS','MANAGE_USERS','MANAGE_MARKETS','RESOLVE_MARKETS',
    'APPROVE_SETTLEMENT','MANAGE_FINANCE','MANAGE_RISK','MANAGE_SPORTS',
    'MANAGE_ANNOUNCEMENTS','VIEW_SYSTEM_HEALTH','VIEW_AUDIT_LOGS'
  ];
begin
  if new.email is null then
    return new;
  end if;

  v_email := lower(new.email);
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'name'), ''),
    split_part(v_email, '@', 1)
  );
  v_username := case
    when (new.raw_user_meta_data->>'username') ~ '^[a-zA-Z0-9_]{3,32}$'
      then new.raw_user_meta_data->>'username'
    else null
  end;
  v_avatar := nullif(trim(new.raw_user_meta_data->>'avatar_url'), '');
  v_campus := coalesce(nullif(trim(new.raw_user_meta_data->>'campus'), ''), 'FUNAAB');

  -- 1. Sync profile (ignore username collision safely by falling back to null)
  begin
    insert into public.profiles (id, email, full_name, username, avatar_url, campus, last_login_at)
    values (new.id, v_email, v_full_name, v_username, v_avatar, v_campus, now())
    on conflict (id) do update set
      email = excluded.email,
      full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name),
      username = coalesce(public.profiles.username, excluded.username),
      avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
      last_login_at = now(),
      updated_at = now();
  exception when unique_violation then
    insert into public.profiles (id, email, full_name, avatar_url, campus, last_login_at)
    values (new.id, v_email, v_full_name, v_avatar, v_campus, now())
    on conflict (id) do update set
      email = excluded.email,
      last_login_at = now(),
      updated_at = now();
  end;

  -- 2. Ensure wallet exists
  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  -- 3. Sync admin roles if email is confirmed and in admin_allowlist
  if new.email_confirmed_at is not null then
    for v_allow in
      select * from public.admin_allowlist
      where is_active = true
        and (verified_user_id = new.id or lower(verified_email) = v_email)
    loop
      update public.admin_allowlist
      set verified_user_id = new.id, updated_at = now()
      where id = v_allow.id and verified_user_id is null;

      insert into public.admin_roles (user_id, role_code, role_title, status)
      values (new.id, v_allow.assigned_role, v_allow.title, 'ACTIVE')
      on conflict (user_id, role_code) do update set status = 'ACTIVE'
      returning id into v_role_id;

      if v_allow.assigned_role = 'SUPER_ADMIN' then
        foreach v_perm in array v_all_perms loop
          insert into public.admin_permissions (admin_role_id, permission)
          values (v_role_id, v_perm)
          on conflict do nothing;
        end loop;
      end if;
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_sync on auth.users;
create trigger on_auth_user_sync
  after insert or update of email_confirmed_at, raw_user_meta_data, last_sign_in_at
  on auth.users
  for each row
  execute function public.handle_auth_user_sync();
