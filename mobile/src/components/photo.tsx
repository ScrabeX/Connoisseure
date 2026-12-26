import { Image, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';

import { nameOf } from '@/demo/data';
import { photoSource } from '@/demo/photos';
import { MAX_PHOTOS } from '@/demo/store';
import { t } from '@/lib/i18n';
import { Avatar, type Person } from './avatar';
import { Icon } from './icon';
import { Press } from './press';
import { Text } from './text';
import { useTheme } from './theme';

export function Photo({ index, style }: { index: number; style?: StyleProp<ImageStyle> }) {
  return <Image source={photoSource(index)} accessibilityLabel={t('Foto vom Festmahl')} resizeMode="cover" style={[{ width: '100%', height: '100%' }, style]} />;
}

/** Gestrichelte Kachel für noch ein eigenes Foto. `count` sind schon da. */
export function AddPhoto({ count, label, style, onPress }: { count: number; label?: string; style: ViewStyle; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={t('Foto hinzufügen, {count} von {MAX_PHOTOS}', { count, MAX_PHOTOS })}
      onPress={onPress}
      style={[{ gap: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.control }, style]}
    >
      <Icon name="camera" size={22} color="muted" />
      {label && <Text v="labelS">{label}</Text>}
      <Text v="caption" color="muted">{t('{count} von {MAX_PHOTOS}', { count, MAX_PHOTOS })}</Text>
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
          accessibilityLabel={t('Foto {n} von {count}, von {name}', { n: i + 1, count: items.length, name: nameOf(item.by.name) })}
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
