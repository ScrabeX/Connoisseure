import { useRouter, type Href } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { leavesApp } from '@/demo/only';
import { useDemo } from '@/demo/store';
import { TestMenu } from '@/demo/test-menu';
import { language, t } from '@/lib/i18n';
import { appearances, useAppearance } from '@/settings/appearance';
import { languages } from '@/settings/language';
import { pushSummary } from '@/settings/push';

export default function SettingsScreen() {
  const router = useRouter();
  const demo = useDemo();
  const choice = useAppearance((state) => state.choice);
  const go = (href: Href) => () => router.push(href);
  return (
    <Screen title={t('Einstellungen')}>
      <List title="App">
        <ListRow icon="language" title={t('Sprache')} value={languages[language()]} onPress={go('/settings/language')} />
        <ListRow icon="contrast" title={t('Darstellung')} value={t(appearances[choice])} onPress={go('/settings/appearance')} />
        <ListRow icon="bell" title={t('Benachrichtigungen')} subtitle={pushSummary(demo)} onPress={go('/settings/notifications')} />
      </List>
      <List title={t('Konto')}>
        <ListRow icon="person" title={t('Konto')} subtitle={demo.profile.email} onPress={go('/settings/account')} />
      </List>
      <List title={t('Hilfe')}>
        <ListRow icon="help" title={t('Hilfe & Regeln')} onPress={go('/settings/help')} />
        <ListRow icon="flag" title={t('Idee oder Fehler melden')} onPress={() => leavesApp(t('eine neue Mail'))} />
        <ListRow icon="document" title={t('Rechtliches')} onPress={go('/legal')} />
      </List>
      <List title={t('Nur im Prototyp')}>
        <ListRow icon="shuffle" title={t('Testmenü')} subtitle={t('Phasen, Mitglieder spielen, alle Screens')} onPress={() => openOverlay(<TestMenu />)} />
      </List>
      <Text v="caption" color="muted" center>Connoisseure 1.0.0 (Build 42)</Text>
    </Screen>
  );
}
