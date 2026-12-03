import { useMemo, useState } from "react";
import {
  DURATIONS_HOURS,
  isInjured,
  ITEMS,
  josa,
  JOB_SPECIALTY,
  RATIONS_NEEDED,
  ZONES,
  zoneById,
  type DurationHours,
  type ExpeditionMode,
} from "@game";
import type { DemoGame } from "../demo/useDemoGame";
import { formatRemaining, itemName } from "./format";

const RISK_LABEL = { 1: "낮음", 2: "보통", 3: "높음" } as const;

export function ExpeditionTab({ game, flash }: { game: DemoGame; flash: (msg: string) => void }) {
  const { character, stash: inventory, activeExpedition, now } = game;
  const [zoneId, setZoneId] = useState(ZONES[0].id);
  const [mode, setMode] = useState<ExpeditionMode>("explore");
  const [hours, setHours] = useState<DurationHours>(2);
  const [rations, setRations] = useState<string[]>([]);

  const rationStock = useMemo(
    () => Object.entries(inventory).filter(([id]) => ITEMS[id]?.ration),
    [inventory],
  );

  if (activeExpedition) {
    return (
      <section className="card">
        <h2>원정 중</h2>
        <p>
          {zoneById(activeExpedition.zoneId).name}에서 {activeExpedition.mode === "hunt" ? "사냥" : "탐사"} 중이다.
        </p>
        <p className="big">{formatRemaining(activeExpedition.endsAt - now)} 뒤 귀환</p>
        <p className="muted">돌아오면 알림과 함께 귀환 보고서가 도착한다.</p>
      </section>
    );
  }

  if (isInjured(character, now)) {
    return (
      <section className="card">
        <h2>회복 중</h2>
        <p>부상이 나을 때까지 원정을 떠날 수 없다. 의무병에게 치료를 받으면 바로 나갈 수 있다.</p>
      </section>
    );
  }

  const needed = RATIONS_NEEDED[hours];
  const countSelected = (id: string) => rations.filter((r) => r === id).length;
  const toggleRation = (id: string) => {
    const have = inventory[id] ?? 0;
    if (countSelected(id) < have && rations.length < Math.max(needed, 1)) setRations([...rations, id]);
    else setRations(rations.filter((r, i) => !(r === id && i === rations.lastIndexOf(id))));
  };

  const specialty = JOB_SPECIALTY[character.job] === "forage" ? "식재료·약초·의약품" : "고철·부품·연료";

  return (
    <div className="stack">
      <section className="card">
        <h3>어디로 갈까</h3>
        <div className="zone-list">
          {ZONES.map((z) => (
            <button key={z.id} className={`zone ${z.id === zoneId ? "selected" : ""}`} onClick={() => setZoneId(z.id)}>
              <div className="zone-head">
                <strong>{z.name}</strong>
                <span className={`risk risk-${z.risk}`}>위험 {RISK_LABEL[z.risk]}</span>
              </div>
              <div className="muted small">{z.description}</div>
            </button>
          ))}
        </div>
        <p className="muted small">내 직업은 {specialty}을 두 배로 얻는다.</p>
      </section>

      <section className="card">
        <h3>목적과 시간</h3>
        <div className="segmented">
          <button className={mode === "explore" ? "on" : ""} onClick={() => setMode("explore")}>탐사</button>
          <button className={mode === "hunt" ? "on" : ""} onClick={() => setMode("hunt")}>사냥</button>
        </div>
        <div className="segmented">
          {DURATIONS_HOURS.map((h) => (
            <button
              key={h}
              className={hours === h ? "on" : ""}
              onClick={() => {
                setHours(h);
                setRations([]);
              }}
            >
              {h}시간
            </button>
          ))}
        </div>
        <p className="muted small">
          {mode === "hunt" ? "사냥은 고기를 더 얻지만 더 위험하다. " : ""}
          길수록 더 많이 얻고 더 위험하다.
        </p>
      </section>

      <section className="card">
        <h3>챙길 식량 {needed > 0 ? `(권장 ${needed}개)` : "(필요 없음)"}</h3>
        {rationStock.length === 0 && <p className="muted">저장고에 챙길 식량이 없다.</p>}
        <div className="chips">
          {rationStock.map(([id, qty]) => (
            <button key={id} className={`chip chip-btn ${countSelected(id) > 0 ? "on" : ""}`} onClick={() => toggleRation(id)}>
              {itemName(id)} {countSelected(id) > 0 ? `${countSelected(id)}/` : ""}{qty}
            </button>
          ))}
        </div>
        {rations.length < needed && <p className="warn small">식량이 모자라면 배를 곯아 피해가 커진다.</p>}
      </section>

      <button
        className="btn btn-primary"
        onClick={() => {
          const r = game.actions.start({ zoneId, mode, durationHours: hours, rations });
          if (r.ok) {
            setRations([]);
            flash("원정을 떠났다.");
          } else flash(r.reason);
        }}
      >
        {josa(zoneById(zoneId).name, "으로/로")} {hours}시간 출발
      </button>
    </div>
  );
}
