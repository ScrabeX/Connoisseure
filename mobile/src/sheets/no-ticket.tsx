import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { closeOverlay, Sheet } from '@/components/overlay';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { useGroup } from '@/demo/store';
import { inWords } from '@/lib/format';
import { t } from '@/lib/i18n';

export function NoTicketSheet() {
  const { colors } = useTheme();
  const { round, rules } = useGroup();
  return (
    <Sheet title={t('Goldenes Ticket')} footer={<Button size={48} variant="soft" label={t('Verstanden')} onPress={closeOverlay} />}>
      <Row justify="center" align="stretch">
        <View style={{ width: 200, height: 150, padding: 18, gap: 4, justifyContent: 'center', borderTopLeftRadius: 20, borderBottomLeftRadius: 20, backgroundColor: colors.fill }}>
          <Text v="over" color="disabled">{t('Goldenes Ticket')}</Text>
          <Text v="titleM" color="disabled">{t('Runde {round}', { round })}</Text>
          <Text v="bodyS" color="disabled">{t('Tausch oder Nachzügler')}</Text>
        </View>
        <Svg width={2} height={150}><Path d="M1 0v150" stroke={colors.lineStrong} strokeWidth={2} strokeDasharray="6 5" /></Svg>
        <View style={{ width: 96, height: 150, gap: 4, alignItems: 'center', justifyContent: 'center', borderTopRightRadius: 20, borderBottomRightRadius: 20, backgroundColor: colors.fill }}>
          <Icon name="ticket" size={28} color="disabled" />
          <Text v="caption" color="disabled">{t('0 von {tickets}', { tickets: rules.tickets })}</Text>
        </View>
      </Row>
      <Text color="muted">{t('In Runde {round} hast du {x} schon eingelöst. In der nächsten Runde gibt es wieder {count}.', { round, x: rules.tickets === 1 ? t('dein Ticket') : rules.tickets === 2 ? t('beide Tickets') : t('alle Tickets'), count: inWords(rules.tickets) })}</Text>
    </Sheet>
  );
}
