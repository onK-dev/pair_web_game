import type { ReactNode } from "react";
import {
  canBuild,
  CRAFT_HOURS,
  describeCost,
  equipmentById,
  EQUIPMENT,
  gearName,
  isBroken,
  maxDurabilityOf,
  planCraft,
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
  type EquipSlot,
  type Expedition,
  type FacilityDef,
  type Inventory,
  type TimelineEntry,
} from "@game";
import type { DemoGame, PlayerId } from "../demo/useDemoGame";
import { formatClock, formatRemaining, itemName } from "./format";
import { ReportCard } from "./ReportCard";
import { latestLine } from "./LiveLog";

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
        <ExpeditionLine label={`${character.name}(나)`} exp={activeExpedition} now={now} timeline={activeExpedition ? game.timelineOf(activeExpedition.id) : []} />
        <ExpeditionLine label={partnerCharacter.name} exp={partnerExpedition} now={now} timeline={partnerExpedition ? game.timelineOf(partnerExpedition.id) : []} />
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

type Result = { ok: true; message?: string } | { ok: false; reason: string };

function Workbench({ game, onResult }: { game: DemoGame; onResult: (r: Result) => void }) {
  const { character, partnerCharacter, shelter, stash, me, partner, now } = game;
  const hasBench = shelter.facilities.workbench !== undefined;
  const isMechanic = character.job === "mechanic";
  const job = shelter.workbench;
  const people: [PlayerId, Character][] = [[me, character], [partner, partnerCharacter]];
  const ctxFor = (target: PlayerId) => ({ makerAway: game.isAway(me), targetAway: game.isAway(target) });
  const nameOf = (id: string) => (id === me ? `${character.name}(나)` : partnerCharacter.name);

  if (!hasBench) {
    return (
      <section className="card">
        <h3>작업대</h3>
        {people.map(([pid, c]) => <GearList key={pid} c={c} label={nameOf(pid)} />)}
        <p className="muted small">작업대를 지으면 정비공이 시간을 들여 두 사람의 장비를 만들고, 고치고, 강화할 수 있다.</p>
      </section>
    );
  }

  const myRack = shelter.rack.filter((r) => r.forId === me);
  const otherRack = shelter.rack.filter((r) => r.forId !== me);

  return (
    <section className="card">
      <h3>작업대</h3>
      {job ? (
        <div className="job">
          <div>
            <strong>{job.makerName}</strong>
            {` · ${nameOf(job.targetId)} 몫 ${equipmentById(job.defId).name} ${KIND_LABEL[job.kind]} 중`}
          </div>
          <div className="muted small">{formatRemaining(job.endsAt - now)} 뒤 완성</div>
          <div className="meter-track thin">
            <div className="meter-fill meter-xp" style={{ width: `${Math.min(100, Math.round(((now - job.startedAt) / (job.endsAt - job.startedAt)) * 100))}%` }} />
          </div>
        </div>
      ) : (
        <p className="muted small">{isMechanic ? "작업대가 비어 있다. 무엇을 만들까?" : `작업대는 비어 있다. 재료를 모아 두면 ${josa(partnerCharacter.name, "이/가")} 만들 수 있다.`}</p>
      )}

      {(myRack.length > 0 || otherRack.length > 0) && (
        <>
          <h4>보관대</h4>
          <ul className="facilities">
            {myRack.map(({ gear }) => (
              <li key={gear.uid} className="facility gift">
                <div>
                  <strong>{gearName(gear)}</strong>
                  <div className="muted small">
                    {gear.maker !== character.name ? `${josa(gear.maker, "이/가")} 만들어 두었다` : "직접 만들었다"} · 내구 {gear.durability}/{maxDurabilityOf(gear)}
                  </div>
                </div>
                <div className="item-actions">
                  <button className="btn btn-small btn-primary" onClick={() => onResult(game.actions.equip(gear.uid))}>입기</button>
                  <button className="btn btn-small" onClick={() => { if (confirm(`${gearName(gear)}을(를) 분해할까요?`)) onResult(game.actions.salvage(gear.uid)); }}>분해</button>
                </div>
              </li>
            ))}
            {otherRack.map(({ gear }) => (
              <li key={gear.uid} className="facility">
                <div>
                  <strong>{gearName(gear)}</strong>
                  <div className="muted small">{josa(partnerCharacter.name, "을/를")} 기다리는 중</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>지금 입고 있는 것</h4>
      {people.map(([pid, c]) => (
        <GearList
          key={pid}
          c={c}
          label={nameOf(pid)}
          actions={isMechanic ? (slot) => {
            const repair = planCraft(character.job, shelter, { kind: "repair", slot, targetId: pid }, c, ctxFor(pid));
            const upgrade = planCraft(character.job, shelter, { kind: "upgrade", slot, targetId: pid }, c, ctxFor(pid));
            return (
              <>
                {repair.ok && (
                  <button className="btn btn-small" disabled={missingFor(stash, repair.cost).length > 0}
                    onClick={() => onResult(game.actions.craft({ kind: "repair", slot, targetId: pid }))}>
                    수리 {repair.hours}시간 · {describeCost(repair.cost)}
                  </button>
                )}
                {upgrade.ok && (
                  <button className="btn btn-small" disabled={missingFor(stash, upgrade.cost).length > 0}
                    onClick={() => onResult(game.actions.craft({ kind: "upgrade", slot, targetId: pid }))}>
                    강화 {upgrade.hours}시간 · {describeCost(upgrade.cost)}
                  </button>
                )}
              </>
            );
          } : undefined}
        />
      ))}

      <h4>설계도</h4>
      <ul className="facilities">
        {EQUIPMENT.map((eq) => {
          const known = shelter.blueprints.includes(eq.id);
          if (!known) {
            return (
              <li key={eq.id} className="facility unknown">
                <div>
                  <strong>??? ({SLOT_LABEL[eq.slot]})</strong>
                  <div className="muted small">{eq.blueprintZone ? `${zoneById(eq.blueprintZone).name} 어딘가에 설계도가 있다는 소문이 있다.` : ""}</div>
                </div>
              </li>
            );
          }
          const ready = missingFor(stash, eq.cost).length === 0;
          const free = isMechanic && !job && !game.isAway(me);
          return (
            <li key={eq.id} className="facility">
              <div>
                <strong>{eq.name}</strong> <span className="badge">{SLOT_LABEL[eq.slot]}</span>
                <div className="muted small">{eq.description} · {CRAFT_HOURS.craft}시간</div>
                <CostLine cost={eq.cost} stash={stash} />
              </div>
              {isMechanic && (
                <div className="item-actions">
                  {people.map(([pid, c]) => (
                    <button key={pid} className="btn btn-small btn-primary" disabled={!free || !ready}
                      onClick={() => onResult(game.actions.craft({ kind: "craft", defId: eq.id, targetId: pid }))}>
                      {pid === me ? "나에게" : `${c.name}에게`}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const KIND_LABEL = { craft: "제작", repair: "수리", upgrade: "강화" } as const;
const SLOTS: EquipSlot[] = ["weapon", "armor", "bag", "tool"];

function GearList({ c, label, actions }: { c: Character; label: string; actions?: (slot: EquipSlot) => ReactNode }) {
  const worn = SLOTS.filter((slot) => c.equipment[slot]);
  return (
    <div className="gear-block">
      <div className="exp-line">
        <span>{label}</span>
        {worn.length === 0 && <span className="muted">맨몸</span>}
      </div>
      {worn.map((slot) => {
        const g = c.equipment[slot]!;
        const max = maxDurabilityOf(g);
        const pct = Math.round((g.durability / max) * 100);
        return (
          <div key={slot} className="gear-row">
            <div className="gear-head">
              <span>
                <span className="badge">{SLOT_LABEL[slot]}</span> {gearName(g)}
                <span className="muted small"> · {g.maker === c.name ? "직접 만듦" : `${g.maker} 제작`}</span>
              </span>
              <span className={`small ${isBroken(g) ? "warn" : "muted"}`}>{isBroken(g) ? "망가짐" : `${g.durability}/${max}`}</span>
            </div>
            <div className="meter-track thin">
              <div className={`meter-fill ${pct < 30 ? "meter-danger" : "meter-hp"}`} style={{ width: `${pct}%` }} />
            </div>
            {actions && <div className="row gear-actions">{actions(slot)}</div>}
          </div>
        );
      })}
    </div>
  );
}

function ExpeditionLine({ label, exp, now, timeline }: { label: string; exp: Expedition | null; now: number; timeline: TimelineEntry[] }) {
  if (!exp) {
    return (
      <div className="exp-line">
        <span>{label}</span>
        <span className="muted">은신처에 있음</span>
      </div>
    );
  }
  const last = latestLine(timeline, exp.startedAt, now);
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
      {last && <div className={`radio small ll-${last.kind}`}>“{last.text}”</div>}
    </div>
  );
}
