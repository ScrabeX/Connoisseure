import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { haptic } from './button';
import { Text } from './text';
import { colors } from './theme';

const ROW = 40;
const VISIBLE = 5;

function Column({ options, value, onChange, width }: { options: string[]; value: string; onChange: (value: string) => void; width: number | `${number}%` }) {
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const index = Math.max(0, options.indexOf(value));

  useEffect(() => {
    list.current?.scrollTo({ y: index * ROW, animated: false });
    // Nur beim Öffnen an die richtige Stelle springen, danach führt der Finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (y: number) => {
    const next = options[Math.min(options.length - 1, Math.max(0, Math.round(y / ROW)))];
    if (next !== value) {
      haptic('select');
      onChange(next);
    }
  };
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { y } = event.nativeEvent.contentOffset;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => pick(y), 80);
  };

  return (
    <ScrollView
      ref={list}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      snapToInterval={ROW}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onScroll={onScroll}
      contentOffset={{ x: 0, y: index * ROW }}
      contentContainerStyle={{ paddingVertical: ROW * 2 }}
      style={{ width, height: ROW * VISIBLE, flexGrow: 0 }}
    >
      {options.map((option, i) => {
        const distance = Math.abs(i - index);
        return (
          <View key={option} style={{ height: ROW, alignItems: 'center', justifyContent: 'center', opacity: distance === 0 ? 1 : distance === 1 ? 0.55 : 0.28 }}>
            <Text v="bodyL" maxFontSizeMultiplier={1.2} style={{ fontSize: distance === 0 ? 20 : 18 }}>{option}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

/** Datumsrad: eine oder zwei Spalten, die Mitte zählt. */
export function Wheel({ columns }: { columns: { options: string[]; value: string; onChange: (value: string) => void }[] }) {
  return (
    <View style={{ height: ROW * VISIBLE, justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 16, right: 16, height: ROW, borderRadius: 10, backgroundColor: colors.fill }} />
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
        {columns.map((column, i) => <Column key={i} {...column} width={columns.length > 1 ? 80 : '100%'} />)}
      </View>
    </View>
  );
}
