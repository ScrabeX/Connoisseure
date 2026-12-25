import { svg } from './page.js';

// Pott, das Maskottchen, stehend gezeichnet wie in der App (mobile/src/components/pott.tsx).
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const [GREEN, DARK, COPPER, RUST, PEACH, INK, LIGHT, PAPER, MOUTH] = ['#1F4D3A', '#143628', '#B8502F', '#8C3A20', '#F2A98B', '#231A1D', '#CFE2D6', '#F7DED3', '#0E1F17'];

const lid = (turn) => `<g transform="${turn}"><path d="M20 47q40-25 80 0z" fill="${COPPER}"/><rect x="55" y="27" width="10" height="8" rx="4" fill="${RUST}"/>${line('M32 42q12-7 24-8', 'rgba(255,255,255,0.3)', 2.5)}</g>`;
const whites = '<circle cx="47" cy="71" r="7" fill="#fff"/><circle cx="73" cy="71" r="7" fill="#fff"/>';
const pupils = (dx, dy) => `<circle cx="${48 + dx}" cy="${72 + dy}" r="3.4" fill="${INK}"/><circle cx="${74 + dx}" cy="${72 + dy}" r="3.4" fill="${INK}"/>`;
const eyes = {
  normal: whites + pupils(0, 0), up: whites + pupils(0, -2.5), aside: whites + pupils(-2.5, 0),
  happy: line('M41 73q6-7 12 0M67 73q6-7 12 0', '#fff', 2.6), closed: line('M41 70q6 6 12 0M67 70q6 6 12 0', '#fff', 2.6),
  big: `<circle cx="46" cy="70" r="9" fill="#fff"/><circle cx="74" cy="70" r="9" fill="#fff"/><circle cx="46" cy="71" r="2.2" fill="${INK}"/><circle cx="74" cy="71" r="2.2" fill="${INK}"/>`,
};
const mouths = {
  smile: line('M53 92q7 6 14 0', LIGHT, 2.4), wavy: line('M52 94q4-3 8 0t8 0', LIGHT, 2.4),
  open: `<ellipse cx="60" cy="94" rx="7" ry="5.5" fill="${MOUTH}"/><ellipse cx="60" cy="97" rx="4" ry="2" fill="${COPPER}"/>`,
  o: `<ellipse cx="60" cy="94" rx="3.2" ry="4" fill="${MOUTH}"/>`,
  grin: `<path d="M51 90q9 12 18 0z" fill="${MOUTH}"/>${line('M55 95.5q5 2.5 10 0', COPPER, 2.5)}`,
};
const armsDown = line('M24 66h-7a6 6 0 0 0 0 12h7', GREEN, 6) + line('M96 66h7a6 6 0 0 1 0 12h-7', GREEN, 6);
const armsUp = `${line('M25 70Q11 66 10 48', GREEN, 6)}<circle cx="10" cy="45" r="5.5" fill="${GREEN}"/>${line('M95 70Q109 66 110 48', GREEN, 6)}<circle cx="110" cy="45" r="5.5" fill="${GREEN}"/>`;
const papers = `<rect x="38" y="34" width="12" height="16" rx="2" fill="${PAPER}" transform="rotate(-14 44 42)"/><rect x="55" y="30" width="12" height="18" rx="2" fill="${COPPER}" transform="rotate(6 61 39)"/><rect x="71" y="35" width="11" height="15" rx="2" fill="${PAPER}" transform="rotate(18 76 42)"/>`;
const steam = [40, 60, 80].map((x) => line(`M${x} ${x === 60 ? 17 : 24}q-4-4 0-8t0-8`, '#B5ABA6', 3)).join('');
const stars = `<path d="M18 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="${COPPER}"/><path d="M102 14l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="${PEACH}"/><path d="M110 62l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z" fill="${COPPER}"/>`;
const zzz = line('M92 34h8l-8 10h8M106 16h10l-10 12h10', '#6A5D61', 2.6);
const monocle = `<circle cx="73" cy="71" r="10" fill="rgba(255,255,255,0.12)" stroke="${PEACH}" stroke-width="2.4"/>${line('M67 67a7 7 0 0 1 5-4', '#fff', 1.6)}<path d="M82 77c5 6 3 13 8 19" stroke="${PEACH}" stroke-width="1.3" stroke-dasharray="2 2" fill="none"/>`;

const moods = {
  hungry: { eyes: 'normal', mouth: 'open', lid: 'rotate(-30 20 47)', papers },
  expecting: { eyes: 'up', mouth: 'o', lid: 'rotate(-30 20 47)', papers, arms: armsUp },
  simmering: { eyes: 'happy', mouth: 'o', extra: steam },
  thrilled: { eyes: 'happy', mouth: 'grin', arms: armsUp, extra: stars, motion: 'hop' },
  content: { eyes: 'normal', mouth: 'smile' },
  skeptical: { eyes: 'aside', mouth: 'wavy' },
  shocked: { eyes: 'big', mouth: 'o', lid: 'translate(0 -7) rotate(-6 60 47)', arms: armsUp, monocle: '' },
  sleeping: { eyes: 'closed', mouth: 'o', extra: zzz, motion: 'breathe' },
};

export function pott(mood, size) {
  const look = moods[mood];
  return svg(`<ellipse cx="60" cy="113" rx="30" ry="4" fill="rgba(35,26,29,0.14)"/><g class="${look.motion ?? 'bob'}">${look.papers ?? ''}
    <rect x="40" y="101" width="14" height="9" rx="4.5" fill="${DARK}"/><rect x="66" y="101" width="14" height="9" rx="4.5" fill="${DARK}"/>${look.arms ?? armsDown}
    <path d="M24 52h72v36a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16z" fill="${GREEN}"/>${line('M31 60v24', 'rgba(255,255,255,0.16)', 5)}
    <rect x="18" y="46" width="84" height="10" rx="5" fill="${DARK}"/><ellipse cx="37" cy="85" rx="5" ry="3" fill="${PEACH}" opacity="0.4"/><ellipse cx="83" cy="85" rx="5" ry="3" fill="${PEACH}" opacity="0.4"/>
    ${eyes[look.eyes]}${mouths[look.mouth]}${look.monocle ?? monocle}
    <path d="M60 83c-2-3-7-4-11-1-2 1.5-4 1.6-6 .2 1 4 5 6.5 9 5.6 3-.6 6-2.2 8-4.3 2 2.1 5 3.7 8 4.3 4 .9 8-1.6 9-5.6-2 1.4-4 1.3-6-.2-4-3-9-2-11 1z" fill="${PEACH}"/>
    ${lid(look.lid ?? '')}${look.extra ?? ''}</g>`, { viewBox: '-4 -4 128 124', width: size, height: size, class: 'pott' });
}
