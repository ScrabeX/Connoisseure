import { useState } from 'react';

import { setDemo, useDemo, type Rating } from '@/demo/store';
import { emptyRating } from './fields';

/** Eine Bewertung beim Ausfüllen. Wischt man das Blatt weg, ist beim nächsten Öffnen alles noch da. */
export function useDraft(key: string, start = emptyRating) {
  const [rating, setRating] = useState(() => useDemo.getState().drafts[key] ?? start);
  const keep = (draft?: Rating) => setDemo(({ drafts }) => ({ drafts: { ...drafts, [key]: draft } }));
  return {
    rating,
    change: (next: Rating) => {
      setRating(next);
      keep(next);
    },
    forget: () => keep(),
  };
}
