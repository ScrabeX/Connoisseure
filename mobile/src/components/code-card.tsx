import type { ReactNode } from 'react';
import { View } from 'react-native';

import { t } from '@/lib/i18n';
import { RoundButton } from './button';
import { Card } from './card';
import { Col, Row } from './layout';
import { showToast } from './overlay';
import { QrCode } from './qr';
import { Text } from './text';
import { useTheme } from './theme';

type CodeCardProps = { picture?: ReactNode; title: string; subtitle: string; code: string; note: string; qrSize?: number; children?: ReactNode };

/** QR-Code zum Scannen, darunter derselbe Code zum Abtippen. */
export function CodeCard({ picture, title, subtitle, code, note, qrSize = 184, children }: CodeCardProps) {
  const { colors } = useTheme();
  return (
    <Card big style={{ alignItems: 'center' }}>
      {picture}
      <Col gap={2} align="center">
        <Text v="titleS" center>{title}</Text>
        <Text v="bodyS" color="muted" center>{subtitle}</Text>
      </Col>
      <View style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FFFFFF' }}><QrCode size={qrSize} /></View>
      <Row gap={4}>
        <Text v="numberL" selectable maxFontSizeMultiplier={1.2} style={{ letterSpacing: 2.24 }}>{code}</Text>
        <RoundButton icon="copy" look="plain" label={t('Code kopieren')} onPress={() => showToast(t('Code kopiert.'))} />
      </Row>
      <Text v="bodyS" color="muted" center style={{ marginTop: -8 }}>{note}</Text>
      {children && <View style={{ alignSelf: 'stretch' }}>{children}</View>}
    </Card>
  );
}
