// mission-screens.js — title briefing, pause card and win/loss debrief
// with grade and sortie statistics, drawn over the live lagoon backdrop.
import { GATES } from "./atoll-world.js";
import { formatClock, sortieGrade } from "./seaplane-flight.js";

function card(ctx, w, h, cw, ch) {
  const x = w / 2 - cw / 2, y = h / 2 - ch / 2;
  ctx.fillStyle = "rgba(6,32,50,0.93)";
  ctx.strokeStyle = "rgba(140,220,240,0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 20); ctx.fill(); ctx.stroke();
  return { x, y };
}

function centred(ctx, w, text, y, font, colour) {
  ctx.fillStyle = colour;
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.fillText(text, w / 2, y);
}

export function drawTitleScreen(ctx, w, h) {
  const { y } = card(ctx, w, h, Math.min(760, w * 0.86), 470);
  centred(ctx, w, "✉  LAGOON POST  ✉", y + 62, "900 52px system-ui, sans-serif", "#ffd23e");
  centred(ctx, w, "Seaplane mail run of the Coral Atolls", y + 96, "700 20px system-ui, sans-serif", "#bfeaff");
  const lines = [
    "Eight villages wait for their mail. Thread each glowing delivery",
    "ring in order, mind your fuel and the turning tide, then splash",
    "down gently in the buoyed Home Lagoon lane, heading west.",
    "",
    "W/S or ↑/↓  pitch        A/D or ←/→  bank to turn",
    "Shift / Ctrl  throttle    Space  boost    B  air brake",
    "Q / E  rudder    Drag mouse to steer    Wheel = throttle",
    "P pause    M mute    R restart",
    "",
    "Watch the stall: slow + nose-high = the wing lets go.",
    "Hard splashdowns crack the hull. Sand cays are not runways.",
  ];
  lines.forEach((line, i) => {
    centred(ctx, w, line, y + 140 + i * 26,
      i < 3 ? "600 17px system-ui, sans-serif" : "700 16px ui-monospace, monospace",
      i < 3 ? "#eaf7ff" : "#9fd8ee");
  });
  centred(ctx, w, "▶  CLICK OR PRESS ENTER TO FLY", y + 140 + lines.length * 26 + 18,
    "900 22px system-ui, sans-serif", "#2ee66b");
}

export function drawPauseScreen(ctx, w, h) {
  const { y } = card(ctx, w, h, 460, 230);
  centred(ctx, w, "⏸  PAUSED", y + 70, "900 40px system-ui, sans-serif", "#ffd23e");
  centred(ctx, w, "The lagoon waits. Press P to keep flying,", y + 118, "600 17px system-ui, sans-serif", "#eaf7ff");
  centred(ctx, w, "R to restart the sortie, M to mute.", y + 146, "600 17px system-ui, sans-serif", "#eaf7ff");
}

export function drawDebriefScreen(ctx, w, h, s) {
  const won = s.phase === "won";
  const { y } = card(ctx, w, h, Math.min(700, w * 0.84), 440);
  centred(ctx, w, won ? "⚓  MAIL DELIVERED!" : "🌊  SORTIE LOST",
    y + 64, "900 44px system-ui, sans-serif", won ? "#2ee66b" : "#ff7a5c");
  const sub = won
    ? "Every pouch ashore and her floats kiss the home lagoon."
    : s.loseReason;
  // Wrap the subtitle to the card width.
  ctx.font = "600 17px system-ui, sans-serif";
  const words = sub.split(" ");
  let line = "", ly = y + 100;
  for (const word of words) {
    if (ctx.measureText(line + " " + word).width > 560 && line) {
      centred(ctx, w, line, ly, "600 17px system-ui, sans-serif", "#eaf7ff");
      ly += 24; line = word;
    } else line = line ? line + " " + word : word;
  }
  if (line) centred(ctx, w, line, ly, "600 17px system-ui, sans-serif", "#eaf7ff");

  if (won) {
    // Big grade medallion.
    ctx.fillStyle = "#ffd23e";
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w / 2, y + 196, 46, 0, 6.29); ctx.fill(); ctx.stroke();
    centred(ctx, w, sortieGrade(s), y + 216, "900 56px system-ui, sans-serif", "#0b4a63");
    centred(ctx, w, "PILOT GRADE", y + 262, "800 13px system-ui, sans-serif", "#9fd8ee");
  }
  const stats = [
    ["Final score", String(s.score)],
    ["Mail delivered", `${s.gatesCleared} / ${GATES.length}`],
    ["Best gate bonus", String(s.bestGateBonus)],
    ["Time flown", formatClock(s.elapsed)],
    ["Fuel remaining", `${Math.round(s.fuel)}%`],
    ["Hull condition", `${Math.round(s.hull)}%`],
    ["Splashdowns", String(s.splashdowns)],
  ];
  const top = won ? y + 292 : y + 170;
  stats.forEach(([label, value], i) => {
    const colX = w / 2 + (i % 2 === 0 ? -190 : 40);
    const rowY = top + Math.floor(i / 2) * 30;
    ctx.textAlign = "left";
    ctx.fillStyle = "#9fd8ee";
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.fillText(label, colX, rowY);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 16px ui-monospace, monospace";
    ctx.fillText(value, colX + 150, rowY);
  });
  centred(ctx, w, "▶  PRESS ENTER OR CLICK TO FLY AGAIN", y + 408,
    "900 20px system-ui, sans-serif", "#2ee66b");
}
