import { createContext, use } from 'react';

// Farben, Schatten und Phasen aus dem Design-System „Triple-A“, je einmal hell und dunkel. Komponenten benutzen nur diese Rollen, nie Hex-Werte.
const lightColors = {
  bg: '#F5F2EE',
  surface: '#FFFFFF',
  /** Was schwebt: Blätter, Dialoge. Im Dunkeln heller als eine Karte. */
  raised: '#FFFFFF',
  /** Der gewählte Teil einer Umschalt-Leiste. */
  segment: '#FFFFFF',
  /** Rückseite der Hauptkarte. */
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
  /** Stern auf einer grünen Note. */
  starOnPrimary: '#F2A98B',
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
  onTicket: '#231A1D',
  star: '#B8502F',
  starLine: '#8C3A20',
  starEmpty: '#9C8E89',
  success: '#1F6B4F',
  successSoft: '#DCEFE4',
  warning: '#8A5A14',
  warningSoft: '#F8E9CC',
  danger: '#B3261E',
  dangerPressed: '#8E1D17',
  onDanger: '#FFFFFF',
  dangerSoft: '#F9E1DE',
  info: '#2F5D8A',
  infoSoft: '#DDE7F3',
  /** Diese Flächen haben in beiden Darstellungen dieselbe Farbe, darauf steht immer `onDark`. */
  dark: '#231A1D',
  heroGreen: '#1F4D3A',
  heroCopper: '#B8502F',
  heroCopperDeep: '#8C3A20',
  /** „Läuft“, Hinweise von unten: im Dunkeln eine Stufe heller, damit sie sich abheben. */
  live: '#231A1D',
  /** Ränder zwischen Profilbildern auf `live`. */
  liveRim: '#312A2C',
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
  credit: 'rgba(255,255,255,0.72)',
  glassLine: 'rgba(35,26,29,0.07)',
  transparent: 'transparent',
} as const;

export type Color = keyof typeof lightColors;

const darkColors: Record<Color, string> = {
  bg: '#141012',
  surface: '#1E191B',
  raised: '#282124',
  segment: '#6A5D61',
  paper: '#282124',
  sunken: '#141012',
  fill: '#332B2E',
  line: '#3B2F33',
  lineStrong: '#54494C',
  control: '#8A7E81',
  text: '#F5F2EE',
  muted: '#B5A9AB',
  disabled: '#7D7074',
  link: '#8CCFAE',
  primary: '#8CCFAE',
  primaryPressed: '#A6DABF',
  onPrimary: '#0E2A1F',
  starOnPrimary: '#5A2614',
  primarySoft: '#1E3A2E',
  onPrimarySoft: '#A6DABF',
  accent: '#E07A55',
  accentPressed: '#E58A68',
  onAccent: '#231A1D',
  accentSoft: '#3D241B',
  accentFaint: '#2D1D18',
  onAccentSoft: '#F2A98B',
  accentOnDark: '#F2A98B',
  ticket: '#E2A63B',
  onTicket: '#231A1D',
  star: '#E58A68',
  /** Wie die Füllung: Ein hellerer Rand leuchtet auf dunklem Grund. */
  starLine: '#E58A68',
  starEmpty: '#8A7E81',
  success: '#8FD4B2',
  successSoft: '#173A2B',
  warning: '#F0C76E',
  warningSoft: '#3E3219',
  danger: '#F2948B',
  dangerPressed: '#F7B3AC',
  onDanger: '#2A0E0B',
  dangerSoft: '#3D1A17',
  info: '#9CC2EA',
  infoSoft: '#1F3247',
  dark: '#231A1D',
  heroGreen: '#1F4D3A',
  heroCopper: '#B8502F',
  heroCopperDeep: '#8C3A20',
  live: '#3B2F33',
  liveRim: '#4B4044',
  onDark: '#FFFFFF',
  darkCard: 'rgba(255,255,255,0.08)',
  darkButton: 'rgba(255,255,255,0.14)',
  onDarkMuted: 'rgba(255,255,255,0.78)',
  liveSoft: 'rgba(242,169,139,0.16)',
  lineOnDark: 'rgba(255,255,255,0.45)',
  scrim: 'rgba(0,0,0,0.62)',
  stage: '#101A15',
  glass: 'rgba(40,33,36,0.90)',
  tabBar: 'rgba(40,33,36,0.96)',
  credit: 'rgba(30,25,27,0.72)',
  glassLine: 'rgba(245,242,238,0.12)',
  transparent: 'transparent',
};

const lightShadows = {
  card: '0 1px 2px rgba(35,26,29,0.08)',
  /** Runde Knöpfe aus Glas und die Kapsel im Umschalter. Im Dunkeln brauchen sie keine zweite Kante. */
  button: '0 1px 2px rgba(35,26,29,0.08)',
  hero: '0 1px 0 rgba(35,26,29,0.04), 0 18px 40px -20px rgba(35,26,29,0.28)',
  raised: '0 12px 32px -8px rgba(35,26,29,0.30)',
  glass: '0 1px 2px rgba(35,26,29,0.06), 0 10px 28px -6px rgba(35,26,29,0.22)',
  pin: '0 2px 6px rgba(35,26,29,0.28)',
  slip: '0 12px 26px -10px rgba(35,26,29,0.28)',
  /** Die Hauptkarte, während ein Festmahl läuft. */
  live: '0 1px 0 rgba(35,26,29,0.04), 0 18px 40px -20px rgba(35,26,29,0.28)',
} as const;

/** Auf dunklem Grund sieht man keinen Schatten. Dort trennt eine feine helle Kante die Flächen. */
const edge = 'inset 0 0 0 1px rgba(245,242,238,0.07)';
const darkShadows: Record<keyof typeof lightShadows, string> = {
  card: edge,
  button: '0 0 rgba(0,0,0,0)',
  hero: edge,
  raised: `${edge}, 0 12px 32px -8px rgba(0,0,0,0.55)`,
  glass: '0 10px 28px -6px rgba(0,0,0,0.55)',
  pin: 'inset 0 0 0 1px rgba(245,242,238,0.18), 0 2px 6px rgba(0,0,0,0.5)',
  slip: `${edge}, 0 12px 26px -10px rgba(0,0,0,0.6)`,
  live: 'inset 0 0 0 1px rgba(242,169,139,0.35)',
};

export type Theme = { scheme: 'light' | 'dark'; colors: Record<Color, string>; shadows: Record<keyof typeof lightShadows, string> };

export const light: Theme = { scheme: 'light', colors: lightColors, shadows: lightShadows };
export const dark: Theme = { scheme: 'dark', colors: darkColors, shadows: darkShadows };

/** Welche Darstellung hier gilt. Was immer gleich aussehen soll, etwa ein Bild zum Teilen, setzt darin selbst `light`. */
export const ThemeContext = createContext(light);
export const useTheme = () => use(ThemeContext);

/** In Blättern und Dialogen liegen Karten auf einer helleren Fläche und passen sich ihr an. */
const raisedDark: Theme = { ...dark, colors: { ...darkColors, surface: darkColors.raised } };
export const raised = (theme: Theme) => (theme.scheme === 'dark' ? raisedDark : theme);

/** Profilbild-Farben. Jede hat in avatar.tsx ihr eigenes Muster. */
export const avatarColors = ['#2F5D8A', '#A33D5E', '#5E6B2E', '#2E6E64', '#7A4E8C', '#8A5A1F', '#9E4327', '#4F5B66'] as const;

/** Platz, den ein Screen unten für die schwebende Tab-Leiste frei hält. */
export const TAB_BAR_SPACE = 110;
/** Breiter wird die App nie, auch nicht im Browser. */
export const MAX_WIDTH = 430;
