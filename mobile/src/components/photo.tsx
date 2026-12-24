import { Image, View, type ImageStyle, type StyleProp } from 'react-native';

import { photoSource } from '@/demo/photos';
import { Avatar, type Person } from './avatar';
import { Press } from './press';

export function Photo({ index, style }: { index: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={photoSource(index)} accessibilityLabel="Foto vom Festmahl" resizeMode="cover" style={[{ width: '100%', height: '100%' }, style]} />;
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
