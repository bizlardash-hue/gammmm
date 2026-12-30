import * as THREE from 'three';
import { TimePreset, WeatherStage } from './types';

interface SkyKeyframe {
  t: number;
  sky: THREE.Color;
  sun: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  sunIntensity: number;
  hemiIntensity: number;
  nightFactor: number;
}

const KEYFRAMES: SkyKeyframe[] = [
  {
    // 0.00 Dawn
    t: 0.0,
    sky: new THREE.Color('#c8b6cf'),
    sun: new THREE.Color('#ffbe88'),
    hemiSky: new THREE.Color('#b6cae8'),
    hemiGround: new THREE.Color('#6b5a55'),
    sunIntensity: 1.55,
    hemiIntensity: 0.85,
    nightFactor: 0.35,
  },
  {
    // 0.28 Crisp Winter Morning / Noon
    t: 0.28,
    sky: new THREE.Color('#c9dff2'),
    sun: new THREE.Color('#fff1db'),
    hemiSky: new THREE.Color('#cce4ff'),
    hemiGround: new THREE.Color('#7d8b9c'),
    sunIntensity: 2.15,
    hemiIntensity: 1.05,
    nightFactor: 0.0,
  },
  {
    // 0.56 Golden Hour Dusk
    t: 0.56,
    sky: new THREE.Color('#695d82'),
    sun: new THREE.Color('#ff9a52'),
    hemiSky: new THREE.Color('#8e7da8'),
    hemiGround: new THREE.Color('#473b46'),
    sunIntensity: 1.35,
    hemiIntensity: 0.72,
    nightFactor: 0.62,
  },
  {
    // 0.80 Cozy Starlit Night
    t: 0.8,
    sky: new THREE.Color('#0f1a2e'),
    sun: new THREE.Color('#7ca4db'),
    hemiSky: new THREE.Color('#283c63'),
    hemiGround: new THREE.Color('#192130'),
    sunIntensity: 0.68,
    hemiIntensity: 0.48,
    nightFactor: 1.0,
  },
  {
    // 1.00 Wrap back to Dawn
    t: 1.0,
    sky: new THREE.Color('#c8b6cf'),
    sun: new THREE.Color('#ffbe88'),
    hemiSky: new THREE.Color('#b6cae8'),
    hemiGround: new THREE.Color('#6b5a55'),
    sunIntensity: 1.55,
    hemiIntensity: 0.85,
    nightFactor: 0.35,
  },
];

export class Atmosphere {
  public readonly keyLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;

  private readonly tmpSky = new THREE.Color();
  private readonly tmpSun = new THREE.Color();
  private readonly tmpHemiSky = new THREE.Color();
  private readonly tmpHemiGround = new THREE.Color();

  public timeOfDay = 0.22; // Starts in crisp winter morning
  public nightFactor = 0;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    // 1. Warm/Cool Key Directional Light (single primary shadow caster)
    this.keyLight = new THREE.DirectionalLight('#fff1db', 2.1);
    this.keyLight.position.set(18, 26, 14);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    scene.add(this.keyLight);

    // 2. Cool Winter Sky / Ground Hemisphere Fill
    this.hemiLight = new THREE.HemisphereLight('#cce4ff', '#7d8b9c', 1.0);
    scene.add(this.hemiLight);

    // 3. Soft Opposite Rim Light (no shadows)
    this.rimLight = new THREE.DirectionalLight('#9ec5f0', 0.45);
    this.rimLight.position.set(-16, 12, -16);
    scene.add(this.rimLight);

    // 4. Horizon-matched Exponential Fog
    this.fog = new THREE.FogExp2('#c9dff2', 0.011);
    scene.fog = this.fog;
    scene.background = new THREE.Color('#c9dff2');
  }

  public update(
    dt: number,
    scene: THREE.Scene,
    preset: TimePreset,
    weather: WeatherStage,
  ): { timeLabel: string; nightFactor: number } {
    if (preset === 'auto') {
      // Full day-night cycle every ~110 seconds
      this.timeOfDay = (this.timeOfDay + dt / 110) % 1;
    } else if (preset === 'morning') {
      this.timeOfDay = THREE.MathUtils.lerp(this.timeOfDay, 0.28, 1 - Math.exp(-3 * dt));
    } else if (preset === 'dusk') {
      this.timeOfDay = THREE.MathUtils.lerp(this.timeOfDay, 0.56, 1 - Math.exp(-3 * dt));
    } else if (preset === 'night') {
      this.timeOfDay = THREE.MathUtils.lerp(this.timeOfDay, 0.8, 1 - Math.exp(-3 * dt));
    }

    // Interpolate sky/light keyframes
    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (this.timeOfDay >= KEYFRAMES[i].t && this.timeOfDay <= KEYFRAMES[i + 1].t) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, k1.t - k0.t);
    const alpha = THREE.MathUtils.smoothstep((this.timeOfDay - k0.t) / span, 0, 1);

    this.tmpSky.copy(k0.sky).lerp(k1.sky, alpha);
    this.tmpSun.copy(k0.sun).lerp(k1.sun, alpha);
    this.tmpHemiSky.copy(k0.hemiSky).lerp(k1.hemiSky, alpha);
    this.tmpHemiGround.copy(k0.hemiGround).lerp(k1.hemiGround, alpha);

    // Darken sky slightly during blizzard
    if (weather === 'gusts') this.tmpSky.multiplyScalar(0.92);
    if (weather === 'blizzard') this.tmpSky.multiplyScalar(0.84);

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(this.tmpSky);
    }
    this.fog.color.copy(this.tmpSky);

    const targetFogDensity =
      weather === 'blizzard'
        ? 0.019
        : weather === 'gusts'
          ? 0.015
          : weather === 'steady'
            ? 0.012
            : 0.0095;
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, targetFogDensity, 1 - Math.exp(-1.5 * dt));

    this.keyLight.color.copy(this.tmpSun);
    this.keyLight.intensity = THREE.MathUtils.lerp(k0.sunIntensity, k1.sunIntensity, alpha);
    this.hemiLight.color.copy(this.tmpHemiSky);
    this.hemiLight.groundColor.copy(this.tmpHemiGround);
    this.hemiLight.intensity = THREE.MathUtils.lerp(k0.hemiIntensity, k1.hemiIntensity, alpha);
    this.nightFactor = THREE.MathUtils.lerp(k0.nightFactor, k1.nightFactor, alpha);

    // Arc sun/moon angle across the winter sky
    const sunAngle = this.timeOfDay * Math.PI * 2;
    this.keyLight.position.set(
      Math.cos(sunAngle) * 24,
      14 + Math.sin(sunAngle) * 14,
      14 + Math.sin(sunAngle * 0.5) * 8,
    );

    let timeLabel = 'Winter Morning';
    if (this.timeOfDay < 0.14) timeLabel = 'Crisp Dawn';
    else if (this.timeOfDay < 0.44) timeLabel = 'Winter Day';
    else if (this.timeOfDay < 0.66) timeLabel = 'Golden Dusk';
    else if (this.timeOfDay < 0.9) timeLabel = 'Starlit Night';
    else timeLabel = 'Crisp Dawn';

    return { timeLabel, nightFactor: this.nightFactor };
  }
}
