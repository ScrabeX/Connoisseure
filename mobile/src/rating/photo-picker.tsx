import { ScrollView, StyleSheet, View } from 'react-native';

import { Button, RoundButton } from '@/components/button';
import { Col, Row } from '@/components/layout';
import { CameraRing, Photo } from '@/components/photo';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { MAX_PHOTOS, nextPhoto } from '@/demo/store';

/**
 * Eigene Fotos, neueste zuerst. Steht im Formular ganz oben: Ist der Teller erst leer, ist es zu spät. Statt der Kamera kommt im
 * Prototyp der nächste Platzhalter dazu.
 */
export function PhotoPicker({ photos, onChange }: { photos: number[]; onChange: (photos: number[]) => void }) {
  const { colors } = useTheme();
  const take = () => onChange([nextPhoto(photos), ...photos]);
  if (photos.length === 0) {
    const half = { size: 48, variant: 'onSoft', onPress: take, style: { flex: 1, paddingHorizontal: 4 } } as const;
    return (
      <Col gap={14} style={{ padding: 16, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.accent, backgroundColor: colors.accentSoft }}>
        <Row gap={14}>
          <CameraRing />
          <Col gap={2} flex={1}>
            <Text v="titleS" accessibilityRole="header">Dein Teller fehlt noch</Text>
            <Text v="bodyS" color="muted">So wird deine Karte zum Hingucker.</Text>
          </Col>
        </Row>
        <Row gap={8}>
          <Button icon="camera" label="Foto machen" {...half} />
          <Button icon="image" label="Aus Fotos" {...half} />
        </Row>
      </Col>
    );
  }
  return (
    <View style={{ height: 153, borderRadius: 20, overflow: 'hidden' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, gap: 4 }}>
        {photos.map((photo, i) => (
          <View key={photo} style={{ flex: 1, minWidth: 116 }}>
            <Photo index={photo} style={StyleSheet.absoluteFill} />
            <RoundButton
              icon="close"
              label={`Foto ${i + 1} entfernen`}
              size={28}
              iconSize={16}
              color="onDark"
              onPress={() => onChange(photos.filter((other) => other !== photo))}
              style={{ position: 'absolute', top: 8, right: 8, borderWidth: 0, backgroundColor: colors.dark }}
            />
          </View>
        ))}
      </ScrollView>
      <View pointerEvents="none" style={{ position: 'absolute', left: 12, bottom: 12, height: 32, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(35,26,29,0.62)' }}>
        <Text v="labelS" color="onDark">{photos.length === 1 ? 'Dein Teller' : 'Deine Fotos'} · {photos.length} von {MAX_PHOTOS}</Text>
      </View>
      {photos.length < MAX_PHOTOS && <RoundButton icon="plus" label="Noch ein Foto" onPress={take} style={{ position: 'absolute', right: 10, bottom: 6 }} />}
    </View>
  );
}
