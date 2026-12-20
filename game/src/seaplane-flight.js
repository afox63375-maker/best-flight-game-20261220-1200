// seaplane-flight.js — flight model + mission rules for the Lagoon Post
// seaplane. Pure logic (no DOM): thrust/drag/gravity, bank-to-turn, stall,
// fuel burn, hull damage, gate threading and the final water landing.
import { GATES, LANE, WORLD, insideLane, terrainHeight, headingDegrees, angleDeltaDeg } from "./atoll-world.js";

export const FLIGHT = {
  maxSpeed: 88,        // m/s at full throttle, level
  stallSpeed: 26,      // below this the wing lets go
  liftSpeed: 34,       // floats leave the water around here
  maxBank: 0.95,       // radians
  maxPitch: 0.52,
  gravity: 9.8,
};

export function createSortie() {
  return {
    phase: "title",            // title | flying | paused | won | lost
    // Start moored in the home lagoon, nose pointing east down the lane.
    pos: { x: -1350, y: 1.2, z: -450 },
    heading: 90,               // compass degrees
    pitch: 0, bank: 0,
    speed: 0, climbRate: 0,
    throttle: 0,
    fuel: WORLD.startFuel,
    hull: 100,
    timeLeft: WORLD.missionSeconds,
    elapsed: 0,
    gateIndex: 0,
    gatesCleared: 0,
    score: 0,
    stalled: false,
    onWater: true,
    banner: "", bannerTime: 0,
    loseReason: "",
    splashdowns: 0,
    bestGateBonus: 0,
  };
}

export function launchSortie(s) {
  const fresh = createSortie();
  Object.assign(s, fresh, { phase: "flying" });
  // Give the pilot a flying start: already planing on the step.
  s.speed = 30; s.throttle = 0.72; s.pos.y = 2.2; s.onWater = true;
  s.banner = "Throttle up — lift off and find Turtle Gate";
  s.bannerTime = 4;
  return s;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * Advance the sortie by dt seconds.
 * controls: { pitchIn, bankIn, rudderIn, throttleIn, boost, brake }
 * each input in [-1, 1] (boost/brake boolean).
 */
export function stepFlight(s, controls, dt) {
  if (s.phase !== "flying") return s;
  dt = Math.min(dt, 0.05);
  s.elapsed += dt;
  s.timeLeft -= dt;
  if (s.bannerTime > 0) s.bannerTime -= dt;

  // --- throttle & fuel -------------------------------------------------
  s.throttle = clamp(s.throttle + controls.throttleIn * dt * 0.55, 0, 1);
  const burn = (0.16 + s.throttle * 0.62 + (controls.boost ? 0.5 : 0)) * dt;
  s.fuel = Math.max(0, s.fuel - burn);
  const power = s.fuel > 0 ? s.throttle : 0;

  // --- attitude --------------------------------------------------------
  const authority = clamp(s.speed / 45, 0.25, 1);
  s.bank += (controls.bankIn * FLIGHT.maxBank - s.bank) * Math.min(1, dt * 3.2);
  s.pitch += (controls.pitchIn * FLIGHT.maxPitch - s.pitch) * Math.min(1, dt * 2.6);
  const turnRate = Math.tan(s.bank) * FLIGHT.gravity / Math.max(18, s.speed); // rad/s
  s.heading = (s.heading + (turnRate + controls.rudderIn * 0.12 * authority) * dt * 180 / Math.PI + 360) % 360;

  // --- speed: thrust vs drag vs gravity along the flight path ----------
  const thrust = power * 15.5 + (controls.boost && s.fuel > 0 ? 7 : 0);
  const drag = 0.00185 * s.speed * s.speed + (controls.brake ? 4.5 : 0);
  const gravityAlongPath = FLIGHT.gravity * Math.sin(s.pitch);
  s.speed = clamp(s.speed + (thrust - drag - gravityAlongPath) * dt, 0, 118);

  // --- stall -----------------------------------------------------------
  s.stalled = !s.onWater && s.speed < FLIGHT.stallSpeed;
  const liftFactor = s.stalled ? 0.25 : clamp((s.speed - 18) / 30, 0, 1);

  // --- integrate position ---------------------------------------------
  const headingRad = s.heading * Math.PI / 180;
  const vx = Math.sin(headingRad) * Math.cos(s.pitch) * s.speed;
  const vz = -Math.cos(headingRad) * Math.cos(s.pitch) * s.speed;
  let vy = Math.sin(s.pitch) * s.speed * liftFactor;
  if (s.stalled) vy -= 7.5;                       // nose-drop sink
  if (s.onWater && s.speed < FLIGHT.liftSpeed) vy = Math.min(vy, 0);
  s.climbRate = vy;
  s.pos.x += vx * dt;
  s.pos.z += vz * dt;
  s.pos.y += vy * dt;
  const bound = WORLD.size / 2 - 120;
  s.pos.x = clamp(s.pos.x, -bound, bound);
  s.pos.z = clamp(s.pos.z, -bound, bound);
  s.pos.y = Math.min(s.pos.y, 420);

  // --- surface contact --------------------------------------------------
  const ground = terrainHeight(s.pos.x, s.pos.z);
  const surfaceY = Math.max(0, ground) + 1.1;     // float draft / gear height
  const wasAirborne = !s.onWater;
  if (s.pos.y <= surfaceY) {
    const sink = -vy;
    const overLand = ground > 0.6;
    if (overLand && s.speed > 14) {
      return loseSortie(s, "You beached her on the sand cay. The mail is damp, the hull is done.");
    }
    if (sink > 9 || Math.abs(s.bank) > 0.62) {
      s.hull -= 46;
      s.banner = "Hard splash! Hull cracked — ease her down gently";
      s.bannerTime = 3;
      if (s.hull <= 0) return loseSortie(s, "The hull split on a hard splashdown and she settled into the lagoon.");
    } else if (wasAirborne && s.speed > 8) {
      s.splashdowns += 1;
    }
    s.pos.y = surfaceY;
    s.onWater = true;
    if (s.speed < FLIGHT.liftSpeed) s.pitch = Math.min(s.pitch, 0.06);
    // Water drag slows a planing hull unless power is on.
    if (power < 0.35) s.speed = Math.max(0, s.speed - 6 * dt);
  } else if (s.pos.y > surfaceY + 2.5) {
    s.onWater = false;
  }

  // --- gates ------------------------------------------------------------
  const gate = GATES[s.gateIndex];
  if (gate && !s.onWater) {
    const dx = s.pos.x - gate.x, dy = s.pos.y - gate.y, dz = s.pos.z - gate.z;
    if (dx * dx + dy * dy + dz * dz < gate.r * gate.r) {
      const centreBonus = Math.round(400 + 600 * Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / gate.r));
      s.score += centreBonus;
      s.bestGateBonus = Math.max(s.bestGateBonus, centreBonus);
      s.gatesCleared += 1;
      s.gateIndex += 1;
      s.fuel = Math.min(100, s.fuel + 4);        // village tops up the tank
      s.banner = s.gateIndex < GATES.length
        ? `${gate.name} delivered +${centreBonus} — next: ${GATES[s.gateIndex].name}`
        : "All mail delivered — splash down in the Home Lagoon Lane, heading west";
      s.bannerTime = 4.5;
    }
  }

  // --- win: gentle splashdown in the lane, heading west -----------------
  if (s.gateIndex >= GATES.length && s.onWater && s.speed < 16 && insideLane(s.pos.x, s.pos.z)) {
    const headingErr = Math.abs(angleDeltaDeg(s.heading, LANE.heading));
    if (headingErr < 35) {
      s.score += Math.round(s.fuel * 12 + s.hull * 6 + Math.max(0, s.timeLeft) * 4);
      s.phase = "won";
      return s;
    }
  }

  // --- losses -----------------------------------------------------------
  if (s.timeLeft <= 0) return loseSortie(s, "The tide turned and the light went. The last pouch never landed.");
  if (s.fuel <= 0 && s.onWater && s.speed < 3 && s.gateIndex < GATES.length) {
    return loseSortie(s, "Out of fuel, drifting in the lagoon with mail still aboard.");
  }
  return s;
}

function loseSortie(s, reason) {
  s.phase = "lost";
  s.loseReason = reason;
  return s;
}

export function currentTarget(s) {
  const gate = GATES[s.gateIndex];
  if (gate) return { name: gate.name, x: gate.x, y: gate.y, z: gate.z, isLane: false };
  return { name: LANE.name, x: (LANE.x1 + LANE.x2) / 2, y: 6, z: LANE.z1, isLane: true };
}

export function targetBearingAndRange(s) {
  const t = currentTarget(s);
  const dx = t.x - s.pos.x, dz = t.z - s.pos.z;
  return {
    target: t,
    bearing: headingDegrees(dx, dz),
    range: Math.sqrt(dx * dx + dz * dz),
    relative: angleDeltaDeg(headingDegrees(dx, dz), s.heading),
  };
}

export function sortieGrade(s) {
  if (s.phase !== "won") return "—";
  if (s.score >= 8200 && s.hull >= 90) return "S";
  if (s.score >= 6800) return "A";
  if (s.score >= 5200) return "B";
  return "C";
}

export function formatClock(seconds) {
  const t = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
