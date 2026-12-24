import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';

import { closeOverlay, openOverlay } from '@/components/overlay';
import { stage } from '../stage';
import type { Group, Phase } from '../store';

/** Ein Screen aus dem Design mit seiner Nummer. `open` stellt die Beispieldaten passend ein. */
export type Board = { id: string; title: string; open: () => void };
export type Area = { title: string; boards: Board[] };

const show = (href: Href, overlay?: ReactNode) => {
  closeOverlay();
  router.dismissTo('/');
  if (href !== '/') router.push(href);
  if (overlay) setTimeout(() => openOverlay(overlay), 400);
};

/** Hauptscreen in einer Phase. */
export const home = (id: string, title: string, phase: Phase, patch: Partial<Group> = {}, overlay?: ReactNode): Board => ({
  id,
  title,
  open: () => {
    stage(phase, patch);
    show('/', overlay);
  },
});

/** Ein anderer Screen, wenn nötig mit eigenen Beispieldaten. */
export const at = (id: string, title: string, href: Href, prepare: () => void = () => stage('collecting'), overlay?: ReactNode): Board => ({
  id,
  title,
  open: () => {
    prepare();
    show(href, overlay);
  },
});
