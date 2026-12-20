// cockpit-hud.js — compass tape, delivery ledger, lagoon minimap, lit
// instrument panel (airspeed / altitude / attitude / climb / heading),
// throttle + fuel bars and warning lamps. Drawn over the chase view.
import { CAYS, GATES, LANE } from "./atoll-world.js";
import { formatClock, targetBearingAndRange } from "./seaplane-flight.js";

const PANEL = "rgba(8,34,52,0.82)";
const INK = "#eaf7ff";
const AMBER = "#ffd23e";

function panelBox(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = "rgba(140,220,240,0.45)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function drawCompassTape(ctx, w, s) {
  const bw = Math.min(560, w * 0.52), x0 = w / 2 - bw / 2, y0 = 14;
  panelBox(ctx, x0, y0, bw, 46, 10);
  const pxPerDeg = bw / 110;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, y0, bw, 46, 10); ctx.clip();
  ctx.textAlign = "center";
  const firstTick = Math.floor((s.heading - 60) / 5) * 5;
  for (let tick = firstTick; tick <= s.heading + 60; tick += 5) {
    const heading = ((tick % 360) + 360) % 360;
    const x = w / 2 + (tick - s.heading) * pxPerDeg;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? INK : "rgba(220,245,255,0.5)";
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, y0 + 30); ctx.lineTo(x, y0 + (major ? 18 : 24)); ctx.stroke();
    if (major) {
      const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[heading] ?? String(heading / 10).padStart(2, "0");
      ctx.fillStyle = label === "N" ? "#ff7a5c" : INK;
      ctx.font = "800 15px system-ui, sans-serif";
      ctx.fillText(label, x, y0 + 16);
    }
  }
  // Target diamond on the tape.
  const { relative } = targetBearingAndRange(s);
  const tx = w / 2 + Math.max(-52, Math.min(52, relative)) * pxPerDeg;
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(tx, y0 + 33); ctx.lineTo(tx + 7, y0 + 40); ctx.lineTo(tx, y0 + 47 - 1); ctx.lineTo(tx - 7, y0 + 40);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Centre lubber + digital heading.
  ctx.fillStyle = "#ff7a5c";
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y0 + 46); ctx.lineTo(w / 2 + 8, y0 + 46); ctx.lineTo(w / 2, y0 + 56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PANEL;
  ctx.fillRect(w / 2 - 44, y0 + 56, 88, 24);
  ctx.fillStyle = INK;
  ctx.font = "800 16px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText(`HDG ${String(Math.round(s.heading)).padStart(3, "0")}°`, w / 2, y0 + 73);
}

function drawDeliveryLedger(ctx, s) {
  const x = 16, y = 16, w = 218;
  const h = 64 + GATES.length * 21 + 30;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "left";
  ctx.fillStyle = AMBER;
  ctx.font = "900 15px system-ui, sans-serif";
  ctx.fillText("✉ LAGOON POST", x + 14, y + 24);
  ctx.fillStyle = INK;
  ctx.font = "700 12.5px system-ui, sans-serif";
  ctx.fillText(`Mail delivered  ${s.gatesCleared} / ${GATES.length}`, x + 14, y + 44);
  GATES.forEach((gate, i) => {
    const ly = y + 68 + i * 21;
    const done = i < s.gateIndex, active = i === s.gateIndex;
    ctx.fillStyle = done ? "#2ee66b" : active ? AMBER : "rgba(220,245,255,0.45)";
    ctx.beginPath(); ctx.arc(x + 20, ly - 4, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = done ? "#0b4a63" : "#0b2c42";
    ctx.font = "900 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(done ? "✓" : String(i + 1), x + 20, ly - 1);
    ctx.textAlign = "left";
    ctx.fillStyle = active ? "#ffffff" : done ? "rgba(220,245,255,0.65)" : "rgba(220,245,255,0.5)";
    ctx.font = `${active ? "800" : "600"} 13px system-ui, sans-serif`;
    ctx.fillText(gate.name, x + 36, ly);
  });
  const laneY = y + 68 + GATES.length * 21 + 4;
  const laneActive = s.gateIndex >= GATES.length;
  ctx.fillStyle = laneActive ? AMBER : "rgba(220,245,255,0.45)";
  ctx.font = `${laneActive ? "800" : "600"} 13px system-ui, sans-serif`;
  ctx.fillText("⚓ Splash down: Home Lagoon", x + 14, laneY);
}

function drawMinimap(ctx, w, h, s) {
  const size = 168, x = w - size - 16, y = 16;
  panelBox(ctx, x, y, size, size + 26);
  ctx.fillStyle = AMBER;
  ctx.font = "900 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("CORAL ATOLLS", x + 12, y + 18);
  const map = (wx, wz) => [
    x + 10 + (wx + 3200) / 6400 * (size - 20),
    y + 28 + (wz + 3200) / 6400 * (size - 16),
  ];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 24, size - 12, size - 8, 8); ctx.clip();
  ctx.fillStyle = "#14648f";
  ctx.fillRect(x + 6, y + 24, size - 12, size - 8);
  for (const cay of CAYS) {
    const [cx, cy] = map(cay.x, cay.z);
    const r = cay.r / 6400 * (size - 20);
    ctx.fillStyle = "rgba(64,205,195,0.75)";
    ctx.beginPath(); ctx.arc(cx, cy, r * 1.28, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#f2dfae";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#57b45e";
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, 0, 6.29); ctx.fill();
  }
  // Lane.
  const [lx1, ly1] = map(LANE.x1, LANE.z1), [lx2, ly2] = map(LANE.x2, LANE.z2);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(lx1, ly1); ctx.lineTo(lx2, ly2); ctx.stroke();
  // Gates.
  GATES.forEach((gate, i) => {
    const [gx, gy] = map(gate.x, gate.z);
    ctx.fillStyle = i < s.gateIndex ? "#2ee66b" : i === s.gateIndex ? AMBER : "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.arc(gx, gy, i === s.gateIndex ? 5 : 3.4, 0, 6.29); ctx.fill();
  });
  // Seaplane arrow.
  const [px, py] = map(s.pos.x, s.pos.z);
  const a = s.heading * Math.PI / 180;
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#e8402a"; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(px + Math.sin(a) * 9, py - Math.cos(a) * 9);
  ctx.lineTo(px - Math.cos(a) * 6 - Math.sin(a) * 5, py - Math.sin(a) * 6 + Math.cos(a) * 5);
  ctx.lineTo(px + Math.cos(a) * 6 - Math.sin(a) * 5, py + Math.sin(a) * 6 + Math.cos(a) * 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = "800 11px system-ui, sans-serif";
  ctx.fillText("N ↑", x + size - 36, y + 18);
}

function gauge(ctx, cx, cy, r, label, valueText, fraction, redFrom = 2) {
  ctx.fillStyle = "#0d2f47";
  ctx.strokeStyle = "rgba(160,225,245,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill(); ctx.stroke();
  // Tick ring.
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.78 : r * 0.86;
    ctx.strokeStyle = i / 10 >= redFrom ? "#ff5a4a" : "rgba(230,250,255,0.85)";
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + Math.max(0, Math.min(1, fraction)) * Math.PI * 1.5;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needle) * r * 0.18, cy - Math.sin(needle) * r * 0.18);
  ctx.lineTo(cx + Math.cos(needle) * r * 0.8, cy + Math.sin(needle) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, 6.29); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = "800 10.5px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 15px ui-monospace, monospace";
  ctx.fillText(valueText, cx, cy + r + 17);
}

function attitudeBall(ctx, cx, cy, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.bank);
  const pitchPx = s.pitch * r * 1.5;
  ctx.fillStyle = "#3d9be0";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#2a9d8f";
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(160,225,245,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = "800 10.5px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ATTITUDE", cx, cy + r + 17);
}

function barMeter(ctx, x, y, w, label, fraction, colour, warn) {
  ctx.fillStyle = INK;
  ctx.font = "800 11px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = warn ? "#ff5a4a" : colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * Math.max(0, Math.min(1, fraction))), 13, 6); ctx.fill();
}

function drawInstrumentPanel(ctx, w, h, s) {
  const pw = Math.min(660, w * 0.62), ph = 138;
  const x = w / 2 - pw / 2, y = h - ph - 14;
  panelBox(ctx, x, y, pw, ph, 16);
  const knots = s.speed * 1.944;
  const feet = Math.max(0, s.pos.y * 3.281);
  const gy = y + 58, r = 40;
  const slots = [0.11, 0.27, 0.43, 0.59, 0.75];
  gauge(ctx, x + pw * slots[0], gy, r, "AIRSPEED kt", String(Math.round(knots)), knots / 230, 0.82);
  gauge(ctx, x + pw * slots[1], gy, r, "ALTITUDE ft", String(Math.round(feet)), feet / 1400);
  attitudeBall(ctx, x + pw * slots[2], gy, r, s);
  gauge(ctx, x + pw * slots[3], gy, r, "CLIMB ft/m", String(Math.round(s.climbRate * 197)), 0.5 + s.climbRate / 60);
  gauge(ctx, x + pw * slots[4], gy, r, "HEADING °", String(Math.round(s.heading)).padStart(3, "0"), s.heading / 360);
  // Throttle + fuel stacked at the right end of the panel.
  const bx = x + pw * 0.855, bw = pw * 0.125;
  barMeter(ctx, bx, y + 34, bw, "THROTTLE", s.throttle, "#2ee66b", false);
  barMeter(ctx, bx, y + 72, bw, "FUEL", s.fuel / 100, "#38c8e8", s.fuel < 22);
  barMeter(ctx, bx, y + 110, bw, "HULL", s.hull / 100, "#ffd23e", s.hull < 45);
  // Big readable ALT / SPD / HDG strip above the panel (cover-shot proof).
  const strip = `ALT ${Math.round(feet)} ft    SPD ${Math.round(knots)} kt    HDG ${String(Math.round(s.heading)).padStart(3, "0")}°`;
  ctx.font = "900 19px ui-monospace, monospace";
  const tw = ctx.measureText(strip).width;
  ctx.fillStyle = PANEL;
  ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 16, y - 40, tw + 32, 32, 9); ctx.fill();
  ctx.strokeStyle = "rgba(140,220,240,0.45)"; ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(strip, w / 2, y - 18);
}

function drawStatusCluster(ctx, w, h, s) {
  // Score / clock top-centre under compass; warnings centre-screen.
  const { target, range } = targetBearingAndRange(s);
  ctx.textAlign = "center";
  ctx.fillStyle = PANEL;
  ctx.beginPath(); ctx.roundRect(w / 2 - 210, 98, 420, 30, 9); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.fillText(
    `SCORE ${s.score}   •   TIDE ${formatClock(s.timeLeft)}   •   ${target.name} ${(range / 1000).toFixed(1)} km`,
    w / 2, 118);
  if (s.phase === "flying" && s.bannerTime > 0 && s.banner) {
    ctx.font = "900 21px system-ui, sans-serif";
    const tw = ctx.measureText(s.banner).width;
    ctx.fillStyle = "rgba(8,34,52,0.78)";
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 18, h * 0.20, tw + 36, 40, 12); ctx.fill();
    ctx.fillStyle = "#ffe98a";
    ctx.fillText(s.banner, w / 2, h * 0.20 + 27);
  }
  const warnings = [];
  if (s.stalled) warnings.push("⚠ STALL — nose down, add power");
  if (s.fuel < 22 && s.fuel > 0) warnings.push("⚠ FUEL LOW");
  if (s.fuel <= 0) warnings.push("⚠ ENGINE OUT — glide to the lagoon");
  if (s.hull < 45) warnings.push("⚠ HULL DAMAGED");
  warnings.forEach((text, i) => {
    const wy = h * 0.30 + i * 34;
    ctx.font = "900 18px system-ui, sans-serif";
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = "rgba(150,24,12,0.85)";
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 14, wy - 22, tw + 28, 32, 9); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, w / 2, wy);
  });
  // Off-screen target arrow at the screen edge.
  const { relative } = targetBearingAndRange(s);
  if (Math.abs(relative) > 38) {
    const side = relative > 0 ? 1 : -1;
    const ax = side > 0 ? w - 52 : 52, ay = h * 0.46;
    ctx.fillStyle = AMBER;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(side * Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(14, 12); ctx.lineTo(-14, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = PANEL;
    ctx.fillRect(ax - 34, ay + 22, 68, 20);
    ctx.fillStyle = INK;
    ctx.font = "800 12px system-ui, sans-serif";
    ctx.fillText(`${Math.abs(Math.round(relative))}°`, ax, ay + 37);
  }
}

export function drawCockpitHud(ctx, w, h, s) {
  drawCompassTape(ctx, w, s);
  drawDeliveryLedger(ctx, s);
  drawMinimap(ctx, w, h, s);
  drawInstrumentPanel(ctx, w, h, s);
  drawStatusCluster(ctx, w, h, s);
}
