import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Atmosphere } from './Atmosphere';
import { AudioEngine } from './AudioEngine';
import { PlowModel } from './PlowModel';
import { SnowParticles } from './SnowParticles';
import { TerrainSnow } from './TerrainSnow';
import {
  PLOW_SKINS,
  HudSnapshot,
  PersistedProfile,
  PlayMode,
  TimePreset,
  WeatherStage,
} from './types';
import { VillageProps } from './VillageProps';

interface PlowActor {
  model: PlowModel;
  x: number;
  z: number;
  angle: number;
  vx: number;
  vz: number;
  speed: number;
  boostCharge: number; // 0..1
  boostActiveTimer: number;
  pitch: number;
  roll: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onShiftCoinsEarned: (deltaCoins: number, totalSnowPoints: number) => void;
  onPauseRequested: () => void;
}

const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();

export class GameEngine {
  private readonly mountEl: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly isSoftwareGl: boolean;

  private readonly terrain: TerrainSnow;
  private readonly village: VillageProps;
  private readonly particles: SnowParticles;
  private readonly atmosphere: Atmosphere;
  public readonly audio: AudioEngine;

  private readonly p1: PlowActor;
  private readonly p2: PlowActor;

  private readonly heldKeys = new Set<string>();
  private readonly justPressed = new Set<string>();

  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudThrottle = 0;
  private snowAccumTimer = 0;
  private weatherTimer = 0;
  private hitstopTimer = 0;
  private shakeMagnitude = 0;
  private disposed = false;

  // Game session state
  private isPlaying = false;
  private playMode: PlayMode = 'solo';
  private timePreset: TimePreset = 'auto';
  private profile: PersistedProfile;
  private callbacks: EngineCallbacks;

  private score = 0;
  private p1Score = 0;
  private p2Score = 0;
  private combo = 1;
  private comboTimer = 0;
  private comboMaxTime = 3.2;
  private lastComboTier = 1;
  private shiftNumber = 1;
  private weather: WeatherStage = 'flurry';
  private recentBanner: string | null = null;
  private bannerTimer = 0;
  private coinCarry = 0;
  private baseFrustum = 19.5;
  private currentFrustum = 19.5;

  constructor(
    mountEl: HTMLElement,
    initialProfile: PersistedProfile,
    callbacks: EngineCallbacks,
  ) {
    this.mountEl = mountEl;
    this.profile = initialProfile;
    this.callbacks = callbacks;
    this.audio = new AudioEngine(initialProfile.audio);

    // 1. Software WebGL Guard (detect GPU string, never User-Agent)
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer Setup (SRGB, ACES Filmic, PCFSoftShadowMap)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);
    mountEl.appendChild(this.renderer.domElement);

    // 3. Scene & Mandatory Studio RoomEnvironment IBL
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. True Isometric Orthographic Camera
    const aspect = (mountEl.clientWidth || window.innerWidth) / (mountEl.clientHeight || window.innerHeight);
    this.camera = new THREE.OrthographicCamera(
      (-this.baseFrustum * aspect) / 2,
      (this.baseFrustum * aspect) / 2,
      this.baseFrustum / 2,
      -this.baseFrustum / 2,
      0.5,
      150,
    );
    this.camera.position.set(24, 24, 24);
    this.camera.lookAt(0, 0, 0);

    // 5. Build World & Actors
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.atmosphere = new Atmosphere(this.scene, this.isSoftwareGl);
    this.terrain = new TerrainSnow(maxAniso);
    this.village = new VillageProps(this.terrain);
    this.particles = new SnowParticles();

    this.scene.add(this.terrain.group);
    this.scene.add(this.village.group);
    this.scene.add(this.particles.group);

    const p1Skin = PLOW_SKINS.find((s) => s.id === initialProfile.p1SkinId) || PLOW_SKINS[0];
    const p2Skin = PLOW_SKINS.find((s) => s.id === initialProfile.p2SkinId) || PLOW_SKINS[1];

    this.p1 = this.createActor(p1Skin, -3.5, 4.2, 0, false);
    this.p2 = this.createActor(p2Skin, 3.5, 4.2, 0, true);
    this.p2.model.root.visible = false;

    this.scene.add(this.p1.model.root);
    this.scene.add(this.p2.model.root);

    this.applyProfile(initialProfile);

    // Pre-warm shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.pushHudSnapshot();
    this.scheduleNextFrame();
  }

  private createActor(
    skin: (typeof PLOW_SKINS)[number],
    x: number,
    z: number,
    angle: number,
    isP2: boolean,
  ): PlowActor {
    const model = new PlowModel(skin, isP2);
    model.root.position.set(x, 0, z);
    model.root.rotation.y = angle;
    return {
      model,
      x,
      z,
      angle,
      vx: 0,
      vz: 0,
      speed: 0,
      boostCharge: 1,
      boostActiveTimer: 0,
      pitch: 0,
      roll: 0,
    };
  }

  public applyProfile(profile: PersistedProfile): void {
    this.profile = profile;
    const p1Skin = PLOW_SKINS.find((s) => s.id === profile.p1SkinId) || PLOW_SKINS[0];
    const p2Skin = PLOW_SKINS.find((s) => s.id === profile.p2SkinId) || PLOW_SKINS[1];
    this.p1.model.updateSkin(p1Skin);
    this.p2.model.updateSkin(p2Skin);

    const bladeScale = 1 + profile.upgrades.bladeWidth * 0.14;
    this.p1.model.setBladeWidthScale(bladeScale);
    this.p2.model.setBladeWidthScale(bladeScale);

    this.comboMaxTime = 3.2 + profile.upgrades.hearthMagnet * 0.65;
    this.audio.updateSettings(profile.audio);
  }

  public startGame(mode: PlayMode, resetWorld = true): void {
    this.audio.unlockAndStart();
    this.playMode = mode;
    this.isPlaying = true;
    this.p2.model.root.visible = mode === 'coop';

    if (resetWorld) {
      this.score = 0;
      this.p1Score = 0;
      this.p2Score = 0;
      this.combo = 1;
      this.comboTimer = 0;
      this.lastComboTier = 1;
      this.shiftNumber = 1;
      this.weather = 'flurry';
      this.weatherTimer = 0;
      this.terrain.resetSnow(0.78);
      this.resetActorPosition(this.p1, -3.5, 4.2, Math.PI);
      this.resetActorPosition(this.p2, 3.5, 4.2, Math.PI);
      this.setBanner('Shift 1 Started · Clear the village roads!', 3.6);
    }

    this.pushHudSnapshot();
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    if (!playing) {
      this.heldKeys.clear();
      this.audio.updateMotion(false, 0, 0, 0);
    }
  }

  public setPlayMode(mode: PlayMode): void {
    this.playMode = mode;
    this.p2.model.root.visible = mode === 'coop';
    if (mode === 'coop') {
      this.resetActorPosition(this.p2, this.p1.x + 2.8, this.p1.z, this.p1.angle);
    }
    this.pushHudSnapshot();
  }

  public setTimePreset(preset: TimePreset): void {
    this.timePreset = preset;
    this.pushHudSnapshot();
  }

  public triggerNextShift(): void {
    this.shiftNumber++;
    this.terrain.resetSnow(Math.min(1.05, 0.78 + (this.shiftNumber - 1) * 0.06));
    const stages: WeatherStage[] = ['flurry', 'steady', 'gusts', 'blizzard'];
    this.weather = stages[(this.shiftNumber - 1) % stages.length];
    this.weatherTimer = 0;
    this.setBanner(`Shift ${this.shiftNumber} · Fresh snowfall across Hearthside!`, 4.0);
    this.audio.playZoneCleared();
  }

  private resetActorPosition(actor: PlowActor, x: number, z: number, angle: number): void {
    actor.x = x;
    actor.z = z;
    actor.angle = angle;
    actor.vx = 0;
    actor.vz = 0;
    actor.speed = 0;
    actor.boostCharge = 1;
    actor.boostActiveTimer = 0;
    actor.model.root.position.set(x, 0, z);
    actor.model.root.rotation.y = angle;
  }

  private setBanner(text: string, duration = 3.2): void {
    this.recentBanner = text;
    this.bannerTimer = duration;
  }

  private handleResize = (): void => {
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    this.camera.left = (-this.currentFrustum * aspect) / 2;
    this.camera.right = (this.currentFrustum * aspect) / 2;
    this.camera.top = this.currentFrustum / 2;
    this.camera.bottom = -this.currentFrustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
      this.isPlaying
    ) {
      e.preventDefault();
    }

    if (code === 'Escape' && this.isPlaying) {
      this.callbacks.onPauseRequested();
      return;
    }

    if (!this.heldKeys.has(code)) {
      this.justPressed.add(code);
    }
    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.justPressed.clear();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    // 1. Hitstop (brief 35ms freeze on major zone-clear celebration)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderer.render(this.scene, this.camera);
      this.scheduleNextFrame();
      return;
    }

    // 2. Weather Dynamics & Wind
    const wind = this.getWindVector();
    const { nightFactor } = this.atmosphere.update(dt, this.scene, this.timePreset, this.weather);
    this.village.update(dt, this.elapsed, nightFactor, wind.x, wind.z);
    this.particles.update(dt, this.elapsed, this.weather, wind.x, wind.z);

    this.p1.model.setHeadlights(nightFactor);
    this.p2.model.setHeadlights(nightFactor);

    if (this.isPlaying) {
      this.stepGameplay(dt);
    } else {
      // Cozy idle camera pan around the village on Title / Pause screens
      const panAngle = this.elapsed * 0.14;
      _camTarget.set(Math.sin(panAngle) * 2.5, 0.6, Math.cos(panAngle) * 2.5);
      _camPos.set(_camTarget.x + 24, 23.5, _camTarget.z + 24);
      this.camera.position.lerp(_camPos, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(_camTarget);
      this.audio.updateMotion(false, 0, 0, 0.25);
    }

    this.justPressed.clear();
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private getWindVector(): { x: number; z: number; accumRate: number } {
    switch (this.weather) {
      case 'flurry':
        return { x: 0.55, z: 0.35, accumRate: 0.0045 };
      case 'steady':
        return { x: 1.25, z: 0.75, accumRate: 0.009 };
      case 'gusts':
        return {
          x: 2.3 + Math.sin(this.elapsed * 0.7) * 0.9,
          z: 1.3 + Math.cos(this.elapsed * 0.5) * 0.6,
          accumRate: 0.015,
        };
      case 'blizzard':
        return {
          x: 3.6 + Math.sin(this.elapsed * 1.1) * 1.2,
          z: 2.1 + Math.cos(this.elapsed * 0.9) * 0.8,
          accumRate: 0.023,
        };
    }
  }

  private stepGameplay(dt: number): void {
    // 1. Weather Progression over time
    this.weatherTimer += dt;
    if (this.weatherTimer > 38) {
      this.weatherTimer = 0;
      const stages: WeatherStage[] = ['flurry', 'steady', 'gusts', 'blizzard'];
      const nextIdx = (stages.indexOf(this.weather) + 1) % stages.length;
      this.weather = stages[nextIdx];
      const labels: Record<WeatherStage, string> = {
        flurry: 'Weather calmed to Gentle Flurries',
        steady: 'Steady Winter Snowfall moving in',
        gusts: 'Brisk Snow Gusts picking up!',
        blizzard: 'Cozy Blizzard! Hold your combo!',
      };
      this.setBanner(labels[this.weather], 3.2);
    }

    // 2. Step Player 1 (WASD + Space) & Player 2 (Arrows + Enter / RShift)
    const p1Res = this.stepPlowActor(
      this.p1,
      dt,
      this.heldKeys.has('KeyW'),
      this.heldKeys.has('KeyS'),
      this.heldKeys.has('KeyA'),
      this.heldKeys.has('KeyD'),
      this.justPressed.has('Space'),
    );

    let p2Res = { cleared: 0, roadCleared: 0, speedNorm: 0, snowIntensity: 0 };
    if (this.playMode === 'coop') {
      p2Res = this.stepPlowActor(
        this.p2,
        dt,
        this.heldKeys.has('ArrowUp'),
        this.heldKeys.has('ArrowDown'),
        this.heldKeys.has('ArrowLeft'),
        this.heldKeys.has('ArrowRight'),
        this.justPressed.has('Enter') || this.justPressed.has('ShiftRight'),
      );

      // Gentle Co-op Bumper Collision between P1 and P2
      const dx = this.p2.x - this.p1.x;
      const dz = this.p2.z - this.p1.z;
      const dist = Math.hypot(dx, dz);
      const minSep = 2.05;
      if (dist > 0.001 && dist < minSep) {
        const push = (minSep - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        this.p1.x -= nx * push;
        this.p1.z -= nz * push;
        this.p2.x += nx * push;
        this.p2.z += nz * push;
      }
    }

    // 3. Scoring & Combo Multiplier System
    const totalCleared = p1Res.cleared + p2Res.cleared;
    if (totalCleared > 0.04) {
      this.comboTimer = this.comboMaxTime;
      const rawPoints = totalCleared * 16;

      // Smoothly escalate combo from 1.0 up to 8.0 as snow is continuously swept
      this.combo = Math.min(8.0, this.combo + totalCleared * 0.19);
      const comboInt = Math.floor(this.combo);

      const gain = Math.round(rawPoints * comboInt);
      const p1Share = totalCleared > 0 ? p1Res.cleared / totalCleared : 1;
      const p1Gain = Math.round(gain * p1Share);
      const p2Gain = gain - p1Gain;

      this.p1Score += p1Gain;
      this.p2Score += p2Gain;
      this.score += gain;

      // Coins earned scale with Hearth Magnet upgrade
      const coinRate = 0.055 * (1 + this.profile.upgrades.hearthMagnet * 0.18);
      this.coinCarry += gain * coinRate;
      if (this.coinCarry >= 1) {
        const wholeCoins = Math.floor(this.coinCarry);
        this.coinCarry -= wholeCoins;
        this.callbacks.onShiftCoinsEarned(wholeCoins, gain);
      }

      if (comboInt > this.lastComboTier) {
        this.lastComboTier = comboInt;
        this.audio.playComboTick(comboInt);
      }
    } else {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0 && this.combo > 1) {
        this.combo = 1;
        this.lastComboTier = 1;
      }
    }

    // 4. Snow Accumulation from active weather
    this.snowAccumTimer += dt;
    if (this.snowAccumTimer >= 0.45) {
      const wind = this.getWindVector();
      this.terrain.accumulateSnow(wind.accumRate * this.snowAccumTimer);
      this.snowAccumTimer = 0;
    }

    // 5. Check Zone Completion Bonuses & Auto-Shift Escalation
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.1) {
      this.hudThrottle = 0;
      const stats = this.terrain.getProgressStats();
      if (stats.newlyClearedZones.length > 0) {
        const bonusCoins = 45 * stats.newlyClearedZones.length;
        const bonusScore = 400 * stats.newlyClearedZones.length * this.combo;
        this.score += bonusScore;
        this.p1Score += bonusScore;
        this.callbacks.onShiftCoinsEarned(bonusCoins, bonusScore);
        this.audio.playZoneCleared();
        this.hitstopTimer = 0.04;
        this.shakeMagnitude = 0.28;
        this.setBanner(
          `${stats.newlyClearedZones[0]} Cleared! +${bonusCoins} Coins`,
          3.4,
        );
      }

      if (stats.roadClearedPct >= 92) {
        this.callbacks.onShiftCoinsEarned(100, 1000);
        this.triggerNextShift();
      }

      this.pushHudSnapshot(stats);
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.recentBanner = null;
      }
    }

    // 6. Camera Follow (Isometric Tracking + Co-op Dynamic Framing + Decaying Shake)
    let targetX = this.p1.x;
    let targetZ = this.p1.z;
    let desiredFrustum = 19.5;

    if (this.playMode === 'coop') {
      targetX = (this.p1.x + this.p2.x) * 0.5;
      targetZ = (this.p1.z + this.p2.z) * 0.5;
      const sep = Math.hypot(this.p1.x - this.p2.x, this.p1.z - this.p2.z);
      desiredFrustum = THREE.MathUtils.clamp(19.5 + Math.max(0, sep - 7) * 0.72, 19.5, 29.5);
    }

    if (Math.abs(desiredFrustum - this.currentFrustum) > 0.05) {
      this.currentFrustum = THREE.MathUtils.damp(this.currentFrustum, desiredFrustum, 3.5, dt);
      this.handleResize();
    }

    _camTarget.x = THREE.MathUtils.damp(_camTarget.x, targetX, 5.5, dt);
    _camTarget.z = THREE.MathUtils.damp(_camTarget.z, targetZ, 5.5, dt);
    _camTarget.y = 0.5;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeMagnitude > 0.005) {
      shakeX = (Math.random() - 0.5) * this.shakeMagnitude;
      shakeY = (Math.random() - 0.5) * this.shakeMagnitude;
      this.shakeMagnitude = THREE.MathUtils.damp(this.shakeMagnitude, 0, 12, dt);
    }

    this.camera.position.set(_camTarget.x + 24 + shakeX, 24 + shakeY, _camTarget.z + 24);
    this.camera.lookAt(_camTarget);

    // 7. Audio Motion Modulation (snow scrape + engine + hearth proximity)
    const maxSpeedNorm = Math.max(p1Res.speedNorm, p2Res.speedNorm);
    const maxSnowIntensity = Math.max(p1Res.snowIntensity, p2Res.snowIntensity);
    const distToFire = Math.hypot(this.p1.x, this.p1.z);
    const fireProx = THREE.MathUtils.clamp(1 - distToFire / 14, 0, 1);
    this.audio.updateMotion(true, maxSpeedNorm, maxSnowIntensity, fireProx);
  }

  private stepPlowActor(
    actor: PlowActor,
    dt: number,
    throttleUp: boolean,
    throttleDown: boolean,
    steerLeft: boolean,
    steerRight: boolean,
    boostPressed: boolean,
  ): { cleared: number; roadCleared: number; speedNorm: number; snowIntensity: number } {
    const engineLvl = this.profile.upgrades.enginePower;
    const gripLvl = this.profile.upgrades.tireGrip;
    const bladeLvl = this.profile.upgrades.bladeWidth;

    const maxSpeed = 8.4 + engineLvl * 1.15;
    const accel = 21 + engineLvl * 3.2;
    const turnRate = 2.95 + gripLvl * 0.28;
    const rechargeRate = 0.28 + gripLvl * 0.07;

    if (boostPressed && actor.boostCharge >= 0.45 && actor.boostActiveTimer <= 0) {
      actor.boostActiveTimer = 0.65;
      actor.boostCharge = Math.max(0, actor.boostCharge - 0.55);
      this.shakeMagnitude = Math.max(this.shakeMagnitude, 0.16);
      this.audio.playBoost();
    }

    if (actor.boostActiveTimer > 0) {
      actor.boostActiveTimer -= dt;
    } else {
      actor.boostCharge = Math.min(1, actor.boostCharge + rechargeRate * dt);
    }

    const boosted = actor.boostActiveTimer > 0;
    const forwardInput = (throttleUp ? 1 : 0) - (throttleDown ? 0.72 : 0);
    const steerInput = (steerLeft ? 1 : 0) - (steerRight ? 1 : 0);

    // Responsive arcade-weighted steering
    const steerFactor = Math.abs(actor.speed) > 0.4 || forwardInput !== 0 ? 1 : 0.45;
    const reverseSign = actor.speed < -0.5 ? -1 : 1;
    actor.angle += steerInput * turnRate * steerFactor * reverseSign * dt;

    const fwdX = Math.sin(actor.angle);
    const fwdZ = Math.cos(actor.angle);

    const targetTop = maxSpeed * (boosted ? 1.55 : 1.0);
    if (forwardInput !== 0) {
      actor.speed += forwardInput * accel * (boosted ? 1.45 : 1) * dt;
    } else {
      actor.speed = THREE.MathUtils.damp(actor.speed, 0, 5.8, dt);
    }

    if (boosted && forwardInput >= 0) {
      actor.speed = Math.max(actor.speed, maxSpeed * 1.35);
    }

    actor.speed = THREE.MathUtils.clamp(actor.speed, -targetTop * 0.55, targetTop);

    // Smooth lateral grip vs drift blend
    const grip = 7.5 + gripLvl * 1.6;
    const targetVx = fwdX * actor.speed;
    const targetVz = fwdZ * actor.speed;
    actor.vx = THREE.MathUtils.damp(actor.vx, targetVx, grip, dt);
    actor.vz = THREE.MathUtils.damp(actor.vz, targetVz, grip, dt);

    const nextX = actor.x + actor.vx * dt;
    const nextZ = actor.z + actor.vz * dt;
    const resolved = this.terrain.resolveCollisions(nextX, nextZ, 1.05);
    actor.x = resolved.x;
    actor.z = resolved.z;

    // Plow Snow Grid Sweep
    const bladeHalfWidth = 1.08 + bladeLvl * 0.16;
    const pushStrength = 0.5 + engineLvl * 0.12 + (boosted ? 0.35 : 0);
    let cleared = 0;
    let roadCleared = 0;
    let resistance = 0;

    if (Math.abs(actor.speed) > 0.45) {
      const res = this.terrain.plowSnow(
        actor.x,
        actor.z,
        fwdX,
        fwdZ,
        bladeHalfWidth,
        pushStrength,
      );
      cleared = res.clearedAmount;
      roadCleared = res.roadClearedAmount;
      resistance = res.resistance;

      // Apply slight heavy-snow drag unless boosted or upgraded
      const dragResist = Math.max(0, resistance * (0.28 - engineLvl * 0.035));
      if (!boosted && dragResist > 0) {
        actor.speed *= 1 - Math.min(0.3, dragResist * dt * 4);
      }

      if (cleared > 0.05) {
        const sprayCount = Math.min(10, Math.max(2, Math.round(cleared * 2.8)));
        this.particles.emitSpray(
          actor.x,
          actor.z,
          fwdX,
          fwdZ,
          bladeHalfWidth,
          sprayCount,
          boosted,
        );
      }
    }

    // Suspension Pitch & Roll Lean for tactile weight
    const targetPitch = -forwardInput * 0.055 + resistance * 0.04;
    const targetRoll = steerInput * Math.min(1, Math.abs(actor.speed) / 8) * 0.085;
    actor.pitch = THREE.MathUtils.damp(actor.pitch, targetPitch, 10, dt);
    actor.roll = THREE.MathUtils.damp(actor.roll, targetRoll, 10, dt);

    actor.model.root.position.set(actor.x, 0, actor.z);
    actor.model.root.rotation.y = actor.angle;
    const beaconPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 6.5);
    actor.model.updateMotionVisuals(actor.speed * dt, steerInput, actor.pitch, actor.roll, beaconPulse);

    return {
      cleared,
      roadCleared,
      speedNorm: Math.min(1, Math.abs(actor.speed) / maxSpeed),
      snowIntensity: Math.min(1, cleared * 0.9),
    };
  }

  private pushHudSnapshot(precomputedStats?: ReturnType<TerrainSnow['getProgressStats']>): void {
    const stats = precomputedStats || this.terrain.getProgressStats();
    const weatherLabels: Record<WeatherStage, string> = {
      flurry: 'Gentle Flurries',
      steady: 'Steady Snowfall',
      gusts: 'Brisk Gusts',
      blizzard: 'Winter Blizzard',
    };

    let timeLabel = 'Winter Day';
    if (this.atmosphere.timeOfDay < 0.14) timeLabel = 'Crisp Dawn';
    else if (this.atmosphere.timeOfDay < 0.44) timeLabel = 'Winter Day';
    else if (this.atmosphere.timeOfDay < 0.66) timeLabel = 'Golden Dusk';
    else if (this.atmosphere.timeOfDay < 0.9) timeLabel = 'Starlit Night';
    else timeLabel = 'Crisp Dawn';

    const distToFire = Math.hypot(this.p1.x, this.p1.z);

    this.callbacks.onHudUpdate({
      score: this.score,
      coins: this.profile.coins,
      p1Score: this.p1Score,
      p2Score: this.p2Score,
      combo: Math.floor(this.combo),
      comboProgress: this.comboMaxTime > 0 ? this.comboTimer / this.comboMaxTime : 0,
      roadClearedPct: stats.roadClearedPct,
      weather: this.weather,
      weatherLabel: weatherLabels[this.weather],
      timeOfDay: this.atmosphere.timeOfDay,
      timeLabel,
      shiftNumber: this.shiftNumber,
      p1Boost: this.p1.boostCharge,
      p2Boost: this.p2.boostCharge,
      zones: stats.zones,
      nearFireplace: distToFire < 6.5,
      recentBanner: this.recentBanner,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.audio.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
