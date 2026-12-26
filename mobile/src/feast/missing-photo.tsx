import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Photo, type TablePhoto } from '@/components/photo';
import { Press } from '@/components/press';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';

/** Liegt auf der leeren Karte: was ihr fehlt, und die Fotos der anderen vom selben Abend. */
export function MissingPhoto({ others, onTake }: { others: TablePhoto[]; onTake: (photo: TablePhoto) => void }) {
  const { colors } = useTheme();
  // Die Karte ist ein Bild mit festen Maßen, viel größer darf die Schrift darauf nicht werden.
  const growth = { maxFontSizeMultiplier: 1.2 };
  return (
    <Col align="center" style={[StyleSheet.absoluteFill, { paddingTop: 20, backgroundColor: colors.fill }]}>
      <View style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="camera" size={26} color="accent" />
      </View>
      <Text v="titleS" center {...growth} style={{ paddingTop: 9 }}>Hier fehlt dein Foto</Text>
      <Text v="bodyS" color="muted" center textBreakStrategy="balanced" {...growth} style={{ paddingTop: 1, paddingHorizontal: 24 }}>Damit bekommt deine Karte im Feed viel mehr Platz.</Text>
      {others.length > 0 && (
        <>
          <Text v="caption" color="muted" {...growth} style={{ paddingTop: 12, paddingBottom: 7 }}>Oder eins vom selben Abend:</Text>
          <Row gap={12}>
            {others.map((item) => (
              <Press key={item.by.name} accessibilityRole="button" accessibilityLabel={`Foto von ${item.by.name} nehmen`} onPress={() => onTake(item)} style={{ width: 54, height: 54 }}>
                <Photo index={item.photo} style={{ borderRadius: 12 }} />
                <View style={{ position: 'absolute', right: -5, bottom: -5, borderRadius: 14, borderWidth: 2, borderColor: colors.fill }}><Avatar person={item.by} size={24} /></View>
              </Press>
            ))}
          </Row>
        </>
      )}
    </Col>
  );
}
