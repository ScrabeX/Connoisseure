import { useState, type Ref } from 'react';
import { TextInput, View, type TextInputInstance } from 'react-native';

import { Avatar } from '@/components/avatar';
import { haptic, RoundButton } from '@/components/button';
import { Tile } from '@/components/card';
import { Col, Row } from '@/components/layout';
import { openOverlay } from '@/components/overlay';
import { Slot } from '@/components/swap';
import { Text, textStyles } from '@/components/text';
import { useTheme } from '@/components/theme';
import { called, ME, person } from '@/demo/data';
import { reactionsTo, useDemo, type Post } from '@/demo/store';
import { MoreSheet } from './sheets';

const MAX = 280;
/** Ab hier zählt das Feld mit. */
const SOON_FULL = 230;

/** Alle Kommentare zu einem Beitrag, der neueste unten. */
export function Comments({ post }: { post: Post }) {
  const { colors, shadows } = useTheme();
  const { comments } = reactionsTo(useDemo(), post.id);
  const mine = post.by === ME;
  return (
    <Col gap={12}>
      <Col gap={2}>
        <Row gap={8} align="baseline">
          <Text v="titleS" accessibilityRole="header">Kommentare</Text>
          {comments.length > 0 && <Text v="numberM" color="muted">{comments.length}</Text>}
        </Row>
        <Text v="bodyS" color="muted">{mine ? 'Alle deine Freunde können mitlesen.' : `Alle Freunde von ${post.by} können mitlesen.`}</Text>
      </Col>
      {comments.length === 0 ? (
        <Row gap={12} style={{ padding: 16, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.lineStrong }}>
          <Tile icon="comment" tone="primary" size={40} round />
          <Col gap={2} flex={1}>
            <Text v="label">Noch ist es still hier.</Text>
            <Text v="bodyS" color="muted">{mine ? 'Sobald jemand etwas schreibt, sagen wir dir Bescheid.' : `Frag ${post.by}, was du unbedingt bestellen musst.`}</Text>
          </Col>
        </Row>
      ) : (
        <View style={{ borderRadius: 20, backgroundColor: colors.surface, boxShadow: shadows.card }}>
          {comments.map((comment, i) => (
            <Slot key={comment.id}>
              {i > 0 && <View style={{ height: 1, marginLeft: 62, marginBottom: -1, backgroundColor: colors.line }} />}
              <Row gap={12} align="flex-start" style={{ paddingVertical: 14, paddingLeft: 14 }}>
                <Avatar person={person(comment.by)} size={36} />
                <Col gap={2} flex={1}>
                  <Row gap={6} style={{ flexWrap: 'wrap', minHeight: 18 }}>
                    <Text v="labelS">{called(comment.by)}</Text>
                    {comment.by === post.by && <Text v="caption" color="onAccentSoft" style={{ paddingHorizontal: 8, paddingVertical: 1, borderRadius: 9, overflow: 'hidden', backgroundColor: colors.accentSoft }}>hat geteilt</Text>}
                    <Text v="caption" color="muted">{comment.when}</Text>
                  </Row>
                  <Text v="voice">{comment.text}</Text>
                </Col>
                <RoundButton look="plain" icon="more" iconSize={20} color="muted" label={`Mehr zum Kommentar von ${comment.by === ME ? 'dir' : comment.by}`} onPress={() => openOverlay(<MoreSheet post={post} comment={comment} />)} style={{ marginTop: -8 }} />
              </Row>
            </Slot>
          ))}
        </View>
      )}
    </Col>
  );
}

/** Feld für den nächsten Kommentar, unten auf der Seite des Beitrags. */
export function CommentInput({ post: { by }, ref, onSend }: { post: Post; ref: Ref<TextInputInstance>; onSend: (text: string) => void }) {
  const { colors, shadows } = useTheme();
  const [text, setText] = useState('');
  const empty = text.trim() === '';
  const send = () => {
    haptic('light');
    onSend(text.trim());
    setText('');
  };
  return (
    <Row gap={8} align="flex-end" style={{ padding: 6, borderRadius: 29, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.glass, boxShadow: shadows.glass }}>
      <Avatar person={person(ME)} size={44} />
      <TextInput
        ref={ref}
        accessibilityLabel="Dein Kommentar"
        placeholder={by === ME ? 'Schreib etwas dazu …' : `Schreib ${by} etwas …`}
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        maxFontSizeMultiplier={1.5}
        maxLength={MAX}
        multiline
        value={text}
        onChangeText={setText}
        style={[textStyles.voice, { flex: 1, minWidth: 0, maxHeight: 120, paddingTop: 10, paddingBottom: 10, paddingHorizontal: 4, color: colors.text }]}
      />
      <Col align="center" justify="flex-end" gap={4}>
        {text.length > SOON_FULL && <Text v="caption" color="muted" accessibilityLiveRegion="polite" style={{ fontVariant: ['tabular-nums'] }}>noch {MAX - text.length}</Text>}
        <RoundButton icon="send" look={empty ? 'fill' : 'primary'} color={empty ? 'text' : 'onPrimary'} label="Kommentar senden" disabled={empty} onPress={send} />
      </Col>
    </Row>
  );
}
