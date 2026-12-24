import { Pressable, View } from 'react-native';

import { Button, RoundButton, type ButtonProps } from '@/components/button';
import { TextField } from '@/components/field';
import { Icon } from '@/components/icon';
import { Col, Row } from '@/components/layout';
import { Photo } from '@/components/photo';
import { Pott, type PottMood } from '@/components/pott';
import { WeightBadge } from '@/components/score-board';
import { StarInput } from '@/components/stars';
import { Text } from '@/components/text';
import { colors } from '@/components/theme';
import { categories, defaultWeights, totalScore, type Scores } from '@/demo/data';
import type { Rating } from '@/demo/store';
import { formatScore } from '@/lib/format';

export const emptyRating: Rating = { scores: [0, 0, 0, 0], comment: '', photos: [] };

/** Was noch fehlt, in der Reihenfolge des Formulars. */
const missingParts = ({ scores, comment }: Rating) => [...categories.filter((_, i) => scores[i] === 0), ...(comment.trim() ? [] : ['Kommentar'])];

/** Potts Laune folgt der eigenen Note. */
export const moodFor = (score: number): PottMood => (score >= 4.4 ? 'thrilled' : score >= 3.8 ? 'content' : score >= 2.8 ? 'skeptical' : 'shocked');

export function ScoreBox({ scores, weights }: { scores: Scores; weights?: Scores }) {
  const score = totalScore(scores, weights);
  return (
    <Row gap={16} style={{ padding: 16, borderRadius: 20, backgroundColor: colors.sunken }}>
      <Pott mood={score === 0 ? 'expecting' : scores.includes(0) ? 'simmering' : moodFor(score)} size={72} />
      <Col gap={2} flex={1}>
        <Text v="over" color="muted">Deine Note</Text>
        <Text v="numberXl" style={{ fontSize: 44, lineHeight: 48 }}>{score ? formatScore(score) : '–'}</Text>
      </Col>
    </Row>
  );
}

export function CategoryStars({ scores, weights = defaultWeights, onChange }: { scores: Scores; weights?: Scores; onChange: (scores: Scores) => void }) {
  return categories.map((name, i) => (
    <Col key={name} gap={6}>
      <Row gap={8}>
        <Text v="labelL">{name}</Text>
        <View style={{ marginVertical: -2 }}><WeightBadge long weight={weights[i]} /></View>
      </Row>
      <Row justify="space-between">
        <StarInput label={name} value={scores[i]} onChange={(stars) => onChange(scores.map((score, k) => (k === i ? stars : score)) as Scores)} />
        <Text v="numberL" style={{ minWidth: 44, textAlign: 'right' }}>{scores[i] ? scores[i].toLocaleString('de-DE') : '–'}</Text>
      </Row>
    </Col>
  ));
}

export function CommentField({ value, onChange }: { value: string; onChange: (comment: string) => void }) {
  return (
    <TextField
      label="Dein Kommentar"
      placeholder="Was bleibt dir von heute Abend?"
      hint={value ? undefined : 'Pflicht. Ein Satz reicht.'}
      max={value ? 500 : undefined}
      maxLength={500}
      multiline
      value={value}
      onChangeText={onChange}
    />
  );
}

const MAX_PHOTOS = 6;
const tile = { width: 96, height: 96, borderRadius: 12 };

/** Eigene Fotos. Statt der Kamera kommt im Prototyp der nächste Platzhalter dazu. */
export function PhotoPicker({ photos, onChange, note }: { photos: number[]; onChange: (photos: number[]) => void; note?: string }) {
  return (
    <Col gap={12}>
      <Row justify="space-between" gap={8}>
        <Text v="titleS" accessibilityRole="header">Fotos</Text>
        {note && <Text v="bodyS" color="muted">{note}</Text>}
      </Row>
      <Row gap={12} style={{ flexWrap: 'wrap' }}>
        {photos.map((photo, i) => (
          <View key={i} style={tile}>
            <Photo index={photo} style={{ borderRadius: tile.borderRadius }} />
            <RoundButton
              icon="close"
              label={`Foto ${i + 1} entfernen`}
              size={28}
              iconSize={16}
              color="onDark"
              onPress={() => onChange(photos.filter((_, k) => k !== i))}
              style={{ position: 'absolute', top: 4, right: 4, borderWidth: 0, backgroundColor: colors.dark }}
            />
          </View>
        ))}
        {photos.length < MAX_PHOTOS && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Foto hinzufügen"
            onPress={() => onChange([...photos, ((photos.at(-1) ?? 2) + 1) % 4])}
            style={[tile, { gap: 4, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.control }]}
          >
            <Icon name="camera" size={22} color="muted" />
            <Text v="caption" color="muted">{photos.length} von {MAX_PHOTOS}</Text>
          </Pressable>
        )}
      </Row>
    </Col>
  );
}

/** Was noch fehlt, der Knopf und die letzte Warnung. */
export function SubmitRating({ rating, note, ...button }: ButtonProps & { rating: Rating; note?: string }) {
  const missing = missingParts(rating);
  return (
    <>
      {missing.length > 0 && <Text v="bodyS" color="muted" center>Es fehlen noch: {missing.join(', ')}</Text>}
      <Button variant="accent" icon="star" disabled={missing.length > 0} {...button} />
      {note && missing.length === 0 && <Text v="caption" color="muted" center>{note}</Text>}
    </>
  );
}
