import type { Group } from '@/demo/store';
import { Drawn } from './drawn';
import { Finished } from './finished';
import { Running } from './running';
import { Collecting, Waiting } from './waiting';

/** Die Hauptkarte zeigt immer die Phase, in der die Gruppe gerade ist. */
export function Hero({ group }: { group: Group }) {
  const { phase } = group;
  if (phase === 'collecting') return <Collecting group={group} />;
  if (phase === 'drawn' || phase === 'booked' || phase === 'today') return <Drawn group={group} />;
  if (phase === 'running') return <Running group={group} />;
  if (phase === 'finished') return <Finished group={group} />;
  return <Waiting group={group} />;
}
