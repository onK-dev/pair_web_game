import { useEffect, useRef } from "react";
import { revealedTimeline, type TimelineEntry } from "@game";

function hhmm(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 원정 중 시간이 흐르는 대로 한 줄씩 드러나는 기록 */
export function LiveLog({ timeline, startedAt, now, live = true }: { timeline: TimelineEntry[]; startedAt: number; now: number; live?: boolean }) {
  const shown = live ? revealedTimeline(timeline, startedAt, now) : timeline;
  const end = useRef<HTMLLIElement>(null);
  const count = shown.length;
  useEffect(() => {
    if (live) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [count, live]);

  return (
    <ol className="live-log">
      {shown.map((e, i) => (
        <li key={i} className={`ll-${e.kind}${e.combat ? ` cl-${e.combat}` : ""}`}>
          <span className="ll-time">{hhmm(startedAt + e.at)}</span>
          <span className="ll-text">{e.text}</span>
        </li>
      ))}
      {live && count < timeline.length && (
        <li ref={end} className="ll-waiting">
          <span className="ll-time" />
          <span className="ll-text"><span className="dots"><i>·</i><i>·</i><i>·</i></span></span>
        </li>
      )}
    </ol>
  );
}

/** 가장 최근에 공개된 한 줄 (은신처에서 동료 소식 미리보기용) */
export function latestLine(timeline: TimelineEntry[], startedAt: number, now: number): TimelineEntry | null {
  const shown = revealedTimeline(timeline, startedAt, now);
  return shown.length > 0 ? shown[shown.length - 1] : null;
}
