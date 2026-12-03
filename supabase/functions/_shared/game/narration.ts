// LLM 서술용 입력 만들기와, LLM을 못 쓸 때의 템플릿 서술.
// 원칙: 결과(숫자)는 코드가 정하고, 이야기는 LLM이 쓴다. LLM에는 결과 데이터만 넘기고 바꾸지 못하게 한다.

import { ITEMS, JOB_LABEL, zoneById } from "./content.ts";
import { josa } from "./josa.ts";
import type { Character, ExpeditionResult } from "./types.ts";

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
- 주어진 결과 데이터(전리품, 피해, 부상, 레벨업)를 그대로 따른다. 수치를 바꾸거나 없는 물건을 지어내지 않는다.
- 수치는 문장에 숫자로 쓰지 않는다. 화면에 따로 표시된다.
- 새로운 고유명사 인물이나 세력을 만들지 않는다.
- 3인칭, 과거형, 한국어로 쓴다. 3~5개 문단, 공백 포함 300~600자.
- 제목, 목록, 마크다운 없이 본문만 쓴다.`;

/** 결과 데이터의 사건 태그를 LLM이 이해할 수 있는 말로 풀어 준다 */
const BEAT_TEXT: Record<string, string> = {
  close_call: "크게 다칠 뻔한 위기가 있었다",
  skirmish: "감염자나 짐승과 짧게 부딪쳤다",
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

export function describeBeats(beats: string[]): string[] {
  return beats.map((b) => BEAT_TEXT[b] ?? b);
}

/** LLM에 보낼 사용자 메시지. 결과 데이터만 담는다 (플레이어 채팅은 넣지 않는다) */
export function buildNarrationRequest(result: ExpeditionResult, character: Character): string {
  const zone = zoneById(result.zoneId);
  const payload = {
    인물: { 이름: character.name, 직업: JOB_LABEL[character.job], 레벨: character.level },
    지역: { 이름: zone.name, 설명: zone.description, 위험도: zone.risk },
    원정: { 목적: result.mode === "hunt" ? "사냥" : "탐사", 시간: `${result.durationHours}시간` },
    결과: {
      얻은_물건: result.loot.map((l) => ITEMS[l.itemId]?.name ?? l.itemId),
      피해_정도: result.damageTaken === 0 ? "없음" : result.damageTaken < 15 ? "가벼움" : result.damageTaken < 35 ? "상당함" : "심각함",
      부상으로_귀환: result.injured,
      굶주림: result.hungry,
      레벨업: result.leveledUpTo !== null,
    },
    있었던_일: describeBeats(result.beats),
  };
  return `다음 원정 결과로 탐사 일지를 써 줘.\n\n${JSON.stringify(payload, null, 2)}`;
}

/** LLM 호출이 실패하거나 데모 모드일 때 쓰는 대체 서술 */
export function templateNarration(result: ExpeditionResult, character: Character): string {
  const zone = zoneById(result.zoneId);
  const purpose = result.mode === "hunt" ? "사냥감을 쫓아" : "쓸 만한 것을 찾아";
  const parts: string[] = [];
  parts.push(`${josa(character.name, "은/는")} ${purpose} ${josa(zone.name, "으로/로")} 나섰다. ${zone.description}`);
  const scenery = describeBeats(result.beats.filter((b) => !["close_call", "skirmish", "found_cache", "hungry", "hunting", "retreated_injured"].includes(b)));
  if (scenery.length > 0) parts.push(`가는 길에 ${josa(scenery.join(", "), "을/를")} 지나쳤다.`);
  if (result.hungry) parts.push("챙긴 식량이 모자라 허기진 채로 걸어야 했다.");
  if (result.beats.includes("close_call")) parts.push("한 번은 정말 위험했다. 숨을 고를 틈도 없이 몸을 피해야 했다.");
  else if (result.beats.includes("skirmish")) parts.push("짧은 몸싸움이 있었지만 크게 다치지는 않았다.");
  if (result.beats.includes("found_cache")) parts.push("무너진 벽 틈에서 누군가 숨겨 둔 꾸러미를 찾아냈다.");
  if (result.injured) parts.push("결국 쓰러졌고, 남은 힘을 짜내 겨우 저장고로 돌아왔다. 한동안은 쉬어야 한다.");
  else if (result.loot.length > 0) parts.push("가방이 묵직해진 채로 와이너리의 저장고 문을 두드렸다.");
  else parts.push("빈손이었지만, 돌아왔다는 것만으로 충분한 하루였다.");
  if (result.leveledUpTo !== null) parts.push("이 길 위에서 조금 더 단단해졌다는 것을 느꼈다.");
  return parts.join("\n\n");
}
