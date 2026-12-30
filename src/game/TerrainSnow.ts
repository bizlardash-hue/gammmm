import * as THREE from 'three';
import { ZoneStatus } from './types';

export interface ObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ZoneDef {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const ZONE_DEFS: ZoneDef[] = [
  { id: 'plaza', name: 'Hearthside Plaza', minX: -6, maxX: 6, minZ: -6, maxZ: 6 },
  { id: 'bakery', name: 'Maple Bakery Lane', minX: -15, maxX: -5, minZ: -15, maxZ: -5 },
  { id: 'inn', name: 'Pinecroft Inn', minX: 5, maxX: 15, minZ: -15, maxZ: -5 },
  { id: 'post', name: 'Timber Post Road', minX: -15, maxX: -5, minZ: 5, maxZ: 15 },
  { id: 'cottages', name: 'Lantern Row', minX: 5, maxX: 15, minZ: 5, maxZ: 15 },
];

export class TerrainSnow {
  public readonly group: THREE.Group;
  public readonly playableSize = 38;
  public readonly gridRes = 96;

  private readonly snowMesh: THREE.Mesh;
  private readonly snowGeo: THREE.PlaneGeometry;
  private readonly depth: Float32Array;
  private readonly isRoad: Uint8Array;
  private readonly zoneIndex: Int8Array;

  private readonly zoneRoadCounts: number[] = new Array(ZONE_DEFS.length).fill(0);
  private readonly zoneBonusAwarded: boolean[] = new Array(ZONE_DEFS.length).fill(false);

  public readonly obstacles: ObstacleBox[] = [];
  private totalRoadCells = 0;

  constructor(maxAnisotropy: number) {
    this.group = new THREE.Group();

    const totalVerts = (this.gridRes + 1) * (this.gridRes + 1);
    this.depth = new Float32Array(totalVerts);
    this.isRoad = new Uint8Array(totalVerts);
    this.zoneIndex = new Int8Array(totalVerts);
    this.zoneIndex.fill(-1);

    // 1. Outer Snowy Valley Horizon Plane (130x130) — prevents floating world edges
    const valleyGeo = new THREE.PlaneGeometry(140, 140, 48, 48);
    valleyGeo.rotateX(-Math.PI / 2);
    const vPos = valleyGeo.attributes.position;
    for (let i = 0; i < vPos.count; i++) {
      const vx = vPos.getX(i);
      const vz = vPos.getZ(i);
      const distFromPlay = Math.max(0, Math.max(Math.abs(vx), Math.abs(vz)) - 19);
      const hill =
        distFromPlay > 0
          ? Math.min(4.2, distFromPlay * 0.12) +
            Math.sin(vx * 0.18) * Math.cos(vz * 0.18) * 0.55
          : -0.08;
      vPos.setY(i, hill);
    }
    valleyGeo.computeVertexNormals();
    const valleyMat = new THREE.MeshStandardMaterial({
      color: '#dce8f4',
      roughness: 0.92,
      metalness: 0.02,
    });
    const valleyMesh = new THREE.Mesh(valleyGeo, valleyMat);
    valleyMesh.receiveShadow = true;
    this.group.add(valleyMesh);

    // 2. Cobblestone Village Road Base Plane (revealed when snow is plowed)
    const roadTex = this.createCobbleTexture(maxAnisotropy);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.68,
      metalness: 0.05,
    });
    const roadPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(this.playableSize, this.playableSize),
      roadMat,
    );
    roadPlane.rotation.x = -Math.PI / 2;
    roadPlane.position.y = 0.0;
    roadPlane.receiveShadow = true;
    this.group.add(roadPlane);

    // 3. Subdivided Dynamic Snow Grid (38x38 over playable village)
    this.snowGeo = new THREE.PlaneGeometry(
      this.playableSize,
      this.playableSize,
      this.gridRes,
      this.gridRes,
    );
    this.snowGeo.rotateX(-Math.PI / 2);

    const colors = new Float32Array(totalVerts * 3);
    this.snowGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const snowMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.03,
    });

    this.snowMesh = new THREE.Mesh(this.snowGeo, snowMat);
    this.snowMesh.receiveShadow = true;
    this.snowMesh.castShadow = false;
    this.group.add(this.snowMesh);

    // Precompute road layout & zones
    this.classifyVillageLayout();
    this.resetSnow(0.78);
  }

  private createCobbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Warm wet dark slate mortar base
    ctx.fillStyle = '#383d47';
    ctx.fillRect(0, 0, 512, 512);

    const rows = 16;
    const cols = 12;
    const cellW = 512 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cellW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cellW + offset + 2;
        const y = r * cellH + 2;
        const shade = 74 + Math.floor(Math.random() * 26);
        const warm = Math.floor(Math.random() * 14);
        ctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.4)}, ${shade - 4})`;
        ctx.beginPath();
        ctx.roundRect(x, y, cellW - 4, cellH - 4, 5);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.anisotropy = maxAnisotropy;
    return tex;
  }

  private classifyVillageLayout(): void {
    const pos = this.snowGeo.attributes.position;
    this.totalRoadCells = 0;
    this.zoneRoadCounts.fill(0);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);

      // Cross streets + ring loop + central hearth plaza + cabin driveways
      const onMainNS = Math.abs(x) <= 2.9 && Math.abs(z) <= 16.5;
      const onMainEW = Math.abs(z) <= 2.9 && Math.abs(x) <= 16.5;
      const onPlaza = Math.hypot(x, z) <= 5.6 && Math.hypot(x, z) >= 1.9;
      const onOuterLoop =
        (Math.abs(Math.abs(x) - 10.5) <= 2.0 && Math.abs(z) <= 12.5) ||
        (Math.abs(Math.abs(z) - 10.5) <= 2.0 && Math.abs(x) <= 12.5);

      const road = onMainNS || onMainEW || onPlaza || onOuterLoop;
      this.isRoad[i] = road ? 1 : 0;

      if (road) {
        this.totalRoadCells++;
        for (let zi = 0; zi < ZONE_DEFS.length; zi++) {
          const zd = ZONE_DEFS[zi];
          if (x >= zd.minX && x <= zd.maxX && z >= zd.minZ && z <= zd.maxZ) {
            this.zoneIndex[i] = zi;
            this.zoneRoadCounts[zi]++;
            break;
          }
        }
      }
    }
  }

  public resetSnow(initialDepth = 0.78): void {
    const pos = this.snowGeo.attributes.position;
    this.zoneBonusAwarded.fill(false);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const wave = Math.sin(x * 0.45) * Math.cos(z * 0.4) * 0.14;

      if (this.isRoad[i]) {
        // Keep central hearth circle slightly melted/warm right around the bonfire
        const dCenter = Math.hypot(x, z);
        if (dCenter < 2.2) {
          this.depth[i] = 0;
        } else {
          this.depth[i] = THREE.MathUtils.clamp(initialDepth + wave, 0.35, 1.0);
        }
      } else {
        // Lawns/banks start thicker
        this.depth[i] = THREE.MathUtils.clamp(0.95 + wave, 0.6, 1.25);
      }
    }
    this.syncGeometry();
  }

  private worldToGrid(val: number): number {
    const norm = (val + this.playableSize * 0.5) / this.playableSize;
    return Math.round(THREE.MathUtils.clamp(norm, 0, 1) * this.gridRes);
  }

  /**
   * Sweeps snow beneath the plow blade, builds side berms, and returns displaced volume & resistance.
   */
  public plowSnow(
    worldX: number,
    worldZ: number,
    fwdX: number,
    fwdZ: number,
    bladeHalfWidth: number,
    pushStrength: number,
  ): { clearedAmount: number; roadClearedAmount: number; resistance: number } {
    const stride = this.gridRes + 1;
    const cellSize = this.playableSize / this.gridRes;

    // Blade sits slightly ahead of vehicle center
    const bx = worldX + fwdX * 1.45;
    const bz = worldZ + fwdZ * 1.45;

    const searchRadius = bladeHalfWidth + 0.55;
    const minGX = Math.max(0, this.worldToGrid(bx - searchRadius));
    const maxGX = Math.min(this.gridRes, this.worldToGrid(bx + searchRadius));
    const minGZ = Math.max(0, this.worldToGrid(bz - searchRadius));
    const maxGZ = Math.min(this.gridRes, this.worldToGrid(bz + searchRadius));

    // Right vector for lateral snow berm push
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let clearedAmount = 0;
    let roadClearedAmount = 0;
    let resistance = 0;
    let touched = false;

    for (let gz = minGZ; gz <= maxGZ; gz++) {
      const cz = -this.playableSize * 0.5 + gz * cellSize;
      for (let gx = minGX; gx <= maxGX; gx++) {
        const cx = -this.playableSize * 0.5 + gx * cellSize;
        const dx = cx - bx;
        const dz = cz - bz;

        // Project into blade local coordinates
        const alongFwd = dx * fwdX + dz * fwdZ;
        const alongSide = dx * rightX + dz * rightZ;

        if (Math.abs(alongFwd) <= 0.72 && Math.abs(alongSide) <= bladeHalfWidth) {
          const idx = gz * stride + gx;
          const cur = this.depth[idx];
          if (cur > 0.02) {
            const remove = Math.min(cur, cur * (0.68 + pushStrength * 0.25));
            this.depth[idx] = cur - remove < 0.08 ? 0 : cur - remove;
            clearedAmount += remove;
            if (this.isRoad[idx]) roadClearedAmount += remove;
            resistance += cur;
            touched = true;

            // Push ~38% of removed snow sideways into outer berm cells
            const sideSign = alongSide >= 0 ? 1 : -1;
            const bermWorldX = cx + rightX * sideSign * (bladeHalfWidth * 0.65) + fwdX * 0.35;
            const bermWorldZ = cz + rightZ * sideSign * (bladeHalfWidth * 0.65) + fwdZ * 0.35;
            const bgx = this.worldToGrid(bermWorldX);
            const bgz = this.worldToGrid(bermWorldZ);
            const bIdx = bgz * stride + bgx;
            if (bIdx !== idx && this.depth[bIdx] < 1.35) {
              this.depth[bIdx] = Math.min(1.35, this.depth[bIdx] + remove * 0.28);
            }
          }
        }
      }
    }

    if (touched) {
      this.syncGeometry();
    }

    return {
      clearedAmount,
      roadClearedAmount,
      resistance: Math.min(1, resistance * 0.08),
    };
  }

  /**
   * Weather snow accumulation: gently refills snow across the village.
   */
  public accumulateSnow(amount: number): void {
    if (amount <= 0) return;
    const pos = this.snowGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Hearth bonfire melts snow within 2.5m radius
      if (Math.hypot(x, z) < 2.5) continue;

      const cap = this.isRoad[i] ? 0.92 : 1.25;
      if (this.depth[i] < cap) {
        this.depth[i] = Math.min(cap, this.depth[i] + amount);
      }
    }
    this.syncGeometry();
  }

  private syncGeometry(): void {
    const pos = this.snowGeo.attributes.position;
    const col = this.snowGeo.attributes.color;

    for (let i = 0; i < pos.count; i++) {
      const d = this.depth[i];
      if (d <= 0.01) {
        // Sink cleanly below cobblestone plane so cleared road shows crisply
        pos.setY(i, -0.045);
        col.setXYZ(i, 0.72, 0.8, 0.9);
      } else {
        pos.setY(i, 0.015 + d * 0.34);
        // Subtle cool blue in deep drifts, warm ivory snow on top
        const t = Math.min(1, d / 1.15);
        const r = THREE.MathUtils.lerp(0.84, 0.96, t);
        const g = THREE.MathUtils.lerp(0.9, 0.97, t);
        const b = THREE.MathUtils.lerp(0.97, 1.0, t);
        col.setXYZ(i, r, g, b);
      }
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.snowGeo.computeVertexNormals();
  }

  public getProgressStats(): { roadClearedPct: number; zones: ZoneStatus[]; newlyClearedZones: string[] } {
    let clearedRoad = 0;
    const zoneClearedCounts = new Array(ZONE_DEFS.length).fill(0);

    for (let i = 0; i < this.depth.length; i++) {
      if (this.isRoad[i] && this.depth[i] <= 0.14) {
        clearedRoad++;
        const zi = this.zoneIndex[i];
        if (zi >= 0) zoneClearedCounts[zi]++;
      }
    }

    const roadClearedPct =
      this.totalRoadCells > 0 ? Math.round((clearedRoad / this.totalRoadCells) * 100) : 0;

    const newlyClearedZones: string[] = [];
    const zones: ZoneStatus[] = ZONE_DEFS.map((zd, idx) => {
      const total = this.zoneRoadCounts[idx] || 1;
      const pct = Math.min(100, Math.round((zoneClearedCounts[idx] / total) * 100));
      const isCleared = pct >= 84;
      if (isCleared && !this.zoneBonusAwarded[idx]) {
        this.zoneBonusAwarded[idx] = true;
        newlyClearedZones.push(zd.name);
      }
      return {
        id: zd.id,
        name: zd.name,
        clearedPct: pct,
        isCleared,
        bonusAwarded: this.zoneBonusAwarded[idx],
      };
    });

    return { roadClearedPct, zones, newlyClearedZones };
  }

  public addObstacle(cx: number, cz: number, halfW: number, halfD: number): void {
    this.obstacles.push({
      minX: cx - halfW,
      maxX: cx + halfW,
      minZ: cz - halfD,
      maxZ: cz + halfD,
    });
  }

  public resolveCollisions(x: number, z: number, radius: number): { x: number; z: number } {
    let nx = THREE.MathUtils.clamp(x, -17.4, 17.4);
    let nz = THREE.MathUtils.clamp(z, -17.4, 17.4);

    for (const box of this.obstacles) {
      const closestX = THREE.MathUtils.clamp(nx, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(nz, box.minZ, box.maxZ);
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    return { x: nx, z: nz };
  }
}
