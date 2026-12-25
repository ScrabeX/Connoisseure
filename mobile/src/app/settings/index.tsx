import { useRouter, type Href } from 'expo-router';

import { List, ListRow } from '@/components/list';
import { openOverlay } from '@/components/overlay';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { leavesApp } from '@/demo/only';
import { useDemo } from '@/demo/store';
import { TestMenu } from '@/demo/test-menu';
import { appearances, useAppearance } from '@/settings/appearance';
import { pushSummary } from '@/settings/push';

export default function SettingsScreen() {
  const router = useRouter();
  const demo = useDemo();
  const choice = useAppearance((state) => state.choice);
  const go = (href: Href) => () => router.push(href);
  return (
    <Screen title="Einstellungen">
      <List title="App">
        <ListRow icon="language" title="Sprache" value="Deutsch" onPress={go('/settings/language')} />
        <ListRow icon="contrast" title="Darstellung" value={appearances[choice]} onPress={go('/settings/appearance')} />
        <ListRow icon="bell" title="Benachrichtigungen" subtitle={pushSummary(demo)} onPress={go('/settings/notifications')} />
      </List>
      <List title="Konto">
        <ListRow icon="person" title="Konto" subtitle={demo.profile.email} onPress={go('/settings/account')} />
      </List>
      <List title="Hilfe">
        <ListRow icon="help" title="Hilfe & Regeln" onPress={go('/settings/help')} />
        <ListRow icon="flag" title="Idee oder Fehler melden" onPress={() => leavesApp('eine neue Mail')} />
        <ListRow icon="document" title="Rechtliches" onPress={go('/legal')} />
      </List>
      <List title="Nur im Prototyp">
        <ListRow icon="shuffle" title="Testmenü" subtitle="Phasen, Mitglieder spielen, alle Screens" onPress={() => openOverlay(<TestMenu />)} />
      </List>
      <Text v="caption" color="muted" center>Connoisseure 1.0.0 (Build 42)</Text>
    </Screen>
  );
}
