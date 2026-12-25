import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Grab, GRIP, Panel, PanelGrip, PanelScroll, Stage, useStage } from './bottom-sheet';
import { Col } from './layout';
import { OverlayHost } from './overlay';
import { useBack } from './screen';
import { Name, Text } from './text';
import { useTheme } from './theme';

type TallSheetProps = { title: string; subtitle: string; children: ReactNode; /** Bekommt `close`, damit auch ein Knopf das Blatt schließen kann. */ footer: (close: () => void) => ReactNode };

/** Ein ganzer Screen als hohes Sheet. Dahinter bleibt der vorige Screen abgedunkelt stehen (`presentation: 'transparentModal'` im Layout). */
export function TallSheet(props: TallSheetProps) {
  const back = useBack();
  return (
    <Stage onClosed={back}>
      <Content {...props} />
      {/* Auf dem iPhone liegt ein Modal über dem OverlayHost im Layout, ein Hinweis bliebe dahinter unsichtbar. */}
      {Platform.OS === 'ios' && <OverlayHost />}
    </Stage>
  );
}

function Content({ title, subtitle, children, footer }: TallSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { close } = useStage();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + 8 }}>
      <Panel tall look={{ overflow: 'hidden' }}>
        <PanelScroll showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 24, paddingHorizontal: 16, paddingTop: GRIP, paddingBottom: 24 }}>
          <Col gap={2}>
            <Name v="titleM" room={(screen) => screen - 32} accessibilityRole="header">{title}</Name>
            <Text v="bodyS" color="muted">{subtitle}</Text>
          </Col>
          {children}
        </PanelScroll>
        <PanelGrip />
        <Grab>
          <Col gap={8} style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16), borderTopWidth: 1, borderColor: colors.line }}>{footer(close)}</Col>
        </Grab>
      </Panel>
    </KeyboardAvoidingView>
  );
}
