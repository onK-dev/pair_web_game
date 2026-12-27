import { useEffect, useRef } from "react";
import { DECOR, SLOTS, type DecorState, type Shelter, type SlotKind } from "@game";
import { DECOR_SPRITES, FACILITY_SPRITES, PERSON_SPRITES, type Px } from "../pixel/sprites";

const W = 176, H = 124, FLOOR = 60;

export function PixelRoom({ shelter, decor, home, night, picking, onSlot }: {
  shelter: Shelter; decor: DecorState; home: ("medic" | "mechanic")[]; night: boolean;
  picking: SlotKind | null; onSlot: (slotId: string) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    const box = (color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
    const draw = (px: Px[], x: number, y: number) => px.forEach(([k, a, b, w, h]) => box(k, x + a, y + b, w, h));
    // 1층: 돌벽과 바닥
    box("#4a413a", 0, 0, W, FLOOR);
    for (let y = 0; y < FLOOR; y += 10) for (let x = (y / 10) % 2 ? -10 : 0; x < W; x += 20) {
      box((x * 7 + y * 3) % 4 === 0 ? "#554b43" : "#4f453e", x, y, 19, 9);
    }
    box("#332a24", 0, FLOOR, W, H - FLOOR);
    for (let y = FLOOR; y < H; y += 8) { box("#3d322a", 0, y, W, 7); for (let x = (y * 5) % 34; x < W; x += 34) box("#2b231e", x, y, 1, 7); }
    box("#241d19", 0, FLOOR - 2, W, 2);
    // 2층: 벽 장식 → 시설 → 사람 → 바닥 장식
    const place = (kind: SlotKind) => SLOTS.filter((s) => s.kind === kind).forEach((s) => { const id = decor.placed[s.id]; if (id) draw(DECOR_SPRITES[id], s.x, s.y); });
    place("wall");
    for (const [id, s] of Object.entries(FACILITY_SPRITES)) if (id !== "garden" && shelter.facilities[id as keyof typeof shelter.facilities]) draw(s.px, s.x, s.y);
    home.forEach((job) => draw(PERSON_SPRITES[job], job === "medic" ? 32 : 104, 66));
    if (shelter.facilities.garden) draw(FACILITY_SPRITES.garden.px, FACILITY_SPRITES.garden.x, FACILITY_SPRITES.garden.y);
    place("floor");
    // 3층: 밤 어둠과 불빛
    if (night) {
      box("rgba(12,14,34,0.42)", 0, 0, W, H);
      const glow = (x: number, y: number, r: number) => { const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, "rgba(255,190,90,0.38)"); g.addColorStop(1, "rgba(255,190,90,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
      if (shelter.facilities.stove) glow(59, 56, 44);
      SLOTS.forEach((s) => { if (decor.placed[s.id] === "lantern") glow(s.x + 6, s.y + 8, 36); });
    }
  }, [shelter.facilities, decor, home.join(), night]);

  const names = Object.values(decor.placed).map((id) => DECOR.find((d) => d.id === id)?.name).join(", ");
  return (
    <div className="room">
      <canvas ref={ref} width={W} height={H} role="img" aria-label={`은신처 그림. 놓인 물건: ${names || "없음"}`} />
      {picking && SLOTS.filter((s) => s.kind === picking).map((s, i) => (
        <button key={s.id} className="slot" aria-label={`${i + 1}번 자리에 놓기`} onClick={() => onSlot(s.id)}
          style={{ left: `${(s.x / W) * 100}%`, top: `${((s.y - 2) / H) * 100}%` }}>{i + 1}</button>
      ))}
    </div>
  );
}
