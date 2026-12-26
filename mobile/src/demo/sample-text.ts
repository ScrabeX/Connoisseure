import { language } from '@/lib/i18n';

// Die Beispieldaten tragen fertige deutsche Zeitangaben („Do., 12. Nov. 2026“, „vor 2 Tagen“). Mit den echten Daten entfällt das.
const english: Record<string, string> = {
  Mo: 'Mon', Di: 'Tue', Mi: 'Wed', Do: 'Thu', Fr: 'Fri', Sa: 'Sat', So: 'Sun',
  März: 'March', Mär: 'Mar', Mai: 'May', Okt: 'Oct', Dez: 'Dec',
  Januar: 'January', Februar: 'February', Juni: 'June', Juli: 'July', Oktober: 'October', Dezember: 'December',
  bis: 'to', ab: 'from', Täglich: 'Daily', heute: 'today', gestern: 'yesterday', Freunde: 'Friends', Sonderfestmahl: 'Special feast',
};

/** Zeitangaben und Anlässe aus den Beispieldaten in der gewählten Sprache. */
export const sampleText = (text: string) =>
  language() === 'de'
    ? text
    : text
        .replace(/Festmahl mit (\d+) Leuten/, 'Feast with $1 people')
        .replace('gerade eben', 'just now')
        .replace('letzte Woche', 'last week')
        .replace(/vor (\d+) (Tag|Std|Min)\S*/, (_, count, unit: 'Tag' | 'Std' | 'Min') => `${count} ${{ Tag: 'days', Std: 'h', Min: 'min' }[unit]} ago`)
        // „12.“ und „Nov.“ verlieren den Punkt.
        .replace(/(\p{L}+|\d+)\.(?!\d)/gu, '$1')
        .replace(/\p{L}+/gu, (word) => english[word] ?? word);
