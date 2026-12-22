// Lantern Bay Kart GP — shared constants and the starting roster.
export const W = 1280;
export const H = 800;
export const TOTAL_LAPS = 3;
export const HALF_WIDTH = 15;          // track half-width in world units
export const KART_RADIUS = 2.3;

// Original racers: name, kart paint, accent, helmet, AI skill (player first).
export const RACERS = [
  { name: 'YOU',   paint: '#ffcf3f', accent: '#e63b2e', helmet: '#fff3d6', skill: 1.0 },
  { name: 'MOMO',  paint: '#ff5d8f', accent: '#7a1f4d', helmet: '#ffd7e6', skill: 0.985 },
  { name: 'KIKO',  paint: '#2ec4b6', accent: '#0b5e57', helmet: '#d8fff8', skill: 0.975 },
  { name: 'BRUNO', paint: '#5b8cff', accent: '#1d2f7a', helmet: '#dbe7ff', skill: 0.965 },
  { name: 'SANA',  paint: '#9b5de5', accent: '#3d1470', helmet: '#ecd9ff', skill: 0.955 },
  { name: 'REX',   paint: '#38b000', accent: '#14532d', helmet: '#dcffd0', skill: 0.945 },
  { name: 'IVY',   paint: '#ff8c42', accent: '#7a2e0e', helmet: '#ffe8d6', skill: 0.935 },
  { name: 'TOTO',  paint: '#e0e6f5', accent: '#475069', helmet: '#ffffff', skill: 0.925 },
];

// Items rolled from the glowing lantern crates scattered on the track.
export const ITEMS = {
  turbo:  { label: 'TURBO PEPPER', short: 'TURBO',  color: '#ff7847' },
  shield: { label: 'BUBBLE SHIELD', short: 'SHIELD', color: '#59c2ff' },
  peel:   { label: 'PEEL TRAP',    short: 'PEEL',   color: '#ffd93b' },
  comet:  { label: 'COMET',        short: 'COMET',  color: '#c77dff' },
};

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
