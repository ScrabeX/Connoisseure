import Animated from 'react-native-reanimated';

import { Button, type ButtonProps } from './button';
import { useToastShown } from './overlay';
import { useTheme } from './theme';

const TOAST_SPACE = 68;

/** Schwebt unten rechts über einer Liste, höchstens einer pro Screen. Kommt ein Hinweis, rückt er darüber. */
export function FloatingButton({ bottom, ...props }: ButtonProps & { bottom: number }) {
  const { shadows } = useTheme();
  const lifted = useToastShown();
  return (
    <Animated.View
      style={{
        position: 'absolute', right: 16, bottom: lifted ? bottom + TOAST_SPACE : bottom, borderRadius: 999, boxShadow: shadows.raised,
        transitionProperty: 'bottom', transitionDuration: '0.24s',
      }}
    >
      <Button {...props} />
    </Animated.View>
  );
}
