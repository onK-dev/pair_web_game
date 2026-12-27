import { useEffect, useRef, useState } from "react";
import { DECOR, SLOTS, type DecorState, type Job, type Shelter, type SlotKind } from "@game";
import { FACILITY_SPOTS, loadSprites, sprite } from "../pixel/sprites";

const W = 192, H = 144;
const PEOPLE: Record<Job, [number, number]> = { medic: [80, 88], mechanic: [100, 92] };

export function PixelRoom({ shelter, decor, home, night, picking, onSlot }: {
  shelter: Shelter; decor: DecorState; home: Job[]; night: boolean;
  picking: SlotKind | null; onSlot: (slotId: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { let on = true; loadSprites().then(() => on && setReady(true)); return () => { on = false; }; }, []);

  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c || !ready) return;
    c.imageSmoothingEnabled = false;
    const put = (name: string, x: number, y: number, shadow = true) => {
      const img = sprite(name);
      if (!img) return;
      if (shadow) { c.fillStyle = "rgba(44,29,53,0.43)"; c.fillRect(x + 1, y + img.height - 3, img.width, 4); }
      c.drawImage(img, x, y);
    };
    // 장식은 자리의 가운데 아래를 기준으로 놓는다
    const place = (kind: SlotKind) => SLOTS.filter((s) => s.kind === kind).forEach((s) => {
      const id = decor.placed[s.id], img = id && sprite(id);
      if (img) put(id, Math.round(s.x - img.width / 2), s.y - img.height, kind === "floor");
    });
    const glow = (x: number, y: number, r: number) => {
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, "rgba(255,180,90,0.40)"); g.addColorStop(1, "rgba(255,180,90,0)");
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const draw = (frame: number) => {
      c.clearRect(0, 0, W, H);
      put("room", 0, 0, false);
      put("rug", 66, 82, false);
      place("wall");
      for (const [id, [x, y]] of Object.entries(FACILITY_SPOTS)) if (shelter.facilities[id as keyof typeof shelter.facilities]) put(id, x, y);
      home.forEach((job, i) => {
        const img = sprite(job);
        if (!img) return;
        const [x, y] = PEOPLE[job];
        c.fillStyle = "rgba(44,29,53,0.43)"; c.fillRect(x + 2, y + 14, 10, 3);
        c.drawImage(img, ((frame + i * 3) % 6) * 13, 0, 13, 16, x, y, 13, 16);
      });
      place("floor");
      if (night) {
        c.fillStyle = "rgba(16,14,40,0.45)"; c.fillRect(0, 0, W, H);
        if (shelter.facilities.stove) glow(44, 55, 46);
        SLOTS.forEach((s) => { if (decor.placed[s.id] === "lantern") glow(s.x, s.y - 7, 40); });
      }
    };
    let frame = 0;
    draw(frame);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => draw(++frame), 180);
    return () => clearInterval(t);
  }, [ready, shelter.facilities, decor, home.join(), night]);

  const names = Object.values(decor.placed).map((id) => DECOR.find((d) => d.id === id)?.name).join(", ");
  return (
    <div className="room">
      <canvas ref={ref} width={W} height={H} role="img" aria-label={`은신처 그림. 놓인 물건: ${names || "없음"}`} />
      {picking && SLOTS.filter((s) => s.kind === picking).map((s, i) => (
        <button key={s.id} className="slot" aria-label={`${i + 1}번 자리에 놓기`} onClick={() => onSlot(s.id)}
          style={{ left: `${(s.x / W) * 100}%`, top: `${((s.y - 9) / H) * 100}%` }}>{i + 1}</button>
      ))}
    </div>
  );
}
