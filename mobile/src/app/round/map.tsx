import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from '@/components/button';
import { useBack } from '@/components/screen';
import { MAX_WIDTH } from '@/components/theme';
import { useGroup } from '@/demo/store';
import { feastsIn } from '@/home/rounds';
import { PlacesMap, roundsCamera, showAll } from '@/home/rounds-map';
import { t } from '@/lib/i18n';
import { hold } from '@/map/camera';
import { regions } from '@/map/tiles';
import { fly, viewOf } from '@/map/view';

/** Die Karte aller Festmahle im Vollbild. Sie fängt genau mit dem an, was im Ausschnitt zu sehen war, und zeigt drumherum mehr. */
export default function RoundsMapScreen() {
  const back = useBack();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { round, middle } = useLocalSearchParams<{ round?: string; /** Auf dieser Höhe lag die Mitte des Ausschnitts. */ middle?: string }>();
  const { feasts } = feastsIn(useGroup(), round);
  const width = Math.min(window.width, MAX_WIDTH);
  const frame = { width, height: window.height, ax: width / 2, ay: middle ? Number(middle) : window.height / 2 };
  const edges = { top: insets.top + 64, bottom: Math.max(insets.bottom, 16) + 112, side: 48 };

  useEffect(() => {
    if (middle) fly(roundsCamera, hold(viewOf(roundsCamera), regions.Hannover, frame));
    else showAll(feasts, frame, edges);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Nur beim Öffnen.
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <PlacesMap feasts={feasts} frame={frame} edges={edges} inset={{ side: 16, bottom: Math.max(insets.bottom, 16) }} />
      <RoundButton icon="close" look="surface" label={t('Karte schließen')} onPress={back} style={{ position: 'absolute', left: 16, top: insets.top + 4 }} />
    </View>
  );
}
