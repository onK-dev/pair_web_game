// 한국어 조사 고르기: 앞 단어의 마지막 글자 받침에 따라 은/는, 이/가, 을/를, 과/와, (으)로를 정한다.

function lastHangulCode(word: string): number | null {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return null;
  return code;
}

type Pair = "은/는" | "이/가" | "을/를" | "과/와" | "으로/로" | "이었/였";

/** 숫자를 읽을 때의 받침: 영(ㅇ) 일(ㄹ) 이 삼(ㅁ) 사 오 육(ㄱ) 칠(ㄹ) 팔(ㄹ) 구 */
const DIGIT_FINAL: Record<string, number> = { "0": 21, "1": 8, "2": 0, "3": 16, "4": 0, "5": 0, "6": 1, "7": 8, "8": 8, "9": 0 };

export function josa(word: string, pair: Pair): string {
  const [withFinal, withoutFinal] = pair.split("/");
  const lastChar = word.trim().slice(-1);
  const code = lastHangulCode(word);
  let final: number;
  if (code !== null) final = code % 28;
  else if (lastChar in DIGIT_FINAL) final = DIGIT_FINAL[lastChar];
  else return word + withFinal; // 한글이 아니면 받침 있는 쪽으로
  if (pair === "으로/로") return word + (final === 0 || final === 8 ? withoutFinal : withFinal); // ㄹ 받침은 '로'
  return word + (final === 0 ? withoutFinal : withFinal);
}
