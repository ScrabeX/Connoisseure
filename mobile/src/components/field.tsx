import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { t } from '@/lib/i18n';
import { haptic, RoundButton } from './button';
import { Icon, type IconName } from './icon';
import { Col, Row } from './layout';
import { useGlide } from './motion';
import { Press } from './press';
import { Pop } from './swap';
import { Text, textStyles } from './text';
import { useTheme } from './theme';

type TextFieldProps = Omit<TextInputProps, 'style'> & { label: string; icon?: IconName; hint?: string; error?: string; max?: number };

export function TextField({ label, icon, hint, error, max, multiline, value = '', autoFocus, ...props }: TextFieldProps) {
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!autoFocus) return;
    // Erst nach dem Hereingleiten: Vorher ist ein Sheet im Browser noch unsichtbar und nimmt keinen Fokus an.
    const timer = setTimeout(() => input.current?.focus(), 350);
    return () => clearTimeout(timer);
  }, [autoFocus]);
  const border = error ? colors.danger : focused ? colors.primary : colors.control;
  const thick = !!error || focused;
  return (
    <Col gap={6}>
      <Text v="labelS">{label}</Text>
      <Row
        gap={10}
        align={multiline ? 'flex-start' : 'center'}
        style={{
          minHeight: multiline ? 112 : 52, paddingHorizontal: thick ? 15 : 16, paddingVertical: multiline ? (thick ? 13 : 14) : 0,
          borderRadius: 16, borderWidth: thick ? 2 : 1, borderColor: border, backgroundColor: colors.surface,
        }}
      >
        {icon && <Icon name={icon} color="muted" />}
        <TextInput
          ref={input}
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          selectionColor={colors.primary}
          maxFontSizeMultiplier={2}
          {...props}
          value={value}
          multiline={multiline}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[textStyles.bodyL, { flex: 1, minWidth: 0, minHeight: multiline ? 82 : 48, padding: 0, color: colors.text }, !multiline && { lineHeight: undefined }]}
        />
      </Row>
      {(error || hint || max) && (
        <Row gap={12} align="flex-start" justify="space-between">
          <Row gap={6} align="flex-start" flex={1}>
            {error && <Icon name="error" size={16} color="danger" />}
            <Text v="bodyS" color={error ? 'danger' : 'muted'} style={{ flex: 1 }}>{error ?? hint}</Text>
          </Row>
          {max && <Text v="bodyS" color={error ? 'danger' : 'muted'} style={{ fontVariant: ['tabular-nums'] }}>{value.length} / {max}</Text>}
        </Row>
      )}
    </Col>
  );
}

export function SearchField({ value, onChangeText, placeholder, onFocus, autoFocus, white = false }: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onFocus?: () => void;
  autoFocus?: boolean;
  /** Direkt auf dem Hintergrund statt in einer Karte. */
  white?: boolean;
}) {
  const { colors, shadows } = useTheme();
  return (
    <Row
      gap={10}
      style={[
        { flex: 1, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.fill },
        white && { backgroundColor: colors.surface, boxShadow: shadows.card },
      ]}
    >
      <Icon name="search" color="muted" />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        autoFocus={autoFocus}
        style={[textStyles.bodyL, { flex: 1, minWidth: 0, height: 44, padding: 0, color: colors.text, lineHeight: undefined }]}
      />
      {value !== '' && <RoundButton icon="close" label={t('Suche leeren')} look="plain" size={28} iconSize={18} color="muted" onPress={() => onChangeText('')} />}
    </Row>
  );
}

/** Blinkender Strich im Kästchen, das als Nächstes dran ist. */
function Caret() {
  const { colors } = useTheme();
  return (
    <Animated.View
      style={{
        width: 2, height: 26, backgroundColor: colors.primary,
        animationName: { '0%': { opacity: 1 }, '50%': { opacity: 1 }, '60%': { opacity: 0 }, '90%': { opacity: 0 }, '100%': { opacity: 1 } }, animationDuration: '1.1s', animationIterationCount: 'infinite',
      }}
    />
  );
}

const DIGITS = 6;

/** Sechs Kästchen über einem unsichtbaren Feld, damit das Handy den Code aus der Mail anbietet. */
export function CodeInput({ value, onChange, state = 'open' }: { value: string; onChange: (value: string) => void; state?: 'open' | 'error' | 'expired' }) {
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable accessibilityLabel={t('Sechsstelliger Code')} onPress={() => input.current?.focus()} style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
      {Array.from({ length: DIGITS }, (_, i) => {
        const active = state === 'open' && i === value.length;
        return (
          <View
            key={i}
            style={{
              width: 48, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
              borderWidth: active || state === 'error' ? 2 : 1,
              borderColor: colors[state === 'error' ? 'danger' : state === 'expired' ? 'line' : active ? 'primary' : 'control'],
              backgroundColor: state === 'expired' ? colors.fill : colors.surface,
            }}
          >
            {active ? <Caret /> : <Text v="numberL" color={state === 'expired' ? 'disabled' : 'text'} maxFontSizeMultiplier={1.2}>{value[i]}</Text>}
          </View>
        );
      })}
      <TextInput
        ref={input}
        accessibilityLabel="Code"
        autoFocus
        editable={state !== 'expired'}
        value={value}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '');
          // Sind die Kästchen schon voll, fängt die nächste Ziffer einen neuen Code an.
          onChange((value.length === DIGITS && digits.length > DIGITS ? digits.slice(DIGITS) : digits).slice(0, DIGITS));
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        caretHidden
        style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.01 }}
      />
    </Pressable>
  );
}

/** Umschalter mit zwei oder drei gleich breiten Feldern. */
export function Segments<T extends string>({ options, value, onChange, small = false, position }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  small?: boolean;
  /** Die Kapsel steht genau hier, zum Beispiel bei 0,4 zwischen den ersten beiden Feldern. Ohne diesen Wert gleitet sie zum gewählten Feld. */
  position?: SharedValue<number>;
}) {
  const { colors, shadows } = useTheme();
  const glide = useGlide('transform');
  const at = options.findIndex((option) => option.value === value);
  const follow = useAnimatedStyle(() => ({ transform: [{ translateX: `${(position?.value ?? 0) * 100}%` }] }));
  return (
    <Row gap={4} accessibilityRole="tablist" style={{ padding: 4, borderRadius: 999, backgroundColor: colors.fill }}>
      {/* Die helle Kapsel gleitet hinter den Feldern her. Ein Schritt ist ein Feld samt Abstand. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 4, bottom: 4, left: 4, right: 0 }}>
        <Animated.View style={[{ width: `${100 / options.length}%`, height: '100%', paddingRight: 4 }, position ? follow : { transform: [{ translateX: `${at * 100}%` }], ...glide }]}>
          <View style={{ flex: 1, borderRadius: 999, backgroundColor: colors.segment, boxShadow: shadows.card }} />
        </Animated.View>
      </View>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              haptic('select');
              onChange(option.value);
            }}
            style={{ flex: 1, minHeight: 36, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text v={small ? 'labelS' : 'label'} color={active ? 'text' : 'muted'} center maxFontSizeMultiplier={small ? 1.2 : 2}>{option.label}</Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

type StepperProps = { label: string; hint?: string; strong?: boolean; value: number; min?: number; max?: number; onChange: (value: number) => void };

export function Stepper({ label, hint, strong = false, value, min = 1, max = 9, onChange }: StepperProps) {
  return (
    <Row gap={16} justify="space-between">
      <Col gap={2} flex={1}>
        <Text v={strong ? 'labelL' : 'body'}>{label}</Text>
        {hint && <Text v="bodyS" color="muted">{hint}</Text>}
      </Col>
      <Row gap={12}>
        <RoundButton icon="minus" label={`${label}: weniger`} look="fill" iconSize={20} disabled={value <= min} onPress={() => onChange(value - 1)} />
        <Text v="numberL" center style={{ minWidth: 32 }}>{value}</Text>
        <RoundButton icon="plus" label={`${label}: mehr`} look="fill" iconSize={20} disabled={value >= max} onPress={() => onChange(value + 1)} />
      </Row>
    </Row>
  );
}

export function Chip({ label, icon, big = false, selected = false, onPress }: { label: string; icon?: IconName; big?: boolean; selected?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const shown = selected ? 'check' : icon;
  const glide = useGlide('width', 200);
  return (
    <Press
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={4}
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', minHeight: big ? 44 : 36, paddingHorizontal: big ? 14 : 12, borderRadius: 999, borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.lineStrong, backgroundColor: selected ? colors.primarySoft : colors.surface,
      }}
    >
      {/* Der Platz für das Symbol geht weich auf und zu, damit die Nachbarn nicht springen. */}
      <Animated.View style={{ width: shown ? 22 : 0, ...glide }}>
        <Pop on={selected}>{shown && <Icon name={shown} size={16} color={selected ? 'onPrimarySoft' : 'text'} />}</Pop>
      </Animated.View>
      <Text v="labelS" color={selected ? 'onPrimarySoft' : 'text'}>{label}</Text>
    </Press>
  );
}
