import { useEffect, useState } from 'react';

import { onSignedInChange } from '@/lib/api';

/** undefined, solange die gespeicherte Sitzung noch geladen wird. */
export function useSignedIn() {
  const [signedIn, setSignedIn] = useState<boolean>();
  useEffect(() => onSignedInChange(setSignedIn), []);
  return signedIn;
}
