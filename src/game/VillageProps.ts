import * as THREE from 'three';
import { TerrainSnow } from './TerrainSnow';

interface CabinSpec {
  x: number;
  z: number;
  rotY: number;
  wallColor: string;
  roofColor: string;
  scale: number;
}

export class VillageProps {
  public readonly group: THREE.Group;

  private readonly windowMats: THREE.MeshStandardMaterial[] = [];
  private readonly lanternBulbMats: THREE.MeshStandardMaterial[] = [];
  private readonly villageWarmLights: THREE.PointLight[] = [];
  private readonly hearthLight: THREE.PointLight;
  private readonly flameMeshes: THREE.Mesh[] = [];

  // Chimney smoke + hearth ember pools
  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeParticles: Array<{
    x: number;
    y: number;
    z: number;
    vy: number;
    life: number;
    maxLife: number;
    originX: number;
    originZ: number;
  }> = [];
  private readonly dummy = new THREE.Object3D();

  constructor(terrain: TerrainSnow) {
    this.group = new THREE.Group();

    // 1. Central Cozy Stone Hearth / Village Bonfire at (0, 0)
    this.hearthLight = new THREE.PointLight('#ff8f3a', 18, 16, 1.4);
    this.hearthLight.position.set(0, 1.4, 0);
    this.group.add(this.hearthLight);
    this.buildCentralHearth();
    terrain.addObstacle(0, 0, 1.55, 1.55);

    // 2. Five Cozy Winter Cabins & Village Buildings
    const cabins: CabinSpec[] = [
      { x: -12.6, z: -12.6, rotY: Math.PI * 0.25, wallColor: '#8d5b3e', roofColor: '#4c2c24', scale: 1.08 }, // Bakery
      { x: 12.6, z: -12.6, rotY: -Math.PI * 0.25, wallColor: '#6f4b38', roofColor: '#2d3f39', scale: 1.15 }, // Inn
      { x: -12.8, z: 12.6, rotY: Math.PI * 0.75, wallColor: '#7b5841', roofColor: '#4f3a2e', scale: 1.0 },  // Post
      { x: 12.6, z: 12.6, rotY: -Math.PI * 0.75, wallColor: '#966544', roofColor: '#5c2f2a', scale: 1.02 }, // Cottage 1
      { x: -6.8, z: -14.2, rotY: 0, wallColor: '#76503b', roofColor: '#35404b', scale: 0.92 }, // Cottage 2
    ];

    const chimneyOrigins: Array<{ x: number; y: number; z: number }> = [];
    cabins.forEach((spec) => {
      const chimneyPos = this.buildCabin(spec);
      chimneyOrigins.push(chimneyPos);
      terrain.addObstacle(spec.x, spec.z, 2.35 * spec.scale, 2.2 * spec.scale);
    });

    // 3. Chimney Smoke InstancedMesh (lightweight, pooled)
    const smokeGeo = new THREE.DodecahedronGeometry(0.24, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: '#e8edf5',
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.55,
    });
    const smokeCount = chimneyOrigins.length * 7;
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
    this.smokeMesh.frustumCulled = false;
    this.group.add(this.smokeMesh);

    chimneyOrigins.forEach((orig) => {
      for (let i = 0; i < 7; i++) {
        this.smokeParticles.push({
          x: orig.x,
          y: orig.y + i * 0.45,
          z: orig.z,
          vy: 0.65 + Math.random() * 0.35,
          life: i * 0.45,
          maxLife: 3.2 + Math.random() * 0.8,
          originX: orig.x,
          originZ: orig.z,
        });
      }
    });

    // 4. Cast-Iron Street Lanterns along main roads
    const lanternSpots: Array<[number, number]> = [
      [-4.2, -4.2],
      [4.2, -4.2],
      [-4.2, 4.2],
      [4.2, 4.2],
      [-8.0, -3.5],
      [8.0, 3.5],
      [3.5, -8.0],
      [-3.5, 8.0],
    ];
    lanternSpots.forEach(([lx, lz], idx) => {
      this.buildStreetLantern(lx, lz, idx % 2 === 0);
      terrain.addObstacle(lx, lz, 0.38, 0.38);
    });

    // 5. Cozy Snowmen near Plaza & Bakery
    this.buildSnowman(-6.5, 5.2, 0.5);
    this.buildSnowman(6.6, -5.0, -0.4);
    terrain.addObstacle(-6.5, 5.2, 0.55, 0.55);
    terrain.addObstacle(6.6, -5.0, 0.55, 0.55);

    // 6. Instanced Frosted Spruce Forest surrounding the village valley
    this.buildSpruceForest();
  }

  private buildCentralHearth(): void {
    const hearth = new THREE.Group();

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#6e737b',
      roughness: 0.9,
      metalness: 0.05,
    });
    const logMat = new THREE.MeshStandardMaterial({
      color: '#4e3322',
      roughness: 0.85,
      metalness: 0.02,
    });

    // Stone ring base
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.45, 12), stoneMat);
    base.position.y = 0.22;
    base.castShadow = true;
    base.receiveShadow = true;
    hearth.add(base);

    // Ash / ember pit
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#ff6a1a',
      emissive: '#ff5500',
      emissiveIntensity: 1.5,
      roughness: 0.6,
    });
    const emberBed = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 12), emberMat);
    emberBed.position.y = 0.45;
    hearth.add(emberBed);

    // Stacked firewood logs
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 8), logMat);
      log.position.set(Math.cos(angle) * 0.28, 0.68, Math.sin(angle) * 0.28);
      log.rotation.z = Math.cos(angle) * 0.65;
      log.rotation.x = Math.sin(angle) * 0.65;
      log.castShadow = true;
      hearth.add(log);
    }

    // Animated flame cones
    const flameColors = ['#ff9e2c', '#ff5719', '#ffd166'];
    flameColors.forEach((col, i) => {
      const flameMat = new THREE.MeshBasicMaterial({ color: col });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32 - i * 0.06, 0.88 - i * 0.12, 7), flameMat);
      flame.position.set((i - 1) * 0.12, 0.92, (i === 1 ? 0.1 : -0.06));
      hearth.add(flame);
      this.flameMeshes.push(flame);
    });

    this.group.add(hearth);
  }

  private buildCabin(spec: CabinSpec): { x: number; y: number; z: number } {
    const cabin = new THREE.Group();
    cabin.position.set(spec.x, 0, spec.z);
    cabin.rotation.y = spec.rotY;
    cabin.scale.setScalar(spec.scale);

    const plinthMat = new THREE.MeshStandardMaterial({ color: '#5c6068', roughness: 0.88 });
    const wallMat = new THREE.MeshStandardMaterial({ color: spec.wallColor, roughness: 0.78 });
    const roofMat = new THREE.MeshStandardMaterial({ color: spec.roofColor, roughness: 0.65 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: '#f3f7fc', roughness: 0.9 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffcf7d',
      emissive: '#ff9c38',
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    this.windowMats.push(winMat);

    // 1. Stone foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 3.3), plinthMat);
    plinth.position.y = 0.22;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    cabin.add(plinth);

    // 2. Timber main walls
    const walls = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.9, 3.0), wallMat);
    walls.position.y = 1.38;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cabin.add(walls);

    // 3. Pitched roof (4-sided extruded prism) + thick snow cap
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-2.15, 0);
    roofShape.lineTo(0, 1.45);
    roofShape.lineTo(2.15, 0);
    roofShape.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 3.5,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    roofGeo.center();
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 2.95, 0);
    roof.castShadow = true;
    roof.receiveShadow = true;
    cabin.add(roof);

    // Snow blanket sitting cleanly on roof slope
    const snowCapShape = new THREE.Shape();
    snowCapShape.moveTo(-2.22, 0.08);
    snowCapShape.lineTo(0, 1.56);
    snowCapShape.lineTo(2.22, 0.08);
    snowCapShape.lineTo(2.05, 0.02);
    snowCapShape.lineTo(0, 1.4);
    snowCapShape.lineTo(-2.05, 0.02);
    snowCapShape.closePath();

    const snowCapGeo = new THREE.ExtrudeGeometry(snowCapShape, {
      depth: 3.56,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    snowCapGeo.center();
    const snowCap = new THREE.Mesh(snowCapGeo, snowCapMat);
    snowCap.position.set(0, 3.06, 0);
    snowCap.receiveShadow = true;
    cabin.add(snowCap);

    // 4. Stone Chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.55), plinthMat);
    chimney.position.set(1.05, 3.55, -0.75);
    chimney.castShadow = true;
    cabin.add(chimney);

    // 5. Timber Front Door & Glowing Hearth Windows
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.25, 0.12),
      new THREE.MeshStandardMaterial({ color: '#452b1d', roughness: 0.72 }),
    );
    door.position.set(-0.65, 1.08, 1.52);
    cabin.add(door);

    const winPositions: Array<[number, number, number, number]> = [
      [0.75, 1.42, 1.52, 0],
      [1.77, 1.42, 0, Math.PI / 2],
      [-1.77, 1.42, 0, Math.PI / 2],
    ];
    winPositions.forEach(([wx, wy, wz, ry]) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.68, 0.1), winMat);
      win.position.set(wx, wy, wz);
      win.rotation.y = ry;
      cabin.add(win);
    });

    // Warm window light spill onto snow outside
    const porchLight = new THREE.PointLight('#ff9e44', 3.5, 9, 1.6);
    porchLight.position.set(0, 1.6, 2.2);
    cabin.add(porchLight);
    this.villageWarmLights.push(porchLight);

    this.group.add(cabin);

    // Compute world position of chimney top for smoke emitter
    const chimneyWorld = new THREE.Vector3(1.05, 4.4, -0.75)
      .multiplyScalar(spec.scale)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.rotY)
      .add(new THREE.Vector3(spec.x, 0, spec.z));
    return { x: chimneyWorld.x, y: chimneyWorld.y, z: chimneyWorld.z };
  }

  private buildStreetLantern(x: number, z: number, withPointLight: boolean): void {
    const lantern = new THREE.Group();
    lantern.position.set(x, 0, z);

    const ironMat = new THREE.MeshStandardMaterial({ color: '#242930', roughness: 0.45, metalness: 0.7 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#ffdf9a',
      emissive: '#ff9d3b',
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    this.lanternBulbMats.push(bulbMat);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.2, 8), ironMat);
    post.position.y = 1.1;
    post.castShadow = true;
    lantern.add(post);

    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.34, 6), bulbMat);
    housing.position.y = 2.32;
    lantern.add(housing);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 6), ironMat);
    cap.position.y = 2.56;
    lantern.add(cap);

    if (withPointLight) {
      const light = new THREE.PointLight('#ffaa4d', 2.0, 9.5, 1.5);
      light.position.y = 2.2;
      lantern.add(light);
      this.villageWarmLights.push(light);
    }

    this.group.add(lantern);
  }

  private buildSnowman(x: number, z: number, rotY: number): void {
    const sm = new THREE.Group();
    sm.position.set(x, 0, z);
    sm.rotation.y = rotY;

    const snowMat = new THREE.MeshStandardMaterial({ color: '#f4f8fc', roughness: 0.9 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#c43e33', roughness: 0.85 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: '#eb7a28', roughness: 0.6 });

    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), snowMat);
    bottom.position.y = 0.36;
    bottom.castShadow = true;
    sm.add(bottom);

    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), snowMat);
    mid.position.y = 0.92;
    mid.castShadow = true;
    sm.add(mid);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), snowMat);
    head.position.y = 1.35;
    head.castShadow = true;
    sm.add(head);

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 14), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.15;
    sm.add(scarf);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 8), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.35, 0.24);
    sm.add(nose);

    this.group.add(sm);
  }

  private buildSpruceForest(): void {
    const treePositions: Array<[number, number]> = [];
    // Ring of trees framing the village outside the playable 38x38 zone + a few corner accents
    for (let i = 0; i < 68; i++) {
      const angle = (i / 68) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const radius = 21.5 + Math.random() * 17;
      const tx = Math.cos(angle) * radius;
      const tz = Math.sin(angle) * radius;
      treePositions.push([tx, tz]);
    }
    // Additional scattered outer pines
    for (let i = 0; i < 36; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 32 + Math.random() * 18;
      treePositions.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
    }

    const count = treePositions.length;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.2, 7);
    trunkGeo.translate(0, 0.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4f3524', roughness: 0.9 });

    const tier1Geo = new THREE.ConeGeometry(1.35, 2.2, 8);
    tier1Geo.translate(0, 1.8, 0);
    const tier2Geo = new THREE.ConeGeometry(1.05, 1.9, 8);
    tier2Geo.translate(0, 2.9, 0);
    const capGeo = new THREE.ConeGeometry(0.75, 1.4, 8);
    capGeo.translate(0, 3.7, 0);

    const pineMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#eef5fc', roughness: 0.92 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const tiers1 = new THREE.InstancedMesh(tier1Geo, pineMat, count);
    const tiers2 = new THREE.InstancedMesh(tier2Geo, pineMat, count);
    const caps = new THREE.InstancedMesh(capGeo, snowMat, count);

    tiers1.castShadow = true;
    tiers2.castShadow = true;
    caps.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    treePositions.forEach(([tx, tz], idx) => {
      const scale = 0.85 + Math.random() * 0.42;
      dummy.position.set(tx, 0, tz);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();

      trunks.setMatrixAt(idx, dummy.matrix);
      tiers1.setMatrixAt(idx, dummy.matrix);
      tiers2.setMatrixAt(idx, dummy.matrix);
      caps.setMatrixAt(idx, dummy.matrix);

      // Subtle botanical spruce color variation
      tint.setHSL(0.41 + (Math.random() - 0.5) * 0.04, 0.38, 0.22 + Math.random() * 0.08);
      tiers1.setColorAt(idx, tint);
      tiers2.setColorAt(idx, tint.clone().offsetHSL(0, 0, 0.03));
    });

    trunks.instanceMatrix.needsUpdate = true;
    tiers1.instanceMatrix.needsUpdate = true;
    tiers2.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (tiers1.instanceColor) tiers1.instanceColor.needsUpdate = true;
    if (tiers2.instanceColor) tiers2.instanceColor.needsUpdate = true;

    trunks.computeBoundingSphere();
    tiers1.computeBoundingSphere();
    tiers2.computeBoundingSphere();
    caps.computeBoundingSphere();

    this.group.add(trunks, tiers1, tiers2, caps);
  }

  public update(dt: number, elapsed: number, nightFactor: number, windX: number, windZ: number): void {
    // 1. Cozy hearth flame flicker
    const flicker = 0.88 + Math.sin(elapsed * 11.3) * 0.14 + Math.cos(elapsed * 17.7) * 0.08;
    this.hearthLight.intensity = (12 + nightFactor * 18) * flicker;

    this.flameMeshes.forEach((flame, idx) => {
      const s = 0.86 + Math.sin(elapsed * (9 + idx * 3.1) + idx) * 0.18;
      flame.scale.set(0.95 + (1 - s) * 0.2, s, 0.95 + (1 - s) * 0.2);
    });

    // 2. Cabin windows & street lanterns warm up gracefully as dusk & night fall
    const warmEmissive = 0.45 + nightFactor * 1.65;
    for (const mat of this.windowMats) {
      mat.emissiveIntensity = warmEmissive;
    }
    for (const mat of this.lanternBulbMats) {
      mat.emissiveIntensity = 0.35 + nightFactor * 1.75;
    }
    const pointIntensity = 0.8 + nightFactor * 9.5;
    for (const light of this.villageWarmLights) {
      light.intensity = pointIntensity;
    }

    // 3. Chimney smoke puffs drifting in the winter breeze
    for (let i = 0; i < this.smokeParticles.length; i++) {
      const p = this.smokeParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.life = 0;
        p.x = p.originX + (Math.random() - 0.5) * 0.12;
        p.y = 4.35;
        p.z = p.originZ + (Math.random() - 0.5) * 0.12;
      } else {
        p.y += p.vy * dt;
        p.x += (windX * 0.45 + Math.sin(elapsed * 1.5 + i) * 0.12) * dt;
        p.z += (windZ * 0.45 + Math.cos(elapsed * 1.3 + i) * 0.12) * dt;
      }
      const norm = p.life / p.maxLife;
      const scale = (0.45 + norm * 1.4) * (1 - Math.pow(norm, 3));
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(Math.max(0.01, scale));
      this.dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
  }
}
