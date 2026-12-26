import { useSegments } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, FadeOutDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { t } from '@/lib/i18n';
import { Grab, GRIP, Panel, PanelGrip, PanelScroll, Stage } from './bottom-sheet';
import { Button, type ButtonProps } from './button';
import { Tile, type Tone } from './card';
import { Icon, type IconName } from './icon';
import { Col, Row } from './layout';
import { Text } from './text';
import { raised, ThemeContext, useTheme } from './theme';

type Toast = { text: string; icon?: IconName; action?: { label: string; onPress: () => void }; /** Abstand nach unten, wenn dort hohe Knöpfe stehen. */ bottom?: number };

// Sheets, Dialoge und Hinweise liegen in einer Ebene über der ganzen App (OverlayHost im Root-Layout).
const useOverlay = create<{ overlay: ReactNode; toast: Toast | null }>(() => ({ overlay: null, toast: null }));

let opened = 0;
export const openOverlay = (content: ReactNode) => useOverlay.setState({ overlay: <Stage key={++opened} onClosed={closeOverlay}>{content}</Stage>, toast: null });
/** Das Blatt gleitet hinaus, sein Inhalt bleibt dabei, wie er war. */
export const closeOverlay = () => useOverlay.setState({ overlay: null });
export const showToast = (text: string, options?: Omit<Toast, 'text'>) => useOverlay.setState({ toast: { text, icon: 'success', ...options } });
export const hideToast = () => useOverlay.setState({ toast: null });
export const useToastShown = () => useOverlay(({ toast }) => toast !== null);

const TOAST_MS = 4000;
const TAB_BAR = 70;

export function OverlayHost() {
  const { colors, shadows } = useTheme();
  const { overlay, toast } = useOverlay();
  const insets = useSafeAreaInsets();
  // Über der Tab-Leiste bleibt ein Hinweis immer, auch wenn er von einem Screen ohne sie kommt.
  const lowest = useSegments()[0] === '(tabs)' ? TAB_BAR : 0;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {overlay}
      {toast && (
        <Animated.View
          entering={FadeInDown.duration(240)}
          exiting={FadeOutDown.duration(200)}
          accessibilityLiveRegion="polite"
          style={{
            position: 'absolute', alignSelf: 'center', maxWidth: '92%', bottom: insets.bottom + Math.max(lowest, toast.bottom ?? TAB_BAR), borderRadius: 20,
            backgroundColor: colors.live, boxShadow: shadows.raised,
          }}
        >
          <Row gap={12} style={{ minHeight: 52, paddingVertical: 4, paddingLeft: 16, paddingRight: toast.action ? 6 : 16 }}>
            {toast.icon && <Icon name={toast.icon} size={20} color="accentOnDark" />}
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

type SheetProps = {
  title: string;
  subtitle?: ReactNode;
  /** Links neben dem Titel, zum Beispiel ein Avatar. */
  leading?: ReactNode;
  /** Rechts neben dem Titel. */
  trailing?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
};

/** Kommt von unten. Herunterwischen, ein Tipp daneben oder Zurück schließt es. */
export function Sheet({ title, subtitle, leading, trailing, children, footer }: SheetProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16) + 8;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', paddingTop: insets.top + 24 }]}
    >
      <Panel>
        <PanelScroll bounces={false} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 16, paddingTop: GRIP, paddingHorizontal: 16, paddingBottom: footer ? 16 : bottom }}>
          <Row gap={12}>
            {leading}
            <Col gap={2} flex={1}>
              <Text v="titleS" accessibilityRole="header">{title}</Text>
              {typeof subtitle === 'string' ? <Text v="bodyS" color="muted">{subtitle}</Text> : subtitle}
            </Col>
            {trailing}
          </Row>
          {children}
        </PanelScroll>
        <PanelGrip />
        {footer && <Grab><Col gap={8} style={{ paddingHorizontal: 16, paddingBottom: bottom }}>{footer}</Col></Grab>}
      </Panel>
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

/** Nur vor Endgültigem. Die sichere Wahl steht unten und schließt nur. Anders als ein Blatt fängt ein Dialog den Tipp daneben ab und bleibt stehen. */
export function Dialog({ title, text, icon, tone = 'danger', picture, children, confirm, cancel = t('Abbrechen') }: DialogProps) {
  const theme = useTheme();
  const { colors, shadows } = theme;
  return (
    <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center' }]}>
      <Animated.View
        entering={ZoomIn.duration(200)}
        exiting={FadeOut.duration(150)}
        accessibilityViewIsModal
        style={{ gap: 16, width: 326, padding: 24, borderRadius: 28, backgroundColor: colors.raised, boxShadow: shadows.raised }}
      >
        <ThemeContext value={raised(theme)}>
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
        </ThemeContext>
      </Animated.View>
    </View>
  );
}
