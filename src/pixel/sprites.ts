// 은신처 그림 불러오기. sprites/는 직접 그린 것(scripts/draw-sprites.py), people/는 그림팩 수정본.
// people/는 재배포 금지라 저장소가 공개일 때는 비워 둔다. 없으면 사람만 안 그려진다.
const files = import.meta.glob<string>("./{sprites,people}/*.png", { eager: true, query: "?url", import: "default" });
const zones = import.meta.glob<string>("./zones/*.png", { eager: true, query: "?url", import: "default" });

/** 원정 지역 그림(176x80). 팩 조합이라 커밋하지 않는다. 없으면 undefined */
export const zoneUrl = (id: string): string | undefined => zones[`./zones/${id}.png`];

const images = new Map<string, HTMLImageElement>();

export const spriteUrl = (name: string): string | undefined => files[`./sprites/${name}.png`] ?? files[`./people/${name}.png`];

/** 모든 그림을 한 번만 읽는다 */
export const loadSprites = (() => {
  let ready: Promise<void> | null = null;
  return () => (ready ??= Promise.all(Object.entries(files).map(([path, url]) => new Promise<void>((done) => {
    const img = new Image();
    img.onload = () => { images.set(path.split("/").pop()!.replace(".png", ""), img); done(); };
    img.onerror = () => done();
    img.src = url;
  }))).then(() => undefined));
})();

export const sprite = (name: string) => images.get(name);

/** 시설 자리: 왼쪽 위 좌표 */
export const FACILITY_SPOTS: Record<string, [number, number]> = {
  bed: [8, 40], stove: [34, 30], workbench: [74, 36], infirmary: [114, 34], rain_collector: [166, 32], garden: [144, 112],
};
