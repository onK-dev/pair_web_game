import { useState } from "react";
import { DECOR, FOCUS_KINDS, FOCUS_MINUTES, focusLevel, josa, type FocusKind, type FocusMinutes } from "@game";
import type { DemoGame } from "../demo/useDemoGame";

const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

export function FocusTab({ game, flash, onPlace }: { game: DemoGame; flash: (m: string) => void; onPlace: (id: string) => void }) {
  const [kind, setKind] = useState<FocusKind>("study");
  const [minutes, setMinutes] = useState<FocusMinutes>(25);
  const f = game.focus, s = f.active;
  const away = game.isAway(game.me);
  return (
    <div className="stack">
      <section className="card center">
        <h2>집중</h2>
        {s ? (
          <>
            <p className="muted">{FOCUS_KINDS[s.kind].label} · {s.minutes}분</p>
            <div className="focus-clock" role="timer">{clock(s.endsAt - game.now)}</div>
            <div className="meter-track"><div className="meter-fill meter-xp" style={{ width: `${Math.min(100, ((game.now - s.startedAt) / (s.endsAt - s.startedAt)) * 100)}%` }} /></div>
            <button className="btn focus-stop" onClick={() => { game.actions.stopFocus(); flash("여기까지 한 만큼 기록했다. (5분 미만은 기록하지 않는다)"); }}>그만하기</button>
          </>
        ) : (
          <>
            <div className="row focus-row">{(Object.keys(FOCUS_KINDS) as FocusKind[]).map((k) => (
              <button key={k} className={`btn ${kind === k ? "on" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{FOCUS_KINDS[k].label}</button>))}</div>
            <div className="row focus-row">{FOCUS_MINUTES.map((m) => (
              <button key={m} className={`btn ${minutes === m ? "on" : ""}`} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>{m}분</button>))}</div>
            <button className="btn btn-primary focus-stop" onClick={() => { const r = game.actions.startFocus(kind, minutes); if (!r.ok) flash(r.reason); }}>시작</button>
            <p className="muted small">마치면 25분마다 양초 1개, 경험치 5, 체력 5를 얻고 가끔 재료도 나온다.</p>
          </>
        )}
        {away && <p className="muted small">원정 중에 마친 집중은 돌아온 뒤에 반영된다.{f.done.length > 0 ? ` 기다리는 기록 ${f.done.length}개.` : ""}</p>}
      </section>

      <section className="card">
        <h3>쌓인 시간</h3>
        {(Object.keys(FOCUS_KINDS) as FocusKind[]).map((k) => (
          <div className="meter" key={k}>
            <div className="meter-label"><span>{FOCUS_KINDS[k].skill} {focusLevel(f.minutes[k])}단계</span><span>{f.minutes[k]}분</span></div>
            <div className="meter-track"><div className="meter-fill meter-xp" style={{ width: `${f.minutes[k] % 100}%` }} /></div>
          </div>))}
      </section>

      <section className="card">
        <h3>은신처 꾸미기 · 양초 {f.candles}개</h3>
        <ul className="facilities">{DECOR.map((d) => {
          const owned = game.decor.owned.includes(d.id), placed = Object.values(game.decor.placed).includes(d.id);
          return (
            <li key={d.id} className="decor-row">
              <div><b>{d.name}</b> <span className="muted small">{d.slot === "wall" ? "벽" : "바닥"}</span><div className="muted small">{d.description}</div></div>
              {!owned && <button className="btn btn-small" disabled={f.candles < d.candles} onClick={() => { const r = game.actions.buyDecor(d.id); flash(r.ok ? `${josa(d.name, "을/를")} 들였다.` : r.reason); }}>양초 {d.candles}</button>}
              {owned && !placed && <button className="btn btn-small on" onClick={() => onPlace(d.id)}>놓기</button>}
              {placed && <button className="btn btn-small" onClick={() => game.actions.removeDecor(d.id)}>치우기</button>}
            </li>);
        })}</ul>
      </section>
    </div>
  );
}
