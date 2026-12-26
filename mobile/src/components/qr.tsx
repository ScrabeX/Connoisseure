import Svg, { Path } from 'react-native-svg';

import { t } from '@/lib/i18n';
import { light } from './theme';

// Beispiel-Code aus dem Design. Die echte App erzeugt ihn aus dem Link.
const CODE =
  'M0 0h7v1h-7zM8 0h1v1h-1zM10 0h1v1h-1zM12 0h1v1h-1zM15 0h1v1h-1zM18 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM11 1h2v1h-2zM14 1h1v1h-1zM18 1h1v1h-1zM24 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM12 2h2v1h-2zM18 2h1v1h-1zM20 2h3v1h-3zM24 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h2v1h-2zM11 3h3v1h-3zM18 3h1v1h-1zM20 3h3v1h-3zM24 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM10 4h2v1h-2zM14 4h2v1h-2zM18 4h1v1h-1zM20 4h3v1h-3zM24 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h1v1h-1zM10 5h1v1h-1zM14 5h1v1h-1zM18 5h1v1h-1zM24 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h7v1h-7zM8 7h1v1h-1zM12 7h1v1h-1zM14 7h2v1h-2zM2 8h5v1h-5zM8 8h2v1h-2zM13 8h1v1h-1zM15 8h1v1h-1zM17 8h3v1h-3zM22 8h1v1h-1zM2 9h3v1h-3zM8 9h1v1h-1zM10 9h2v1h-2zM16 9h3v1h-3zM22 9h2v1h-2zM6 10h2v1h-2zM14 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM24 10h1v1h-1zM0 11h3v1h-3zM10 11h1v1h-1zM16 11h1v1h-1zM20 11h1v1h-1zM22 11h2v1h-2zM3 12h1v1h-1zM5 12h5v1h-5zM11 12h2v1h-2zM14 12h5v1h-5zM20 12h1v1h-1zM22 12h2v1h-2zM0 13h1v1h-1zM3 13h1v1h-1zM8 13h1v1h-1zM13 13h1v1h-1zM15 13h1v1h-1zM22 13h2v1h-2zM5 14h3v1h-3zM11 14h1v1h-1zM14 14h6v1h-6zM22 14h3v1h-3zM1 15h1v1h-1zM4 15h2v1h-2zM7 15h1v1h-1zM10 15h1v1h-1zM14 15h1v1h-1zM18 15h2v1h-2zM21 15h1v1h-1zM24 15h1v1h-1zM2 16h1v1h-1zM4 16h1v1h-1zM6 16h2v1h-2zM10 16h3v1h-3zM14 16h1v1h-1zM16 16h1v1h-1zM18 16h1v1h-1zM22 16h2v1h-2zM9 17h2v1h-2zM12 17h1v1h-1zM14 17h1v1h-1zM18 17h2v1h-2zM21 17h3v1h-3zM0 18h7v1h-7zM9 18h2v1h-2zM13 18h6v1h-6zM21 18h1v1h-1zM24 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM8 19h1v1h-1zM13 19h3v1h-3zM18 19h1v1h-1zM22 19h1v1h-1zM24 19h1v1h-1zM0 20h1v1h-1zM2 20h3v1h-3zM6 20h1v1h-1zM8 20h1v1h-1zM14 20h2v1h-2zM17 20h3v1h-3zM21 20h2v1h-2zM0 21h1v1h-1zM2 21h3v1h-3zM6 21h1v1h-1zM9 21h3v1h-3zM14 21h1v1h-1zM17 21h1v1h-1zM19 21h1v1h-1zM22 21h1v1h-1zM24 21h1v1h-1zM0 22h1v1h-1zM2 22h3v1h-3zM6 22h1v1h-1zM13 22h1v1h-1zM15 22h1v1h-1zM17 22h2v1h-2zM20 22h2v1h-2zM23 22h2v1h-2zM0 23h1v1h-1zM6 23h1v1h-1zM11 23h4v1h-4zM16 23h3v1h-3zM22 23h3v1h-3zM0 24h7v1h-7zM12 24h2v1h-2zM15 24h2v1h-2zM19 24h1v1h-1zM21 24h1v1h-1z';

/** Immer dunkel auf Weiß, sonst erkennen ihn manche Kameras nicht. */
export function QrCode({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 25 25" accessibilityLabel={t('QR-Code')}>
      <Path d={CODE} fill={light.colors.text} />
    </Svg>
  );
}
