import { setDemo, type Demo } from '@/demo/store';
import { plural } from '@/lib/format';
import { t } from '@/lib/i18n';
import { groupTopics, type Topic } from './topics';

export const isMuted = ({ push }: Demo, groupId: string) => push.groups[groupId]?.muted ?? false;
export const topicOn = ({ push }: Demo, topic: Topic) => push.topics[topic] ?? true;
/** Was in einer Gruppe nicht eigens eingestellt ist, folgt der Einstellung für alle. */
export const groupTopicOn = (demo: Demo, groupId: string, topic: Topic) => demo.push.groups[groupId]?.topics?.[topic] ?? topicOn(demo, topic);

export const changePush = (patch: Partial<Demo['push']>) => setDemo(({ push }) => ({ push: { ...push, ...patch } }));
export const setTopic = (topic: Topic, on: boolean) => setDemo(({ push }) => ({ push: { ...push, topics: { ...push.topics, [topic]: on } } }));
const changeGroup = (groupId: string, patch: Demo['push']['groups'][string]) =>
  setDemo(({ push }) => ({ push: { ...push, groups: { ...push.groups, [groupId]: { ...push.groups[groupId], ...patch } } } }));
export const mute = (groupId: string, muted: boolean) => changeGroup(groupId, { muted });
export const setGroupTopic = (demo: Demo, groupId: string, topic: Topic, on: boolean) => changeGroup(groupId, { topics: { ...demo.push.groups[groupId]?.topics, [topic]: on } });

/** „Für 2 Gruppen an“ */
export function pushSummary(demo: Demo) {
  if (!demo.push.on || !demo.push.allowed) return t('Aus');
  const loud = demo.groups.filter(({ id }) => !isMuted(demo, id)).length;
  if (loud === 0) return t('An');
  return t('Für {count} an', { count: plural(loud, t('Gruppe'), t('Gruppen')) });
}

/** „Alle Themen an“, „2 Themen aus“ oder „Stumm“ */
export function groupPushSummary(demo: Demo, groupId: string) {
  if (isMuted(demo, groupId)) return t('Stumm');
  const off = groupTopics.filter((topic) => !groupTopicOn(demo, groupId, topic)).length;
  return off === 0 ? t('Alle Themen an') : t('{count} aus', { count: plural(off, t('Thema'), t('Themen')) });
}
