import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { LotPaper } from '@/components/lot-paper';
import { showToast } from '@/components/overlay';
import { HeaderAction, Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { dayAndClock } from '@/demo/dates';
import { dropMyLot, findRestaurant, replaceDrawn, useDemo, useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';
import { Drop } from '@/propose/drop';

/** Plädoyer schreiben, dann in den Topf. Mit `change` wird das eigene Los geändert, mit `replace` das abgelehnte ersetzt. */
export default function PleaScreen() {
  const router = useRouter();
  const { change, replace, restaurant: picked, draft } = useLocalSearchParams<{ change?: string; replace?: string; restaurant?: string; draft?: string }>();
  const { round, myLot, deadline, rules } = useGroup();
  // Die Notiz aus der Merkliste ist ein guter Anfang.
  const note = useDemo((state) => state.saved.find((entry) => entry.restaurantId === picked)?.note);
  const [plea, setPlea] = useState(change ? (myLot?.plea ?? '') : (draft ?? note ?? ''));
  const [missing, setMissing] = useState(false);
  const [dropped, setDropped] = useState(false);

  const restaurant = findRestaurant(picked ?? myLot?.restaurantId ?? '');
  const lot = { restaurantId: restaurant.id, plea: plea.trim() };
  if (dropped) return <Drop lot={lot} />;

  const submit = () => {
    if (!lot.plea) return setMissing(true);
    if (replace) {
      replaceDrawn(lot);
      router.dismissTo('/');
      showToast(t('{name} ist der neue Vorschlag.', { name: restaurant.name }));
    } else if (change) {
      dropMyLot(lot);
      router.dismissTo('/');
      showToast(t('Dein Vorschlag ist geändert.'));
    } else {
      dropMyLot(lot);
      setDropped(true);
    }
  };
  const swap = { label: change ? t('Anderes wählen') : t('Ändern'), onPress: () => (change ? router.push('/propose') : router.dismissTo({ pathname: '/propose', params: replace ? { replace } : {} })) };
  const paper = (
    <LotPaper
      round={round}
      restaurant={restaurant}
      plea={plea}
      missing={missing}
      swap={swap}
      onChange={(text) => {
        setPlea(text);
        setMissing(false);
      }}
    />
  );

  if (change) {
    return (
      <Screen left="close" title={t('Vorschlag ändern')} right={<HeaderAction label={t('Sichern')} onPress={submit} disabled={!lot.plea} />} gap={20} top={16}>
        {paper}
        <Text v="bodyS" color="muted" center>{t('Ändern geht, bis der Topf zu ist ({when}). {x}', { when: dayAndClock(deadline), x: rules.tickets > 0 ? t('Danach nur noch mit Goldenem Ticket.') : t('Danach steht er fest.') })}</Text>
      </Screen>
    );
  }
  return (
    <Screen gap={20} top={16} footer={<Button icon={replace ? 'check' : 'lot'} label={replace ? t('Als Ersatz nennen') : t('In den Topf werfen')} disabled={missing} onPress={submit} />}>
      <Text v="titleL" accessibilityRole="header">{t('Warum dieses Restaurant?')}</Text>
      {paper}
      {missing ? (
        <Row gap={8} align="flex-start" style={{ paddingHorizontal: 4 }}>
          <Icon name="error" size={18} color="danger" />
          <Text v="bodyS" color="danger" style={{ flex: 1 }} accessibilityRole="alert">{t('Ein Satz reicht – aber ohne Plädoyer kommt kein Los in den Topf.')}</Text>
        </Row>
      ) : (
        !replace && (
          <Row gap={6} justify="center">
            <Icon name="lock" size={16} color="muted" />
            <Text v="bodyS" color="muted">{t('Bleibt verdeckt, bis dein Los gezogen wird.')}</Text>
          </Row>
        )
      )}
    </Screen>
  );
}
