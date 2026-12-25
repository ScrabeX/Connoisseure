/** Ab so viel Weg schließt sich ein hohes Blatt, ein niedriges schon ab der Hälfte. */
const FAR = 240;
/** So lange trägt der Schwung das Blatt nach dem Loslassen noch weiter, in Sekunden. */
const GLIDE = 0.2;

/** Ob ein heruntergezogenes Blatt beim Loslassen zugeht: Es ist weit genug unten, oder der Schwung trägt es dorthin. */
export function goesAway({ y, speed, height }: { y: number; /** Punkte pro Sekunde, nach unten positiv. */ speed: number; height: number }) {
  'worklet';
  return y + speed * GLIDE > Math.min(height / 2, FAR);
}
