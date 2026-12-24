// Unscharfe Platzhalter, bis es echte Fotos vom Tisch gibt.
const photos = [
  require('@/assets/demo/photo-1.jpg'), require('@/assets/demo/photo-2.jpg'), require('@/assets/demo/photo-3.jpg'), require('@/assets/demo/photo-4.jpg'),
];

export const photoSource = (index: number) => photos[index % photos.length];
