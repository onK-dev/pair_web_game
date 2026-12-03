// LLM 서술용 입력 만들기와, LLM을 못 쓸 때의 템플릿 서술.
// 원칙: 결과(숫자)는 코드가 정하고, 이야기는 LLM이 쓴다. LLM에는 결과 데이터만 넘기고 바꾸지 못하게 한다.

import { equipmentById, ITEMS, JOB_LABEL, STANCE_LABEL, zoneById } from "./content.ts";
import { gearName } from "./crafting.ts";
import { josa } from "./josa.ts";
import { createRng } from "./rng.ts";
import type { Character, Encounter, ExpeditionResult } from "./types.ts";

/** 시스템 프롬프트: 세계관 규칙. 바뀌지 않으므로 프롬프트 캐싱 대상이다 */
export const WORLD_BIBLE = `당신은 2인용 생존 텍스트 RPG "남은 길"의 서술자다.

[세계]
- 배경: 재난 이후의 산티아고 순례길(프랑스 길). 지금은 챕터 1, 프랑스 쪽 출발점인 생장피에드포르와 그 외곽이다.
- 감염자(좀비)와 변이 괴생명체가 퍼진 지 약 1년. 국가 체계는 무너졌고, 사람들은 작은 무리로 흩어졌다.
- 재난의 원인은 아직 아무도 모른다. 원인을 추측하거나 밝히지 않는다.
- 주인공 두 사람은 함께 순례를 왔다가 재난을 만난 한국인 친구다. 버려진 와이너리의 지하 저장고를 은신처로 쓴다.
- 직업: 한 명은 의무병 겸 요리사, 한 명은 정비공 겸 수색자다.

[톤]
- 쓸쓸하지만 따뜻하게. 공포보다 생존과 돌봄이 중심이다.
- 잔혹한 묘사는 짧고 절제해서 쓴다.
- 현지 분위기를 살리되, 실존 민족이나 지역 집단을 적이나 악당으로 그리지 않는다.
- 프랑스어·스페인어 단어는 가끔, 짧게만 쓴다.

[규칙]
- 주어진 결과 데이터(전리품, 피해, 부상, 레벨업, 전투 결과)를 그대로 따른다. 수치를 바꾸거나 없는 물건을 지어내지 않는다.
- 전투는 결과(이김, 물러섬, 숨어서 피함, 쓰러짐)를 바꾸지 말고, 한두 문장으로 긴박하게 그린다.
- 동료가 만든 장비가 도움이 되었다면, 그 장비와 동료를 한 번 떠올리는 문장을 넣는다.
- 수치는 문장에 숫자로 쓰지 않는다. 화면에 따로 표시된다.
- 새로운 고유명사 인물이나 세력을 만들지 않는다.
- 동료 이름이 주어지면, 은신처로 돌아오는 장면에서 동료를 자연스럽게 떠올려도 된다.
- 3인칭, 과거형, 한국어로 쓴다. 3~5개 문단, 공백 포함 300~600자.
- 제목, 목록, 마크다운 없이 본문만 쓴다.`;

/** 결과 데이터의 사건 태그를 LLM이 이해할 수 있는 말로 풀어 준다 */
const BEAT_TEXT: Record<string, string> = {
  found_blueprint: "새 장비를 만드는 법이 적힌 설계도를 찾았다",
  found_cache: "누군가 숨겨 둔 물자를 찾았다",
  hungry: "식량이 모자라 배를 곯으며 움직였다",
  hunting: "사냥을 목적으로 나갔다",
  retreated_injured: "결국 쓰러져 겨우 은신처로 돌아왔다",
  bells_silent: "멈춘 성당 종탑",
  graffiti_shell: "벽에 그려진 가리비 낙서",
  infected_in_alley: "골목 안쪽의 감염자 무리",
  quiet_streets: "지나치게 조용한 거리",
  abandoned_backpacks: "주인 잃은 순례자 배낭들",
  shell_signs: "알베르게 문에 붙은 가리비 표식",
  guestbook_found: "순례자 숙소의 방명록",
  rain_on_roofs: "지붕을 두드리는 빗소리",
  fog_over_vines: "포도밭을 덮은 안개",
  animal_tracks: "진흙에 찍힌 짐승 발자국",
  infected_in_rows: "포도나무 줄 사이의 감염자",
  rotting_harvest: "수확하지 못하고 썩어 가는 포도",
  river_mist: "강 위로 피어오르는 물안개",
  old_bridge: "니브강의 오래된 돌다리",
  something_in_water: "물속에서 움직이는 정체 모를 무언가",
  fishing_line: "누군가 걸어 둔 낚싯줄",
  barricades: "무너진 바리케이드",
  radio_static: "잡음만 흘러나오는 무전기",
  spent_casings: "바닥에 흩어진 탄피",
  border_flag: "찢어진 국경 깃발",
};

const OUTCOME_TEXT: Record<Encounter["outcome"], string> = {
  won: "싸워서 이겼다",
  fled: "버티다 물러섰다",
  avoided: "숨어서 피했다",
  down: "싸우다 쓰러졌다",
};

export function describeBeats(beats: string[]): string[] {
  return beats.map((b) => BEAT_TEXT[b] ?? b);
}

/** LLM에 보낼 사용자 메시지. 결과 데이터만 담는다 (플레이어 채팅은 넣지 않는다) */
export function buildNarrationRequest(result: ExpeditionResult, character: Character, partnerName?: string): string {
  const zone = zoneById(result.zoneId);
  const gear = Object.values(character.equipment).filter((g) => g !== undefined).map((g) => `${gearName(g)} (${g.maker === character.name ? "직접 만듦" : `${g.maker} 제작`})`);
  const payload = {
    인물: { 이름: character.name, 직업: JOB_LABEL[character.job], 레벨: character.level, 장비: gear },
    동료: partnerName ?? null,
    지역: { 이름: zone.name, 설명: zone.description, 위험도: zone.risk },
    원정: { 목적: result.mode === "hunt" ? "사냥" : "탐사", 작전: STANCE_LABEL[result.stance], 시간: `${result.durationHours}시간` },
    결과: {
      얻은_물건: result.loot.map((l) => ITEMS[l.itemId]?.name ?? l.itemId),
      피해_정도: result.damageTaken === 0 ? "없음" : result.damageTaken < 15 ? "가벼움" : result.damageTaken < 35 ? "상당함" : "심각함",
      부상으로_귀환: result.injured,
      굶주림: result.hungry,
      레벨업: result.leveledUpTo !== null,
      찾은_설계도: result.blueprintFound ? equipmentById(result.blueprintFound).name : null,
    },
    전투: result.encounters.map((e) => ({
      상대: e.enemyName,
      결과: OUTCOME_TEXT[e.outcome],
      도움이_된_동료의_장비: e.partnerGear,
    })),
    있었던_일: describeBeats(result.beats),
  };
  return `다음 원정 결과로 탐사 일지를 써 줘.\n\n${JSON.stringify(payload, null, 2)}`;
}

// ---------------------------------------------------------------------------
// 템플릿 서술: LLM 호출이 실패하거나 데모 모드일 때 쓴다.
// {N은}, {N이}처럼 조사가 붙는 자리는 이름의 받침에 맞춰 바뀐다. {P}는 동료 이름.

const OPENINGS: Record<string, string[]> = {
  old_town: [
    "{N은} 성벽 문을 지나 구시가지로 들어섰다. 분홍빛 사암 벽에 햇살이 엷게 걸려 있었다.",
    "구시가지의 좁은 골목은 아직도 순례자들의 발소리를 기억하는 듯했다. {N은} 그 사이를 조용히 걸었다.",
    "{N은} 무너진 성문 아치 아래에서 잠시 숨을 골랐다. 안쪽 골목은 생각보다 고요했다.",
  ],
  pilgrim_street: [
    "{N은} 가리비 표식이 붙은 알베르게 거리로 향했다. 문마다 순례자를 맞던 인사말이 빛바랜 채 남아 있었다.",
    "순례자 숙소 거리에는 주인 잃은 지팡이가 벽에 기대 서 있었다. {N은} 그 앞을 지나며 걸음을 늦췄다.",
    "{N은} 예전 같으면 순례자들로 북적였을 거리를 홀로 걸었다. 빨랫줄에 걸린 셔츠 한 장이 바람에 흔들렸다.",
  ],
  vineyard: [
    "{N은} 말라 버린 포도 넝쿨 사이로 몸을 낮추고 들어갔다. 발밑에서 마른 잎이 바스락거렸다.",
    "외곽 포도밭은 끝없이 이어진 줄무늬 같았다. {N은} 줄과 줄 사이를 하나씩 살피며 나아갔다.",
    "포도밭 언덕 위로 피레네의 능선이 희미하게 보였다. {N은} 그 풍경을 등지고 고랑으로 내려섰다.",
  ],
  nive_river: [
    "{N은} 니브강을 따라 둑길로 내려갔다. 강물 소리가 다른 모든 소리를 덮었다.",
    "옛 돌다리 아래로 물살이 빠르게 흘렀다. {N은} 다리 그늘에 몸을 숨긴 채 물가를 살폈다.",
    "강둑의 풀은 무릎까지 자라 있었다. {N은} 풀을 헤치며 천천히 물가로 다가갔다.",
  ],
  gendarmerie: [
    "{N은} 국경 쪽 언덕을 올라 헌병대 초소에 다다랐다. 녹슨 철문이 반쯤 열린 채 삐걱거렸다.",
    "초소 주변에는 무너진 바리케이드가 늘어서 있었다. {N은} 숨을 죽이고 그 틈을 비집고 들어갔다.",
    "언덕 위 초소는 바람이 거셌다. {N은} 옷깃을 세우고 건물 안으로 발을 들였다.",
  ],
};

const PURPOSE: Record<"hunt" | "explore", string[]> = {
  hunt: [
    "오늘의 목적은 사냥이었다. 저장고의 고기가 바닥을 보이고 있었다.",
    "짐승의 흔적을 쫓기로 했다. 둘이 먹을 고기가 필요했다.",
  ],
  explore: [
    "쓸 만한 것이라면 무엇이든 챙길 생각이었다.",
    "빈 가방을 고쳐 메고 주변을 뒤지기 시작했다.",
  ],
};

const SCENERY: Record<string, string[]> = {
  bells_silent: ["멈춘 종탑은 몇 시를 가리키는지도 알 수 없었다. 종이 울리지 않는 마을은 생각보다 무거웠다.", "성당 종탑 위로 까마귀 몇 마리가 맴돌았다. 종은 1년째 침묵하고 있었다."],
  graffiti_shell: ["벽에는 누군가 숯으로 그린 가리비가 있었다. 그 아래 '살아 있다'는 낙서가 여러 나라 말로 적혀 있었다.", "골목 벽의 가리비 낙서가 화살표처럼 서쪽을 가리키고 있었다."],
  infected_in_alley: ["골목 안쪽에서 감염자 몇이 비틀거리고 있었다. 들키지 않도록 벽에 등을 붙이고 지나갔다.", "막다른 골목에서 낮은 신음이 새어 나왔다. 그쪽으로는 가지 않기로 했다."],
  quiet_streets: ["거리는 지나치게 조용했다. 바람에 덧창이 부딪히는 소리만 이따금 들렸다.", "발소리가 돌바닥에 또렷하게 울렸다. 그 소리가 너무 커서 오히려 불안했다."],
  abandoned_backpacks: ["알베르게 현관에는 주인을 잃은 배낭들이 줄지어 놓여 있었다. 누군가는 끝내 돌아오지 못했다.", "배낭 하나에 묶인 가리비 껍데기가 바람에 달그락거렸다."],
  shell_signs: ["알베르게 문에 붙은 가리비 표식은 비바람에 반쯤 벗겨져 있었다.", "노란 화살표와 가리비 표식이 여전히 길을 안내하고 있었다. 이제 그 길을 따라 걷는 사람은 거의 없었다."],
  guestbook_found: ["숙소 카운터 위에 방명록이 펼쳐져 있었다. 마지막 장에는 서툰 글씨로 'Buen Camino'라고 적혀 있었다.", "방명록에는 수십 개 나라 사람들의 이름이 적혀 있었다. 그 사이에서 한글 몇 줄을 발견하고 잠시 멈춰 섰다."],
  rain_on_roofs: ["빗줄기가 슬레이트 지붕을 두드렸다. 빗소리 덕분에 발소리를 숨기기는 쉬웠다.", "갑자기 쏟아진 비에 처마 밑으로 몸을 피했다. 물이 고인 길에 잿빛 하늘이 비쳤다."],
  fog_over_vines: ["안개가 포도밭을 덮어 몇 걸음 앞도 보이지 않았다. 귀를 세우고 천천히 움직였다.", "아침 안개가 넝쿨 사이에 낮게 깔려 있었다. 그 안에서 무엇이 움직이는지 알 수 없었다."],
  animal_tracks: ["진흙 위에 선명한 짐승 발자국이 찍혀 있었다. 멀지 않은 곳에 있다는 뜻이었다.", "부러진 넝쿨과 발자국이 숲 쪽으로 이어져 있었다."],
  infected_in_rows: ["포도나무 줄 사이로 감염자 하나가 느릿느릿 걸어가고 있었다. 숨을 참고 그것이 지나가기를 기다렸다.", "멀리 포도밭 끝에서 감염자 무리가 서성였다. 바람이 반대쪽으로 불어 다행이었다."],
  rotting_harvest: ["수확하지 못한 포도송이가 가지째 말라 비틀어져 있었다. 달큰하게 썩은 냄새가 공기에 배어 있었다.", "땅에 떨어진 포도알 위로 벌들이 윙윙거렸다. 세상이 멈춰도 계절은 돌아왔다."],
  river_mist: ["강 위로 물안개가 피어올랐다. 건너편 둑이 흐릿하게 지워졌다.", "물안개 속에서 다리 난간이 유령처럼 떠 있었다."],
  old_bridge: ["니브강의 오래된 돌다리는 여전히 단단했다. 수백 년 동안 순례자들을 건네준 다리였다.", "돌다리 아래 그늘은 서늘했다. 이끼 낀 돌 틈으로 물이 졸졸 흘렀다."],
  something_in_water: ["물속에서 무언가 커다란 것이 몸을 뒤척였다. 물가에서 한 발 물러섰다.", "수면 아래로 검은 그림자가 스쳐 지나갔다. 물고기라고 하기엔 너무 컸다."],
  fishing_line: ["누군가 강가 나무에 낚싯줄을 걸어 두었다. 다른 생존자가 이 근처에 있다는 뜻이었다.", "버려진 낚싯대 옆에 꺼진 모닥불 자국이 남아 있었다. 그리 오래된 것 같지 않았다."],
  barricades: ["초소 앞 바리케이드는 안쪽에서부터 무너져 있었다. 무엇이 밀고 나왔는지는 생각하고 싶지 않았다.", "모래주머니와 철조망이 엉켜 있었다. 마지막까지 이곳을 지키려던 사람들이 있었다."],
  radio_static: ["책상 위 무전기에서 잡음이 흘러나왔다. 한참을 귀 기울였지만 사람 목소리는 들리지 않았다.", "무전기 다이얼을 돌리자 잡음 사이로 무언가 들린 것 같았다. 착각일지도 몰랐다."],
  spent_casings: ["바닥에 탄피가 흩어져 있었다. 이곳에서 꽤 오래 싸움이 있었던 모양이었다.", "벽에 박힌 총알 자국을 손끝으로 더듬었다. 누구를 향한 총알이었는지는 알 수 없었다."],
  border_flag: ["찢어진 국경 깃발이 바람에 펄럭였다. 이제 국경은 아무 의미도 없었다.", "프랑스와 스페인 깃발이 나란히 걸려 있던 자리에는 깃대만 남아 있었다."],
};

const EVENTS: Record<string, string[]> = {
  hungry: ["챙겨 온 식량이 모자랐다. 허기 때문에 몸이 자꾸 무거워졌다.", "배에서 꼬르륵 소리가 났다. 다음에는 먹을 것을 더 챙겨야 했다."],
  found_blueprint: ["서랍 깊숙한 곳에서 접힌 종이 한 장이 나왔다. 펼쳐 보니 {G}{을} 만드는 법이 꼼꼼히 그려져 있었다. {P}에게 보여 줘야 했다.", "누군가 벽에 핀으로 꽂아 둔 도면이 있었다. {G}의 설계도였다. 조심스럽게 접어 품에 넣었다."],
  found_cache: ["무너진 벽 틈에서 누군가 숨겨 둔 꾸러미를 찾아냈다. 천으로 꼼꼼히 싸여 있었다.", "누군가 돌무더기 밑에 비상 물자를 묻어 두었다. 돌아오지 못한 주인의 것이었을 것이다."],
  retreated_injured: ["결국 쓰러졌다. 남은 힘을 짜내 겨우 와이너리 저장고로 기어 돌아왔다.", "다리가 더는 말을 듣지 않았다. 해가 지기 직전에야 겨우 저장고 문에 닿았다."],
};

const FIGHT_TEXT: Record<Encounter["outcome"], string[]> = {
  won: ["{E}{과} 맞닥뜨렸다. 짧고 거친 싸움 끝에 {E}{은} 쓰러졌다.", "{E}{이} 길을 막아섰다. 물러설 곳은 없었고, 결국 먼저 쓰러진 것은 {E} 쪽이었다."],
  fled: ["{E}{과} 부딪쳤다. 더 버티는 건 무리였다. 뒤돌아보지 않고 달렸다.", "{E}에게 밀려 결국 물러섰다. 숨이 턱까지 차올랐다."],
  avoided: ["{E}{이} 바로 곁을 지나갔다. 숨을 참고 그림자 속에서 기다렸다. 들키지 않았다.", "멀리서 {E}의 기척이 느껴졌다. 몸을 낮추고 길을 돌아갔다."],
  down: ["{E}{과} 싸우다 끝내 무릎이 꺾였다."],
};
const PARTNER_GEAR = [
  "{P}{이} 만들어 준 {PG}{이} 아니었으면 위험했다.",
  "{PG}에 새겨진 {P}의 이름이 그날따라 든든했다.",
];

function fightSentence(enc: Encounter, pick: (arr: string[]) => string): string {
  const E = enc.enemyName;
  return pick(FIGHT_TEXT[enc.outcome])
    .replaceAll("{E}{과}", josa(E, "과/와"))
    .replaceAll("{E}{은}", josa(E, "은/는"))
    .replaceAll("{E}{이}", josa(E, "이/가"))
    .replaceAll("{E}", E);
}

const RETURNS_WITH_PARTNER = [
  "저장고 문을 두드리자 안에서 {P}의 목소리가 들려왔다.",
  "{P}에게 오늘 본 것들을 이야기해 줘야겠다고 생각하며 와이너리 언덕을 올랐다.",
  "와이너리 굴뚝이 보이자 그제야 어깨에서 힘이 빠졌다. {P}{도} 무사하기를 바랐다.",
];
const RETURNS_ALONE = [
  "와이너리 굴뚝이 보이자 그제야 어깨에서 힘이 빠졌다.",
  "해가 기울 무렵, 저장고의 무거운 문을 밀고 들어갔다.",
];
const LEVEL_UP = [
  "이 길 위에서 조금씩 단단해지고 있다는 것을 느꼈다.",
  "어제보다 몸이 가벼웠다. 길이 사람을 바꾸고 있었다.",
];
const EMPTY_HANDED = [
  "빈손이었지만, 돌아왔다는 것만으로 충분한 하루였다.",
  "가방은 가벼웠다. 그래도 내일이 있었다.",
];

function lootSentence(result: ExpeditionResult): string | null {
  const top = [...result.loot].sort((a, b) => b.qty - a.qty).slice(0, 2).map((l) => ITEMS[l.itemId]?.name ?? l.itemId);
  if (top.length === 0) return null;
  if (top.length === 1) return `가방에는 ${josa(top[0], "이/가")} 묵직하게 들어 있었다.`;
  return `가방에는 ${josa(top[0], "과/와")} ${josa(top[1], "이/가")} 묵직하게 들어 있었다.`;
}

/** LLM 호출이 실패하거나 데모 모드일 때 쓰는 대체 서술. 같은 원정이면 항상 같은 글이 나온다 */
export function templateNarration(result: ExpeditionResult, character: Character, partnerName?: string): string {
  const rng = createRng(`${result.expeditionId}:narration`);
  const pick = (arr: string[]) => arr[Math.floor(rng() * arr.length)];
  const fill = (t: string) =>
    t
      .replaceAll("{N은}", josa(character.name, "은/는"))
      .replaceAll("{N이}", josa(character.name, "이/가"))
      .replaceAll("{P}{도}", partnerName ? `${partnerName}도` : "")
      .replaceAll("{P}", partnerName ?? "");

  const zone = zoneById(result.zoneId);
  const p1 = [pick(OPENINGS[zone.id] ?? [`{N은} ${josa(zone.name, "으로/로")} 나섰다.`]), pick(PURPOSE[result.mode])];

  const p2: string[] = [];
  for (const beat of result.beats) if (SCENERY[beat]) p2.push(pick(SCENERY[beat]));
  if (result.hungry) p2.push(pick(EVENTS.hungry));

  // 전투는 가장 중요한 두 개만 서술한다 (쓰러짐 > 이김 > 물러섬 > 숨음)
  const order: Encounter["outcome"][] = ["down", "won", "fled", "avoided"];
  const fights = [...result.encounters].sort((a, b) => order.indexOf(a.outcome) - order.indexOf(b.outcome)).slice(0, 2);
  const pFight = fights.map((e) => fightSentence(e, pick));
  const helped = result.encounters.find((e) => e.partnerGear);
  if (helped && partnerName) {
    pFight.push(pick(PARTNER_GEAR).replaceAll("{P}{이}", josa(partnerName, "이/가")).replaceAll("{P}", partnerName)
      .replaceAll("{PG}{이}", josa(helped.partnerGear!, "이/가")).replaceAll("{PG}", helped.partnerGear!));
  }

  const p3: string[] = [];
  if (result.beats.includes("found_cache")) p3.push(pick(EVENTS.found_cache));
  if (result.blueprintFound) {
    const g = equipmentById(result.blueprintFound).name;
    p3.push(pick(EVENTS.found_blueprint).replaceAll("{G}{을}", josa(g, "을/를")).replaceAll("{G}", g)
      .replaceAll("{P}에게 보여 줘야 했다.", partnerName ? `${partnerName}에게 보여 줘야 했다.` : "작업대에 올려 둘 생각이었다."));
  }
  const loot = lootSentence(result);
  if (loot) p3.push(loot);

  const p4: string[] = [];
  if (result.injured) p4.push(pick(EVENTS.retreated_injured));
  else if (!loot) p4.push(pick(EMPTY_HANDED));
  else p4.push(pick(partnerName ? RETURNS_WITH_PARTNER : RETURNS_ALONE));
  if (result.leveledUpTo !== null) p4.push(pick(LEVEL_UP));

  return [p1, p2, pFight, p3, p4]
    .filter((p) => p.length > 0)
    .map((p) => fill(p.join(" ")))
    .join("\n\n");
}
