import {
  canBuild,
  EQUIPMENT,
  FACILITIES,
  HOUR_MS,
  isInjured,
  ITEMS,
  josa,
  missingFor,
  shelterBonuses,
  SLOT_LABEL,
  zoneById,
  type Character,
  type Expedition,
  type FacilityDef,
  type Inventory,
} from "@game";
import type { DemoGame, PlayerId } from "../demo/useDemoGame";
import { formatClock, formatRemaining, itemName } from "./format";
import { ReportCard } from "./ReportCard";

const SHORT_JOB = { medic: "의무병", mechanic: "정비공" } as const;

export function ShelterTab({ game, flash }: { game: DemoGame; flash: (msg: string) => void }) {
  const { character, partnerCharacter, activeExpedition, partnerExpedition, now, reports, state, shelter, stash } = game;
  const latest = reports.find((r) => r.characterId === game.me);
  const canTreat = character.job === "medic";
  const report = (r: { ok: true; message?: string } | { ok: false; reason: string }) => flash(r.ok ? r.message ?? "완료" : r.reason);
  const bonuses = shelterBonuses(shelter);
  const builtCount = Object.keys(shelter.facilities).length;

  const treatBtn = (target: PlayerId, name: string) => (
    <button className="btn btn-small" onClick={() => report(game.actions.treat(target))}>
      {name} 치료하기 (의약품 1)
    </button>
  );

  return (
    <div className="stack">
      <section className="card">
        <h2>와이너리 지하 저장고</h2>
        <p className="muted">
          생장피에드포르 외곽. 젖은 돌벽 사이로 와인통 냄새가 남아 있다.
          {builtCount === 0 ? " 아직은 짐을 쌓아 둔 창고일 뿐이다." : ` 시설 ${builtCount}개가 자리를 잡았다.`}
        </p>
        <ExpeditionLine label={`${character.name}(나)`} exp={activeExpedition} now={now} />
        <ExpeditionLine label={partnerCharacter.name} exp={partnerExpedition} now={now} />
        {isInjured(partnerCharacter, now) && (
          <p className="warn">{josa(partnerCharacter.name, "이/가")} 다쳐서 쉬고 있다.</p>
        )}
        {canTreat && (
          <div className="row">
            {isInjured(partnerCharacter, now) && treatBtn(game.partner, partnerCharacter.name)}
            {isInjured(character, now) && treatBtn(game.me, `${character.name}(나)`)}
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
        <h3>공용 선반</h3>
        <p className="muted small">두 사람이 가져온 것은 모두 여기에 쌓인다. 원정 식량도 여기서 꺼내 간다.</p>
        <StashChips stash={stash} />
      </section>

      <section className="card">
        <h3>시설</h3>
        <p className="muted small">
          재료로 은신처를 고친다. 대부분은 정비공만 지을 수 있다.
          {` 지금 휴식 보너스는 시간당 ${bonuses.restXpPerHour}, 쓰러지면 ${bonuses.injuryHours}시간 쉬어야 한다.`}
        </p>
        <ul className="facilities">
          {FACILITIES.map((def) => (
            <FacilityRow
              key={def.id}
              def={def}
              built={shelter.facilities[def.id]?.lastCollectedAt ?? null}
              stash={stash}
              now={now}
              mine={canBuild(character.job, def.id)}
              onBuild={() => report(game.actions.build(def.id))}
            />
          ))}
        </ul>
      </section>

      <Workbench game={game} onResult={report} />

      <section className="card">
        <h3>저장고 기록</h3>
        <ul className="log">
          {state.shelterLog.slice(0, 10).map((l, i) => (
            <li key={i}>
              <span className="muted">{formatClock(l.at)}</span> {l.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function StashChips({ stash }: { stash: Inventory }) {
  const entries = Object.entries(stash).filter(([, q]) => q > 0);
  if (entries.length === 0) return <p className="muted">선반이 비었다.</p>;
  const order = ["material", "dish"];
  entries.sort((a, b) => {
    const ca = order.indexOf(ITEMS[a[0]]?.category);
    const cb = order.indexOf(ITEMS[b[0]]?.category);
    return cb - ca;
  });
  return (
    <div className="chips">
      {entries.map(([id, q]) => (
        <span key={id} className={`chip ${ITEMS[id]?.category === "material" ? "chip-material" : ""}`}>
          {itemName(id)} {q}
        </span>
      ))}
    </div>
  );
}

function CostLine({ cost, stash }: { cost: Record<string, number>; stash: Inventory }) {
  return (
    <span className="cost">
      {Object.entries(cost).map(([id, n]) => {
        const have = stash[id] ?? 0;
        return (
          <span key={id} className={have >= n ? "good" : "short"}>
            {itemName(id)} {Math.min(have, n)}/{n}
          </span>
        );
      })}
    </span>
  );
}

function FacilityRow({ def, built, stash, now, mine, onBuild }: {
  def: FacilityDef;
  built: number | null;
  stash: Inventory;
  now: number;
  mine: boolean;
  onBuild: () => void;
}) {
  const who = def.builder === "any" ? "누구나" : SHORT_JOB[def.builder];
  if (built !== null) {
    let next = "";
    if (def.produces) {
      const full = (stash[def.produces.itemId] ?? 0) >= def.produces.cap;
      next = full
        ? ` · 선반이 차서 쉬는 중`
        : ` · 다음 ${itemName(def.produces.itemId)}: ${formatRemaining(built + def.produces.everyHours * HOUR_MS - now)}`;
    }
    return (
      <li className="facility built">
        <div>
          <strong>{def.name}</strong> <span className="badge badge-good">완성</span>
          <div className="muted small">{def.description}{next}</div>
        </div>
      </li>
    );
  }
  const ready = missingFor(stash, def.cost).length === 0;
  return (
    <li className="facility">
      <div>
        <strong>{def.name}</strong> <span className="badge">{who}</span>
        <div className="muted small">{def.description}</div>
        <CostLine cost={def.cost} stash={stash} />
      </div>
      <button className="btn btn-small btn-primary" disabled={!mine || !ready} onClick={onBuild}>
        {mine ? "짓기" : `${who}만`}
      </button>
    </li>
  );
}

function Workbench({ game, onResult }: { game: DemoGame; onResult: (r: { ok: true; message?: string } | { ok: false; reason: string }) => void }) {
  const { character, partnerCharacter, shelter, stash, me, partner } = game;
  const hasBench = shelter.facilities.workbench !== undefined;
  const isMechanic = character.job === "mechanic";

  return (
    <section className="card">
      <h3>작업대</h3>
      <GearLine c={character} label={`${character.name}(나)`} />
      <GearLine c={partnerCharacter} label={partnerCharacter.name} />
      {!hasBench && <p className="muted small">작업대를 지으면 정비공이 두 사람의 장비를 만들 수 있다.</p>}
      {hasBench && !isMechanic && (
        <p className="muted small">장비는 정비공이 만든다. 필요한 재료를 선반에 모아 두면 {josa(partnerCharacter.name, "이/가")} 만들어 줄 수 있다.</p>
      )}
      {hasBench && (
        <ul className="facilities">
          {EQUIPMENT.map((eq) => {
            const ready = missingFor(stash, eq.cost).length === 0;
            const target = (p: PlayerId, c: Character, label: string) => (
              <button
                className="btn btn-small btn-primary"
                disabled={!isMechanic || !ready || c.equipment[eq.slot] === eq.id}
                onClick={() => onResult(game.actions.craft(eq.id, p))}
              >
                {c.equipment[eq.slot] === eq.id ? `${label} 착용 중` : `${label}에게`}
              </button>
            );
            return (
              <li key={eq.id} className="facility">
                <div>
                  <strong>{eq.name}</strong> <span className="badge">{SLOT_LABEL[eq.slot]}</span>
                  <div className="muted small">{eq.description}</div>
                  <CostLine cost={eq.cost} stash={stash} />
                </div>
                {isMechanic && (
                  <div className="item-actions">
                    {target(me, character, "나")}
                    {target(partner, partnerCharacter, partnerCharacter.name)}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function GearLine({ c, label }: { c: Character; label: string }) {
  const worn = (Object.keys(SLOT_LABEL) as (keyof typeof SLOT_LABEL)[])
    .map((slot) => c.equipment[slot])
    .filter((id): id is string => Boolean(id))
    .map((id) => EQUIPMENT.find((e) => e.id === id)?.name ?? id);
  return (
    <div className="exp-line">
      <span>{label}</span>
      <span className="muted">{worn.length > 0 ? worn.join(", ") : "맨몸"}</span>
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
