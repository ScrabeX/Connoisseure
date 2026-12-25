import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/button';
import { Banner } from '@/components/card';
import { CodeInput } from '@/components/field';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { showToast } from '@/components/overlay';
import { Screen, useBack } from '@/components/screen';
import { Bold, Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { isWrongLoginCode } from '@/demo/only';
import { initialDemo } from '@/demo/store';
import { plural } from '@/lib/format';

const TRIES = 3;
const WAIT_SECONDS = 24;

type State = 'open' | 'checking' | 'wrong' | 'expired';

export default function CodeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const back = useBack();
  const { email = initialDemo.profile.email, code: start = '', state: startState = 'open' } = useLocalSearchParams<{ email?: string; code?: string; state?: State }>();
  const [code, setCode] = useState(start);
  const [state, setState] = useState<State>(startState);
  const [triesLeft, setTriesLeft] = useState(startState === 'wrong' ? TRIES - 1 : TRIES);
  const [wait, setWait] = useState(WAIT_SECONDS);

  useEffect(() => {
    if (wait === 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => {
    if (state !== 'checking') return;
    const timer = setTimeout(() => {
      if (!isWrongLoginCode(code)) {
        router.push({ pathname: '/create-profile', params: { email } });
        setState('open');
        return;
      }
      setTriesLeft(triesLeft - 1);
      setState(triesLeft > 1 ? 'wrong' : 'expired');
    }, 1200);
    return () => clearTimeout(timer);
  }, [state, code, triesLeft, email, router]);

  const type = (next: string) => {
    if (state === 'checking') return;
    setCode(next);
    setState(next.length === 6 ? 'checking' : 'open');
  };
  const sendAgain = () => {
    setCode('');
    setState('open');
    setTriesLeft(TRIES);
    setWait(WAIT_SECONDS);
    showToast('Ein neuer Code ist unterwegs.', { icon: 'mail', bottom: 16 });
  };

  return (
    <Screen gap={28} footer={state === 'expired' && <Button label="Neuen Code senden" onPress={sendAgain} />}>
      <Col gap={10}>
        <Text v="titleL" accessibilityRole="header">Code eingeben</Text>
        <Text v="bodyL" color="muted">Wir haben ihn an <Bold style={{ color: colors.text }}>{email}</Bold> geschickt. Er gilt 10 Minuten.</Text>
      </Col>
      <Col gap={14}>
        <CodeInput value={code} onChange={type} state={state === 'wrong' ? 'error' : state === 'expired' ? 'expired' : 'open'} />
        {state === 'open' && <Text v="bodyS" color="muted" center>Sobald alle sechs Ziffern da sind, geht es von selbst weiter.</Text>}
        {state === 'checking' && (
          <Row gap={8} justify="center" accessibilityLiveRegion="polite">
            <ActivityIndicator size={18} color={colors.primary} />
            <Text v="bodyS" color="muted">Wird geprüft …</Text>
          </Row>
        )}
        {state === 'wrong' && (
          <Row gap={6} justify="center" accessibilityRole="alert">
            <Icon name="error" size={16} color="danger" />
            <Text v="bodyS" color="danger">Der Code stimmt nicht. Noch {plural(triesLeft, 'Versuch', 'Versuche')}.</Text>
          </Row>
        )}
        {state === 'expired' && <Banner tone="warning" icon="clock" title="Dieser Code ist abgelaufen" text="Codes gelten 10 Minuten oder drei Versuche lang. Hol dir einfach einen neuen." />}
      </Col>
      {state !== 'checking' && (
        <Col gap={4} align="center">
          {state !== 'expired' && (
            <Button size={48} variant="text" disabled={state === 'open' && wait > 0} label={state === 'open' && wait > 0 ? `Neuen Code senden (0:${String(wait).padStart(2, '0')})` : 'Neuen Code senden'} onPress={sendAgain} />
          )}
          <Button size={48} variant="text" label="E-Mail ändern" onPress={back} />
        </Col>
      )}
    </Screen>
  );
}
