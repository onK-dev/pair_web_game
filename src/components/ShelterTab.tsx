import { isInjured, josa, zoneById, type Expedition } from "@game";
import type { DemoGame } from "../demo/useDemoGame";
import { formatClock, formatRemaining } from "./format";
import { ReportCard } from "./ReportCard";

export function ShelterTab({ game, flash }: { game: DemoGame; flash: (msg: string) => void }) {
  const { character, partnerCharacter, activeExpedition, partnerExpedition, now, reports, state } = game;
  const latest = reports.find((r) => r.characterId === game.me);
  const canTreat = character.job === "medic";

  const treatBtn = (target: "p1" | "p2", name: string) => (
    <button
      className="btn btn-small"
      onClick={() => {
        const r = game.actions.treat(target);
        flash(r.ok ? r.message ?? "완료" : r.reason);
      }}
    >
      {name} 치료하기 (의약품 1)
    </button>
  );

  return (
    <div className="stack">
      <section className="card">
        <h2>와이너리 지하 저장고</h2>
        <p className="muted">생장피에드포르 외곽. 젖은 돌벽 사이로 와인통 냄새가 남아 있다.</p>
        <ExpeditionLine label="나" exp={activeExpedition} now={now} />
        <ExpeditionLine label={partnerCharacter.name} exp={partnerExpedition} now={now} />
        {isInjured(partnerCharacter, now) && (
          <p className="warn">{josa(partnerCharacter.name, "이/가")} 다쳐서 쉬고 있다.</p>
        )}
        {canTreat && (
          <div className="row">
            {isInjured(partnerCharacter, now) && treatBtn(game.partner, partnerCharacter.name)}
            {isInjured(character, now) && treatBtn(game.me, "나")}
          </div>
        )}
      </section>

      {latest && (
        <section>
          <h3 className="section-title">최근 귀환 보고서</h3>
          <ReportCard report={latest} />
        </section>
      )}

      <section className="card">
        <h3>저장고 기록</h3>
        <ul className="log">
          {state.shelterLog.slice(0, 8).map((l, i) => (
            <li key={i}>
              <span className="muted">{formatClock(l.at)}</span> {l.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ExpeditionLine({ label, exp, now }: { label: string; exp: Expedition | null; now: number }) {
  if (!exp) {
    return (
      <div className="exp-line">
        <span>{label}</span>
        <span className="muted">은신처에 있음</span>
      </div>
    );
  }
  const total = exp.endsAt - exp.startedAt;
  const pct = Math.min(100, Math.round(((now - exp.startedAt) / total) * 100));
  return (
    <div className="exp-line">
      <span>{label}</span>
      <span>
        {zoneById(exp.zoneId).name} · {formatRemaining(exp.endsAt - now)}
      </span>
      <div className="meter-track thin">
        <div className="meter-fill meter-xp" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
