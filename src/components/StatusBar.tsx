import { gearName, isBroken, isInjured, JOB_LABEL, xpToNext, type Character } from "@game";
import { formatRemaining } from "./format";

export function StatusBar({ character, now }: { character: Character; now: number }) {
  const hpPct = Math.round((character.hp / character.maxHp) * 100);
  const xpPct = Math.round((character.xp / xpToNext(character.level)) * 100);
  const injured = isInjured(character, now);
  return (
    <section className="status">
      <div className="status-top">
        <div>
          <div className="status-name">{character.name}</div>
          <div className="status-job">{JOB_LABEL[character.job]} · Lv.{character.level}</div>
        </div>
        {injured && character.injuredUntil !== null && (
          <span className="badge badge-danger">부상 · {formatRemaining(character.injuredUntil - now)}</span>
        )}
        {!injured && character.restXp > 0 && <span className="badge">휴식 보너스 {character.restXp}</span>}
      </div>
      <Meter label="체력" value={`${character.hp} / ${character.maxHp}`} pct={hpPct} tone={hpPct < 30 ? "danger" : "hp"} />
      <Meter label="경험치" value={`${character.xp} / ${xpToNext(character.level)}`} pct={xpPct} tone="xp" />
      <div className="stats">
        <span>체력 {character.stats.vitality}</span>
        <span>근력 {character.stats.strength}</span>
        <span>민첩 {character.stats.agility}</span>
        <span>감각 {character.stats.senses}</span>
      </div>
      {Object.values(character.equipment).length > 0 && (
        <div className="chips status-gear">
          {Object.values(character.equipment).map((g) => g && (
            <span key={g.uid} className={`chip ${isBroken(g) ? "chip-broken" : ""}`}>{gearName(g)}{isBroken(g) ? " (망가짐)" : ""}</span>
          ))}
        </div>
      )}
    </section>
  );
}

function Meter({ label, value, pct, tone }: { label: string; value: string; pct: number; tone: "hp" | "xp" | "danger" }) {
  return (
    <div className="meter">
      <div className="meter-label">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="meter-track">
        <div className={`meter-fill meter-${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}
