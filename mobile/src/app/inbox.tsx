import { useRouter } from 'expo-router';
import { Pressable, View, type ViewStyle } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button, haptic } from '@/components/button';
import { EmptyState, Skeleton, Tile } from '@/components/card';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { List } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { person } from '@/demo/data';
import { currentMessages, type Message } from '@/demo/inbox';
import { sampleText } from '@/demo/sample-text';
import { acceptFriend, declineFriend, setDemo, useDemo } from '@/demo/store';
import { t } from '@/lib/i18n';

const row: ViewStyle = { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 16 };

function MessageRow({ message }: { message: Message }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { unread, requests } = useDemo();
  const { id, text, source, icon, by, groupId, href } = message;
  const title = t(message.title);
  const fresh = unread.includes(id);
  const asking = by !== undefined && id === 'request' && requests.includes(by);
  const open = () => {
    setDemo({ unread: unread.filter((other) => other !== id), ...(groupId && { groupId }) });
    if (href) router.push(href);
    else router.dismissTo('/');
  };
  const accept = () => {
    if (!by) return;
    haptic('success');
    acceptFriend(by);
    showToast(t('Du und {by} seid jetzt Freunde.', { by }), { bottom: 16 });
  };
  const content = (
    <>
      {by ? <Avatar person={person(by)} /> : icon && <Tile icon={icon[0]} tone={icon[1]} size={40} />}
      <Col gap={2} flex={1}>
        <Text v={fresh ? 'label' : 'body'}>{title}</Text>
        {text && <Text v="bodyS" color="muted">{t(text)}</Text>}
        <Text v="caption" color="muted">{sampleText(source)}</Text>
        {asking && (
          <Row gap={8} style={{ marginTop: 8 }}>
            <Button size={36} variant="soft" label={t('Annehmen')} onPress={accept} />
            <Button size={36} variant="text" label={t('Ablehnen')} onPress={() => declineFriend(by)} />
          </Row>
        )}
      </Col>
      <View style={{ width: 10, height: 10, marginTop: 6, borderRadius: 5, backgroundColor: fresh ? colors.accent : 'transparent' }} />
    </>
  );
  // Eine offene Anfrage beantwortet man mit ihren zwei Knöpfen, nicht mit der Zeile.
  if (asking) return <View style={row}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={fresh ? t('Ungelesen: {title}', { title }) : title} onPress={open} style={({ pressed }) => [row, { opacity: pressed ? 0.6 : 1 }]}>
      {content}
    </Pressable>
  );
}

function Loading() {
  return (
    <>
      <Skeleton width="20%" height={12} />
      <List inset={68}>
        {[0, 1, 2, 3].map((i) => (
          <Row key={i} gap={12} align="flex-start" style={{ paddingVertical: 12, paddingHorizontal: 16 }}>
            <Skeleton width={40} height={40} radius={12} />
            <Col gap={8} flex={1}>
              <Skeleton width="60%" height={16} />
              <Skeleton width="90%" height={12} />
              <Skeleton width="40%" height={12} />
            </Col>
          </Row>
        ))}
      </List>
    </>
  );
}

/** Alles, was in den Gruppen und bei Freunden passiert ist. Ein Tipp führt dorthin. */
export default function InboxScreen() {
  const { colors } = useTheme();
  const state = useDemo();
  const { condition, unread } = state;
  const shown = currentMessages(state);
  const sections: [string, Message[]][] = [[t('Heute'), shown.filter(({ today }) => today)], [t('Diese Woche'), shown.filter(({ today }) => !today)]];

  if (condition !== 'loading' && shown.length === 0) {
    return (
      <Screen title={t('Postfach')} centered contentStyle={{ paddingBottom: 140 }}>
        <EmptyState bare mood="sleeping" title={t('Noch keine Nachrichten')} text={t('Hier landet, was in deinen Gruppen passiert: neue Runden, Auslosungen, Termine und wer dich angestupst hat.')} />
      </Screen>
    );
  }
  return (
    <Screen title={t('Postfach')} gap={condition === 'loading' ? 12 : 10} right={condition === 'ok' && unread.length > 0 && <Button size={36} variant="text" label={t('Alle gelesen')} onPress={() => setDemo({ unread: [] })} />}>
      {condition === 'loading' ? (
        <Loading />
      ) : (
        <>
          {condition === 'offline' && (
            <Row gap={10} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.infoSoft }}>
              <Icon name="offline" color="info" />
              <Text v="bodyS">{t('Offline · zuletzt aktualisiert 18:42')}</Text>
            </Row>
          )}
          {sections.map(([title, items]) => items.length > 0 && <List key={title} title={title} inset={68}>{items.map((message) => <MessageRow key={message.id} message={message} />)}</List>)}
        </>
      )}
    </Screen>
  );
}
