/** Ab so viel Ziehen wechselt das Blatt seinen Platz, sonst geht es zurück. */
const PULL = 32;

type Move = {
  /** Scrollstand, als der Finger aufsetzte. */
  start: number;
  /** Scrollstand beim Loslassen, und wohin der Schwung noch trägt. */
  y: number;
  aim?: number;
  rest: number;
};

/**
 * Wo das Blatt der Restaurant-Seite nach einer Bewegung liegen bleibt: bei 0 (große Karte), bei `rest` (Ruhelage) oder weiter oben im Inhalt, nie dazwischen.
 * Wer aus dem Inhalt kommt, landet erst in der Ruhelage und nicht gleich auf der großen Karte.
 */
export function landing({ start, y, aim = y, rest }: Move) {
  if (y >= rest) return y;
  if (start > rest + 1) return rest;
  if (start < rest / 2) return aim > PULL ? rest : 0;
  return aim < rest - PULL ? 0 : rest;
}
