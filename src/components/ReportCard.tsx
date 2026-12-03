import { equipmentById, STANCE_LABEL, zoneById, type CraftNote, type Encounter, type Report } from "@game";
import { formatClock, itemName } from "./format";
import { LiveLog } from "./LiveLog";

const OUTCOME = {
  won: { label: "승리", cls: "badge-good" },
  fled: { label: "후퇴", cls: "" },
  avoided: { label: "회피", cls: "" },
  down: { label: "쓰러짐", cls: "badge-danger" },
} as const;

export function ReportCard({ report }: { report: Report }) {
  const r = report.result;
  return (
    <article className="card report">
      <header className="report-head">
        <span>{zoneById(r.zoneId).name}</span>
        <span className="muted">
          {r.mode === "hunt" ? "사냥" : "탐사"} {r.durationHours}시간 · {STANCE_LABEL[r.stance ?? "careful"]} · {formatClock(report.createdAt)}
        </span>
      </header>
      <div className="narration">
        {report.narration.split("\n\n").map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {r.encounters?.length > 0 && <CombatLog encounters={r.encounters} />}
      {report.timeline && report.timeline.length > 0 && (
        <details className="combat">
          <summary>현장 기록 전체 ({report.timeline.length}줄)</summary>
          <LiveLog timeline={report.timeline} startedAt={report.createdAt - r.durationHours * 3600000} now={report.createdAt} live={false} />
        </details>
      )}
      <footer className="report-foot">
        <div className="chips">
          {r.loot.length === 0 && <span className="chip muted">전리품 없음</span>}
          {r.loot.map((l) => (
            <span key={l.itemId} className="chip">
              {itemName(l.itemId)} ×{l.qty}
            </span>
          ))}
          {r.blueprintFound && <span className="chip chip-blueprint">설계도: {equipmentById(r.blueprintFound).name}</span>}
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

function CombatLog({ encounters }: { encounters: Encounter[] }) {
  return (
    <details className="combat" open={encounters.some((e) => e.outcome !== "avoided")}>
      <summary>
        전투 기록{" "}
        {encounters.map((e, i) => (
          <span key={i} className={`badge ${OUTCOME[e.outcome].cls}`}>{e.enemyName} {OUTCOME[e.outcome].label}</span>
        ))}
      </summary>
      {encounters.map((e, i) => (
        <ol key={i} className="combat-lines">
          {e.lines.map((l, j) => (
            <li key={j} className={`cl-${l.kind}`}>{l.text}</li>
          ))}
        </ol>
      ))}
    </details>
  );
}

export function NoteCard({ note }: { note: CraftNote }) {
  return (
    <article className="card report note">
      <header className="report-head">
        <span>작업 일지 · {note.title}</span>
        <span className="muted">{formatClock(note.at)}</span>
      </header>
      <div className="narration">
        <p>{note.text}</p>
      </div>
    </article>
  );
}
