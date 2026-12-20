// lagoon-renderer.js — software-3D chase view over the Coral Atolls.
// Heightfield lagoon mesh with reef shallows, palms, huts, sailboats,
// glowing delivery rings, the buoyed splashdown lane and a big red-and-
// white seaplane on floats drawn in frame. Canvas 2D, no libraries.
import { GATES, LANE, terrainHeight, surfaceKind } from "./atoll-world.js";

// Smooth height gradient: deep ocean -> lagoon -> reef shallows -> wet
// sand -> dry sand -> grass -> scrub, interpolated so the mesh reads as
// water and land rather than checkerboard tiles.
const HEIGHT_STOPS = [
  [-16, [13, 82, 132]],
  [-8, [18, 122, 168]],
  [-3.4, [26, 162, 190]],
  [-1.2, [72, 212, 198]],
  [0.2, [168, 232, 205]],
  [1.6, [246, 226, 170]],
  [5, [214, 214, 140]],
  [11, [96, 186, 96]],
  [20, [62, 156, 80]],
  [34, [44, 128, 68]],
];
function colourForHeight(h) {
  for (let i = 1; i < HEIGHT_STOPS.length; i++) {
    if (h <= HEIGHT_STOPS[i][0]) {
      const [h0, c0] = HEIGHT_STOPS[i - 1];
      const [h1, c1] = HEIGHT_STOPS[i];
      const t = (h - h0) / (h1 - h0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return HEIGHT_STOPS[HEIGHT_STOPS.length - 1][1];
}

function shade(rgb, f) {
  return `rgb(${Math.min(255, rgb[0] * f) | 0},${Math.min(255, rgb[1] * f) | 0},${Math.min(255, rgb[2] * f) | 0})`;
}

/** Build the chase camera from the seaplane state. */
export function chaseCamera(s, w, h) {
  const headingRad = s.heading * Math.PI / 180;
  const fwd = { x: Math.sin(headingRad), z: -Math.cos(headingRad) };
  const cam = {
    x: s.pos.x - fwd.x * 46,
    y: s.pos.y + 15,
    z: s.pos.z - fwd.z * 46,
  };
  // Look slightly above the nose so rings and cays sit in the upper frame.
  const look = { x: s.pos.x + fwd.x * 160, y: s.pos.y + 6, z: s.pos.z + fwd.z * 160 };
  let fx = look.x - cam.x, fy = look.y - cam.y, fz = look.z - cam.z;
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  // Right = forward x world-up, then true up = right x forward.
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  return {
    cam, f: { x: fx, y: fy, z: fz }, r: { x: rx, y: ry, z: rz },
    u: { x: ux, y: uy, z: uz },
    focal: h * 1.05, cx: w / 2, cy: h * 0.52,
    roll: -s.bank * 0.38,
  };
}

export function projectPoint(camera, x, y, z) {
  const dx = x - camera.cam.x, dy = y - camera.cam.y, dz = z - camera.cam.z;
  const cz = dx * camera.f.x + dy * camera.f.y + dz * camera.f.z;
  if (cz < 4) return null;
  let sx = (dx * camera.r.x + dy * camera.r.y + dz * camera.r.z) / cz;
  let sy = (dx * camera.u.x + dy * camera.u.y + dz * camera.u.z) / cz;
  const cosR = Math.cos(camera.roll), sinR = Math.sin(camera.roll);
  const px = sx * cosR - sy * sinR, py = sx * sinR + sy * cosR;
  return {
    x: camera.cx + px * camera.focal,
    y: camera.cy - py * camera.focal,
    depth: cz,
    scale: camera.focal / cz,
  };
}

function drawSky(ctx, w, h, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  grad.addColorStop(0, "#2e7fd6");
  grad.addColorStop(0.55, "#7cc4ee");
  grad.addColorStop(1, "#d8f2f7");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun with a soft halo, upper right.
  const sunX = w * 0.82, sunY = h * 0.13;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  halo.addColorStop(0, "rgba(255,248,205,0.95)");
  halo.addColorStop(0.25, "rgba(255,240,170,0.55)");
  halo.addColorStop(1, "rgba(255,240,170,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = "#fff7cf";
  ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, 6.29); ctx.fill();
  // Puffy trade-wind clouds drifting slowly.
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  for (let i = 0; i < 8; i++) {
    const cx = ((i * 307 + time * 6) % (w + 320)) - 160;
    const cy = 118 + (i % 3) * 46 + Math.sin(i * 2.7) * 8;
    const s = 0.42 + (i % 3) * 0.2;
    for (const [ox, oy, r] of [[0, 0, 34], [-34, 7, 24], [36, 8, 26], [4, -14, 26]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * s, cy + oy * s, r * s * 1.5, r * s * 0.62, 0, 0, 6.29);
      ctx.fill();
    }
  }
}

function drawTerrainMesh(ctx, camera, s, time) {
  const step = 68, radius = 2350;
  const quads = [];
  const gx0 = Math.floor((s.pos.x - radius) / step), gx1 = Math.ceil((s.pos.x + radius) / step);
  const gz0 = Math.floor((s.pos.z - radius) / step), gz1 = Math.ceil((s.pos.z + radius) / step);
  for (let gz = gz0; gz < gz1; gz++) {
    for (let gx = gx0; gx < gx1; gx++) {
      const x0 = gx * step, z0 = gz * step, x1 = x0 + step, z1 = z0 + step;
      const cxm = (x0 + x1) / 2, czm = (z0 + z1) / 2;
      const distSq = (cxm - s.pos.x) ** 2 + (czm - s.pos.z) ** 2;
      if (distSq > radius * radius) continue;
      const h00 = terrainHeight(x0, z0), h10 = terrainHeight(x1, z0);
      const h11 = terrainHeight(x1, z1), h01 = terrainHeight(x0, z1);
      const midH = (h00 + h10 + h11 + h01) / 4;
      const p00 = projectPoint(camera, x0, Math.max(0, h00), z0);
      const p10 = projectPoint(camera, x1, Math.max(0, h10), z0);
      const p11 = projectPoint(camera, x1, Math.max(0, h11), z1);
      const p01 = projectPoint(camera, x0, Math.max(0, h01), z1);
      if (!p00 || !p10 || !p11 || !p01) continue;
      const depth = (p00.depth + p11.depth) / 2;
      const kind = surfaceKind(cxm, czm, midH);
      const baseColour = colourForHeight(midH);
      // Slope shading + gentle lagoon shimmer on the water classes.
      const slope = Math.max(-0.5, Math.min(0.5, (h00 - h11) / step * 2.2));
      let light = 1 + slope * 0.16;
      if (midH < 0) light += Math.sin(time * 1.6 + cxm * 0.012 + czm * 0.017) * 0.045;
      const fog = Math.min(0.55, Math.max(0, (depth - 900) / 3200));
      quads.push({ p00, p10, p11, p01, depth, kind, baseColour, light, fog });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const base = q.baseColour;
    const fogged = [
      base[0] + (196 - base[0]) * q.fog,
      base[1] + (232 - base[1]) * q.fog,
      base[2] + (240 - base[2]) * q.fog,
    ];
    ctx.fillStyle = shade(fogged, q.light);
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(q.p00.x, q.p00.y);
    ctx.lineTo(q.p10.x, q.p10.y);
    ctx.lineTo(q.p11.x, q.p11.y);
    ctx.lineTo(q.p01.x, q.p01.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawLaneAndBuoys(ctx, camera, decor, time) {
  const corners = [
    projectPoint(camera, LANE.x1, 0.4, LANE.z1 - LANE.halfWidth),
    projectPoint(camera, LANE.x2, 0.4, LANE.z2 - LANE.halfWidth),
    projectPoint(camera, LANE.x2, 0.4, LANE.z2 + LANE.halfWidth),
    projectPoint(camera, LANE.x1, 0.4, LANE.z1 + LANE.halfWidth),
  ];
  if (corners.every(Boolean)) {
    ctx.fillStyle = "rgba(255,214,64,0.20)";
    ctx.strokeStyle = "rgba(255,190,30,0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    corners.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  for (const buoy of decor.buoys) {
    const p = projectPoint(camera, buoy.x, 1.6 + Math.sin(time * 2 + buoy.x * 0.05) * 0.4, buoy.z);
    if (!p || p.depth > 2200) continue;
    const r = Math.min(13, Math.max(2, 3.2 * p.scale));
    ctx.fillStyle = "#e8402a";
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.35, r * 0.45, 0, 6.29); ctx.fill();
  }
}

function drawDecorations(ctx, camera, decor, s) {
  const items = [];
  const push = (x, y, z, draw) => {
    const p = projectPoint(camera, x, y, z);
    if (p && p.depth < 2100 && p.x > -80 && p.x < camera.cx * 2 + 80 && p.y > -60 && p.y < camera.cy * 2 + 80) {
      items.push({ p, draw });
    }
  };
  for (const palm of decor.palms) {
    if (Math.abs(palm.x - s.pos.x) > 1900 || Math.abs(palm.z - s.pos.z) > 1900) continue;
    push(palm.x, palm.h, palm.z, (p) => {
      const tall = palm.tall * p.scale;
      if (tall < 3) return;
      const topX = p.x + palm.lean * tall, topY = p.y - tall;
      ctx.strokeStyle = "#7a5a38";
      ctx.lineWidth = Math.max(1, tall * 0.045);
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + palm.lean * tall * 0.4, p.y - tall * 0.6, topX, topY);
      ctx.stroke();
      ctx.strokeStyle = "#1f8a4c";
      ctx.lineWidth = Math.max(1, tall * 0.05);
      for (let i = 0; i < 6; i++) {
        const a = palm.spin + i * 1.047;
        ctx.beginPath(); ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * tall * 0.34, topY - tall * 0.16,
          topX + Math.cos(a) * tall * 0.5, topY + tall * 0.1);
        ctx.stroke();
      }
    });
  }
  for (const hut of decor.huts) {
    if (Math.abs(hut.x - s.pos.x) > 1700 || Math.abs(hut.z - s.pos.z) > 1700) continue;
    push(hut.x, hut.h, hut.z, (p) => {
      const u = 7 * p.scale;
      if (u < 2.5) return;
      ctx.fillStyle = hut.tone > 0.5 ? "#fff4e0" : "#ffe3c2";
      ctx.fillRect(p.x - u, p.y - u * 0.9, u * 2, u * 0.9);
      ctx.fillStyle = "#c4552e";
      ctx.beginPath();
      ctx.moveTo(p.x - u * 1.25, p.y - u * 0.9);
      ctx.lineTo(p.x, p.y - u * 1.75);
      ctx.lineTo(p.x + u * 1.25, p.y - u * 0.9);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#5a3a22";
      ctx.fillRect(p.x - u * 0.22, p.y - u * 0.62, u * 0.44, u * 0.62);
    });
  }
  for (const boat of decor.boats) {
    push(boat.x, 0, boat.z, (p) => {
      const u = 9 * p.scale;
      if (u < 3) return;
      ctx.fillStyle = "#8a4b2a";
      ctx.beginPath();
      ctx.moveTo(p.x - u, p.y); ctx.lineTo(p.x + u, p.y);
      ctx.lineTo(p.x + u * 0.6, p.y + u * 0.32); ctx.lineTo(p.x - u * 0.6, p.y + u * 0.32);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - u * 2.1 * boat.sail);
      ctx.lineTo(p.x, p.y - u * 0.1);
      ctx.lineTo(p.x + u * 0.95, p.y - u * 0.1);
      ctx.closePath(); ctx.fill();
    });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const item of items) item.draw(item.p);
}

function drawGates(ctx, camera, s, time) {
  GATES.forEach((gate, i) => {
    const p = projectPoint(camera, gate.x, gate.y, gate.z);
    if (!p || p.depth > 3400) return;
    const active = i === s.gateIndex;
    const done = i < s.gateIndex;
    const r = Math.max(6, gate.r * p.scale);
    const pulse = active ? 1 + Math.sin(time * 4) * 0.05 : 1;
    ctx.save();
    ctx.globalAlpha = done ? 0.25 : active ? 1 : 0.45;
    ctx.strokeStyle = active ? "#ffd23e" : "#7fe7dc";
    ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.shadowColor = active ? "rgba(255,190,30,0.9)" : "rgba(80,220,205,0.7)";
    ctx.shadowBlur = active ? 22 : 8;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * pulse, r * 0.92 * pulse, 0, 0, 6.29); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.86 * pulse, r * 0.79 * pulse, 0, 0, 6.29); ctx.stroke();
    // Mail pouch icon hanging in the ring centre.
    if (r > 16) {
      const u = r * 0.2;
      ctx.fillStyle = active ? "#e8402a" : "#2a9db8";
      ctx.fillRect(p.x - u, p.y - u * 0.7, u * 2, u * 1.4);
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(1, u * 0.16);
      ctx.beginPath();
      ctx.moveTo(p.x - u, p.y - u * 0.7); ctx.lineTo(p.x, p.y + u * 0.25); ctx.lineTo(p.x + u, p.y - u * 0.7);
      ctx.stroke();
    }
    if (active && r > 12) {
      ctx.fillStyle = "rgba(10,40,60,0.72)";
      const label = gate.name.toUpperCase();
      ctx.font = `700 ${Math.max(11, Math.min(19, r * 0.34))}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      ctx.fillRect(p.x - tw / 2 - 8, p.y - r - 30, tw + 16, 22);
      ctx.fillStyle = "#ffe98a";
      ctx.textAlign = "center";
      ctx.fillText(label, p.x, p.y - r - 14);
    }
    ctx.restore();
  });
}

/** The hero seaplane: big in frame, rear three-quarter chase view. */
export function drawSeaplane(ctx, w, h, s, time) {
  const cx = w / 2;
  const cy = h * 0.565 - s.pitch * h * 0.10 + Math.sin(time * 2.2) * 2;
  const u = Math.min(w, h) / 52; // unit; wingspan = 34u
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-s.bank * 0.55);
  // Soft shadow blob is drawn on the water by the caller via state; here
  // we draw the aircraft itself, floats first so the hull sits on them.
  const floatY = 7.4 * u;
  for (const side of [-1, 1]) {
    // Float seen from behind-above: a long tapered pontoon running from
    // the foreground (stern) up toward the nose, red tip at the bow.
    ctx.fillStyle = "#f4f7f8";
    ctx.strokeStyle = "#a9c2cc"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 4.1 * u, floatY + 2.6 * u);
    ctx.quadraticCurveTo(side * 5.9 * u, floatY + 1.2 * u, side * 5.5 * u, floatY - 2.6 * u);
    ctx.quadraticCurveTo(side * 5.2 * u, floatY - 4.6 * u, side * 4.5 * u, floatY - 5.2 * u);
    ctx.quadraticCurveTo(side * 3.9 * u, floatY - 3.4 * u, side * 3.8 * u, floatY - 0.6 * u);
    ctx.quadraticCurveTo(side * 3.7 * u, floatY + 1.6 * u, side * 4.1 * u, floatY + 2.6 * u);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#e8402a";
    ctx.beginPath();
    ctx.moveTo(side * 5.5 * u, floatY - 2.6 * u);
    ctx.quadraticCurveTo(side * 5.2 * u, floatY - 4.6 * u, side * 4.5 * u, floatY - 5.2 * u);
    ctx.quadraticCurveTo(side * 4.05 * u, floatY - 4.0 * u, side * 4.0 * u, floatY - 2.4 * u);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#14a3b8";
    ctx.fillRect(side * 4.55 * u - 0.55 * u, floatY - 0.4 * u, 1.1 * u, 0.5 * u);
    // Struts from hull to float.
    ctx.strokeStyle = "#5d7480"; ctx.lineWidth = Math.max(2, u * 0.34);
    ctx.beginPath();
    ctx.moveTo(side * 1.7 * u, 3.2 * u); ctx.lineTo(side * 4.6 * u, floatY - 2.4 * u);
    ctx.moveTo(side * 1.5 * u, 4.4 * u); ctx.lineTo(side * 4.4 * u, floatY + 1.4 * u);
    ctx.stroke();
  }
  // High wing with red tips and teal cheatline.
  const wingY = -3.1 * u;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#b9cdd4"; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-17 * u, wingY + 1.1 * u);
  ctx.quadraticCurveTo(-8 * u, wingY - 1.5 * u, 0, wingY - 1.2 * u);
  ctx.quadraticCurveTo(8 * u, wingY - 1.5 * u, 17 * u, wingY + 1.1 * u);
  ctx.lineTo(16.2 * u, wingY + 2.5 * u);
  ctx.quadraticCurveTo(0, wingY + 0.6 * u, -16.2 * u, wingY + 2.5 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#e8402a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 13.6 * u, wingY + 0.1 * u);
    ctx.lineTo(side * 17 * u, wingY + 1.1 * u);
    ctx.lineTo(side * 16.2 * u, wingY + 2.5 * u);
    ctx.lineTo(side * 13.2 * u, wingY + 1.7 * u);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "#14a3b8";
  ctx.fillRect(-13.2 * u, wingY + 1.55 * u, 26.4 * u, 0.55 * u);
  // Fuselage: rounded hull tapering to the tail cone toward camera.
  const hull = ctx.createLinearGradient(0, -4 * u, 0, 6 * u);
  hull.addColorStop(0, "#ffffff");
  hull.addColorStop(0.62, "#eef6f8");
  hull.addColorStop(1, "#cfe3ea");
  ctx.fillStyle = hull;
  ctx.strokeStyle = "#a9c2cc";
  // Rear three-quarter hull: narrow cabin roof ahead, widening toward the
  // tail cone nearest the camera — no face-like front view.
  ctx.beginPath();
  ctx.moveTo(-1.9 * u, -3.4 * u);
  ctx.quadraticCurveTo(0, -4.3 * u, 1.9 * u, -3.4 * u);
  ctx.quadraticCurveTo(2.9 * u, -0.4 * u, 2.55 * u, 3.4 * u);
  ctx.quadraticCurveTo(1.8 * u, 5.6 * u, 0, 5.9 * u);
  ctx.quadraticCurveTo(-1.8 * u, 5.6 * u, -2.55 * u, 3.4 * u);
  ctx.quadraticCurveTo(-2.9 * u, -0.4 * u, -1.9 * u, -3.4 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Teal spine stripe running along the roof toward the tail.
  ctx.fillStyle = "#14a3b8";
  ctx.beginPath();
  ctx.moveTo(-0.62 * u, -3.9 * u); ctx.lineTo(0.62 * u, -3.9 * u);
  ctx.lineTo(0.95 * u, 5.2 * u); ctx.lineTo(-0.95 * u, 5.2 * u);
  ctx.closePath(); ctx.fill();
  // Red cheatlines low on both flanks.
  ctx.fillStyle = "#e8402a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 2.75 * u, 0.6 * u);
    ctx.quadraticCurveTo(side * 2.8 * u, 2.8 * u, side * 2.2 * u, 4.6 * u);
    ctx.lineTo(side * 1.65 * u, 4.4 * u);
    ctx.quadraticCurveTo(side * 2.15 * u, 2.4 * u, side * 2.1 * u, 0.7 * u);
    ctx.closePath(); ctx.fill();
  }
  // Small cabin side windows tucked under the wing.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#173f57";
    ctx.beginPath();
    ctx.ellipse(side * 2.05 * u, -2.2 * u, 0.62 * u, 1.05 * u, side * 0.18, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = "rgba(170,230,255,0.9)";
    ctx.beginPath();
    ctx.ellipse(side * 1.92 * u, -2.55 * u, 0.28 * u, 0.55 * u, side * 0.18, 0, 6.29);
    ctx.fill();
  }
  // Mail pouch lashed behind the cabin.
  ctx.fillStyle = "#8a5a2e";
  ctx.strokeStyle = "#6e451f"; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(-1.35 * u, 2.7 * u, 2.7 * u, 1.9 * u, 0.35 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffd23e";
  ctx.font = `900 ${1.5 * u}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("✉", 0, 4.15 * u);
  // Tailplane + fin rising toward the camera.
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#b9cdd4";
  ctx.beginPath();
  ctx.moveTo(-6.4 * u, 6.6 * u); ctx.lineTo(6.4 * u, 6.6 * u);
  ctx.lineTo(5.4 * u, 7.9 * u); ctx.lineTo(-5.4 * u, 7.9 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#e8402a";
  ctx.strokeStyle = "#b92c1a"; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-0.95 * u, 8.1 * u);
  ctx.quadraticCurveTo(-1.0 * u, 5.4 * u, -0.35 * u, 4.5 * u);
  ctx.quadraticCurveTo(0, 4.1 * u, 0.35 * u, 4.5 * u);
  ctx.quadraticCurveTo(1.0 * u, 5.4 * u, 0.95 * u, 8.1 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${1.35 * u}px system-ui, sans-serif`;
  ctx.fillText("LP", 0, 7.15 * u);
  // Propeller blur disc ahead of the nose (visible over the wing centre).
  const propR = 4.6 * u;
  ctx.save();
  ctx.translate(0, -3.6 * u);
  ctx.fillStyle = "rgba(30,50,66,0.20)";
  ctx.beginPath(); ctx.ellipse(0, 0, propR, propR * 0.34, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(30,50,66,0.5)";
  ctx.lineWidth = Math.max(2, u * 0.4);
  const spin = time * (14 + s.throttle * 46);
  for (let i = 0; i < 3; i++) {
    const a = spin + i * 2.094;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * propR * 0.18, Math.sin(a) * propR * 0.07);
    ctx.lineTo(Math.cos(a) * propR, Math.sin(a) * propR * 0.34);
    ctx.stroke();
  }
  ctx.fillStyle = "#e8402a";
  ctx.beginPath(); ctx.arc(0, 0, 0.62 * u, 0, 6.29); ctx.fill();
  ctx.restore();
  // Wingtip nav lights.
  ctx.fillStyle = "#ff3b30";
  ctx.beginPath(); ctx.arc(-16.7 * u, wingY + 1.6 * u, 0.42 * u, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#2ee66b";
  ctx.beginPath(); ctx.arc(16.7 * u, wingY + 1.6 * u, 0.42 * u, 0, 6.29); ctx.fill();
  ctx.restore();
}

export function renderLagoonScene(ctx, w, h, s, decor, time) {
  drawSky(ctx, w, h, time);
  const camera = chaseCamera(s, w, h);
  drawTerrainMesh(ctx, camera, s, time);
  drawLaneAndBuoys(ctx, camera, decor, time);
  drawDecorations(ctx, camera, decor, s);
  drawGates(ctx, camera, s, time);
  // Aircraft shadow on the water/land below.
  const groundY = Math.max(0, terrainHeight(s.pos.x, s.pos.z));
  const shadow = projectPoint(camera, s.pos.x, groundY + 0.3, s.pos.z);
  if (shadow) {
    const r = Math.max(8, 15 * shadow.scale);
    ctx.fillStyle = "rgba(6,40,58,0.30)";
    ctx.beginPath(); ctx.ellipse(shadow.x, shadow.y, r, r * 0.3, 0, 0, 6.29); ctx.fill();
  }
  drawSeaplane(ctx, w, h, s, time);
  // Gentle vignette for a finished, photographic feel.
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,32,52,0.22)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}
