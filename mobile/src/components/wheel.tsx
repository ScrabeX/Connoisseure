import { useRef, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeepsStill } from './bottom-sheet';
import { haptic } from './button';
import { Text } from './text';
import { useTheme } from './theme';

const ROW = 40;
const PAD = 8;
/** Wie eine Walze: nach oben und unten flacher und blasser. */
const depth = [{ opacity: 1, transform: [{ scaleY: 1 }] }, { opacity: 0.6, transform: [{ scaleY: 0.9 }] }, { opacity: 0.28, transform: [{ scaleY: 0.72 }] }];
/** Nur für den Browser, dort rasten Listen über CSS ein. */
export const web = (style: object): ViewStyle | undefined => (Platform.OS === 'web' ? style : undefined);

type ColumnProps = { options: string[]; value: string; onChange: (value: string) => void };

function Column({ options, value, onChange }: ColumnProps) {
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const placed = useRef(false);
  const index = Math.max(0, options.indexOf(value));

  const pick = (y: number) => {
    const next = options[Math.min(options.length - 1, Math.max(0, Math.round(y / ROW)))];
    if (next === value) return;
    haptic('select');
    onChange(next);
  };
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { y } = nativeEvent.contentOffset;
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
      onLayout={() => {
        // Beim Öffnen steht der gewählte Wert in der Mitte, danach führt der Finger.
        if (!placed.current) list.current?.scrollTo({ y: index * ROW, animated: false });
        placed.current = true;
      }}
      contentContainerStyle={{ paddingVertical: ROW * 2 }}
      style={[{ height: ROW * 5, flexGrow: 0 }, web({ scrollSnapType: 'y mandatory' })]}
    >
      {options.map((option, i) => (
        <Pressable
          key={option}
          accessibilityState={{ selected: i === index }}
          onPress={() => list.current?.scrollTo({ y: i * ROW, animated: true })}
          style={[{ height: ROW, minWidth: 64, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }, depth[Math.min(2, Math.abs(i - index))], web({ scrollSnapAlign: 'center' })]}
        >
          <Text v="bodyL" maxFontSizeMultiplier={1} style={{ fontFamily: 'Inter-Medium', fontSize: 22, lineHeight: 28 }}>{option}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Datumsrad: liegt ganz unten im Fuß eines Screens oder Sheets und reicht bis an die Ränder, mit `inline` mitten im Formular. Die Mitte zählt. */
export function Wheel({ columns, inline = false }: { columns: ColumnProps[]; inline?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16) + 8;
  const place: ViewStyle = inline
    ? { marginTop: -16 }
    : {
        marginTop: 4, marginHorizontal: -16, marginBottom: -bottom, paddingTop: PAD, paddingBottom: bottom,
        borderTopWidth: 1, borderColor: colors.line, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.surface,
      };
  return (
    <View style={[{ flexDirection: 'row', justifyContent: 'center', gap: 4 }, place]}>
      <View style={{ position: 'absolute', left: inline ? 0 : 16, right: inline ? 0 : 16, top: (inline ? 0 : PAD) + ROW * 2, height: ROW, borderRadius: 12, backgroundColor: colors.fill }} />
      {columns.map((column, i) => <KeepsStill key={i}><Column {...column} /></KeepsStill>)}
    </View>
  );
}
