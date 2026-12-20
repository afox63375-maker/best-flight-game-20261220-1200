// main.js — Lagoon Post entrypoint: wires the atoll world, seaplane flight
// model, lagoon renderer, cockpit HUD, mission screens, pilot input and
// engine audio into one requestAnimationFrame loop. Screenshot poses come
// from ?shot=cover|title|win|loss using this same state + renderer.
import { buildDecorations } from "./atoll-world.js";
import { createSortie, launchSortie, stepFlight } from "./seaplane-flight.js";
import { renderLagoonScene } from "./lagoon-renderer.js";
import { drawCockpitHud } from "./cockpit-hud.js";
import { drawTitleScreen, drawPauseScreen, drawDebriefScreen } from "./mission-screens.js";
import { createPilotInput } from "./pilot-input.js";
import { createEngineAudio } from "./engine-audio.js";

const canvas = document.getElementById("game");
const statusLine = document.getElementById("status");
const ctx = canvas.getContext("2d");
const decor = buildDecorations();
const sortie = createSortie();
const audio = createEngineAudio();
let lastGateIndex = 0, lastPhase = sortie.phase, stallBeepAt = 0;

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function announce(text) { if (statusLine) statusLine.textContent = text; }

function handleAction(action) {
  audio.start();
  if (action === "mute") { announce(audio.toggleMute() ? "Sound muted" : "Sound on"); return; }
  if (action === "pause") {
    if (sortie.phase === "flying") sortie.phase = "paused";
    else if (sortie.phase === "paused") sortie.phase = "flying";
    return;
  }
  if (action === "restart") { launchSortie(sortie); announce("Sortie restarted"); return; }
  if (action === "confirm" || action === "pointer") {
    if (sortie.phase === "title" || sortie.phase === "won" || sortie.phase === "lost") {
      launchSortie(sortie);
      announce("Sortie launched — deliver the mail");
    }
  }
}
const input = createPilotInput(canvas, handleAction);

function poseForScreenshot(name) {
  // Deterministic poses rendered by the real renderer for screenshots/.
  if (name === "cover") {
    launchSortie(sortie);
    // Airborne eastbound, Coral Gate centred ahead above the wing,
    // Coral Head cay and its reef shallows filling the lower frame.
    sortie.pos = { x: 40, y: 70, z: 1090 };
    sortie.heading = 84; sortie.pitch = 0.05; sortie.bank = -0.12;
    sortie.speed = 64; sortie.throttle = 0.78; sortie.climbRate = 3.2;
    sortie.onWater = false; sortie.fuel = 86; sortie.hull = 100;
    sortie.gateIndex = 2; sortie.gatesCleared = 2; sortie.score = 1840;
    sortie.timeLeft = 287; sortie.banner = "Frigate Gate delivered +940 — next: Coral Gate";
    sortie.bannerTime = 4;
  } else if (name === "title") {
    sortie.phase = "title";
    sortie.pos = { x: 420, y: 84, z: 640 };
    sortie.heading = 58; sortie.bank = 0.18; sortie.pitch = 0.03;
    sortie.speed = 58; sortie.throttle = 0.7; sortie.onWater = false;
  } else if (name === "win") {
    launchSortie(sortie);
    sortie.phase = "won";
    sortie.pos = { x: -980, y: 2, z: -450 };
    sortie.heading = 270; sortie.speed = 6; sortie.throttle = 0.12;
    sortie.onWater = true; sortie.gateIndex = 8; sortie.gatesCleared = 8;
    sortie.score = 7940; sortie.fuel = 41; sortie.hull = 100;
    sortie.elapsed = 238; sortie.timeLeft = 122; sortie.splashdowns = 1;
    sortie.bestGateBonus = 982;
  } else if (name === "loss") {
    launchSortie(sortie);
    sortie.phase = "lost";
    sortie.loseReason = "The hull split on a hard splashdown and she settled into the lagoon.";
    sortie.pos = { x: 620, y: 26, z: 420 };
    sortie.heading = 142; sortie.bank = 0.34; sortie.pitch = -0.1;
    sortie.speed = 38; sortie.throttle = 0.3; sortie.onWater = false;
    sortie.gateIndex = 3; sortie.gatesCleared = 3; sortie.score = 2610;
    sortie.fuel = 52; sortie.hull = 0; sortie.elapsed = 164; sortie.timeLeft = 196;
    sortie.bestGateBonus = 905;
  }
  lastGateIndex = sortie.gateIndex;
  lastPhase = sortie.phase;
}

const shotPose = new URLSearchParams(window.location.search).get("shot");
if (shotPose) poseForScreenshot(shotPose);

let previousTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - previousTime) / 1000);
  previousTime = now;
  const time = now / 1000;
  if (!shotPose) {
    if (sortie.phase === "title") {
      // Gentle autopilot drift behind the briefing card.
      sortie.heading = (sortie.heading + dt * 2.4) % 360;
      sortie.bank = Math.sin(time * 0.4) * 0.16;
      const rad = sortie.heading * Math.PI / 180;
      sortie.pos.x += Math.sin(rad) * 26 * dt;
      sortie.pos.z -= Math.cos(rad) * 26 * dt;
      sortie.pos.y = 92 + Math.sin(time * 0.5) * 8;
    } else if (sortie.phase === "flying") {
      stepFlight(sortie, input, dt);
      if (sortie.gateIndex > lastGateIndex) { audio.deliveryChime(); lastGateIndex = sortie.gateIndex; }
      if (sortie.stalled && now > stallBeepAt) { audio.stallWarning(); stallBeepAt = now + 900; }
      if (sortie.phase !== lastPhase) {
        if (sortie.phase === "won") audio.fanfare();
        if (sortie.phase === "lost") { audio.splashThump(); audio.sadTrombone(); }
        lastPhase = sortie.phase;
      }
    }
    audio.updateFlightSound(sortie);
  }
  const w = canvas.width, h = canvas.height;
  renderLagoonScene(ctx, w, h, sortie, decor, shotPose ? 12.5 : time);
  if (sortie.phase === "flying" || sortie.phase === "paused") drawCockpitHud(ctx, w, h, sortie);
  if (sortie.phase === "title") drawTitleScreen(ctx, w, h);
  if (sortie.phase === "paused") drawPauseScreen(ctx, w, h);
  if (sortie.phase === "won" || sortie.phase === "lost") {
    drawCockpitHud(ctx, w, h, sortie);
    drawDebriefScreen(ctx, w, h, sortie);
  }
  if (!shotPose) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
