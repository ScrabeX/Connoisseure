import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoundButton } from './button';
import { Col, Row } from './layout';
import { OverlayHost } from './overlay';
import { useBack } from './screen';
import { Name, Text } from './text';
import { colors, shadows } from './theme';

/** Ein ganzer Screen als hohes Sheet. Dahinter bleibt der vorige Screen abgedunkelt stehen (`presentation: 'transparentModal'` im Layout). */
export function TallSheet({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  const insets = useSafeAreaInsets();
  const back = useBack();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1, paddingTop: insets.top + 8, backgroundColor: colors.scrim }}>
      <Animated.View
        entering={SlideInDown.duration(320)}
        style={{ flex: 1, gap: 12, paddingTop: 8, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden', backgroundColor: colors.surface, boxShadow: shadows.raised }}
      >
        <View style={{ alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong }} />
        <Row gap={12} style={{ paddingHorizontal: 16 }}>
          <Col gap={2} flex={1}>
            <Name v="titleM" room={(screen) => screen - 88} accessibilityRole="header">{title}</Name>
            <Text v="bodyS" color="muted">{subtitle}</Text>
          </Col>
          <RoundButton icon="close" label="Schließen" look="fill" iconSize={18} onPress={back} />
        </Row>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 24, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}>
          {children}
        </ScrollView>
        <Col gap={8} style={{ marginTop: -12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), borderTopWidth: 1, borderColor: colors.line }}>{footer}</Col>
      </Animated.View>
      {/* Auf dem iPhone liegt ein Modal über dem OverlayHost im Layout, ein Hinweis bliebe dahinter unsichtbar. */}
      {Platform.OS === 'ios' && <OverlayHost />}
    </KeyboardAvoidingView>
  );
}
