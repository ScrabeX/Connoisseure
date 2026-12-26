import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from '@/components/button';
import { Row } from '@/components/layout';
import { Photo } from '@/components/photo';
import { useBack } from '@/components/screen';
import { Text } from '@/components/text';
import { light, MAX_WIDTH, ThemeContext } from '@/components/theme';
import { feastDetails } from '@/demo/history';
import { useGroup } from '@/demo/store';
import { t } from '@/lib/i18n';

// Eine dunkle Bühne, in beiden Darstellungen dieselbe.
const { colors } = light;

/** Nur die Fotos, sonst nichts. Wischen oder auf den Rand tippen blättert. */
export default function PhotosScreen() {
  const back = useBack();
  const insets = useSafeAreaInsets();
  const { feast: id, start } = useLocalSearchParams<{ feast?: string; start?: string }>();
  const photos = feastDetails(useGroup(), id)?.photos ?? [];
  const width = Math.min(useWindowDimensions().width, MAX_WIDTH);
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(Number(start ?? 0));
  const go = (next: number, animated = true) => pager.current?.scrollTo({ x: next * width, animated });

  return (
    <ThemeContext value={light}>
      <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) + 12, backgroundColor: colors.dark }}>
        <StatusBar style="light" />
        <Row justify="space-between" style={{ height: 52, paddingHorizontal: 16 }}>
          <RoundButton icon="close" label={t('Schließen')} look="dark" color="onDark" onPress={back} />
          <Text v="label" color="onDark">{t('{n} von {count}', { n: index + 1, count: photos.length })}</Text>
          <View style={{ width: 44 }} />
        </Row>
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onLayout={() => go(index, false)}
          onScroll={({ nativeEvent }) => setIndex(Math.min(photos.length - 1, Math.max(0, Math.round(nativeEvent.contentOffset.x / width))))}
        >
          {photos.map((item, i) => (
            <Pressable
              key={i}
              accessibilityLabel={t('Foto {n} von {count}', { n: i + 1, count: photos.length })}
              onPress={({ nativeEvent }) => go(i + (nativeEvent.locationX > width / 2 ? 1 : -1))}
              style={{ width, height: '100%', justifyContent: 'center' }}
            >
              <View pointerEvents="none" style={{ width, aspectRatio: 3 / 4, maxHeight: '100%' }}><Photo index={item.photo} /></View>
            </Pressable>
          ))}
        </ScrollView>
        <Row gap={4} justify="center" style={{ paddingTop: 12 }}>
          {photos.map((_, i) => <View key={i} style={{ width: i === index ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: colors.onDark, opacity: i === index ? 1 : 0.4 }} />)}
        </Row>
      </View>
    </ThemeContext>
  );
}
