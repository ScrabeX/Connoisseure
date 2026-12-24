import { Image, Pressable, View, type ImageStyle, type StyleProp } from 'react-native';

import { Avatar, type Person } from './avatar';

// Unscharfe Platzhalter, bis es echte Fotos vom Tisch gibt.
const photos = [
  require('@/assets/demo/photo-1.jpg'), require('@/assets/demo/photo-2.jpg'), require('@/assets/demo/photo-3.jpg'), require('@/assets/demo/photo-4.jpg'),
];

export const photoSource = (index: number) => photos[index % photos.length];

export function Photo({ index, style }: { index: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={photoSource(index)} accessibilityLabel="Foto vom Festmahl" resizeMode="cover" style={[{ width: '100%', height: '100%' }, style]} />;
}

export type TablePhoto = { photo: number; by: Person };

/** Drei Fotos pro Reihe, in der Ecke steht, wer fotografiert hat. */
export function PhotoGrid({ photos: items, onOpen }: { photos: TablePhoto[]; onOpen: (index: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -2 }}>
      {items.map((item, i) => (
        <Pressable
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
        </Pressable>
      ))}
    </View>
  );
}
