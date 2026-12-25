import type { Href } from 'expo-router';

import type { Feast } from '@/demo/data';

/** Pott deckt auf. Ist das Festmahl damit zu Ende, kommt es als `feast` mit, und danach geht es auf seine Seite. */
export const reveal = (feast?: Feast): Href => (feast ? `/feast/reveal?feast=${feast.id}` : '/feast/reveal');
