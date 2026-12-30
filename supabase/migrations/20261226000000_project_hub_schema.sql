-- Project Hub: multi-tenant schema with row-level security.
-- Organization → Teams → Projects → Status columns → Tasks → Subtasks / Comments.
-- Every row belongs to one organization; a user sees only the organizations they are a member of.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- types
create type public.org_role as enum ('owner', 'admin', 'manager', 'lead', 'member', 'guest');
create type public.priority as enum ('urgent', 'high', 'medium', 'low');
create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'archived');

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  title text not null default '',
  color text not null default '#8A5BFF',
  avatar_url text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- organizations
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  gamification_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.memberships (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- ---------------------------------------------------------------- teams
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '',
  color text not null default '#8A5BFF',
  lead_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index teams_org_idx on public.teams (org_id);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  primary key (team_id, user_id)
);
create index team_members_user_idx on public.team_members (user_id);

-- ---------------------------------------------------------------- projects
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  owner_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  status public.project_status not null default 'planning',
  priority public.priority not null default 'medium',
  color text not null default '#8A5BFF',
  icon text not null default '📁',
  start_date date,
  due_date date,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (due_date is null or start_date is null or due_date >= start_date)
);
create index projects_org_idx on public.projects (org_id);
create index projects_team_idx on public.projects (team_id);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id);

create table public.status_columns (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null default '#94A3B8',
  position int not null default 0,
  wip_limit int check (wip_limit is null or wip_limit > 0),
  is_done boolean not null default false
);
create index status_columns_project_idx on public.status_columns (project_id, position);

-- ---------------------------------------------------------------- tasks
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  status_id uuid not null references public.status_columns (id),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 250),
  priority public.priority not null default 'medium',
  start_date date,
  due_date date,
  estimate_hours numeric(6, 1) check (estimate_hours is null or estimate_hours >= 0),
  spent_hours numeric(6, 1) check (spent_hours is null or spent_hours >= 0),
  tags text[] not null default '{}',
  attachments int not null default 0 check (attachments >= 0),
  position double precision not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index tasks_project_status_idx on public.tasks (project_id, status_id, position);
create index tasks_org_due_idx on public.tasks (org_id, due_date);

create table public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  primary key (task_id, user_id)
);
create index task_assignees_user_idx on public.task_assignees (user_id);

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  position int not null default 0
);
create index subtasks_task_idx on public.subtasks (task_id, position);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index comments_task_idx on public.comments (task_id, created_at);

-- ---------------------------------------------------------------- activity, notifications
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null default auth.uid(),
  verb text not null,
  target text not null default '',
  detail text,
  created_at timestamptz not null default now()
);
create index activities_org_idx on public.activities (org_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------- gamification
-- XP is written only by the task-completion trigger below, never by clients.
create table public.reward_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  reason text not null,
  xp int not null check (xp > 0),
  created_at timestamptz not null default now(),
  unique (task_id, user_id)
);
create index reward_events_user_idx on public.reward_events (org_id, user_id);

create table public.team_goals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null,
  target int not null check (target > 0),
  since date not null default current_date
);

-- ================================================================ helpers
-- security definer so policies can read memberships without recursing into its own RLS.
create function public.org_role_of(p_org uuid)
returns public.org_role
language sql stable security definer set search_path = ''
as $$
  select m.role from public.memberships m where m.org_id = p_org and m.user_id = auth.uid()
$$;

create function public.is_member(p_org uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.memberships m where m.org_id = p_org and m.user_id = auth.uid())
$$;

-- true when the caller's role is at least `p_min` (owner > admin > manager > lead > member > guest)
create function public.has_role(p_org uuid, p_min public.org_role)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select array_position(array['owner','admin','manager','lead','member','guest']::public.org_role[], m.role)
            <= array_position(array['owner','admin','manager','lead','member','guest']::public.org_role[], p_min)
       from public.memberships m where m.org_id = p_org and m.user_id = auth.uid()),
    false)
$$;

-- two users share an organization (to read each other's profile)
create function public.shares_org(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships a join public.memberships b on a.org_id = b.org_id
    where a.user_id = auth.uid() and b.user_id = p_user)
$$;

-- child rows copy their parent's org_id, so a client can't file a row under another organization
create function public.inherit_org()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  case tg_table_name
    when 'status_columns', 'tasks', 'project_members' then
      select p.org_id into new.org_id from public.projects p where p.id = new.project_id;
    when 'task_assignees', 'subtasks', 'comments' then
      select t.org_id into new.org_id from public.tasks t where t.id = new.task_id;
    when 'team_members' then
      select t.org_id into new.org_id from public.teams t where t.id = new.team_id;
  end case;
  if new.org_id is null then
    raise exception 'parent row not found';
  end if;
  return new;
end
$$;

create trigger status_columns_org before insert or update on public.status_columns for each row execute function public.inherit_org();
create trigger tasks_org before insert or update on public.tasks for each row execute function public.inherit_org();
create trigger project_members_org before insert or update on public.project_members for each row execute function public.inherit_org();
create trigger task_assignees_org before insert or update on public.task_assignees for each row execute function public.inherit_org();
create trigger subtasks_org before insert or update on public.subtasks for each row execute function public.inherit_org();
create trigger comments_org before insert or update on public.comments for each row execute function public.inherit_org();
create trigger team_members_org before insert or update on public.team_members for each row execute function public.inherit_org();

-- a task's column must belong to the task's project
create function public.check_task_status()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.status_columns s where s.id = new.status_id and s.project_id = new.project_id) then
    raise exception 'status column does not belong to this project';
  end if;
  return new;
end
$$;
create trigger tasks_status_check before insert or update of status_id, project_id on public.tasks
  for each row execute function public.check_task_status();

-- ================================================================ XP on completion
-- Same rule as the front end: urgent 30, high 20, medium 15, low 10, +10 when done by the due date.
-- Paid once per (task, assignee); moving a task out of Done keeps completed_at cleared and pays nothing again.
create function public.on_task_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_done boolean;
begin
  select s.is_done into v_done from public.status_columns s where s.id = new.status_id;

  if v_done and (tg_op = 'INSERT' or new.status_id is distinct from old.status_id) then
    new.completed_at := coalesce(new.completed_at, now());
  elsif not v_done then
    new.completed_at := null;
  end if;
  return new;
end
$$;
create trigger tasks_completion before insert or update of status_id on public.tasks
  for each row execute function public.on_task_status_change();

create function public.award_xp()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_base int;
  v_early boolean;
  v_enabled boolean;
begin
  if new.completed_at is null or (tg_op = 'UPDATE' and old.completed_at is not null) then
    return null;
  end if;
  select o.gamification_enabled into v_enabled from public.organizations o where o.id = new.org_id;
  if not v_enabled then
    return null;
  end if;
  v_base := case new.priority when 'urgent' then 30 when 'high' then 20 when 'medium' then 15 else 10 end;
  v_early := new.due_date is not null and new.completed_at::date <= new.due_date;

  insert into public.reward_events (org_id, user_id, task_id, reason, xp)
  select new.org_id, a.user_id, new.id,
         case when v_early then 'Completed before due date' else 'Completed task' end,
         v_base + case when v_early then 10 else 0 end
  from public.task_assignees a
  where a.task_id = new.id
  on conflict (task_id, user_id) do nothing;

  insert into public.activities (org_id, project_id, task_id, actor_id, verb, target)
  values (new.org_id, new.project_id, new.id, auth.uid(), 'completed', new.title);
  return null;
end
$$;
create trigger tasks_award_xp after insert or update on public.tasks
  for each row execute function public.award_xp();

-- ================================================================ sign-up and org creation
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)));
  return new;
end
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Creates an organization with the caller as owner. The only way to make an org from the client.
create function public.create_organization(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into public.organizations (name) values (p_name) returning id into v_org;
  insert into public.memberships (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  return v_org;
end
$$;

-- Creates a project with the default Backlog → Done columns.
create function public.create_project_with_columns(
  p_org uuid, p_name text, p_description text default '', p_team uuid default null,
  p_priority public.priority default 'medium', p_color text default '#8A5BFF', p_icon text default '📁',
  p_start date default current_date, p_due date default null)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_project uuid;
begin
  insert into public.projects (org_id, team_id, owner_id, name, description, priority, color, icon, start_date, due_date, status)
  values (p_org, p_team, auth.uid(), p_name, p_description, p_priority, p_color, p_icon, p_start, p_due, 'planning')
  returning id into v_project;

  insert into public.status_columns (project_id, org_id, name, color, position, wip_limit, is_done) values
    (v_project, p_org, 'Backlog', '#94A3B8', 0, null, false),
    (v_project, p_org, 'To Do', '#6366F1', 1, null, false),
    (v_project, p_org, 'In Progress', '#F59E0B', 2, 4, false),
    (v_project, p_org, 'In Review', '#8B5CF6', 3, 3, false),
    (v_project, p_org, 'Done', '#10B981', 4, null, true);

  insert into public.project_members (project_id, user_id, org_id) values (v_project, auth.uid(), p_org);
  return v_project;
end
$$;

-- ================================================================ row-level security
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.status_columns enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.subtasks enable row level security;
alter table public.comments enable row level security;
alter table public.activities enable row level security;
alter table public.notifications enable row level security;
alter table public.reward_events enable row level security;
alter table public.team_goals enable row level security;

-- profiles: yours, and those of people in your organizations
create policy "profiles read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_org(id));
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- organizations: members read; admins update; owners delete; created only through create_organization()
create policy "orgs read" on public.organizations for select to authenticated using (public.is_member(id));
create policy "orgs update" on public.organizations for update to authenticated
  using (public.has_role(id, 'admin')) with check (public.has_role(id, 'admin'));
create policy "orgs delete" on public.organizations for delete to authenticated using (public.has_role(id, 'owner'));

-- memberships: members see the roster; admins add, change and remove (owners only touch owners); anyone may leave
create policy "members read" on public.memberships for select to authenticated using (public.is_member(org_id));
create policy "members insert" on public.memberships for insert to authenticated
  with check (public.has_role(org_id, 'admin') and (role <> 'owner' or public.has_role(org_id, 'owner')));
create policy "members update" on public.memberships for update to authenticated
  using (public.has_role(org_id, 'admin') and (role <> 'owner' or public.has_role(org_id, 'owner')))
  with check (public.has_role(org_id, 'admin') and (role <> 'owner' or public.has_role(org_id, 'owner')));
create policy "members delete" on public.memberships for delete to authenticated
  using (user_id = (select auth.uid()) or (public.has_role(org_id, 'admin') and (role <> 'owner' or public.has_role(org_id, 'owner'))));

-- teams: members read; managers write
create policy "teams read" on public.teams for select to authenticated using (public.is_member(org_id));
create policy "teams write" on public.teams for all to authenticated
  using (public.has_role(org_id, 'manager')) with check (public.has_role(org_id, 'manager'));
create policy "team members read" on public.team_members for select to authenticated using (public.is_member(org_id));
create policy "team members write" on public.team_members for all to authenticated
  using (public.has_role(org_id, 'lead')) with check (public.has_role(org_id, 'lead'));

-- projects: members read; managers create and edit; admins delete
create policy "projects read" on public.projects for select to authenticated using (public.is_member(org_id));
create policy "projects insert" on public.projects for insert to authenticated with check (public.has_role(org_id, 'manager'));
create policy "projects update" on public.projects for update to authenticated
  using (public.has_role(org_id, 'manager') or owner_id = (select auth.uid()))
  with check (public.has_role(org_id, 'manager') or owner_id = (select auth.uid()));
create policy "projects delete" on public.projects for delete to authenticated using (public.has_role(org_id, 'admin'));

create policy "project members read" on public.project_members for select to authenticated using (public.is_member(org_id));
create policy "project members write" on public.project_members for all to authenticated
  using (public.has_role(org_id, 'manager')) with check (public.has_role(org_id, 'manager'));

-- columns: members read; leads and up shape the board (WIP limits, new columns)
create policy "columns read" on public.status_columns for select to authenticated using (public.is_member(org_id));
create policy "columns write" on public.status_columns for all to authenticated
  using (public.has_role(org_id, 'lead')) with check (public.has_role(org_id, 'lead'));

-- tasks and their parts: members read and write; guests read only
create policy "tasks read" on public.tasks for select to authenticated using (public.is_member(org_id));
create policy "tasks insert" on public.tasks for insert to authenticated with check (public.has_role(org_id, 'member'));
create policy "tasks update" on public.tasks for update to authenticated
  using (public.has_role(org_id, 'member')) with check (public.has_role(org_id, 'member'));
create policy "tasks delete" on public.tasks for delete to authenticated
  using (public.has_role(org_id, 'lead') or created_by = (select auth.uid()));

create policy "assignees read" on public.task_assignees for select to authenticated using (public.is_member(org_id));
create policy "assignees write" on public.task_assignees for all to authenticated
  using (public.has_role(org_id, 'member')) with check (public.has_role(org_id, 'member'));

create policy "subtasks read" on public.subtasks for select to authenticated using (public.is_member(org_id));
create policy "subtasks write" on public.subtasks for all to authenticated
  using (public.has_role(org_id, 'member')) with check (public.has_role(org_id, 'member'));

-- comments: guests may comment too; you edit or delete only your own (leads may delete any)
create policy "comments read" on public.comments for select to authenticated using (public.is_member(org_id));
create policy "comments insert" on public.comments for insert to authenticated
  with check (public.is_member(org_id) and author_id = (select auth.uid()));
create policy "comments update" on public.comments for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "comments delete" on public.comments for delete to authenticated
  using (author_id = (select auth.uid()) or public.has_role(org_id, 'lead'));

-- activity: members read; members append as themselves
create policy "activity read" on public.activities for select to authenticated using (public.is_member(org_id));
create policy "activity insert" on public.activities for insert to authenticated
  with check (public.is_member(org_id) and actor_id = (select auth.uid()));

-- notifications: your own only
create policy "notifications read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "notifications update" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications insert" on public.notifications for insert to authenticated
  with check (public.is_member(org_id) and public.shares_org(user_id));

-- XP: read-only for members (written by the trigger)
create policy "rewards read" on public.reward_events for select to authenticated using (public.is_member(org_id));

create policy "goals read" on public.team_goals for select to authenticated using (public.is_member(org_id));
create policy "goals write" on public.team_goals for all to authenticated
  using (public.has_role(org_id, 'manager')) with check (public.has_role(org_id, 'manager'));

-- helper functions are for policies and the app, not for anonymous visitors
revoke execute on function public.org_role_of(uuid), public.is_member(uuid), public.has_role(uuid, public.org_role),
  public.shares_org(uuid), public.create_organization(text),
  public.create_project_with_columns(uuid, text, text, uuid, public.priority, text, text, date, date) from public, anon;
grant execute on function public.org_role_of(uuid), public.is_member(uuid), public.has_role(uuid, public.org_role),
  public.shares_org(uuid), public.create_organization(text),
  public.create_project_with_columns(uuid, text, text, uuid, public.priority, text, text, date, date) to authenticated;
revoke execute on function public.inherit_org(), public.check_task_status(), public.on_task_status_change(),
  public.award_xp(), public.handle_new_user() from public, anon, authenticated;

-- live board updates for everyone looking at the same project
alter publication supabase_realtime add table public.tasks, public.status_columns, public.comments, public.subtasks, public.task_assignees;
