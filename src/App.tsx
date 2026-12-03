import { useCallback, useEffect, useRef, useState } from "react";
import { josa } from "@game";
import { useDemoGame } from "./demo/useDemoGame";
import { StatusBar } from "./components/StatusBar";
import { ShelterTab } from "./components/ShelterTab";
import { ExpeditionTab } from "./components/ExpeditionTab";
import { KitchenTab } from "./components/KitchenTab";
import { ReportCard } from "./components/ReportCard";

type Tab = "shelter" | "expedition" | "kitchen" | "journal";

const TABS: { id: Tab; label: string }[] = [
  { id: "shelter", label: "은신처" },
  { id: "expedition", label: "원정" },
  { id: "kitchen", label: "부엌" },
  { id: "journal", label: "일지" },
];

export default function App() {
  const game = useDemoGame();
  const [tab, setTab] = useState<Tab>("shelter");
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // 내 원정이 끝나 새 보고서가 생기면 알려 준다
  const lastSeen = useRef(game.reports[0]?.id);
  useEffect(() => {
    const newest = game.reports[0];
    if (newest && newest.id !== lastSeen.current) {
      lastSeen.current = newest.id;
      const who = game.state.characters[newest.characterId as "p1" | "p2"].name;
      flash(`${who}의 원정대가 돌아왔다.`);
    }
  }, [game.reports, game.state.characters, flash]);

  const myReports = game.reports.filter((r) => r.characterId === game.me);

  return (
    <div className="app">
      <header className="topbar">
        <div className="title">남은 길</div>
        <button className="btn btn-small" onClick={game.actions.switchPlayer}>
          {josa(game.partnerCharacter.name, "으로/로")} 전환
        </button>
      </header>

      <StatusBar character={game.character} now={game.now} />

      <main>
        {tab === "shelter" && <ShelterTab game={game} flash={flash} />}
        {tab === "expedition" && <ExpeditionTab game={game} flash={flash} />}
        {tab === "kitchen" && <KitchenTab game={game} flash={flash} />}
        {tab === "journal" && (
          <div className="stack">
            {myReports.length === 0 && <p className="muted center">아직 기록된 원정이 없다.</p>}
            {myReports.map((r) => (
              <ReportCard key={r.id} report={r} />
            ))}
          </div>
        )}
      </main>

      <section className="demo-bar">
        <span className="muted small">데모 모드 · 서버 없이 이 기기에만 저장됨</span>
        <div className="row">
          <button className="btn btn-small" onClick={() => game.actions.fastForward(1)}>+1시간</button>
          <button className="btn btn-small" onClick={() => game.actions.fastForward(4)}>+4시간</button>
          <button
            className="btn btn-small"
            onClick={() => {
              if (confirm("데모 진행을 모두 지우고 처음부터 시작할까요?")) game.actions.reset();
            }}
          >
            초기화
          </button>
        </div>
      </section>

      {toast && <div className="toast">{toast}</div>}

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
