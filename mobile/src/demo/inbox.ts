import type { Href } from 'expo-router';

import type { Tone } from '@/components/card';
import type { IconName } from '@/components/icon';
import type { Demo } from './store';

export type Message = {
  id: string;
  title: string;
  text?: string;
  /** „Die Connoisseure · gestern“ */
  source: string;
  today?: boolean;
  /** Bild links: ein Icon in seinem Ton oder die Person, um die es geht. */
  icon?: [IconName, Tone];
  by?: string;
  /** Gruppe, in die ein Tipp wechselt. */
  groupId?: string;
  href?: Href;
};

/** Was seit der letzten Anmeldung passiert ist, passend zum Anfang des Prototyps. Neueste zuerst. */
const messages: Message[] = [
  { id: 'drawn', today: true, icon: ['shuffle', 'accent'], title: 'Jana ist ausgelost', text: 'Von Jana kommt das nächste Festmahl: Trattoria Linden.', source: 'Mittagstisch Linden · vor 5 Min.', groupId: 'ml' },
  { id: 'plates', today: true, icon: ['camera', 'accent'], title: 'Zwei Teller sind schon da', text: 'Hanne und Rolf haben ihr Essen fotografiert. Deins fehlt noch.', source: 'Familie Sommer · vor 30 Min.', groupId: 'fs' },
  { id: 'deadline', today: true, icon: ['clock', 'warning'], title: 'Topf schließt in 2 Tagen', text: 'Dein Vorschlag fehlt noch. Frist: So., 20:00.', source: 'Die Connoisseure · vor 2 Std.', groupId: 'dc' },
  { id: 'request', today: true, by: 'Daniel', title: 'Daniel möchte mit dir befreundet sein', source: 'Freunde · vor 3 Std.', href: '/my-friends' },
  { id: 'nudge', by: 'Bea', title: 'Bea hat dich angestupst', text: 'Du hast noch keinen Vorschlag im Topf.', source: 'Die Connoisseure · gestern', groupId: 'dc' },
  { id: 'date', icon: ['calendar', 'primary'], title: 'Termin steht fest', text: 'Fr., 18. Dez., 19:30. Du bist dabei.', source: 'Mittagstisch Linden · Mo.', groupId: 'ml' },
  { id: 'closed', icon: ['check', 'primary'], title: 'Festmahl abgeschlossen', text: 'Gasthaus Krone: Gruppennote 4,1. Die Noten sind aufgedeckt.', source: 'Mittagstisch Linden · So.', groupId: 'ml', href: '/feast/krone-2' },
  { id: 'round', icon: ['play', 'primary'], title: 'Runde 4 startet', text: 'Wirf bis So., 15. Nov., 20:00 ein Restaurant in den Topf.', source: 'Die Connoisseure · 8. Nov.', groupId: 'dc' },
];

/** Nachrichten aus verlassenen Gruppen und abgelehnte Anfragen verschwinden. */
export const currentMessages = ({ groups, requests, friends }: Demo) =>
  messages.filter(({ id, groupId, by }) => (id === 'request' ? by && (requests.includes(by) || friends.includes(by)) : groups.some((group) => group.id === groupId)));
