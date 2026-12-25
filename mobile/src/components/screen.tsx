import { useRouter, useScrollToTop } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, View, type ViewStyle } from 'react-native';
import Animated, { LayoutAnimationConfig, useAnimatedRef, type AnimatedRef } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, RoundButton } from './button';
import { Row } from './layout';
import { Text } from './text';
import { colors, TAB_BAR_SPACE } from './theme';
import { goesUnder, TopEdge } from './top-edge';

/** Zurück, und falls es kein Zurück gibt (Direktlink), nach Hause. */
export function useBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

const HEADER = 56;

type HeaderProps = {
  title?: string;
  left?: 'back' | 'close' | 'none';
  onLeft?: () => void;
  right?: ReactNode;
};

export function Header({ title, left = 'back', onLeft, right }: HeaderProps) {
  const back = useBack();
  return (
    <Row style={{ minHeight: HEADER, paddingHorizontal: 16, paddingBottom: 4 }} gap={8}>
      <View style={{ flex: 1, minWidth: 44, alignItems: 'flex-start' }}>
        {left !== 'none' && <RoundButton icon={left === 'close' ? 'close' : 'back'} label={left === 'close' ? 'Schließen' : 'Zurück'} onPress={onLeft ?? back} />}
      </View>
      <Text v="labelL" center numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</Text>
      <View style={{ flex: 1, minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </Row>
  );
}

/** Sichern, Senden oder Fertig oben rechts. */
export function HeaderAction(props: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Button size={44} {...props} />;
}

type ScreenProps = HeaderProps & {
  children: ReactNode;
  /** Ersetzt die übliche Kopfzeile, `null` lässt sie weg. */
  header?: ReactNode;
  /** Hauptaktionen unten im Daumenbereich. */
  footer?: ReactNode;
  /** Schwebt über dem Inhalt, zum Beispiel ein FloatingButton. */
  floating?: ReactNode;
  gap?: number;
  top?: number;
  /** Inhalt mittig statt oben. */
  centered?: boolean;
  /** Seite eines Haupt-Tabs: Der Kopf scrollt mit weg, unten bleibt Platz für die Tab-Leiste. */
  tabs?: boolean;
  contentStyle?: ViewStyle;
  ref?: AnimatedRef<Animated.ScrollView>;
};

export function Screen({ children, header, footer, floating, gap = 24, top = 8, centered = false, tabs = false, contentStyle, ref, ...headerProps }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const own = useAnimatedRef<Animated.ScrollView>();
  const scroll = ref ?? own;
  useScrollToTop(scroll);
  const bar = header === undefined ? <Header {...headerProps} /> : header;
  const fixed = !tabs && bar;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1, paddingTop: insets.top }}>
        <View style={{ zIndex: 1 }}>{fixed}</View>
        <Animated.ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={goesUnder} contentContainerStyle={{ flexGrow: 1 }}>
          {tabs && bar}
          <View
            style={[
              { flexGrow: 1, gap, paddingHorizontal: 16, paddingTop: top, paddingBottom: tabs ? TAB_BAR_SPACE + insets.bottom / 2 : footer ? 24 : Math.max(insets.bottom, 24) },
              centered && { justifyContent: 'center' },
              contentStyle,
            ]}
          >
            {/* Was beim Öffnen schon da ist, steht einfach da. Erst was danach dazukommt, blendet ein. */}
            <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>
          </View>
        </Animated.ScrollView>
        <TopEdge header={fixed ? HEADER : 0} />
        {floating}
        {footer && <Footer>{footer}</Footer>}
      </View>
    </KeyboardAvoidingView>
  );
}

export function Footer({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.bg }}>
      {/* Über den Knöpfen läuft der Inhalt weich aus, statt hart abzuschneiden. */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: -16, height: 16, backgroundImage: `linear-gradient(rgba(245,242,238,0), ${colors.bg})` }} />
      {children}
    </View>
  );
}

/** Kopf der Haupt-Tabs: großer Titel links, Knöpfe rechts. */
export function TabHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16 }}>
      <Row gap={4} style={{ minHeight: 44 }}>
        <Text v="titleL" numberOfLines={1} accessibilityRole="header" style={{ flex: 1 }}>{title}</Text>
        {right}
      </Row>
      {subtitle && <Text v="bodyS" color="muted">{subtitle}</Text>}
    </View>
  );
}
