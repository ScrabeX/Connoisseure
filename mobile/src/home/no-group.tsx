import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, LinkCard } from '@/components/card';
import { InboxButton } from '@/components/inbox-button';
import { Col } from '@/components/layout';
import { TabHeader } from '@/components/screen';

/** Direkt nach der Anmeldung: noch in keiner Gruppe. */
export function NoGroup() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <TabHeader title="Gruppe" right={<InboxButton />} />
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
        <LinkCard icon="addFriend" tone="info" title="Freunde finden" text="Mit deinem Freundescode TOM4 82KD." onPress={() => router.push('/add-friend')} />
      </Col>
    </View>
  );
}
