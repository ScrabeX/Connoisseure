import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Row } from '@/components/layout';
import { Photo } from '@/components/photo';
import { Text } from '@/components/text';
import { useTheme } from '@/components/theme';
import { DesignTile, TILE } from './design-tile';
import { designsFor, possibleStyle, type StoryColor, type StoryDesign, type StoryStyle } from './story';
import { palettes } from './story-parts';

/** Die Kachel ganz links: Welches Foto auf der Karte ist. Ein Tipp nimmt das nächste. */
export function PhotoTile({ photo, caption, label, urgent, onPress }: { photo?: number; caption: string; label: string; /** Es fehlt noch. */ urgent: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ alignItems: 'center', gap: 4, paddingRight: 9, marginRight: 1, borderRightWidth: 1, borderColor: colors.lineStrong }}>
      {photo === undefined ? (
        <View style={{ ...TILE, borderWidth: 1.5, borderStyle: 'dashed', borderColor: urgent ? colors.accent : colors.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
          <Icon name="camera" size={22} color="accent" />
        </View>
      ) : (
        <View style={TILE}>
          <Photo index={photo} style={{ borderRadius: TILE.borderRadius }} />
          <View style={{ position: 'absolute', right: -5, bottom: -5, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.raised, boxShadow: '0 1px 4px rgba(20,16,18,0.35)' }}>
            <Icon name="flip" size={12} />
          </View>
        </View>
      )}
      <Text v="tab" color="muted" numberOfLines={1} style={{ maxWidth: 80 }}>{caption}</Text>
    </Pressable>
  );
}

type DesignPickerProps = {
  design?: StoryDesign;
  photo?: number;
  /** Zuletzt gewählte Farbe je Design. */
  colors: Partial<Record<StoryDesign, StoryColor>>;
  score: number;
  onPick: (style: StoryStyle) => void;
  /** Die Kachel für das Foto. */
  children: ReactNode;
};

/** Reihe oben im Fuß des Bildschirms: das Foto und alle Designs. Noch ein Tipp auf das gewählte nimmt die nächste seiner drei Farben. */
export function DesignPicker({ design, photo, colors: chosen, score, onPick, children }: DesignPickerProps) {
  const { colors } = useTheme();
  const withPhoto = photo !== undefined;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: -12, marginHorizontal: -16 }} contentContainerStyle={{ gap: 9, paddingHorizontal: 16, paddingTop: 4 }}>
      {children}
      {designsFor(withPhoto).map(({ id, name, colors: options }) => {
        const selected = id === design;
        const { color } = possibleStyle({ design: id, color: chosen[id] }, withPhoto);
        const next = options[(options.indexOf(color) + 1) % options.length];
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={selected ? `${name}, noch mal tippen für die nächste Farbe` : name}
            accessibilityState={{ selected }}
            onPress={() => onPick({ design: id, color: selected ? next : color })}
            style={{ alignItems: 'center', gap: 4 }}
          >
            <View style={{ borderRadius: TILE.borderRadius, boxShadow: selected ? `0 0 0 2px ${colors.bg}, 0 0 0 4px ${colors.primary}` : undefined }}>
              <DesignTile design={id} color={color} photo={photo} score={score} />
            </View>
            <Row gap={4} style={{ height: 14 }}>
              {selected && options.map((option) => (
                <View key={option} style={{ width: option === color ? 12 : 6, height: 6, borderRadius: 3, backgroundColor: palettes[option].strong, boxShadow: `0 0 0 1px ${colors.lineStrong}` }} />
              ))}
            </Row>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
