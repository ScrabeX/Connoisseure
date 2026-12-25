import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, RoundButton } from '@/components/button';
import { Col } from '@/components/layout';
import { once } from '@/components/motion';
import { useBack } from '@/components/screen';
import { Bold, Text } from '@/components/text';
import { light, ThemeContext } from '@/components/theme';
import { findRestaurant, useGroup } from '@/demo/store';
import { GoldenTicket } from '@/propose/golden-ticket';

// Eine dunkle Bühne, in beiden Darstellungen dieselbe.
const { colors } = light;

const appear = once({ from: { opacity: 0, transform: [{ translateY: 10 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } }, '0.45s', '0.35s');

/** Mit dem Ticket tauscht man seinen Vorschlag oder reicht nach der Frist noch einen nach. Eingelöst ist es erst, wenn der neue Vorschlag im Topf liegt. */
export default function TicketScreen() {
  const router = useRouter();
  const back = useBack();
  const insets = useSafeAreaInsets();
  const { round, rules, ticketsLeft, myLot } = useGroup();
  const [torn, setTorn] = useState(false);
  const old = myLot && <Bold style={{ color: colors.onDark }}>{findRestaurant(myLot.restaurantId).name}</Bold>;

  return (
    <ThemeContext value={light}>
      <View style={{ flex: 1, gap: 20, paddingTop: insets.top, paddingHorizontal: 20, paddingBottom: Math.max(insets.bottom, 16), overflow: 'hidden', backgroundColor: colors.stage, backgroundImage: 'radial-gradient(70% 40% at 50% 36%, rgba(226,166,59,0.30) 0%, rgba(226,166,59,0) 70%)' }}>
        <StatusBar style="light" />
        <RoundButton icon="close" label="Schließen" look="dark" color="onDark" onPress={back} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 }}>
          <GoldenTicket round={round} purpose={myLot ? 'Vorschlag tauschen' : 'Vorschlag nachreichen'} torn={torn} onTear={() => setTorn(true)} />
        </View>
        {torn ? (
          <Animated.View accessibilityLiveRegion="polite" style={[{ gap: 18 }, appear]}>
            <Col gap={10}>
              <Text v="titleL" color="onDark" accessibilityRole="header" style={{ fontSize: 38, lineHeight: 38 }}>Zerrissen. Neues Glück.</Text>
              <Text color="onDarkMuted">
                Jetzt such dir etwas aus, das es wirklich verdient. {old ? <>{old} fliegt aus dem Topf, sobald du den neuen Vorschlag speicherst.</> : 'Dein Los liegt im Topf, sobald du den Vorschlag speicherst.'}
              </Text>
            </Col>
            <Col gap={4}>
              <Button variant="accent" icon="plus" label="Neuen Vorschlag wählen" onPress={() => router.replace('/propose')} />
              <View style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text v="bodyS" color="onDarkMuted" center>
                  {ticketsLeft === 1 ? `Das war dein letztes Ticket. Neue gibt’s in Runde ${round + 1}.` : `Du hast danach noch ${ticketsLeft - 1} von ${rules.tickets} Tickets.`}
                </Text>
              </View>
            </Col>
          </Animated.View>
        ) : (
          <Col gap={18}>
            <Col gap={10}>
              <Text v="titleL" color="onDark" accessibilityRole="header" style={{ fontSize: 38, lineHeight: 38 }}>Ticket zerreißen?</Text>
              <Text color="onDarkMuted">
                Du hast noch {ticketsLeft} von {rules.tickets} in dieser Runde. Wisch mit dem Finger am Riss entlang, dann{' '}
                {old ? <>tauschst du {old} gegen einen neuen Vorschlag. Danach bleibt er fix, bis du dran bist.</> : 'reichst du deinen Vorschlag noch nach.'}
              </Text>
            </Col>
            <Col gap={4}>
              <Button size={48} variant="outlineDark" label="Doch nicht" onPress={back} />
              <Pressable accessibilityRole="button" onPress={() => setTorn(true)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text v="bodyS" color="onDarkMuted" style={{ textDecorationLine: 'underline' }}>Ohne Wischen einlösen</Text>
              </Pressable>
            </Col>
          </Col>
        )}
      </View>
    </ThemeContext>
  );
}
