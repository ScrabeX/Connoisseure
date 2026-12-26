import { useLocalSearchParams } from 'expo-router';

import { List, SwitchRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { groupTopicOn, isMuted, mute, setGroupTopic } from '@/settings/push';
import { groupTopics, topicNames } from '@/settings/topics';

export default function GroupNotificationsScreen() {
  const { group: id } = useLocalSearchParams<{ group: string }>();
  const demo = useDemo();
  const muted = isMuted(demo, id);
  return (
    <Screen title={demo.groups.find((group) => group.id === id)?.name}>
      <List note={t('Stumm heißt: keine Push-Nachrichten aus dieser Gruppe. Die App zeigt trotzdem alles.')}>
        <SwitchRow icon="bellOff" title={t('Gruppe stummschalten')} value={muted} onChange={(next) => mute(id, next)} />
      </List>
      <List title={t('Themen in dieser Gruppe')} inset={16} note={t('Freundes-Nachrichten gelten für alle Gruppen und stehen auf der Seite davor.')}>
        {groupTopics.map((topic) => (
          <SwitchRow key={topic} title={t(topicNames[topic])} value={!muted && groupTopicOn(demo, id, topic)} disabled={muted} onChange={(on) => setGroupTopic(demo, id, topic, on)} />
        ))}
      </List>
    </Screen>
  );
}
