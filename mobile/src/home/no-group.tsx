import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from '@/components/button';
import { Card, EmptyState, Tile } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { TabHeader } from '@/components/screen';
import { Text } from '@/components/text';

function LinkCard({ icon, tone, title, text, onPress }: { icon: IconName; tone: 'accent' | 'info'; title: string; text: string; onPress: () => void }) {
  return (
    <Card onPress={onPress}>
      <Row gap={12}>
        <Tile icon={icon} tone={tone} size={40} />
        <Col gap={2} flex={1}>
          <Text v="label">{title}</Text>
          <Text v="bodyS" color="muted">{text}</Text>
        </Col>
        <Icon name="chevron" color="muted" />
      </Row>
    </Card>
  );
}

/** Direkt nach der Anmeldung: noch in keiner Gruppe. */
export function NoGroup() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <TabHeader title="Gruppe" right={<RoundButton icon="bell" label="Benachrichtigungen" onPress={() => router.push('/inbox')} />} />
      <Col gap={16} style={{ paddingHorizontal: 16 }}>
        <EmptyState
          mood="hungry"
          title="Noch keine Gruppe"
          text="Mit einer Gruppe wird gesammelt, ausgelost, gegessen und bewertet. Tritt einer bei oder gründe deine eigene."
          actions={[
            { label: 'Einladungscode eingeben', icon: 'qr', style: { alignSelf: 'stretch' }, onPress: () => router.push('/join') },
            { label: 'Gruppe gründen', icon: 'plus', variant: 'soft', style: { alignSelf: 'stretch' }, onPress: () => router.push('/new-group') },
          ]}
        />
        <LinkCard icon="restaurant" tone="accent" title="Auch ohne Gruppe essen gewesen?" text="Halte es fest und zeig es deinen Freunden." onPress={() => router.push('/special/new')} />
        <LinkCard icon="friends" tone="info" title="Freunde finden" text="Mit deinem Freundescode TOM4 82KD." onPress={() => router.push('/add-friend')} />
      </Col>
    </View>
  );
}
