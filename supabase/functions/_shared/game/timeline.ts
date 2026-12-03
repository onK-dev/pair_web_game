// 실시간 원정 기록: 출발할 때 이미 정해진 결과(steps)를 시간 순서의 글 줄로 펼친다.
// 화면은 지금 시각까지 지난 줄만 보여 준다. 결과는 바뀌지 않고, 공개만 시간에 맞춰 이루어진다.

import { enemyById, equipmentById, ITEMS, STANCE_LABEL, zoneById } from "./content.ts";
import { josa } from "./josa.ts";
import { HOUR_MS } from "./progression.ts";
import { createRng } from "./rng.ts";
import type { Character, Encounter, ExpeditionResult, TimelineEntry } from "./types.ts";

const MIN = 60 * 1000;

const PLACES: Record<string, string[]> = {
  old_town: ["무너진 빵집", "성당 뒤편 창고", "약국 진열대", "기념품 가게 안쪽", "성벽 아래 지하실", "문 열린 가정집 부엌"],
  pilgrim_street: ["알베르게 공용 주방", "순례자 사무소 서랍", "2층 침대 밑", "빨래방 구석", "버려진 배낭 무더기", "숙소 뒷마당 헛간"],
  vineyard: ["포도밭 관리 창고", "넝쿨 사이 고랑", "농기구 헛간", "양조장 발효실", "언덕 위 오두막", "무너진 돌담 아래"],
  nive_river: ["다리 밑 그늘", "강가 낚시꾼 오두막", "물에 반쯤 잠긴 보트", "제방 배수구", "강둑 덤불", "옛 방앗간"],
  gendarmerie: ["초소 무기고", "통신실 책상", "차고에 선 트럭", "숙직실 사물함", "의무실 선반", "바리케이드 뒤 상자"],
};

const TRAVEL: Record<string, string[]> = {
  old_town: [
    "돌바닥 골목을 따라 걸었다. 덧창 하나가 바람에 탁, 탁 부딪쳤다.",
    "성당 종탑 그림자가 골목을 가로질렀다. 시간이 꽤 흘렀다.",
    "벽에 붙은 오래된 순례 안내문이 빗물에 번져 있었다.",
    "니브강으로 이어지는 계단 아래에서 잠시 숨을 골랐다.",
    "골목 끝에서 무언가 끌리는 소리가 났다. 다른 길로 돌아갔다.",
  ],
  pilgrim_street: [
    "알베르게 간판들이 바람에 삐걱거렸다. 'Complet(만실)'이라는 팻말이 아직 걸려 있었다.",
    "누군가 문틀에 분필로 날짜를 적어 두었다. 마지막 날짜는 1년 전이었다.",
    "길바닥의 노란 화살표가 서쪽을 가리키고 있었다. 언젠가 저 길을 끝까지 걸을 수 있을까.",
    "빈 숙소 창문 너머로 정리되지 않은 침대들이 보였다.",
    "순례자 지팡이 하나가 길 한가운데 쓰러져 있었다. 비켜서 지나갔다.",
  ],
  vineyard: [
    "말라 버린 넝쿨이 끝없이 줄지어 있었다. 바람이 불 때마다 마른 잎이 쓸려 갔다.",
    "멀리 피레네 능선 위로 구름이 낮게 걸려 있었다.",
    "고랑 사이 진흙에 발이 빠졌다. 걸음이 자꾸 느려졌다.",
    "어디선가 까마귀 떼가 한꺼번에 날아올랐다. 몸을 낮추고 기다렸다.",
    "썩은 포도 냄새가 바람에 실려 왔다. 달고도 역했다.",
  ],
  nive_river: [
    "강물 소리 때문에 다른 소리가 잘 들리지 않았다. 더 자주 뒤를 돌아보았다.",
    "물안개가 낮게 깔려 건너편 둑이 흐릿했다.",
    "돌다리 난간에 이끼가 두껍게 앉아 있었다.",
    "물가 진흙에 커다란 발자국이 찍혀 있었다. 짐승의 것인지 알 수 없었다.",
    "강 한가운데서 무언가 첨벙, 하고 뒤척였다.",
  ],
  gendarmerie: [
    "언덕을 오를수록 바람이 거세졌다. 국경 표지판이 기울어 있었다.",
    "철조망 사이로 조심스럽게 몸을 비집어 넣었다.",
    "무전기 하나가 바닥에서 지직거렸다. 사람 목소리는 들리지 않았다.",
    "벽에 총알 자국이 줄지어 있었다. 손끝으로 더듬지 않기로 했다.",
    "초소 지붕 위 깃대가 바람에 끼익 소리를 냈다.",
  ],
};

const TRAVEL_PARTNER = [
  "{P}에게 줄 만한 게 있을까 싶어 주위를 더 꼼꼼히 둘러보았다.",
  "{P}{이} 지금쯤 저장고에서 무얼 하고 있을지 문득 궁금해졌다.",
  "이런 풍경은 {P}에게도 보여 주고 싶었다.",
];

const DEPART: Record<string, string[]> = {
  fight: ["{N은} 무기를 고쳐 쥐고 저장고 문을 나섰다. 오늘은 피하지 않을 생각이었다.", "{N은} 신발 끈을 단단히 묶었다. 마주치는 것은 전부 상대할 각오였다."],
  careful: ["{N은} 저장고 문을 조용히 닫고 길을 나섰다.", "{N은} 가방끈을 조이고 와이너리 언덕을 내려갔다."],
  stealth: ["{N은} 발소리를 죽이며 저장고를 빠져나갔다. 오늘은 그림자처럼 다닐 생각이었다.", "{N은} 어두운 색 옷으로 갈아입고 조용히 길을 나섰다."],
};

const APPROACH: Record<string, string[]> = {
  infected: ["낮은 신음이 들렸다.", "썩은 냄새가 확 끼쳐 왔다.", "비틀거리는 그림자가 모퉁이를 돌아 나왔다."],
  beast: ["덤불이 거칠게 흔들렸다.", "으르렁거리는 소리가 가까워졌다.", "발밑의 마른 가지가 우두둑 부러졌다. 내가 밟은 것이 아니었다."],
  unknown: ["물가의 수면이 이상하게 잔잔해졌다.", "발밑의 물이 갑자기 소용돌이쳤다."],
};

const SEARCH_VERB = ["뒤졌다", "살폈다", "샅샅이 훑었다", "꼼꼼히 뒤져 보았다"];
const FOUND = ["{I} {Q}개를 챙겼다.", "{I} {Q}개가 나왔다.", "{I} {Q}개를 가방에 넣었다."];
const HUNTED = [
  "덫을 놓고 한참을 기다렸다. 걸려든 짐승을 손질해 {I} {Q}개를 얻었다.",
  "숨을 죽이고 짐승을 쫓았다. {I} {Q}개를 챙겼다.",
];
const SPECIALTY: Record<"medic" | "mechanic", string[]> = {
  medic: ["의무병의 눈에는 남들이 지나칠 것들이 보였다.", "먹을 수 있는 것과 없는 것은 금방 구별됐다."],
  mechanic: ["정비공의 눈에는 쓸 만한 부품이 먼저 들어왔다.", "녹슨 기계를 뜯자 아직 멀쩡한 속이 나왔다."],
};
const RETURN_WAY = ["해가 기울기 시작했다. 돌아갈 시간이었다.", "가방이 묵직해졌다. 발길을 와이너리 쪽으로 돌렸다."];
const ARRIVE = ["와이너리 굴뚝이 보였다. 거의 다 왔다.", "언덕 위 저장고 문이 보였다."];
const ARRIVE_PARTNER = ["와이너리 굴뚝이 보였다. {P}{이} 기다리고 있을 것이다.", "저장고 문틈으로 불빛이 새어 나왔다. {P}{이} 있었다."];
const DOWN = ["시야가 흐려졌다. 남은 힘을 짜내 저장고 쪽으로 몸을 끌었다.", "더는 버틸 수 없었다. 짐 절반을 버리고 기다시피 돌아갔다."];
const HUNGRY = ["배가 고팠다. 챙겨 온 식량이 모자랐다.", "허기 때문에 손끝이 떨렸다."];

/** 원정 결과를 시간 순서의 기록 줄로 펼친다. 같은 원정이면 항상 같은 기록이 나온다 */
export function buildTimeline(result: ExpeditionResult, character: Character, partnerName?: string): TimelineEntry[] {
  const rng = createRng(`${result.expeditionId}:timeline`);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const zone = zoneById(result.zoneId);
  const N = character.name;
  const P = partnerName ?? "";
  const fill = (t: string) =>
    t.replaceAll("{N은}", josa(N, "은/는")).replaceAll("{P}{이}", P ? josa(P, "이/가") : "").replaceAll("{P}", P);

  const D = result.durationHours * HOUR_MS;
  const out: TimelineEntry[] = [];
  const add = (at: number, kind: TimelineEntry["kind"], text: string, combat?: TimelineEntry["combat"]) =>
    out.push({ at: Math.max(0, Math.min(D, Math.round(at))), kind, text, ...(combat ? { combat } : {}) });

  add(0, "depart", fill(pick(DEPART[result.stance] ?? DEPART.careful)) + ` (${zone.name} · ${STANCE_LABEL[result.stance]})`);

  const searches = result.steps.filter((s) => s.t === "search");
  const R = Math.max(1, searches.length);
  const windowStart = 0.08 * D;
  const slotLen = (0.8 * D) / R;
  const travelPool = [...(TRAVEL[zone.id] ?? [])];
  const partnerPool = P ? [...TRAVEL_PARTNER] : [];
  let usedSpecialty = false;
  let downAt: number | null = null;

  searches.forEach((step, k) => {
    if (step.t !== "search") return;
    const slot = windowStart + k * slotLen;
    // 길 위의 풍경 (가끔은 동료 생각)
    if (k === 0 || rng() < 0.75) {
      const usePartner = partnerPool.length > 0 && rng() < 0.2;
      const pool = usePartner ? partnerPool : travelPool;
      if (pool.length > 0) {
        const line = pool.splice(Math.floor(rng() * pool.length), 1)[0];
        add(slot + slotLen * 0.15, "travel", fill(line));
      }
    }
    if (result.hungry && k === Math.floor(R / 2)) add(slot + slotLen * 0.3, "travel", pick(HUNGRY));

    // 수색
    const item = ITEMS[step.itemId]?.name ?? step.itemId;
    const found = (step.hunted ? pick(HUNTED) : `${josa(pick(PLACES[zone.id] ?? ["주변"]), "을/를")} ${pick(SEARCH_VERB)}. ${pick(FOUND)}`)
      .replaceAll("{I}", item).replaceAll("{Q}", String(step.qty));
    const extra = step.specialty && !usedSpecialty ? ` ${pick(SPECIALTY[character.job])}` : "";
    if (extra) usedSpecialty = true;
    add(slot + slotLen * 0.45, "search", found + extra);

    // 이 수색 뒤에 벌어진 전투
    const fightStep = result.steps.find((s) => s.t === "fight" && s.roll === step.roll);
    if (fightStep && fightStep.t === "fight") {
      const enc: Encounter = result.encounters[fightStep.encounter];
      const kind = enemyById(enc.enemyId).kind;
      const lines: { text: string; kind?: TimelineEntry["combat"] }[] = [
        { text: `${pick(APPROACH[kind] ?? APPROACH.infected)} ${josa(enc.enemyName, "이/가")} 나타났다.` },
        ...enc.lines,
      ];
      const t0 = slot + slotLen * 0.6;
      const gap = Math.min(1.5 * MIN, (slotLen * 0.35) / lines.length);
      lines.forEach((l, j) => add(t0 + j * gap, "combat", l.text, l.kind));
      if (enc.outcome === "down") downAt = t0 + lines.length * gap;
    }
  });

  if (downAt !== null) {
    add(downAt + MIN, "down", pick(DOWN));
    return out.sort((a, b) => a.at - b.at);
  }

  for (const step of result.steps) {
    if (step.t === "cache") {
      add(0.89 * D, "find", `돌무더기 사이에 누군가 숨겨 둔 꾸러미가 있었다. ${ITEMS[step.itemId]?.name ?? step.itemId} ${step.qty}개.`);
    }
    if (step.t === "blueprint") {
      const g = equipmentById(step.id).name;
      add(0.91 * D, "find", `접힌 종이 한 장. 펼쳐 보니 ${g} 설계도였다.${P ? ` ${P}에게 보여 줘야 한다.` : ""}`);
    }
  }
  add(0.94 * D, "return", pick(RETURN_WAY));
  add(D - 2 * MIN, "return", fill(pick(P ? ARRIVE_PARTNER : ARRIVE)));
  return out.sort((a, b) => a.at - b.at);
}

/** 지금까지 공개된 줄만 */
export function revealedTimeline(timeline: TimelineEntry[], startedAt: number, now: number): TimelineEntry[] {
  return timeline.filter((e) => startedAt + e.at <= now);
}
