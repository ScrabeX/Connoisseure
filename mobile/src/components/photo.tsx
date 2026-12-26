import { Image, type ImageStyle } from 'expo-image';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { foodPhoto } from '@/demo/photos';
import { MAX_PHOTOS } from '@/demo/store';
import { Avatar, type Person } from './avatar';
import { Icon } from './icon';
import { Press } from './press';
import { Text } from './text';
import { useTheme } from './theme';

/** Füllt seine Fläche. Was nicht passt, wird so abgeschnitten, dass der Teller im Bild bleibt. */
export function Photo({ index, style }: { index: number; style?: StyleProp<ImageStyle> }) {
  const { source, middle } = foodPhoto(index);
  return <Image source={source} contentPosition={{ top: `${middle * 100}%` }} accessibilityLabel="Foto vom Festmahl" style={[{ width: '100%', height: '100%' }, style]} />;
}

/** Gestrichelter Kreis mit Kamera: Hier fehlt noch ein Foto. */
export function CameraRing() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="camera" size={26} color="accent" />
    </View>
  );
}

/** Gestrichelte Kachel für noch ein eigenes Foto. `count` sind schon da. */
export function AddPhoto({ count, style, onPress }: { count: number; style: ViewStyle; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={`Foto hinzufügen, ${count} von ${MAX_PHOTOS}`}
      onPress={onPress}
      style={[{ gap: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.control }, style]}
    >
      <Icon name="camera" size={22} color="muted" />
      <Text v="labelS">Foto dazu</Text>
      <Text v="caption" color="muted">{count} von {MAX_PHOTOS}</Text>
    </Press>
  );
}

export type TablePhoto = { photo: number; by: Person };

/** Drei Fotos pro Reihe, in der Ecke steht, wer fotografiert hat. */
export function PhotoGrid({ photos: items, onOpen }: { photos: TablePhoto[]; onOpen: (index: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -2 }}>
      {items.map((item, i) => (
        <Press
          key={i}
          accessibilityRole="button"
          accessibilityLabel={`Foto ${i + 1} von ${items.length}, von ${item.by.name}`}
          onPress={() => onOpen(i)}
          style={{ width: '33.333%', aspectRatio: 1, padding: 2 }}
        >
          <Photo index={item.photo} style={{ borderRadius: 14 }} />
          <View style={{ position: 'absolute', left: 8, top: 8, borderRadius: 14, borderWidth: 2, borderColor: '#FFFFFF' }}>
            <Avatar person={item.by} size={24} />
          </View>
        </Press>
      ))}
    </View>
  );
}
