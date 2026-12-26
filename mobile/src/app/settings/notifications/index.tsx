import { useRouter } from 'expo-router';

import { GroupBadge } from '@/components/avatar';
import { Banner } from '@/components/card';
import { List, ListRow, SwitchRow } from '@/components/list';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';
import { changePush, groupPushSummary, setTopic, topicOn } from '@/settings/push';
import { sections, topicNames } from '@/settings/topics';

export default function NotificationsScreen() {
  const router = useRouter();
  const demo = useDemo();
  const { on, allowed } = demo.push;
  const active = on && allowed;
  return (
    <Screen title={t('Benachrichtigungen')}>
      {allowed ? (
        <Text color="muted">{t('Was dir aufs Handy geschickt wird. Im Postfach landet immer alles.')}</Text>
      ) : (
        <Banner
          tone="warning"
          icon="bellOff"
          title={t('Push ist aus')}
          text={t('Du bekommst keine Nachrichten aufs Handy. Im Postfach siehst du trotzdem alles.')}
          action={{ label: t('In den Einstellungen erlauben'), onPress: () => changePush({ allowed: true }) }}
        />
      )}
      <List>
        <SwitchRow
          strong
          title={t('Alle Benachrichtigungen')}
          subtitle={on ? t('Einzelne Themen stellst du unten ein.') : t('Aus. Deine Auswahl bleibt gespeichert.')}
          value={active}
          disabled={!allowed}
          onChange={(next) => changePush({ on: next })}
        />
      </List>
      {on && demo.groups.length > 0 && (
        <List title={t('Pro Gruppe')} note={t('Pro Gruppe kannst du Themen abschalten oder die ganze Gruppe stumm stellen.')}>
          {demo.groups.map((group, i) => (
            <ListRow key={group.id} leading={<GroupBadge group={group} size={32} look={i > 0 ? 'soft' : 'full'} />} title={group.name} subtitle={groupPushSummary(demo, group.id)} onPress={() => router.push(`/settings/notifications/${group.id}`)} />
          ))}
        </List>
      )}
      {on && sections.map(([title, topics]) => (
        <List key={title} title={t(title)} inset={16}>
          {topics.map((topic) => <SwitchRow key={topic} title={t(topicNames[topic])} value={active && topicOn(demo, topic)} disabled={!allowed} onChange={(next) => setTopic(topic, next)} />)}
        </List>
      ))}
    </Screen>
  );
}
