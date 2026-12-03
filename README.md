# 남은 길

두 친구가 휴대폰과 크롬에서 몇 달 동안 함께 키워 가는 비동기 생존 텍스트 RPG입니다.
재난 이후의 산티아고 순례길에서, 의무병 겸 요리사와 정비공 겸 수색자가 버려진 와이너리 지하 저장고를 거점으로 살아남습니다.

## 지금 상태: 1단계 진행 중

| 부분 | 상태 |
| --- | --- |
| 게임 규칙 (원정, 전리품, 부상, 요리, 치료, 성장, 휴식 보너스) | 완료, 단위 테스트 16개 통과 |
| 화면 (은신처, 원정, 가방, 일지) | 완료, **데모 모드**로 동작 (서버 없이 한 기기에 저장) |
| PWA (홈 화면 설치, 아이콘, 오프라인 캐시) | 완료 |
| DB 구조 (`supabase/migrations`) | 초안, 실제 프로젝트에 아직 적용 전 |
| 원정 정산과 Claude 서술 서버 함수 (`supabase/functions/resolve-expeditions`) | 초안, 타입 검사만 통과, 실제 실행 전 |
| 로그인, 두 사람 데이터 공유, 원정 출발·요리 서버 함수 | 다음 작업 |
| 웹 푸시 알림 | 다음 작업 |

## 데모 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. 오른쪽 위 버튼으로 두 캐릭터를 번갈아 조작하고,
아래 데모 막대의 `+1시간`, `+4시간`으로 시간을 빨리 감을 수 있습니다.

```bash
npm test          # 게임 규칙 단위 테스트
npm run build     # 타입 검사 + 배포용 빌드 (dist/)
```

## 구조

```
supabase/functions/_shared/game/   게임 규칙 (브라우저와 서버가 함께 쓰는 순수 TypeScript)
  content.ts       챕터 1 아이템, 지역, 레시피
  expedition.ts    원정 출발과 결과 계산 (원정 id로 시드를 고정해 결과가 항상 같음)
  cooking.ts       요리, 먹기, 치료
  progression.ts   경험치, 레벨, 휴식 보너스
  narration.ts     LLM에 넘길 세계관 규칙과 결과 데이터, 대체용 템플릿 서술
supabase/functions/resolve-expeditions/   끝난 원정 정산 + Claude 탐사 일지 (5분마다 예약 실행)
supabase/migrations/                      DB 테이블과 읽기 권한
src/                                      화면 (React + Vite PWA)
  demo/useDemoGame.ts                     데모 모드 저장소 (localStorage)
tests/                                    게임 규칙 테스트
```

## 설계 원칙

- **결과는 코드가 정하고, 이야기는 LLM이 쓴다.** 전리품과 피해는 `expedition.ts`가 계산하고, Claude는 그 결과를 서술만 합니다.
- Claude API 키는 서버 함수의 비밀 값으로만 둡니다. 브라우저 코드에는 넣지 않습니다.
- 서술이 실패하거나 거절되면 템플릿 서술로 대체해서 게임이 멈추지 않게 합니다.
- 상태를 바꾸는 쓰기는 서버 함수만 합니다. 플레이어는 자기 파티 데이터를 읽기만 합니다.

## 서술 모델

기본값은 `claude-opus-5-5`이고, 서버 함수의 `NARRATION_MODEL` 비밀 값으로 바꿀 수 있습니다
(`claude-sonnet-5-5`, `claude-haiku-5-5` 등). 1단계에서 같은 원정 결과로 모델별 일지를 비교한 뒤 정할 예정입니다.

## 기획서

전체 기획은 별도 기획서 문서에 있습니다: 세계관, 직업, 성장, 음식, NPC 세력, 은신처, 소통과 흔적, LLM 서술, 경제, 에셋, 개발 단계.
