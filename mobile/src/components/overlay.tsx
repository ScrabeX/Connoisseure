import { useSegments } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Button, RoundButton, type ButtonProps } from './button';
import { Tile, type Tone } from './card';
import { Icon, type IconName } from './icon';
import { Col, Row } from './layout';
import { Text } from './text';
import { colors, shadows, type Color } from './theme';

type Toast = { text: string; icon?: IconName; iconColor?: Color; action?: { label: string; onPress: () => void }; /** Abstand nach unten, wenn dort hohe Knöpfe stehen. */ bottom?: number };

// Sheets, Dialoge und Hinweise liegen in einer Ebene über der ganzen App (OverlayHost im Root-Layout).
const useOverlay = create<{ overlay: ReactNode; toast: Toast | null }>(() => ({ overlay: null, toast: null }));

export const openOverlay = (overlay: ReactNode) => useOverlay.setState({ overlay, toast: null });
export const closeOverlay = () => useOverlay.setState({ overlay: null });
export const showToast = (text: string, options?: Omit<Toast, 'text'>) => useOverlay.setState({ toast: { text, icon: 'success', ...options } });
export const hideToast = () => useOverlay.setState({ toast: null });
export const useToastShown = () => useOverlay(({ toast }) => toast !== null);

const TOAST_MS = 4000;
const TAB_BAR = 70;

export function OverlayHost() {
  const { overlay, toast } = useOverlay();
  const insets = useSafeAreaInsets();
  // Über der Tab-Leiste bleibt ein Hinweis immer, auch wenn er von einem Screen ohne sie kommt.
  const lowest = useSegments()[0] === '(tabs)' ? TAB_BAR : 0;

  useEffect(() => {
    if (!overlay) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeOverlay();
      return true;
    });
    return () => subscription.remove();
  }, [overlay]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {overlay && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={StyleSheet.absoluteFill}>
          <Pressable accessibilityLabel="Schließen" onPress={closeOverlay} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        </Animated.View>
      )}
      {overlay}
      {toast && (
        <Animated.View
          entering={FadeIn.duration(200)}
          exiting={FadeOut.duration(200)}
          accessibilityLiveRegion="polite"
          style={{
            position: 'absolute', alignSelf: 'center', maxWidth: '92%', bottom: insets.bottom + Math.max(lowest, toast.bottom ?? TAB_BAR), borderRadius: 20,
            backgroundColor: colors.dark, boxShadow: shadows.raised,
          }}
        >
          <Row gap={12} style={{ minHeight: 52, paddingVertical: 8, paddingLeft: 16, paddingRight: toast.action ? 6 : 16 }}>
            {toast.icon && <Icon name={toast.icon} size={20} color={toast.iconColor ?? 'accentOnDark'} />}
            <Text v="body" color="onDark" style={{ flexShrink: 1 }}>{toast.text}</Text>
            {toast.action && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  hideToast();
                  toast.action?.onPress();
                }}
                style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}
              >
                <Text v="label" color="accentOnDark">{toast.action.label}</Text>
              </Pressable>
            )}
          </Row>
        </Animated.View>
      )}
    </View>
  );
}

type SheetProps = { title: string; subtitle?: ReactNode; /** Links neben dem Titel, zum Beispiel ein Avatar. */ leading?: ReactNode; children: ReactNode; gap?: number; footer?: ReactNode };

/** Kommt von unten. Schließen über das Kreuz, den Hintergrund oder Zurück. */
export function Sheet({ title, subtitle, leading, children, gap = 16, footer }: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingTop: insets.top + 24 }]}
    >
      <Animated.View
        entering={SlideInDown.duration(320)}
        exiting={SlideOutDown.duration(240)}
        accessibilityViewIsModal
        style={{
          flexShrink: 1, gap, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 16) + 8, borderTopLeftRadius: 28, borderTopRightRadius: 28,
          backgroundColor: colors.surface, boxShadow: shadows.raised,
        }}
      >
        <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong }} />
        <Row gap={12} style={{ paddingHorizontal: 16 }}>
          {leading}
          <Col gap={2} flex={1}>
            <Text v="titleS" accessibilityRole="header">{title}</Text>
            {typeof subtitle === 'string' ? <Text v="bodyS" color="muted">{subtitle}</Text> : subtitle}
          </Col>
          <RoundButton icon="close" label="Schließen" look="fill" iconSize={18} onPress={closeOverlay} />
        </Row>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap, paddingHorizontal: 16 }}>
          {children}
        </ScrollView>
        {footer && <Col gap={8} style={{ paddingHorizontal: 16 }}>{footer}</Col>}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

type DialogProps = {
  title: string;
  text: string;
  icon?: IconName;
  tone?: Tone;
  /** Statt des Icons, zum Beispiel Pott. */
  picture?: ReactNode;
  children?: ReactNode;
  confirm: { label: string; onPress: () => void; variant?: ButtonProps['variant'] };
  cancel?: string;
};

/** Nur vor Endgültigem. Die sichere Wahl steht unten und schließt nur. */
export function Dialog({ title, text, icon, tone = 'danger', picture, children, confirm, cancel = 'Abbrechen' }: DialogProps) {
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center' }]}>
      <Animated.View
        entering={ZoomIn.duration(200)}
        exiting={FadeOut.duration(150)}
        accessibilityViewIsModal
        style={{ gap: 16, width: 326, padding: 24, borderRadius: 28, backgroundColor: colors.surface, boxShadow: shadows.raised }}
      >
        {picture ?? (icon && <Tile icon={icon} tone={tone} size={48} round />)}
        <Col gap={6}>
          <Text v="titleS" accessibilityRole="header">{title}</Text>
          <Text color="muted">{text}</Text>
        </Col>
        {children}
        <Col gap={8}>
          <Button
            size={48}
            label={confirm.label}
            variant={confirm.variant ?? 'danger'}
            onPress={() => {
              closeOverlay();
              confirm.onPress();
            }}
          />
          <Button size={48} variant="outline" label={cancel} onPress={closeOverlay} />
        </Col>
      </Animated.View>
    </View>
  );
}
