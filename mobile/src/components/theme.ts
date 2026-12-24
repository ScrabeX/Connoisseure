// Farben, Schatten und Phasen aus dem Design-System „Triple-A“. Komponenten benutzen nur diese Rollen, nie Hex-Werte.
export const colors = {
  bg: '#F5F2EE',
  surface: '#FFFFFF',
  paper: '#FBF8F4',
  sunken: '#F5F2EE',
  fill: '#EBE5DF',
  line: '#E6E0DB',
  lineStrong: '#C9BDB7',
  control: '#8A7E81',
  text: '#231A1D',
  muted: '#6A5D61',
  disabled: '#9C8E89',
  link: '#1F4D3A',
  primary: '#1F4D3A',
  primaryPressed: '#143628',
  onPrimary: '#FFFFFF',
  primarySoft: '#E3EEE7',
  onPrimarySoft: '#1F4D3A',
  accent: '#B8502F',
  accentPressed: '#8C3A20',
  onAccent: '#FFFFFF',
  accentSoft: '#F7DED3',
  accentFaint: '#FBEFE9',
  onAccentSoft: '#8C3A20',
  accentOnDark: '#F2A98B',
  ticket: '#E2A63B',
  star: '#B8502F',
  starLine: '#8C3A20',
  starEmpty: '#9C8E89',
  success: '#1F6B4F',
  successSoft: '#DCEFE4',
  warning: '#8A5A14',
  warningSoft: '#F8E9CC',
  danger: '#B3261E',
  dangerPressed: '#8E1D17',
  dangerSoft: '#F9E1DE',
  dangerOnDark: '#F2948B',
  info: '#2F5D8A',
  infoSoft: '#DDE7F3',
  dark: '#231A1D',
  onDark: '#FFFFFF',
  darkCard: 'rgba(255,255,255,0.08)',
  darkButton: 'rgba(255,255,255,0.14)',
  onDarkMuted: 'rgba(255,255,255,0.78)',
  liveSoft: 'rgba(242,169,139,0.16)',
  lineOnDark: 'rgba(255,255,255,0.45)',
  scrim: 'rgba(35,26,29,0.45)',
  stage: '#101A15',
  glass: 'rgba(255,255,255,0.86)',
  tabBar: 'rgba(255,255,255,0.96)',
  glassLine: 'rgba(35,26,29,0.07)',
  transparent: 'transparent',
} as const;

export type Color = keyof typeof colors;

export const shadows = {
  card: '0 1px 2px rgba(35,26,29,0.08)',
  hero: '0 1px 0 rgba(35,26,29,0.04), 0 18px 40px -20px rgba(35,26,29,0.28)',
  raised: '0 12px 32px -8px rgba(35,26,29,0.30)',
  glass: '0 1px 2px rgba(35,26,29,0.06), 0 10px 28px -6px rgba(35,26,29,0.22)',
  pin: '0 2px 6px rgba(35,26,29,0.28)',
} as const;

/** Profilbild-Farben. Jede hat in avatar.tsx ihr eigenes Muster. */
export const avatarColors = ['#2F5D8A', '#A33D5E', '#5E6B2E', '#2E6E64', '#7A4E8C', '#8A5A1F', '#9E4327', '#4F5B66'] as const;

/** Platz, den ein Screen unten für die schwebende Tab-Leiste frei hält. */
export const TAB_BAR_SPACE = 110;
/** Breiter wird die App nie, auch nicht im Browser. */
export const MAX_WIDTH = 430;
