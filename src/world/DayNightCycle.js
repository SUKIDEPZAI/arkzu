import * as THREE from 'three';
import { DAY_LENGTH_SECONDS, START_TIME_OF_DAY } from '../core/Config.js';

const c = (hex) => new THREE.Color(hex);
const NIGHT_SKY = c(0x04060f);
const DAY_SKY = c(0x87c0f2);
const DUSK_SKY = c(0xe8845a);
const NIGHT_FOG = c(0x070a16);
const DAY_FOG = c(0xbcd9f2);
const DUSK_FOG = c(0xe9a37a);
const SUN_DAY = c(0xfff1d6);
const SUN_DUSK = c(0xff9a52);
const MOON = c(0x6f86c9);
const HEMI_SKY_DAY = c(0xbfdfff);
const HEMI_SKY_NIGHT = c(0x1a2548);
const HEMI_GROUND_DAY = c(0x6d5f4a);
const HEMI_GROUND_NIGHT = c(0x0b0d14);

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * World clock + the lighting/sky values derived from it.
 *   time 0.00 midnight, 0.25 sunrise, 0.50 noon, 0.75 sunset.
 * `state` is one reused object (no per-frame allocation); read it, don't keep it.
 */
export class DayNightCycle {
  constructor({ dayLength = DAY_LENGTH_SECONDS, time = START_TIME_OF_DAY } = {}) {
    this.dayLength = dayLength;
    this.time = time;
    this.paused = false;
    this.state = {
      time,
      daylight: 1,
      sunDir: new THREE.Vector3(),
      lightDir: new THREE.Vector3(),
      skyColor: new THREE.Color(),
      fogColor: new THREE.Color(),
      lightColor: new THREE.Color(),
      lightIntensity: 1,
      hemiSky: new THREE.Color(),
      hemiGround: new THREE.Color(),
      hemiIntensity: 1,
    };
    this._compute();
  }

  setTime(t) {
    this.time = ((t % 1) + 1) % 1;
    this._compute();
  }

  update(dt) {
    if (!this.paused) this.time = (this.time + dt / this.dayLength) % 1;
    this._compute();
    return this.state;
  }

  /** "HH:MM" for the HUD. */
  get clockText() {
    const minutes = Math.floor(this.time * 24 * 60);
    const hh = String(Math.floor(minutes / 60) % 24).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  _compute() {
    const s = this.state;
    const angle = (this.time - 0.25) * Math.PI * 2;
    s.time = this.time;
    // The 0.35 z-tilt keeps shadows from lining up perfectly with the voxel grid.
    s.sunDir.set(Math.cos(angle), Math.sin(angle), 0.35).normalize();
    const elev = s.sunDir.y;
    const daylight = smoothstep(-0.12, 0.3, elev);
    const dusk = clamp01(1 - Math.abs(elev) / 0.3);
    s.daylight = daylight;

    s.skyColor.copy(NIGHT_SKY).lerp(DAY_SKY, daylight).lerp(DUSK_SKY, dusk * 0.6);
    s.fogColor.copy(NIGHT_FOG).lerp(DAY_FOG, daylight).lerp(DUSK_FOG, dusk * 0.6);

    const sunUp = elev >= -0.02;
    if (sunUp) {
      s.lightDir.copy(s.sunDir);
      s.lightColor.copy(SUN_DAY).lerp(SUN_DUSK, dusk * 0.7);
      s.lightIntensity = 2.0 * daylight;
    } else {
      s.lightDir.copy(s.sunDir).negate();
      s.lightColor.copy(MOON);
      s.lightIntensity = 0.45 * (1 - daylight);
    }
    s.hemiSky.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAY, daylight);
    s.hemiGround.copy(HEMI_GROUND_NIGHT).lerp(HEMI_GROUND_DAY, daylight);
    s.hemiIntensity = 0.35 + 1.15 * daylight;
  }
}
