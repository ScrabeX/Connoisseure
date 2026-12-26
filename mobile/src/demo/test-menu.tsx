import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/field';
import { Col } from '@/components/layout';
import { List, ListRow, SwitchRow } from '@/components/list';
import { closeOverlay, Sheet } from '@/components/overlay';
import { Text } from '@/components/text';
import { t, type Key } from '@/lib/i18n';
import { ME } from './data';
import { phaseNames } from './phases';
import { stage } from './stage';
import { nextSteps } from './steps';
import { initialDemo, isAdmin, setDemo, updateGroup, useDemo, useGroup, type Condition, type Phase } from './store';

const phases = Object.entries(phaseNames) as [Phase, Key][];
const conditions: [Condition, Key][] = [['ok', 'Normal'], ['loading', 'Lädt'], ['error', 'Fehler'], ['offline', 'Offline']];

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
  const [crashed, setCrashed] = useState(false);
  const { condition, nextDrawn, testButton, groupId } = useDemo();
  const group = useGroup();
  const steps = groupId ? nextSteps(group) : [];
  if (crashed) throw new Error('Testabsturz aus dem Testmenü');
  const run = (action: () => void) => () => {
    closeOverlay();
    action();
  };
  return (
    <Sheet title={t('Testmenü')} subtitle={t('Nur im Prototyp. Alles sind Beispieldaten, nichts wird gespeichert.')}>
      {steps.length > 0 && (
        <Col gap={8}>
          <Text v="over" color="muted">{t('Was als Nächstes passiert')}</Text>
          {steps.map((step, i) => (
            <Button key={step.label} size={48} variant={i === 0 ? 'primary' : 'outline'} label={step.label} onPress={run(() => { router.dismissTo('/'); step.run(); })} />
          ))}
        </Col>
      )}
      <Choices title={t('Zu einer Phase springen')} options={phases.map(([phase, name]) => [phase, t(name)])} value={groupId === 'dc' ? group.phase : null} onChange={(phase) => phase && run(() => { stage(phase); router.dismissTo('/'); })()} />
      <Choices title={t('Du bist')} options={[[true, 'Admin'], [false, t('Mitglied')]]} value={isAdmin(group)} onChange={(admin) => updateGroup({ admins: admin ? [...new Set([...group.admins, ME])] : [group.members.find((name) => name !== ME) ?? 'Cerell'] })} />
      <Choices title={t('Pott zieht als Nächstes')} options={[[ME, t('Dich')], ['Lucas', t('Jemand anderen')]]} value={nextDrawn} onChange={(name) => setDemo({ nextDrawn: name })} />
      <Choices title={t('Verbindung')} options={conditions.map(([kind, name]) => [kind, t(name)])} value={condition} onChange={(next) => setDemo({ condition: next })} />
      <List look="sunken" inset={16}>
        <ListRow title={t('Alle Screens des Designs')} subtitle={t('Jeden Screen direkt öffnen, nach Nummer sortiert')} onPress={run(() => router.push('/test'))} />
        <ListRow title={t('Von vorne anfangen')} subtitle={t('Zurück zum Willkommen, alles auf Anfang')} onPress={run(() => { setDemo(initialDemo); router.dismissTo('/'); })} />
        <ListRow title={t('App abstürzen lassen')} subtitle={t('Zeigt die Seite, die bei einem Fehler erscheint')} onPress={() => setCrashed(true)} />
        <SwitchRow title={t('Test-Knopf am Rand')} subtitle={t('Ausgeblendet findest du das Menü in den Einstellungen')} value={testButton} onChange={(on) => setDemo({ testButton: on })} />
      </List>
    </Sheet>
  );
}
