import { useRouter } from 'expo-router';

import { EmptyState, LinkCard } from '@/components/card';
import { InboxButton } from '@/components/inbox-button';
import { Screen, TabHeader } from '@/components/screen';
import { t } from '@/lib/i18n';

/** Direkt nach der Anmeldung: noch in keiner Gruppe. */
export function NoGroup() {
  const router = useRouter();
  return (
    <Screen tabs top={0} gap={16} header={<TabHeader title={t('Gruppe')} right={<InboxButton />} />}>
      <EmptyState
        mood="hungry"
        title={t('Noch keine Gruppe')}
        text={t('Mit einer Gruppe wird gesammelt, ausgelost, gegessen und bewertet. Tritt einer bei oder gründe deine eigene.')}
        actions={[
          { label: t('Einladungscode eingeben'), icon: 'qr', style: { alignSelf: 'stretch' }, onPress: () => router.push('/join') },
          { label: t('Gruppe gründen'), icon: 'plus', variant: 'soft', style: { alignSelf: 'stretch' }, onPress: () => router.push('/new-group') },
        ]}
      />
      <LinkCard icon="restaurant" tone="accent" title={t('Auch ohne Gruppe essen gewesen?')} text={t('Halte es fest und zeig es deinen Freunden.')} onPress={() => router.push('/special/new')} />
      <LinkCard icon="addFriend" tone="info" title={t('Freunde finden')} text={t('Mit deinem Freundescode TOM4 82KD.')} onPress={() => router.push('/add-friend')} />
    </Screen>
  );
}
