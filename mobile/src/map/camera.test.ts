import assert from 'node:assert/strict';
import { test } from 'node:test';

import { crowded, fit, hit, hold, onScreen, reveal, tilesFor, zoomAt, type Region, type Spot } from './camera.ts';

const region = { width: 12000, height: 15000 };
const frame = { width: 400, height: 800, ax: 200, ay: 400 };
const chip = (key: string, x: number, y: number): Spot => ({ key, x, y, width: 60, height: 36 });

test('the map never shows anything beyond its edge', () => {
  assert.deepEqual(hold({ x: 0, y: 99999, m: 2 }, region, frame), { m: 2, x: 400, y: 14200 });
  assert.equal(hold({ x: 6000, y: 7000, m: 999 }, region, frame).m, 16.7, 'the city stays larger than the screen');
  assert.equal(hold({ x: 500, y: 700, m: 9 }, { width: 1000, height: 1500 }, frame).m, 1.875, 'a small city stops earlier');
});

test('zooming keeps the place under the finger', () => {
  const view = { x: 6000, y: 7000, m: 4 };
  const finger = { x: 90, y: 610 };
  const place = { x: view.x + (finger.x - frame.ax) * view.m, y: view.y + (finger.y - frame.ay) * view.m };
  for (const m of [2, 0.1, 9]) {
    const at = onScreen(place, zoomAt(view, m, finger, region, frame), frame);
    assert.ok(Math.abs(at.x - finger.x) < 1e-6 && Math.abs(at.y - finger.y) < 1e-6, `at ${m} meters per point`);
  }
});

test('the first view shows every restaurant except one far outside', () => {
  const edges = { top: 100, bottom: 200, side: 50 };
  const inner = [{ x: 5400, y: 8000 }, { x: 7200, y: 8200 }, { x: 4000, y: 8400 }, { x: 6100, y: 6700 }];
  const view = fit([...inner, { x: 11500, y: 600 }], region, frame, edges);
  for (const point of inner) {
    const at = onScreen(point, view, frame);
    assert.ok(at.x > 49 && at.x < 351 && at.y > 99 && at.y < 601, `${JSON.stringify(at)} is covered`);
  }
  assert.deepEqual(reveal(inner[0], view, region, frame, edges), view, 'a visible place needs no move');
  const moved = onScreen({ x: 11000, y: 1500 }, reveal({ x: 11000, y: 1500 }, { ...view, m: 2 }, region, frame, edges), frame);
  assert.ok(Math.abs(moved.x - 350) < 1e-6 && Math.abs(moved.y - 100) < 1e-6, 'a hidden one moves just into the free part');
});

test('a tap chooses the chip under the finger, never a neighbour', () => {
  const view = { x: 6000, y: 7000, m: 10 };
  const spots = [chip('a', 6000, 7000), chip('b', 6700, 7000), chip('c', 6100, 7060)];
  const small = crowded(spots, view.m);
  assert.deepEqual([...small], ['c'], 'the chip that would cover another one shrinks');
  assert.equal(hit({ x: 200, y: 380 }, spots, small, view, frame), 'a');
  assert.equal(hit({ x: 270, y: 380 }, spots, small, view, frame), 'b');
  assert.equal(hit({ x: 210, y: 407 }, spots, small, view, frame), 'c', 'a dot can be tapped too');
  assert.equal(hit({ x: 100, y: 200 }, spots, small, view, frame), undefined, 'the free map is no restaurant');
  const hidden = [...spots, chip('d', 6000, 6850)];
  assert.equal(hit({ x: 200, y: 384 }, hidden, crowded(hidden, view.m), view, frame), 'a', 'a chip wins over the dot hidden under it');
  assert.equal(crowded(spots, 1).size, 0, 'closer in there is room for all');
});

test('fine tiles come only when needed and lie above the coarse ones', () => {
  const tile = (x: number, y: number, size: number, image: number) => ({ x, y, width: size, height: size, image, dark: -image });
  const city: Region = { ...region, levels: [{ m: 16, tiles: [tile(0, 0, 15000, 1)] }, { m: 4, tiles: [tile(5000, 6000, 2500, 2), tile(0, 0, 1000, 3)] }, { m: 2, tiles: [tile(6000, 7000, 1000, 4)] }] };
  const images = (m: number) => tilesFor({ x: 6000, y: 7000, m }, city, frame).map(({ image }) => image);
  assert.deepEqual(images(12), [1]);
  assert.deepEqual(images(3), [1, 2]);
  assert.deepEqual(images(1), [1, 2, 4]);
});
