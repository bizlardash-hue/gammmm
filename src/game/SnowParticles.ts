import * as THREE from 'three';
import { WeatherStage } from './types';

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

interface FlakeParticle {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
  scale: number;
}

interface EmberParticle {
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
}

export class SnowParticles {
  public readonly group: THREE.Group;

  private readonly sprayMesh: THREE.InstancedMesh;
  private readonly sprayPool: SprayParticle[] = [];
  private sprayCursor = 0;

  private readonly flakeMesh: THREE.InstancedMesh;
  private readonly flakes: FlakeParticle[] = [];
  private readonly maxFlakes = 720;

  private readonly emberMesh: THREE.InstancedMesh;
  private readonly embers: EmberParticle[] = [];

  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.group = new THREE.Group();

    // 1. Snow Spray Pool (launched from plow blade wings)
    const sprayGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const sprayMat = new THREE.MeshStandardMaterial({
      color: '#f4f8ff',
      roughness: 0.9,
      metalness: 0.02,
    });
    const sprayCount = 260;
    this.sprayMesh = new THREE.InstancedMesh(sprayGeo, sprayMat, sprayCount);
    this.sprayMesh.frustumCulled = false;
    for (let i = 0; i < sprayCount; i++) {
      this.sprayPool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
        size: 1,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(this.sprayMesh);

    // 2. Atmospheric Falling Snowflakes
    const flakeGeo = new THREE.OctahedronGeometry(0.085, 0);
    const flakeMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
    });
    this.flakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, this.maxFlakes);
    this.flakeMesh.frustumCulled = false;
    for (let i = 0; i < this.maxFlakes; i++) {
      this.flakes.push({
        x: (Math.random() - 0.5) * 48,
        y: Math.random() * 20,
        z: (Math.random() - 0.5) * 48,
        speed: 1.8 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        scale: 0.55 + Math.random() * 0.85,
      });
    }
    this.group.add(this.flakeMesh);

    // 3. Rising Fireplace Embers around (0, 0)
    const emberGeo = new THREE.OctahedronGeometry(0.055, 0);
    const emberMat = new THREE.MeshBasicMaterial({ color: '#ff9c33' });
    const emberCount = 28;
    this.emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
    this.emberMesh.frustumCulled = false;
    for (let i = 0; i < emberCount; i++) {
      this.embers.push({
        x: (Math.random() - 0.5) * 0.7,
        y: 0.6 + Math.random() * 2.8,
        z: (Math.random() - 0.5) * 0.7,
        vy: 0.8 + Math.random() * 0.9,
        life: Math.random() * 2.2,
        maxLife: 1.8 + Math.random() * 1.1,
      });
    }
    this.group.add(this.emberMesh);
  }

  public emitSpray(
    x: number,
    z: number,
    fwdX: number,
    fwdZ: number,
    bladeHalfWidth: number,
    count: number,
    boosted: boolean,
  ): void {
    const rightX = -fwdZ;
    const rightZ = fwdX;

    for (let i = 0; i < count; i++) {
      const p = this.sprayPool[this.sprayCursor];
      this.sprayCursor = (this.sprayCursor + 1) % this.sprayPool.length;

      const side = Math.random() > 0.5 ? 1 : -1;
      const lateralOffset = (0.35 + Math.random() * 0.65) * bladeHalfWidth * side;
      p.active = true;
      p.x = x + fwdX * 1.35 + rightX * lateralOffset;
      p.y = 0.22 + Math.random() * 0.2;
      p.z = z + fwdZ * 1.35 + rightZ * lateralOffset;

      const kick = (boosted ? 4.8 : 3.0) + Math.random() * 2.2;
      p.vx = rightX * side * kick + fwdX * (1.2 + Math.random() * 1.8);
      p.vy = (boosted ? 4.2 : 2.9) + Math.random() * 2.0;
      p.vz = rightZ * side * kick + fwdZ * (1.2 + Math.random() * 1.8);
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.34;
      p.size = (boosted ? 1.25 : 0.9) + Math.random() * 0.55;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    weather: WeatherStage,
    windX: number,
    windZ: number,
  ): void {
    // 1. Update Snow Spray Pool
    for (let i = 0; i < this.sprayPool.length; i++) {
      const p = this.sprayPool[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vy -= 12.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      const norm = p.life / p.maxLife;
      const scale = p.size * (1 - norm * 0.85);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(norm * 3, norm * 2, 0);
      this.dummy.scale.setScalar(Math.max(0.01, scale));
      this.dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;

    // 2. Update Falling Snowflakes scaled by WeatherStage
    let activeFlakes = 220;
    let fallMult = 1.0;
    if (weather === 'steady') {
      activeFlakes = 390;
      fallMult = 1.25;
    } else if (weather === 'gusts') {
      activeFlakes = 560;
      fallMult = 1.55;
    } else if (weather === 'blizzard') {
      activeFlakes = this.maxFlakes;
      fallMult = 2.05;
    }

    for (let i = 0; i < this.maxFlakes; i++) {
      if (i >= activeFlakes) {
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.flakeMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const f = this.flakes[i];
      f.y -= f.speed * fallMult * dt;
      f.x += (windX + Math.sin(elapsed * 1.8 + f.phase) * 0.65) * dt;
      f.z += (windZ + Math.cos(elapsed * 1.6 + f.phase) * 0.65) * dt;

      if (f.y < 0) {
        f.y = 18 + Math.random() * 4;
        f.x = (Math.random() - 0.5) * 48;
        f.z = (Math.random() - 0.5) * 48;
      }
      if (f.x > 24) f.x -= 48;
      if (f.x < -24) f.x += 48;
      if (f.z > 24) f.z -= 48;
      if (f.z < -24) f.z += 48;

      this.dummy.position.set(f.x, f.y, f.z);
      this.dummy.rotation.set(elapsed + f.phase, elapsed * 0.5, 0);
      this.dummy.scale.setScalar(f.scale);
      this.dummy.updateMatrix();
      this.flakeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.flakeMesh.instanceMatrix.needsUpdate = true;

    // 3. Update Hearth Bonfire Embers
    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      e.life += dt;
      if (e.life >= e.maxLife) {
        e.life = 0;
        e.x = (Math.random() - 0.5) * 0.65;
        e.y = 0.65;
        e.z = (Math.random() - 0.5) * 0.65;
      } else {
        e.y += e.vy * dt;
        e.x += (windX * 0.15 + Math.sin(elapsed * 5 + i) * 0.35) * dt;
        e.z += (windZ * 0.15 + Math.cos(elapsed * 4.5 + i) * 0.35) * dt;
      }
      const norm = e.life / e.maxLife;
      const scale = Math.max(0.01, (1 - norm) * 1.15);
      this.dummy.position.set(e.x, e.y, e.z);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.emberMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;
  }
}
