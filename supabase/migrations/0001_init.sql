-- 남은 길: 1단계 DB 구조 (초안, 아직 실제 Supabase 프로젝트에 적용해 보지 않음)
-- 원칙: 게임 상태를 바꾸는 쓰기는 서버 함수(service role)만 한다. 플레이어는 자기 파티의 데이터를 읽기만 한다.

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  name text not null default '남은 길',
  created_at timestamptz not null default now()
);

create table public.party_members (
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('p1', 'p2')),
  primary key (party_id, user_id),
  unique (party_id, slot)
);

-- 캐릭터 상태와 가방은 1단계에서는 jsonb로 통째로 저장한다 (게임 규칙 코드의 Character, Inventory 타입과 같은 모양)
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  state jsonb not null,
  inventory jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.expeditions (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  zone_id text not null,
  mode text not null check (mode in ('explore', 'hunt')),
  duration_hours int not null check (duration_hours in (1, 2, 4, 8)),
  rations text[] not null default '{}',
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'resolving', 'resolved'))
);

-- 캐릭터당 진행 중인 원정은 하나뿐
create unique index expeditions_one_active_per_character
  on public.expeditions (character_id) where status in ('active', 'resolving');
create index expeditions_due on public.expeditions (ends_at) where status = 'active';

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  expedition_id uuid not null unique references public.expeditions(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  result jsonb not null,
  narration text not null,
  narrator text not null check (narrator in ('llm', 'template')),
  created_at timestamptz not null default now()
);

create table public.shelter_log (
  id bigint generated always as identity primary key,
  party_id uuid not null references public.parties(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  keys jsonb not null,
  created_at timestamptz not null default now()
);

-- 읽기 권한: 같은 파티 멤버만
create or replace function public.is_party_member(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.party_members where party_id = p and user_id = auth.uid());
$$;

alter table public.parties enable row level security;
alter table public.party_members enable row level security;
alter table public.characters enable row level security;
alter table public.expeditions enable row level security;
alter table public.reports enable row level security;
alter table public.shelter_log enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "party read" on public.parties for select using (public.is_party_member(id));
create policy "members read" on public.party_members for select using (public.is_party_member(party_id));
create policy "characters read" on public.characters for select using (public.is_party_member(party_id));
create policy "expeditions read" on public.expeditions for select using (public.is_party_member(party_id));
create policy "reports read" on public.reports for select using (public.is_party_member(party_id));
create policy "shelter log read" on public.shelter_log for select using (public.is_party_member(party_id));
-- 푸시 구독은 본인 것만 등록·삭제
create policy "own push subs" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 실시간 갱신(원정 귀환, 저장고 기록)을 받을 테이블
alter publication supabase_realtime add table public.reports, public.expeditions, public.shelter_log, public.characters;

-- 원정 정산 함수 예약 실행 (5분마다). 프로젝트 URL과 키를 넣은 뒤 SQL 편집기에서 따로 실행한다.
-- select cron.schedule('resolve-expeditions', '*/5 * * * *', $$
--   select net.http_post(
--     url := 'https://<프로젝트-ref>.supabase.co/functions/v1/resolve-expeditions',
--     headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
--   );
-- $$);
