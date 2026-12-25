// Rechnet zwischen Stadtplan und Bildschirm um. Der Plan misst in Metern ab seiner Nordwestecke, der Bildschirm in Punkten.

export type Point = { x: number; y: number };
type Size = { width: number; height: number };
/** `dark` ist dasselbe Stück für die dunkle Darstellung. */
export type Tile = Point & Size & { image: number; dark: number };
/** Eine Stadt in Stufen, von grob nach fein. In `m` Metern je Punkt ist eine Stufe gezeichnet. */
export type Region = Size & { levels: { m: number; tiles: Tile[] }[] };

/** Welche Stelle des Plans zu sehen ist und wie viele Meter auf einen Punkt kommen. */
export type View = Point & { m: number };
/** Der Ausschnitt auf dem Bildschirm. Die Stelle, auf die man schaut, liegt darin auf `ax`, `ay`. */
export type Frame = Size & { ax: number; ay: number };
/** So viel ist am Rand des Ausschnitts verdeckt. */
export type Edges = { top: number; bottom: number; side: number };

/** Weiter hinein wird der Plan unscharf, weiter hinaus reicht er nicht über einen großen Bildschirm. */
const NEAR = 1;
const FAR = 16.7;
/** So viel Überblick darf der Anfang höchstens zeigen, sonst wären alle Restaurants nur Punkte. */
const OVERVIEW = 13;
const between = (low: number, value: number, high: number) => {
  'worklet';
  return Math.min(high, Math.max(low, value));
};

/** Hält den Ausschnitt innerhalb des Plans. */
export function hold({ x, y, m: wanted }: View, region: Size, frame: Frame): View {
  'worklet';
  const m = between(NEAR, wanted, Math.min(FAR, region.width / frame.width, region.height / frame.height));
  return {
    m,
    x: between(frame.ax * m, x, region.width - (frame.width - frame.ax) * m),
    y: between(frame.ay * m, y, region.height - (frame.height - frame.ay) * m),
  };
}

/** Zoomt, und was unter dem Finger `at` liegt, bleibt dort. */
export function zoomAt(view: View, wanted: number, at: Point, region: Size, frame: Frame): View {
  'worklet';
  const { m } = hold({ ...view, m: wanted }, region, frame);
  return hold({ m, x: view.x + (at.x - frame.ax) * (view.m - m), y: view.y + (at.y - frame.ay) * (view.m - m) }, region, frame);
}

/** Wo eine Stelle des Plans auf dem Bildschirm liegt. */
export const onScreen = (point: Point, view: View, frame: Frame): Point => ({ x: frame.ax + (point.x - view.x) / view.m, y: frame.ay + (point.y - view.y) / view.m });

/** Zeigt alle Punkte auf einmal. Liegt einer weit draußen, bleibt er weg, damit die anderen nicht aufeinanderkleben. */
export function fit(points: Point[], region: Size, frame: Frame, { top, bottom, side }: Edges): View {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [left, right, upper, lower] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const free = { width: frame.width - 2 * side, height: frame.height - top - bottom };
  const m = Math.max((right - left) / free.width, (lower - upper) / free.height, 2);
  if (m > OVERVIEW && points.length > 2) {
    const middle = { x: middleOf(xs), y: middleOf(ys) };
    const far = ({ x, y }: Point) => Math.hypot(x - middle.x, y - middle.y);
    const farthest = points.reduce((a, b) => (far(b) > far(a) ? b : a));
    return fit(points.filter((point) => point !== farthest), region, frame, { top, bottom, side });
  }
  return hold({ m, x: (left + right) / 2 + (frame.ax - frame.width / 2) * m, y: (upper + lower) / 2 + (frame.ay - top - free.height / 2) * m }, region, frame);
}
const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Schiebt den Ausschnitt gerade so weit, dass der Punkt frei zu sehen ist. */
export function reveal(point: Point, view: View, region: Size, frame: Frame, { top, bottom, side }: Edges): View {
  const { x, y } = onScreen(point, view, frame);
  const shift = { x: x - between(side, x, frame.width - side), y: y - between(top, y, frame.height - bottom) };
  return hold({ m: view.m, x: view.x + shift.x * view.m, y: view.y + shift.y * view.m }, region, frame);
}

/** Etwas auf der Karte. Die Spitze steht auf `x`, `y`, darüber ist es so breit und hoch. */
export type Spot = Point & Size & { key: string };
/** So breit ist ein Restaurant, für dessen Pille kein Platz ist. */
export const DOT = 16;
/** So weit daneben zählt ein Tipp noch. */
const REACH = 24;

/** Welche Restaurants nur als kleiner Punkt zu sehen sind, weil ihre Pille auf einer anderen läge. Die ersten haben Vorrang. */
export function crowded(spots: Spot[], m: number): Set<string> {
  const placed: Spot[] = [];
  const small = new Set<string>();
  for (const spot of spots) {
    const apart = (other: Spot) => Math.abs(spot.x - other.x) / m >= (spot.width + other.width) / 2 + 4 || spot.y / m - spot.height >= other.y / m + 4 || other.y / m - other.height >= spot.y / m + 4;
    if (placed.every(apart)) placed.push(spot);
    else small.add(spot.key);
  }
  return small;
}

/** Was ein Tipp trifft: das Restaurant, das dem Finger am nächsten ist. Nichts, wenn keines in der Nähe liegt. Eine Pille liegt über den Punkten, auf ihr trifft man also immer sie. */
export function hit(finger: Point, spots: Spot[], small: Set<string>, view: View, frame: Frame): string | undefined {
  let best: { key: string; far: number; dot: boolean; middle: number } | undefined;
  for (const { key, width, height, ...point } of spots) {
    const dot = small.has(key);
    const at = onScreen(point, view, frame);
    const box = dot ? { x: at.x, y: at.y, half: DOT / 2, tall: DOT / 2 } : { x: at.x, y: at.y - height / 2, half: width / 2, tall: height / 2 };
    const dx = Math.abs(finger.x - box.x);
    const dy = Math.abs(finger.y - box.y);
    const far = Math.hypot(Math.max(0, dx - box.half), Math.max(0, dy - box.tall));
    const middle = Math.hypot(dx, dy);
    if (far <= REACH && (!best || far < best.far || (far === best.far && (dot === best.dot ? middle < best.middle : best.dot)))) best = { key, far, dot, middle };
  }
  return best?.key;
}

/** Die Bilder für einen Ausschnitt, grobe zuerst. Die groben bleiben unter den feinen liegen, bis die geladen sind. */
export function tilesFor({ x, y, m }: View, { levels }: Region, frame: Frame): Tile[] {
  // Etwas über den Rand hinaus, damit beim Wischen schon da ist, was gleich kommt.
  const spare = 120;
  const [left, right] = [x - (frame.ax + spare) * m, x + (frame.width - frame.ax + spare) * m];
  const [top, bottom] = [y - (frame.ay + spare) * m, y + (frame.height - frame.ay + spare) * m];
  const enough = levels.findIndex((level) => level.m <= m * Math.SQRT2);
  return (enough < 0 ? levels : levels.slice(0, enough + 1)).flatMap(({ tiles }) => tiles.filter((tile) => tile.x < right && tile.x + tile.width > left && tile.y < bottom && tile.y + tile.height > top));
}
