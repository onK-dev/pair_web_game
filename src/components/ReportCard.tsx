import { zoneById, type Report } from "@game";
import { formatClock, itemName } from "./format";

export function ReportCard({ report }: { report: Report }) {
  const r = report.result;
  return (
    <article className="card report">
      <header className="report-head">
        <span>{zoneById(r.zoneId).name}</span>
        <span className="muted">
          {r.mode === "hunt" ? "사냥" : "탐사"} {r.durationHours}시간 · {formatClock(report.createdAt)}
        </span>
      </header>
      <div className="narration">
        {report.narration.split("\n\n").map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <footer className="report-foot">
        <div className="chips">
          {r.loot.length === 0 && <span className="chip muted">전리품 없음</span>}
          {r.loot.map((l) => (
            <span key={l.itemId} className="chip">
              {itemName(l.itemId)} ×{l.qty}
            </span>
          ))}
        </div>
        <div className="report-stats">
          <span>경험치 +{r.xpGained}{r.restXpUsed > 0 ? ` (휴식 +${r.restXpUsed})` : ""}</span>
          <span className={r.damageTaken > 0 ? "warn" : ""}>피해 {r.damageTaken}</span>
          {r.injured && <span className="badge badge-danger">부상</span>}
          {r.leveledUpTo !== null && <span className="badge badge-good">Lv.{r.leveledUpTo} 달성</span>}
          {report.narrator === "template" && <span className="muted">템플릿 서술</span>}
        </div>
      </footer>
    </article>
  );
}
