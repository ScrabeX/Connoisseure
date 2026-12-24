import { router } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/field';
import { Col } from '@/components/layout';
import { List, ListRow, SwitchRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';
import { Text } from '@/components/text';
import { ME } from './data';
import { stage } from './stage';
import { nextSteps } from './steps';
import { initialDemo, isAdmin, setDemo, updateGroup, useDemo, useGroup, type Condition, type Phase } from './store';

const phases: [Phase, string][] = [
  ['new', 'Neue Gruppe'], ['collecting', 'Sammeln'], ['closed', 'Topf zu'], ['voting', 'Termin'], ['ready', 'Bereit'], ['drawn', 'Ausgelost'], ['booked', 'Tisch steht'], ['today', 'Heute'], ['running', 'Bewerten'],
  ['finished', 'Durch'], ['paused', 'Pause'],
];
const conditions: [Condition, string][] = [['ok', 'Normal'], ['loading', 'Lädt'], ['error', 'Fehler'], ['offline', 'Offline']];

function Choices<T>({ title, options, value, onChange }: { title: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <Col gap={8}>
      <Text v="over" color="muted">{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map(([option, label]) => <Chip key={label} label={label} selected={option === value} onPress={() => onChange(option)} />)}
      </View>
    </Col>
  );
}

/** Spielt die anderen, springt zwischen den Phasen und findet jeden Screen des Designs. */
export function TestMenu() {
  const { condition, nextDrawn, testButton, groupId } = useDemo();
  const group = useGroup();
  const steps = groupId ? nextSteps(group) : [];
  const run = (action: () => void) => () => {
    closeOverlay();
    action();
  };
  return (
    <Sheet title="Testmenü" subtitle="Nur im Prototyp. Alles sind Beispieldaten, nichts wird gespeichert.">
      {steps.length > 0 && (
        <Col gap={8}>
          <Text v="over" color="muted">Was als Nächstes passiert</Text>
          {steps.map((step, i) => (
            <Button key={step.label} size={48} variant={i === 0 ? 'primary' : 'outline'} label={step.label} onPress={run(() => { router.dismissTo('/'); step.run(); })} />
          ))}
        </Col>
      )}
      <Choices title="Zu einer Phase springen" options={phases} value={groupId === 'dc' ? group.phase : null} onChange={(phase) => phase && run(() => { stage(phase); router.dismissTo('/'); })()} />
      <Choices title="Du bist" options={[[true, 'Admin'], [false, 'Mitglied']]} value={isAdmin(group)} onChange={(admin) => updateGroup({ admins: admin ? [...new Set([...group.admins, ME])] : [group.members.find((name) => name !== ME) ?? 'Cerell'] })} />
      <Choices title="Pott zieht als Nächstes" options={[[ME, 'Dich'], ['Lucas', 'Lucas']]} value={nextDrawn} onChange={(name) => setDemo({ nextDrawn: name })} />
      <Choices title="Verbindung" options={conditions} value={condition} onChange={(next) => setDemo({ condition: next })} />
      <List look="sunken" inset={16}>
        <ListRow title="Alle Screens des Designs" subtitle="Jeden Screen direkt öffnen, nach Nummer sortiert" onPress={run(() => router.push('/test'))} />
        <ListRow title="Von vorne anfangen" subtitle="Zurück zum Willkommen, alles auf Anfang" onPress={run(() => { setDemo(initialDemo); router.dismissTo('/'); })} />
        <SwitchRow title="Test-Knopf am Rand" subtitle="Ausgeblendet findest du das Menü in den Einstellungen" value={testButton} onChange={(on) => setDemo({ testButton: on })} />
      </List>
    </Sheet>
  );
}
