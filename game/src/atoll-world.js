// atoll-world.js — the Coral Atolls: a hand-placed chain of low sand cays
// ringed by turquoise shallows, plus the delivery gates and the splashdown
// lane. Pure data + height queries; no DOM, so headless tests can import it.

export const WORLD = {
  size: 6400,            // world is size x size metres, origin at centre
  waterLevel: 0,
  missionSeconds: 360,   // six minutes before the tide turns
  startFuel: 100,
};

// Low cays: x/z centre, radius, peak height, name shown on the ledger.
export const CAYS = [
  { name: "Post Cay",    x: -1900, z:  1700, r: 620, h: 26 },
  { name: "Turtle Cay",  x: -1150, z:  1150, r: 480, h: 20 },
  { name: "Frigate Cay", x: -350,  z:  1450, r: 540, h: 30 },
  { name: "Coral Head",  x:  450,  z:  950,  r: 420, h: 17 },
  { name: "Palm Cay",    x:  1150, z:  1250, r: 580, h: 28 },
  { name: "Booby Cay",   x:  1850, z:  650,  r: 460, h: 21 },
  { name: "Shell Cay",   x:  1650, z: -250,  r: 560, h: 27 },
  { name: "Manta Cay",   x:  850,  z: -800,  r: 500, h: 22 },
  { name: "Reef Cay",    x:  100,  z: -1250, r: 600, h: 29 },
  { name: "Kite Cay",    x: -750,  z: -950,  r: 470, h: 19 },
  { name: "Harbour Cay", x: -1850, z: -1150, r: 600, h: 31 },
  { name: "West Cay",    x: -2150, z:  450,  r: 520, h: 23 },
];

// Deterministic value noise so every run (and every screenshot) matches.
function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
function smoothNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Terrain height in metres at (x,z); negative below the lagoon surface. */
export function terrainHeight(x, z) {
  let h = -14; // open-ocean floor
  for (const cay of CAYS) {
    const dx = x - cay.x, dz = z - cay.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > cay.r * 1.9) continue;
    // Reef shelf: a wide shallow apron, then the sand cay rising through it.
    const shelf = -3.2 + 3.0 * Math.max(0, 1 - d / (cay.r * 1.9));
    const t = Math.max(0, 1 - d / cay.r);
    const cayH = -2 + (cay.h + 2) * Math.pow(t, 1.6);
    h = Math.max(h, shelf, cayH);
  }
  if (h > -4) h += (smoothNoise(x, z, 190) - 0.5) * 5.5 * Math.min(1, Math.max(0, (h + 4) / 10));
  return h;
}

/** Surface class for colouring: deep / lagoon / reef / sand / grass / scrub. */
export function surfaceKind(x, z, h) {
  if (h < -7) return "deep";
  if (h < -2.4) return "lagoon";
  if (h < -0.4) return "reef";
  if (h < 2.2) return "sand";
  if (h < 13) return "grass";
  return "scrub";
}

// Delivery gates in order: fly through each glowing ring to drop the mail.
export const GATES = [
  { name: "Turtle Gate",  x: -1150, y: 95,  z: 1150,  r: 46 },
  { name: "Frigate Gate", x: -350,  y: 120, z: 1450,  r: 46 },
  { name: "Coral Gate",   x:  450,  y: 85,  z: 950,   r: 44 },
  { name: "Palm Gate",    x: 1150,  y: 115, z: 1250,  r: 44 },
  { name: "Booby Gate",   x: 1850,  y: 95,  z: 650,   r: 42 },
  { name: "Shell Gate",   x: 1650,  y: 110, z: -250,  r: 42 },
  { name: "Manta Gate",   x:  850,  y: 90,  z: -800,  r: 40 },
  { name: "Reef Gate",    x:  100,  y: 105, z: -1250, r: 40 },
];

// Final splashdown lane in the home lagoon, heading west (270 deg).
export const LANE = {
  name: "Home Lagoon Lane",
  x1: -650, z1: -450, x2: -1450, z2: -450, halfWidth: 55, heading: 270,
};

export function insideLane(x, z) {
  return x <= LANE.x1 + 60 && x >= LANE.x2 - 60 &&
    Math.abs(z - LANE.z1) <= LANE.halfWidth;
}

/** Decorations placed once, deterministically: palms, huts, boats, buoys. */
export function buildDecorations() {
  const palms = [], huts = [], boats = [], buoys = [];
  let seed = 1234567;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) | 0; return ((seed >>> 0) % 100000) / 100000; };
  for (const cay of CAYS) {
    const palmCount = 46;
    for (let i = 0; i < palmCount; i++) {
      const a = rnd() * Math.PI * 2, d = cay.r * (0.15 + rnd() * 0.62);
      const x = cay.x + Math.cos(a) * d, z = cay.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 2.4 && h < 24) palms.push({ x, z, h, lean: (rnd() - 0.5) * 0.5, tall: 11 + rnd() * 7, spin: rnd() * 6.28 });
    }
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2, d = cay.r * (0.3 + rnd() * 0.4);
      const x = cay.x + Math.cos(a) * d, z = cay.z + Math.sin(a) * d;
      const h = terrainHeight(x, z);
      if (h > 3 && h < 18) huts.push({ x, z, h, rot: rnd() * 6.28, tone: rnd() });
    }
  }
  const boatSpots = [[-700, 700], [150, 500], [900, 300], [1400, -700], [-300, -600], [-1200, 200], [2100, 1100], [-2100, -1100]];
  for (const [x, z] of boatSpots) boats.push({ x, z, rot: rnd() * 6.28, sail: 0.7 + rnd() * 0.5 });
  // Buoys marking both edges of the splashdown lane.
  for (let i = 0; i <= 8; i++) {
    const x = LANE.x1 + (LANE.x2 - LANE.x1) * (i / 8);
    buoys.push({ x, z: LANE.z1 - LANE.halfWidth });
    buoys.push({ x, z: LANE.z1 + LANE.halfWidth });
  }
  return { palms, huts, boats, buoys };
}

export function headingDegrees(dx, dz) {
  // Compass heading: 0 = north (-z), 90 = east (+x).
  let deg = Math.atan2(dx, -dz) * 180 / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}
export function angleDeltaDeg(a, b) {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}
