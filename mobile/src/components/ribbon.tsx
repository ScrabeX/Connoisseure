import Svg, { Path } from 'react-native-svg';

import { type Color, useTheme } from './theme';

/** Lesezeichen, das oben aus einer Karte hängt. */
export function Ribbon({ color = 'primary' }: { color?: Color }) {
  const { colors } = useTheme();
  return (
    <Svg width={22} height={34} viewBox="0 0 22 34">
      <Path d="M0 0h22v32.2a1 1 0 0 1-1.6.8L11 25.8 1.6 33a1 1 0 0 1-1.6-.8z" fill={colors[color]} />
    </Svg>
  );
}
