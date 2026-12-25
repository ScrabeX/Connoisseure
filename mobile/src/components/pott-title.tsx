import { Col, Row } from './layout';
import { Pott, type PottMood } from './pott';
import { Text } from './text';

/** Titel eines Formulars, rechts daneben Pott. */
export function PottTitle({ title, text, mood, size = 96 }: { title: string; text?: string; mood: PottMood; size?: number }) {
  return (
    <Col gap={10}>
      <Row gap={12}>
        <Text v="titleL" accessibilityRole="header" style={{ flex: 1 }}>{title}</Text>
        <Pott mood={mood} size={size} />
      </Row>
      {text && <Text v="bodyL" color="muted">{text}</Text>}
    </Col>
  );
}
