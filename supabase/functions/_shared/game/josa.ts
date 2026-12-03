// 한국어 조사 고르기: 앞 단어의 마지막 글자 받침에 따라 은/는, 이/가, 을/를, 과/와, (으)로를 정한다.

function lastHangulCode(word: string): number | null {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return null;
  return code;
}

type Pair = "은/는" | "이/가" | "을/를" | "과/와" | "으로/로" | "이었/였";

export function josa(word: string, pair: Pair): string {
  const [withFinal, withoutFinal] = pair.split("/");
  const code = lastHangulCode(word);
  if (code === null) return word + withFinal; // 한글이 아니면 받침 있는 쪽으로
  const final = code % 28;
  if (pair === "으로/로") return word + (final === 0 || final === 8 ? withoutFinal : withFinal); // ㄹ 받침은 '로'
  return word + (final === 0 ? withoutFinal : withFinal);
}
