import type { ComponentType, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LayoutAnimationConfig } from 'react-native-reanimated';

import { light, ThemeContext, useTheme } from '@/components/theme';
import { totalScore } from '@/demo/data';
import { Band, Cinema, Glass, Lot, Pure, ReceiptOnPhoto, Seal, Sticker } from './photo-designs';
import { BigWords, Huge, Plate, PottTells, ReceiptOnCloth } from './plain-designs';
import { cut, isLong, possibleStyle, shortText, type Story, type StoryDesign } from './story';
import { CardContext, CardPhoto, INK, palettes, STORY_WIDTH, Type } from './story-parts';

type StoryFormat = 'story' | 'feed';
type CardProps = Story & { format?: StoryFormat; /** Füllt die Fläche des Fotos, solange es noch keins gibt. */ children?: ReactNode };

const hasPhoto = ({ photo, children }: Pick<CardProps, 'photo' | 'children'>) => photo !== undefined || !!children;
/** Als Story 9:16. Im Feed bekommt ein Foto die Hälfte mehr Platz. */
const heightOf = (format: StoryFormat, withPhoto: boolean) => (format === 'story' ? 480 : withPhoto ? 360 : 240);
/** Breite zu Höhe der Story. */
export const STORY_RATIO = STORY_WIDTH / heightOf('story', true);

const onPhoto: Partial<Record<StoryDesign, ComponentType>> = { pure: Pure, glass: Glass, lot: Lot, receipt: ReceiptOnPhoto, cinema: Cinema, band: Band, seal: Seal, sticker: Sticker };
const plain: Partial<Record<StoryDesign, ComponentType>> = { words: BigWords, huge: Huge, plate: Plate, pott: PottTells, receipt: ReceiptOnCloth };

/** Kein Datum, keine Gruppennote und keine Namen anderer. Nur wer das Foto gemacht hat, steht dabei. */
function StoryCard({ format = 'story', children, ...card }: CardProps) {
  const { content, restaurant, scores, weights, photo, photoBy } = card;
  const withPhoto = hasPhoto({ photo, children });
  const { design, color } = possibleStyle(card, withPhoto);
  const palette = palettes[color];
  const story = format === 'story';
  const height = heightOf(format, withPhoto);
  const place = story ? undefined : [restaurant.city, restaurant.area].filter(Boolean).join(' · ');
  const Design = (withPhoto ? onPhoto : plain)[design];
  const onPaper = design === 'receipt' || design === 'plate';
  return (
    <CardContext
      value={{
        story, height, plea: content === 'plea', detail: content === 'detail', restaurant: restaurant.name, place, score: totalScore(scores, weights), scores,
        // Auf der leeren Karte braucht der Hinweis den Platz, da bleiben Name und Text zusammen drei Zeilen.
        text: children ? cut(card.text, isLong(restaurant.name) ? 30 : 60) : shortText({ ...card, design }, withPhoto, story),
        photo, color, palette, ink: palette.text, accent: palette.mark, line: `${palette.text}38`,
      }}
    >
      <View style={{ height, borderRadius: 20, overflow: 'hidden', backgroundColor: palette.ground }}>
        {children || (withPhoto && <CardPhoto />)}
        {/* Das Foto bleibt stehen, nur was darauf liegt, wechselt weich. */}
        <LayoutAnimationConfig skipEntering skipExiting>
          <Animated.View key={design + color} entering={FadeIn.duration(220)} exiting={FadeOut.duration(220)} pointerEvents="none" style={StyleSheet.absoluteFill}>
            {Design && <Design />}
            {story && (
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 28, alignItems: 'center' }}>
                <View style={{ paddingVertical: 2, paddingHorizontal: 8, borderRadius: 6, backgroundColor: design === 'plate' ? '#FFFFFF' : undefined }}>
                  <Type face="Inter-Medium" size={11} line={14} color={onPaper ? INK : !withPhoto || design === 'band' ? palette.text : '#FFFFFF'} style={{ opacity: design === 'plate' ? 1 : 0.65 }}>Connoisseure</Type>
                </View>
              </View>
            )}
          </Animated.View>
        </LayoutAnimationConfig>
        {photoBy && <Type face="Inter-Medium" size={12} line={16} color="#FFFFFF" style={{ position: 'absolute', right: 16, top: story ? 64 : design === 'cinema' ? 34 : 14, textShadowColor: 'rgba(20,16,18,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 }}>Foto: {photoBy}</Type>}
      </View>
    </CardContext>
  );
}

/** Die Karte zum Teilen in der gewünschten Breite. Schrift und Abstände wachsen mit. */
export function ScaledStory({ width, ...card }: CardProps & { width: number }) {
  const { scheme } = useTheme();
  const scale = width / STORY_WIDTH;
  // Der Rand im Dunkeln gehört nicht zum Bild: Ohne ihn verschwinden dunkle Karten im Hintergrund.
  const edge = scheme === 'dark' ? '0 0 0 1px rgba(245,242,238,0.12)' : light.shadows.hero;
  return (
    <View style={{ width, height: heightOf(card.format ?? 'story', hasPhoto(card)) * scale }}>
      <View style={{ width: STORY_WIDTH, borderRadius: 20, boxShadow: edge, transform: [{ scale }], transformOrigin: '0 0' }}>
        {/* Ein geteiltes Bild sieht für alle gleich aus, egal welche Darstellung sie gewählt haben. */}
        <ThemeContext value={light}><StoryCard {...card} /></ThemeContext>
      </View>
    </View>
  );
}
