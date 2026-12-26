import type { ImageRequireSource } from 'react-native';

/** `soft` ist eine winzige, unscharfe Fassung, `ratio` Höhe durch Breite, `middle` die Höhe des Tellers im Bild (0 oben, 1 unten). */
type FoodPhoto = { source: ImageRequireSource; soft: ImageRequireSource; ratio: number; middle: number };

// Freie Fotos, bis es echte vom Tisch gibt. Wer sie gemacht hat, steht in assets/demo/food/CREDITS.md.
const photos: FoodPhoto[] = [
  { source: require('@/assets/demo/food/duck.jpg'), soft: require('@/assets/demo/food/duck-soft.jpg'), ratio: 1024 / 682, middle: 0.53 },
  { source: require('@/assets/demo/food/ravioli.jpg'), soft: require('@/assets/demo/food/ravioli-soft.jpg'), ratio: 1024 / 683, middle: 0.62 },
  { source: require('@/assets/demo/food/dessert.jpg'), soft: require('@/assets/demo/food/dessert-soft.jpg'), ratio: 1024 / 678, middle: 0.52 },
  { source: require('@/assets/demo/food/tagliatelle.jpg'), soft: require('@/assets/demo/food/tagliatelle-soft.jpg'), ratio: 1024 / 768, middle: 0.53 },
  { source: require('@/assets/demo/food/candle.jpg'), soft: require('@/assets/demo/food/candle-soft.jpg'), ratio: 1024 / 683, middle: 0.7 },
  { source: require('@/assets/demo/food/steak.jpg'), soft: require('@/assets/demo/food/steak-soft.jpg'), ratio: 1024 / 682, middle: 0.68 },
  { source: require('@/assets/demo/food/magret.jpg'), soft: require('@/assets/demo/food/magret-soft.jpg'), ratio: 1024 / 681, middle: 0.68 },
  { source: require('@/assets/demo/food/panna-cotta.jpg'), soft: require('@/assets/demo/food/panna-cotta-soft.jpg'), ratio: 1024 / 683, middle: 0.69 },
];

export const foodPhoto = (index: number) => photos[index % photos.length];
export const photoSource = (index: number) => foodPhoto(index).source;
