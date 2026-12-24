import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { closeOverlay, Sheet } from '@/components/overlay';
import { Text } from '@/components/text';
import { colors } from '@/components/theme';
import { useGroup } from '@/demo/store';

const counts = ['kein', 'ein', 'zwei', 'drei', 'vier'];

export function NoTicketSheet() {
  const { round, rules } = useGroup();
  const again = counts[rules.tickets] ?? rules.tickets;
  return (
    <Sheet title="Goldenes Ticket" footer={<Button size={48} variant="soft" label="Verstanden" onPress={closeOverlay} />}>
      <Row justify="center" align="stretch">
        <View style={{ width: 200, height: 150, padding: 18, gap: 4, justifyContent: 'center', borderTopLeftRadius: 20, borderBottomLeftRadius: 20, backgroundColor: colors.fill }}>
          <Text v="over" color="disabled">Goldenes Ticket</Text>
          <Text v="titleM" color="disabled">Runde {round}</Text>
          <Text v="bodyS" color="disabled">Tausch oder Nachzügler</Text>
        </View>
        <Svg width={2} height={150}><Path d="M1 0v150" stroke={colors.lineStrong} strokeWidth={2} strokeDasharray="6 5" /></Svg>
        <View style={{ width: 96, height: 150, gap: 4, alignItems: 'center', justifyContent: 'center', borderTopRightRadius: 20, borderBottomRightRadius: 20, backgroundColor: colors.fill }}>
          <Icon name="ticket" size={28} color="disabled" />
          <Text v="caption" color="disabled">0 von {rules.tickets}</Text>
        </View>
      </Row>
      <Text color="muted">
        In Runde {round} hast du {rules.tickets === 1 ? 'dein Ticket' : rules.tickets === 2 ? 'beide Tickets' : 'alle Tickets'} schon eingelöst. In der nächsten Runde gibt es wieder {again}.
      </Text>
    </Sheet>
  );
}
