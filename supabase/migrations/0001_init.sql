-- 남은 길: 1단계 DB 구조 (초안, 아직 실제 Supabase 프로젝트에 적용해 보지 않음)
-- 원칙: 게임 상태를 바꾸는 쓰기는 서버 함수(service role)만 한다. 플레이어는 자기 파티의 데이터를 읽기만 한다.

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  name text not null default '남은 길',
  -- 두 사람이 함께 쓰는 은신처: 공용 저장고(stash), 시설(facilities), 설계도(blueprints), 작업대 작업(workbench), 보관대(rack).
  -- 게임 규칙 코드의 Shelter 타입과 같은 모양
  shelter jsonb not null default '{"stash": {}, "facilities": {}, "blueprints": ["pipe_spear", "padded_jacket"], "workbench": null, "rack": []}'::jsonb,
  -- 동시에 두 곳에서 은신처를 고칠 때 덮어쓰기를 막는 버전 번호 (낙관적 잠금)
  shelter_version integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.party_members (
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('p1', 'p2')),
  primary key (party_id, user_id),
  unique (party_id, slot)
);

-- 캐릭터 상태는 1단계에서는 jsonb로 통째로 저장한다 (게임 규칙 코드의 Character 타입과 같은 모양).
-- 개인 가방은 없다: 물건은 모두 parties.shelter의 공용 저장고에 있다
create table public.characters (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.expeditions (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.parties(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  zone_id text not null,
  mode text not null check (mode in ('explore', 'hunt')),
  -- 작전: 교전(fight), 신중(careful), 은신(stealth)
  stance text not null default 'careful' check (stance in ('fight', 'careful', 'stealth')),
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

-- 실시간 원정 기록: 원정 출발 서버 함수가 결과를 미리 계산해 한 줄씩 넣는다.
-- 읽기 정책이 reveal_at <= now() 인 줄만 보여 주므로, 앞으로 일어날 일은 미리 볼 수 없다.
create table public.expedition_events (
  id bigint generated always as identity primary key,
  expedition_id uuid not null references public.expeditions(id) on delete cascade,
  party_id uuid not null references public.parties(id) on delete cascade,
  reveal_at timestamptz not null,
  kind text not null,
  text text not null
);
create index expedition_events_reveal on public.expedition_events (expedition_id, reveal_at);

-- 출발 때 미리 계산한 원정 결과 (서버만 읽는다. 플레이어 읽기 정책 없음)
create table public.expedition_outcomes (
  expedition_id uuid primary key references public.expeditions(id) on delete cascade,
  result jsonb not null,
  character_state jsonb not null
);

-- 작업대 제작·수리·강화가 끝나면 남는 작업 일지
create table public.craft_notes (
  id text primary key,
  party_id uuid not null references public.parties(id) on delete cascade,
  maker_id uuid not null references public.characters(id) on delete cascade,
  target_id uuid not null references public.characters(id) on delete cascade,
  kind text not null check (kind in ('craft', 'repair', 'upgrade')),
  title text not null,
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
alter table public.craft_notes enable row level security;
alter table public.expedition_events enable row level security;
alter table public.expedition_outcomes enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "party read" on public.parties for select using (public.is_party_member(id));
create policy "members read" on public.party_members for select using (public.is_party_member(party_id));
create policy "characters read" on public.characters for select using (public.is_party_member(party_id));
create policy "expeditions read" on public.expeditions for select using (public.is_party_member(party_id));
create policy "reports read" on public.reports for select using (public.is_party_member(party_id));
create policy "shelter log read" on public.shelter_log for select using (public.is_party_member(party_id));
create policy "craft notes read" on public.craft_notes for select using (public.is_party_member(party_id));
create policy "expedition events revealed" on public.expedition_events for select
  using (public.is_party_member(party_id) and reveal_at <= now());
-- 푸시 구독은 본인 것만 등록·삭제
create policy "own push subs" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 원정 정산을 한 번에 기록한다: 저장고, 캐릭터, 보고서, 기록, 원정 상태가 모두 들어가거나 하나도 안 들어간다.
-- 저장고 버전이 읽었을 때와 다르면(그사이 동료가 요리하거나 시설을 지었으면) 'shelter_conflict'를 내고,
-- 서버 함수가 저장고를 다시 읽어 계산한 뒤 재시도한다. service role만 호출한다.
create or replace function public.settle_expedition(
  p_expedition_id uuid,
  p_party_id uuid,
  p_character_id uuid,
  p_character_state jsonb,
  p_shelter jsonb,
  p_shelter_version integer,
  p_result jsonb,
  p_narration text,
  p_narrator text,
  p_log text
) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.parties
     set shelter = p_shelter, shelter_version = shelter_version + 1
   where id = p_party_id and shelter_version = p_shelter_version;
  if not found then
    raise exception 'shelter_conflict';
  end if;

  update public.characters set state = p_character_state, updated_at = now() where id = p_character_id;

  insert into public.reports (party_id, expedition_id, character_id, result, narration, narrator)
  values (p_party_id, p_expedition_id, p_character_id, p_result, p_narration, p_narrator);

  insert into public.shelter_log (party_id, text) values (p_party_id, p_log);

  update public.expeditions set status = 'resolved' where id = p_expedition_id;
end;
$$;
revoke all on function public.settle_expedition from public, anon, authenticated;

-- 실시간 갱신(원정 귀환, 저장고 기록, 공용 저장고)을 받을 테이블
alter publication supabase_realtime add table public.reports, public.expeditions, public.shelter_log, public.characters, public.parties, public.craft_notes;

-- 원정 정산 함수 예약 실행 (5분마다). 프로젝트 URL과 키를 넣은 뒤 SQL 편집기에서 따로 실행한다.
-- select cron.schedule('resolve-expeditions', '*/5 * * * *', $$
--   select net.http_post(
--     url := 'https://<프로젝트-ref>.supabase.co/functions/v1/resolve-expeditions',
--     headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
--   );
-- $$);
