// 실시간 원정 기록: 출발할 때 이미 정해진 결과(steps)를 시간 순서의 글 줄로 펼친다.
// 화면은 지금 시각까지 지난 줄만 보여 준다. 결과는 바뀌지 않고, 공개만 시간에 맞춰 이루어진다.

import { enemyById, equipmentById, ITEMS, STANCE_LABEL, zoneById } from "./content.ts";
import { josa } from "./josa.ts";
import { HOUR_MS } from "./progression.ts";
import { createRng } from "./rng.ts";
import type { Character, Encounter, ExpeditionResult, TimelineEntry } from "./types.ts";

const MIN = 60 * 1000;

const PLACES: Record<string, string[]> = {
  old_town: ["무너진 빵집", "성당 뒤편 창고", "약국 진열대", "기념품 가게 안쪽", "성벽 아래 지하실", "문 열린 가정집 부엌", "식료품점 계산대 밑", "우체국 소포 선반", "카페 테라스 창고", "시청 앞 가판대"],
  pilgrim_street: ["알베르게 공용 주방", "순례자 사무소 서랍", "2층 침대 밑", "빨래방 구석", "버려진 배낭 무더기", "숙소 뒷마당 헛간", "분실물 상자", "기부함 옆 찬장", "샤워실 사물함", "숙소 지붕 다락"],
  vineyard: ["포도밭 관리 창고", "넝쿨 사이 고랑", "농기구 헛간", "양조장 발효실", "언덕 위 오두막", "무너진 돌담 아래", "트랙터 운전석", "빈 와인통 사이", "일꾼 숙소 부엌", "우물가 펌프실"],
  nive_river: ["다리 밑 그늘", "강가 낚시꾼 오두막", "물에 반쯤 잠긴 보트", "제방 배수구", "강둑 덤불", "옛 방앗간", "선착장 창고", "강변 캠핑카", "떠내려온 나무더미", "수문 관리실"],
  gendarmerie: ["초소 무기고", "통신실 책상", "차고에 선 트럭", "숙직실 사물함", "의무실 선반", "바리케이드 뒤 상자", "검문소 부스", "취사장 냉장고", "보급 컨테이너", "지휘관실 금고"],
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
  "{P}{이} 했던 농담이 떠올라 혼자 피식 웃었다.",
  "돌아가면 {P}에게 오늘 일을 다 이야기해 줘야겠다.",
  "{P}{이} 챙겨 준 물병이 가방 안에서 찰랑거렸다.",
  "{P}{이} 여기 있었다면 저 문을 먼저 열어 보자고 했을 것이다.",
  "{P}{이} 걱정하지 않게 해 지기 전에는 돌아가야 했다.",
];

// ---------------------------------------------------------------------------
// 사이 줄: 큰 사건 사이를 2~3분 간격으로 채우는 짧은 문장들. 한 원정 안에서는 겹치지 않게 뽑는다.

const AMBIENT: Record<string, string[]> = {
  old_town: [
    "분홍빛 사암 벽에 햇살이 비스듬히 걸렸다.", "어느 집 창가에 말라 죽은 제라늄 화분이 줄지어 있었다.",
    "골목 바닥 돌 틈으로 잡초가 무릎까지 자라 있었다.", "성벽 위로 비둘기 몇 마리가 날아올랐다.",
    "녹슨 자전거 한 대가 담벼락에 기대 서 있었다.", "빵집 간판의 글씨가 반쯤 떨어져 나가 있었다.",
    "어디선가 문짝이 바람에 천천히 열렸다 닫혔다.", "광장 분수는 말라붙어 이끼만 남았다.",
    "벽보에는 실종자들의 사진이 겹겹이 붙어 있었다.", "창문 하나에 '도와주세요'라고 립스틱으로 적혀 있었다. 오래된 글씨였다.",
    "좁은 계단 골목에서 바람이 휘파람 소리를 냈다.", "성당 문틈으로 차가운 공기가 새어 나왔다.",
    "누군가 길바닥에 분필로 사방치기 칸을 그려 두었다.", "골목 고양이 한 마리가 지붕 위에서 이쪽을 내려다보았다.",
  ],
  pilgrim_street: [
    "숙소 창문마다 빛바랜 순례자 깃발이 걸려 있었다.", "현관 앞에 진흙 묻은 등산화가 가지런히 놓여 있었다.",
    "알베르게 게시판에 '내일은 론세스바예스까지'라는 메모가 남아 있었다.", "빨랫줄의 양말 한 짝이 바람에 흔들렸다.",
    "길가 벤치에 누군가 두고 간 모자가 그대로 있었다.", "숙소 안에서 시계 초침 소리만 또렷하게 들렸다.",
    "가리비 껍데기가 길바닥에 깨진 채 흩어져 있었다.", "벽에 여러 나라 말로 'Buen Camino'가 적혀 있었다.",
    "열린 창문으로 낡은 커튼이 펄럭였다.", "기념품 가게 진열장에 순례 여권이 쌓여 있었다. 도장 칸은 대부분 비어 있었다.",
    "골목 끝 수도꼭지에서 물방울이 똑똑 떨어졌다.", "누군가 숙소 문에 꽃 한 송이를 꽂아 두었다. 이미 말라 있었다.",
  ],
  vineyard: [
    "넝쿨 지지대 철사가 바람에 낮게 울었다.", "고랑에 떨어진 포도알이 발밑에서 터졌다.",
    "멀리 양조장 굴뚝이 회색 하늘에 박혀 있었다.", "들쥐 한 마리가 고랑을 가로질러 달아났다.",
    "언덕 너머로 매 한 마리가 천천히 원을 그렸다.", "포도나무 잎이 붉게 물들어 있었다. 계절은 제 할 일을 했다.",
    "버려진 수확 바구니에 빗물이 고여 있었다.", "흙냄새와 썩은 과일 냄새가 뒤섞였다.",
    "넝쿨 끝에 아직 덜 마른 포도송이 하나가 매달려 있었다.", "발자국 위로 다른 발자국이 겹쳐 있었다. 사람의 것은 아니었다.",
    "바람이 불 때마다 마른 잎이 파도처럼 쓸려 갔다.", "돌담 위에 도마뱀 한 마리가 햇볕을 쬐고 있었다.",
  ],
  nive_river: [
    "물살이 바위에 부딪혀 하얗게 부서졌다.", "강가 갈대가 바람에 일제히 고개를 숙였다.",
    "물 위로 송어 한 마리가 튀어 올랐다.", "다리 아래 그늘은 한낮에도 서늘했다.",
    "떠내려온 나뭇가지들이 교각에 걸려 쌓여 있었다.", "물가 진흙이 신발을 놓아주지 않았다.",
    "강 건너편 둑에 연기 한 줄기가 피어올랐다가 사라졌다.", "물총새 한 마리가 수면을 스치고 지나갔다.",
    "물안개가 걷히자 강물이 유난히 맑아 보였다.", "누군가 강가 바위에 숫자를 새겨 두었다. 날짜 같았다.",
    "물소리에 섞여 무언가 덜컥거리는 소리가 들렸다. 떠내려온 깡통이었다.", "강바람이 땀을 식혀 주었다.",
  ],
  gendarmerie: [
    "철조망에 걸린 비닐이 바람에 요란하게 펄럭였다.", "초소 창문은 대부분 깨져 있었다.",
    "벽에 걸린 근무표는 1년 전 날짜에서 멈춰 있었다.", "언덕 아래로 국경 도로가 텅 빈 채 뻗어 있었다.",
    "타이어 자국이 진흙 위에 깊게 패여 있었다.", "어딘가에서 전선이 바람에 탁탁 부딪쳤다.",
    "모래주머니 사이로 들꽃이 피어 있었다.", "녹슨 철문 경첩이 비명 같은 소리를 냈다.",
    "탁자 위 커피잔에 곰팡이가 피어 있었다.", "국경 너머 스페인 쪽 언덕이 흐릿하게 보였다.",
    "벽에 붙은 지도 위에 누군가 빨간 펜으로 동그라미를 쳐 두었다.", "깃대 끝에서 끊어진 줄이 바람에 휘날렸다.",
  ],
};

const THOUGHTS = [
  "출발 전날 밤 숙소에서 나눠 먹던 컵라면이 생각났다.", "서울의 편의점 불빛이 떠올랐다. 아주 먼 세상 일 같았다.",
  "산티아고까지 몇 킬로미터가 남았을지 셈해 보다가 그만두었다.", "순례 여권에 마지막으로 찍은 도장이 어디였는지 떠올려 보았다.",
  "집에 남겨 둔 화분은 어떻게 됐을까. 별생각이 다 들었다.", "이 길을 걷던 수많은 사람들은 다 어디로 갔을까.",
  "오래전 들은 노래 한 소절이 머릿속을 맴돌았다.", "언젠가 이 모든 게 끝나면 무엇부터 먹을지 생각했다.",
  "처음 순례를 오자고 한 게 누구였더라. 웃음이 났다.", "엄마 목소리가 듣고 싶었다. 생각을 털어 냈다.",
  "1년 전 이맘때는 무엇을 하고 있었는지 떠올리려 애썼다.", "지금 걷는 이 길도 누군가에게는 첫 순례길이었을 것이다.",
  "부르고스, 레온, 그리고 산티아고. 지명을 하나씩 속으로 읊었다.", "살아남는다는 게 매일 조금씩 익숙해지는 게 무서웠다.",
  "오늘 저녁엔 뭘 먹게 될까. 그 생각만으로 걸음이 가벼워졌다.", "손에 굳은살이 박였다. 예전엔 펜만 쥐던 손이었다.",
  "하늘의 별자리는 그대로였다. 그게 조금 위로가 됐다.", "버려진 집 안의 가족사진들은 늘 오래 들여다보게 됐다.",
  "순례길의 노란 화살표가 이제는 집으로 가는 표시처럼 보였다.", "이 길 끝에 무엇이 있을지 아무도 몰랐다. 그래도 걸었다.",
];

const GENERIC = [
  "들판 위로 새 떼가 한 방향으로 날아갔다.", "발밑에서 깨진 기와 조각이 부서졌다.", "멀리 산등성이에 안개가 천천히 흘렀다.",
  "버려진 차 안에서 경보기가 힘없이 한 번 울렸다.", "공기가 갑자기 차가워졌다. 계절이 바뀌고 있었다.",
  "나비 한 마리가 무너진 담장 위를 넘어갔다.", "나무에 걸린 순례자 리본이 바람에 나부꼈다.",
  "개미 행렬이 길을 가로지르고 있었다. 밟지 않게 넘어갔다.", "멀리서 종소리 같은 소리가 났다. 바람이 쇠붙이를 때린 소리였다.",
  "작은 돌무더기 위에 누군가 돌 하나를 더 얹어 두었다.",
  "구름이 해를 가렸다. 그림자가 한꺼번에 짙어졌다.", "바람의 방향이 바뀌었다.", "멀리서 개 짖는 소리가 났다가 끊겼다.",
  "새소리가 갑자기 멎었다. 잠시 멈춰 서서 귀를 기울였다.", "하늘이 잿빛으로 내려앉았다. 비가 올지도 몰랐다.",
  "가는 빗방울이 떨어지기 시작했다.", "비가 그쳤다. 젖은 돌바닥이 반짝였다.", "햇볕이 따가웠다. 그늘을 골라 걸었다.",
  "어디선가 타는 냄새가 났다. 오래된 불의 냄새였다.", "고요했다. 너무 고요해서 오히려 신경이 곤두섰다.",
  "길 위에 떨어진 신문 한 장이 바람에 굴러갔다.", "누군가의 발자국이 앞서 나 있었다. 며칠은 된 것 같았다.",
  "먼 곳에서 둔탁한 소리가 한 번 울렸다.", "벌 한 마리가 귓가를 맴돌다 날아갔다.", "길모퉁이에 녹슨 이정표가 기울어 있었다.",
];

const MICRO = [
  "손가락으로 바람의 방향을 가늠했다.", "주운 막대기로 앞쪽 덤불을 헤쳤다.", "물집 잡힌 발뒤꿈치를 살폈다. 아직 버틸 만했다.",
  "가방에서 바게트 부스러기를 꺼내 입에 넣었다.", "숨을 고르며 맥박을 세어 보았다. 의무병의 버릇이었다.",
  "녹슨 못에 걸린 옷자락을 조심스럽게 빼냈다.", "땅에 떨어진 동전 하나를 주웠다가 다시 내려놓았다.",
  "물을 한 모금 마셨다.", "신발 끈을 다시 단단히 묶었다.", "가방끈을 고쳐 멨다. 어깨가 뻐근했다.",
  "벽에 등을 대고 잠시 숨을 골랐다.", "주머니 속 지도를 꺼내 방향을 확인했다.", "손등의 긁힌 자국을 침으로 닦아 냈다.",
  "땀에 젖은 이마를 소매로 훔쳤다.", "발목을 한 번 돌려 풀었다.", "길가 돌 위에 앉아 잠깐 다리를 쉬었다.",
  "주변을 한 바퀴 둘러보았다. 아무것도 없었다.", "가방 속 물건을 다시 정리했다.", "바지에 붙은 도꼬마리를 떼어 냈다.",
  "목에 두른 천을 한 번 더 감았다.", "잠시 눈을 감고 소리에만 집중했다.", "숨을 길게 내쉬었다. 아직은 괜찮았다.",
];

const EMPTY_SEARCH = [
  "{PL}{을} 뒤졌지만 쓸 만한 건 없었다.", "{PL}{을} 살폈다. 누군가 먼저 다녀간 뒤였다.",
  "{PL} 쪽으로 가 보았다. 문이 단단히 잠겨 있었다.", "{PL}{을} 열어 보았지만 텅 비어 있었다.",
  "{PL}에서 무언가 반짝였다. 깨진 유리 조각이었다.", "{PL}{을} 훑어보았다. 곰팡이 핀 것들뿐이었다.",
];

const STANCE_FILL: Record<string, string[]> = {
  fight: ["무기를 고쳐 쥐었다. 오늘은 물러설 생각이 없었다.", "일부러 큰길로 걸었다. 올 테면 오라는 듯이.", "주먹을 쥐었다 폈다 하며 손을 풀었다.", "숨어 있는 것들이 있다면 차라리 지금 나오길 바랐다."],
  careful: ["모퉁이를 돌기 전마다 한 번씩 멈춰 섰다.", "돌아갈 길을 머릿속에 한 번 더 그려 두었다.", "발소리를 줄이며 천천히 걸었다.", "높은 곳에 올라 주변을 먼저 살폈다."],
  stealth: ["그림자에서 그림자로 몸을 옮겼다.", "숨을 죽이고 한참을 기다렸다가 움직였다.", "마른 잎을 밟지 않으려 발끝으로 걸었다.", "덤불 속에 몸을 숨기고 앞쪽을 살폈다."],
};

const HUNT_FILL = [
  "진흙에 찍힌 발자국을 따라갔다. 아직 선명했다.", "부러진 나뭇가지가 짐승이 지나간 길을 알려 주었다.",
  "바람을 등지지 않으려 크게 돌아갔다.", "덤불에 걸린 짐승 털을 손끝으로 비벼 보았다.",
  "물웅덩이 가장자리에 짐승이 마신 흔적이 있었다.", "덫을 놓을 자리를 골라 표시해 두었다.",
];

const DOWN_FILL = [
  "몇 걸음 가다 주저앉았다. 다시 일어서는 데 한참이 걸렸다.", "상처를 천으로 꽉 묶었다. 피가 좀처럼 멎지 않았다.",
  "벽을 짚으며 한 걸음씩 옮겼다.", "눈앞이 자꾸 흐려졌다. 이를 악물었다.", "가방을 끌다시피 했다. 버리지는 않았다.",
  "와이너리까지 남은 거리를 속으로 세었다.", "목이 말랐다. 물병은 비어 있었다.",
];

/** 뽑을 때마다 겹치지 않게 꺼내는 주머니. 다 쓰면 다시 채운다 (left()로 남은 수를 본다) */
function bag(rng: () => number, items: string[]) {
  let left: string[] = [...items];
  const draw = () => {
    if (left.length === 0) left = [...items];
    return left.splice(Math.floor(rng() * left.length), 1)[0];
  };
  draw.left = () => left.length;
  return draw;
}

// 전조: 전투 직전 10분 동안 적의 종류에 맞춰 점점 가까워지는 기척
const OMEN: Record<string, string[]> = {
  infected: [
    "멀리서 무언가 질질 끌리는 소리가 났다.", "바람에 썩은 냄새가 섞여 왔다.",
    "발밑에 찢어진 옷 조각이 떨어져 있었다. 말라붙은 핏자국이 있었다.", "누군가 벽을 긁는 소리가 들렸다. 일정한 간격이었다.",
    "그림자 하나가 창문 뒤를 스쳐 지나갔다.", "낮게 웅얼거리는 소리가 들렸다. 말은 아니었다.",
    "길바닥에 신발 한 짝이 떨어져 있었다. 주인은 보이지 않았다.", "썩은 냄새가 점점 짙어졌다.",
  ],
  beast: [
    "진흙에 찍힌 발자국이 아직 축축했다.", "덤불 저편에서 무언가 킁킁거렸다.", "짐승 냄새가 짙어졌다.",
    "나뭇가지 부러지는 소리가 났다. 가까웠다.", "물어뜯긴 뼈가 길가에 흩어져 있었다.",
    "낮은 으르렁거림이 바람을 타고 들려왔다.", "가시덤불에 털 뭉치가 걸려 있었다. 아직 윤기가 돌았다.",
    "풀숲이 한 줄로 길게 눌려 있었다. 무언가 지나간 자리였다.",
  ],
  unknown: [
    "수면에 거품 몇 개가 올라왔다.", "물가의 개구리 울음이 일제히 멎었다.", "강물 위로 무언가 길게 미끄러졌다.",
    "물속에서 둔탁하게 무언가 부딪쳤다.", "갈대가 바람과 반대 방향으로 흔들렸다.", "물비린내가 갑자기 짙어졌다.",
  ],
};
const OMEN_COMMON = ["걸음을 멈췄다. 무언가 이상했다.", "새소리가 뚝 끊겼다.", "목덜미의 털이 곤두섰다.", "손에 땀이 뱄다.", "심장이 빨리 뛰기 시작했다."];
const OMEN_STANCE: Record<string, string[]> = {
  fight: ["무기를 고쳐 쥐었다. 올 테면 오라지.", "피할 생각은 없었다. 숨을 고르며 기다렸다."],
  careful: ["돌아갈 길을 한 번 더 확인했다.", "등 뒤를 벽에 붙이고 주위를 살폈다."],
  stealth: ["몸을 최대한 낮췄다.", "숨을 참고 그림자 속으로 물러났다."],
};

// 여운: 전투가 끝난 직후 한두 줄
const AFTERMATH: Record<string, string[]> = {
  won: ["숨을 몰아쉬었다. 손이 아직 떨리고 있었다.", "쓰러진 것을 한참 내려다보았다.", "상처를 살폈다. 깊지는 않았다.",
    "무기에 묻은 것을 풀잎에 닦아 냈다.", "주변이 다시 조용해졌다. 그 조용함이 낯설었다."],
  fled: ["한참을 달린 뒤에야 멈춰 섰다.", "뒤를 돌아보았다. 따라오지는 않았다.", "숨이 가라앉기까지 오래 걸렸다.",
    "그쪽 길은 크게 돌아가기로 했다."],
  avoided: ["그것이 멀어질 때까지 꼼짝하지 않았다.", "참았던 숨을 천천히 내쉬었다.", "들키지 않았다. 조심스럽게 다시 걸음을 옮겼다."],
};

/** 간격(분): 평소, 전조(전투 직전), 여운(전투 직후), 쓰러져 돌아가는 길 */
const PACE = {
  calm: [4, 6],
  omen: [1, 2],
  after: [1.5, 2.5],
  crawl: [5, 8],
} as const;
/** 전투 시작 몇 분 전부터 전조가 빨라지는가 */
const OMEN_WINDOW = 10 * MIN;
/** 전투가 끝나고 몇 분 동안 여운이 이어지는가 */
const AFTER_WINDOW = 5 * MIN;
const AFTER_LINES = 2;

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
  const fights: { start: number; end: number; kind: string; outcome: Encounter["outcome"]; afterUsed: number }[] = [];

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
      fights.push({ start: t0, end: t0 + (lines.length - 1) * gap, kind, outcome: enc.outcome, afterUsed: 0 });
      if (enc.outcome === "down") downAt = t0 + lines.length * gap;
    }
  });

  if (downAt !== null) {
    add(downAt + MIN, "down", pick(DOWN));
  } else {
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
  }

  // 큰 사건 사이를 짧은 줄로 채운다. 평소에는 느리게, 전투가 다가오면 빠르게.
  const places = PLACES[zone.id] ?? ["주변"];
  const bags = {
    ambient: bag(rng, [...(AMBIENT[zone.id] ?? []), ...travelPool]),
    generic: bag(rng, GENERIC),
    micro: bag(rng, MICRO),
    empty: bag(rng, EMPTY_SEARCH.flatMap((t) => places.map((pl) => t.replaceAll("{PL}{을}", josa(pl, "을/를")).replaceAll("{PL}", pl)))),
    stance: bag(rng, STANCE_FILL[result.stance] ?? STANCE_FILL.careful),
    hunt: bag(rng, HUNT_FILL),
    partner: bag(rng, P ? (partnerPool.length > 0 ? partnerPool : TRAVEL_PARTNER) : []),
    thought: bag(rng, THOUGHTS),
  };
  const weights: [keyof typeof bags, number][] = [
    ["ambient", 26], ["generic", 12], ["micro", 14], ["empty", 14], ["thought", 12], ["stance", 7],
    ["hunt", result.mode === "hunt" ? 10 : 0], ["partner", P ? 5 : 0],
  ];
  const omenBags: Record<string, ReturnType<typeof bag>> = {};
  const omenBag = (kind: string) =>
    (omenBags[kind] ??= bag(rng, [...(OMEN[kind] ?? OMEN.infected), ...OMEN_COMMON, ...(OMEN_STANCE[result.stance] ?? [])]));
  const afterBags: Record<string, ReturnType<typeof bag>> = {};
  const afterBag = (outcome: string) => (afterBags[outcome] ??= bag(rng, AFTERMATH[outcome] ?? AFTERMATH.won));
  const crawlBag = bag(rng, DOWN_FILL);
  let lastKey: keyof typeof bags | null = null;

  const calmLine = (): Pick<TimelineEntry, "kind" | "text"> => {
    // 아직 남은 문장이 있는 주머니에서만 뽑는다. 같은 종류는 연달아 쓰지 않는다
    let live = weights.filter(([key, w]) => w > 0 && bags[key].left() > 0);
    if (live.length === 0) live = weights.filter(([, w]) => w > 0);
    if (live.length > 1) live = live.filter(([key]) => key !== lastKey);
    const total = live.reduce((a, [, w]) => a + w, 0);
    let r = rng() * total;
    for (const [key, w] of live) {
      if ((r -= w) < 0) {
        lastKey = key;
        return { kind: "travel", text: fill(bags[key]()) };
      }
    }
    return { kind: "travel", text: fill(bags.micro()) };
  };

  /** 지금 시각 t에 어떤 속도로 무엇을 쓸지 정한다 */
  const moment = (t: number) => {
    if (downAt !== null && t > downAt) return { pace: PACE.crawl, line: () => ({ kind: "down" as const, text: crawlBag() }) };
    const coming = fights.find((f) => f.start > t && f.start - t <= OMEN_WINDOW);
    if (coming) return { pace: PACE.omen, line: () => ({ kind: "omen" as const, text: omenBag(coming.kind)() }) };
    const past = fights.find((f) => f.outcome !== "down" && t > f.end && t - f.end <= AFTER_WINDOW && f.afterUsed < AFTER_LINES);
    if (past) {
      return { pace: PACE.after, line: () => { past.afterUsed += 1; return { kind: "travel" as const, text: afterBag(past.outcome)() }; } };
    }
    return { pace: PACE.calm, line: calmLine };
  };

  return fillGaps(out, D, rng, moment);
}

/** 기록 줄 사이의 빈 시간을 채운다. 간격과 문장은 그 시각의 상황(moment)이 정한다 */
function fillGaps(
  entries: TimelineEntry[],
  D: number,
  rng: () => number,
  moment: (t: number) => { pace: readonly [number, number]; line: () => Pick<TimelineEntry, "kind" | "text"> },
): TimelineEntry[] {
  const sorted = [...entries].sort((a, b) => a.at - b.at);
  const result: TimelineEntry[] = [];
  const step = (t: number) => {
    const [lo, hi] = moment(t).pace;
    return (lo + rng() * (hi - lo)) * MIN;
  };
  for (let i = 0; i < sorted.length; i++) {
    result.push(sorted[i]);
    const from = sorted[i].at;
    const to = i + 1 < sorted.length ? sorted[i + 1].at : D;
    for (let t = from + step(from); t < to - 0.5 * MIN; t += step(t)) {
      const line = moment(t).line();
      result.push({ at: Math.round(t), kind: line.kind, text: line.text });
    }
  }
  return result;
}

/** 지금까지 공개된 줄만 */
export function revealedTimeline(timeline: TimelineEntry[], startedAt: number, now: number): TimelineEntry[] {
  return timeline.filter((e) => startedAt + e.at <= now);
}
