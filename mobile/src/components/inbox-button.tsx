import { useRouter } from 'expo-router';

import { RoundButton } from './button';
import { currentMessages } from '@/demo/inbox';
import { useDemo } from '@/demo/store';

/** Glocke mit der Zahl neuer Nachrichten, öffnet das Postfach. */
export function InboxButton({ plain = false }: { plain?: boolean }) {
  const router = useRouter();
  const unread = useDemo((state) => currentMessages(state).filter(({ id }) => state.unread.includes(id)).length);
  return <RoundButton icon="bell" look={plain ? 'plain' : 'glass'} label="Benachrichtigungen" badge={unread} onPress={() => router.push('/inbox')} />;
}
