import * as THREE from 'three';
import { PlowSkin } from './types';

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12, 20, 36, 0.55)');
  grad.addColorStop(0.6, 'rgba(12, 20, 36, 0.25)');
  grad.addColorStop(1, 'rgba(12, 20, 36, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PlowModel {
  public readonly root: THREE.Group;
  private readonly suspensionGroup: THREE.Group;
  private readonly bladeGroup: THREE.Group;
  private readonly frontWheelPivots: THREE.Group[] = [];
  private readonly wheelMeshes: THREE.Mesh[] = [];
  private readonly headLights: THREE.SpotLight[] = [];
  private readonly headLightTargets: THREE.Object3D[] = [];

  // Materials updated dynamically by skins
  private readonly bodyMat: THREE.MeshPhysicalMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly bladeMat: THREE.MeshStandardMaterial;
  private readonly bedMat: THREE.MeshStandardMaterial;
  private readonly beaconMat: THREE.MeshStandardMaterial;
  private readonly headLensMat: THREE.MeshStandardMaterial;

  private wheelSpinAngle = 0;

  constructor(skin: PlowSkin, isPlayerTwo = false) {
    this.root = new THREE.Group();
    this.suspensionGroup = new THREE.Group();
    this.root.add(this.suspensionGroup);

    // 1. Soft radial contact shadow grounded at y=0.015
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 3.6),
      new THREE.MeshBasicMaterial({
        map: createRadialShadowTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.015;
    this.root.add(shadowPlane);

    // Materials with calibrated PBR roughness/metalness contrast
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: skin.bodyHex,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: skin.trimHex,
      roughness: 0.22,
      metalness: 0.85,
    });
    this.bladeMat = new THREE.MeshStandardMaterial({
      color: skin.bladeHex,
      roughness: 0.32,
      metalness: 0.65,
    });
    this.bedMat = new THREE.MeshStandardMaterial({
      color: skin.bedHex,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.beaconMat = new THREE.MeshStandardMaterial({
      color: skin.beaconHex,
      emissive: skin.beaconHex,
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.1,
    });
    this.headLensMat = new THREE.MeshStandardMaterial({
      color: '#fff6dc',
      emissive: '#ffdf9e',
      emissiveIntensity: 1.2,
      roughness: 0.15,
      metalness: 0.1,
    });

    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#252b34',
      roughness: 0.62,
      metalness: 0.45,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#1b2b3d',
      roughness: 0.08,
      metalness: 0.25,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#1a1d22',
      roughness: 0.88,
      metalness: 0.05,
    });

    // 2. Chassis frame & rear bumper
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 2.25), chassisMat);
    chassis.position.set(0, 0.36, -0.05);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.suspensionGroup.add(chassis);

    // 3. Rear utility bed & salt spreader hopper
    const bedBase = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.42, 1.05), this.bedMat);
    bedBase.position.set(0, 0.68, -0.62);
    bedBase.castShadow = true;
    bedBase.receiveShadow = true;
    this.suspensionGroup.add(bedBase);

    const spreaderCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.24, 0.34, 8),
      chassisMat,
    );
    spreaderCone.position.set(0, 0.94, -0.78);
    spreaderCone.castShadow = true;
    this.suspensionGroup.add(spreaderCone);

    // Player 2 gets a subtle warm cream roof stripe / lantern marker to distinguish in co-op
    if (isPlayerTwo) {
      const p2Stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.06, 1.08),
        new THREE.MeshStandardMaterial({ color: '#f4e3c1', roughness: 0.4, metalness: 0.1 }),
      );
      p2Stripe.position.set(0, 0.9, -0.62);
      this.suspensionGroup.add(p2Stripe);
    }

    // 4. Main cab body & engine hood (Extruded profile for beveled silhouette)
    const cabShape = new THREE.Shape();
    cabShape.moveTo(-0.55, 0);
    cabShape.lineTo(0.62, 0);
    cabShape.lineTo(0.62, 0.46);
    cabShape.lineTo(0.24, 0.52);
    cabShape.lineTo(0.08, 0.96);
    cabShape.lineTo(-0.55, 0.96);
    cabShape.closePath();

    const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
      depth: 1.12,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    cabGeo.center();
    // Rotate so +Z is forward
    cabGeo.rotateY(-Math.PI / 2);

    const cabMesh = new THREE.Mesh(cabGeo, this.bodyMat);
    cabMesh.position.set(0, 0.92, 0.36);
    cabMesh.castShadow = true;
    cabMesh.receiveShadow = true;
    this.suspensionGroup.add(cabMesh);

    // 5. Recessed windshield & side windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.36, 0.14), glassMat);
    windshield.position.set(0, 1.16, 0.52);
    windshield.rotation.x = -0.35;
    this.suspensionGroup.add(windshield);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.3, 0.52), glassMat);
    sideGlass.position.set(0, 1.16, 0.12);
    this.suspensionGroup.add(sideGlass);

    // 6. Front grille & trim bar
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.3, 0.08), this.trimMat);
    grille.position.set(0, 0.68, 1.0);
    this.suspensionGroup.add(grille);

    // 7. Roof rack & glowing amber beacon
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.45), this.trimMat);
    roofRack.position.set(0, 1.46, 0.15);
    this.suspensionGroup.add(roofRack);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 12), this.beaconMat);
    beacon.position.set(0, 1.56, 0.15);
    this.suspensionGroup.add(beacon);

    // 8. Dual Headlights + real SpotLights cutting through night snow
    const headlightOffsets = [-0.42, 0.42];
    headlightOffsets.forEach((hx) => {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), this.headLensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(hx, 0.72, 1.01);
      this.suspensionGroup.add(lens);

      const spot = new THREE.SpotLight('#ffe3ad', 0, 14, Math.PI / 4.8, 0.55, 1.3);
      spot.position.set(hx, 0.85, 0.95);
      spot.castShadow = false;
      const target = new THREE.Object3D();
      target.position.set(hx * 0.7, 0.05, 6.2);
      this.suspensionGroup.add(spot);
      this.suspensionGroup.add(target);
      spot.target = target;
      this.headLights.push(spot);
      this.headLightTargets.push(target);
    });

    // 9. Four Chunky Winter Tires with metallic hubs
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.26, 10);
    hubGeo.rotateZ(Math.PI / 2);

    const wheelPositions: Array<[number, number, number, boolean]> = [
      [-0.64, 0.32, 0.65, true],
      [0.64, 0.32, 0.65, true],
      [-0.64, 0.32, -0.68, false],
      [0.64, 0.32, -0.68, false],
    ];

    wheelPositions.forEach(([wx, wy, wz, isFront]) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, this.trimMat);
      tire.add(hub);
      pivot.add(tire);
      this.root.add(pivot);
      this.wheelMeshes.push(tire);
      if (isFront) this.frontWheelPivots.push(pivot);
    });

    // 10. Articulated Curved V-Plow Blade + Hydraulic Arms
    this.bladeGroup = new THREE.Group();
    this.bladeGroup.position.set(0, 0.34, 1.32);

    // Hydraulic arms
    [-0.36, 0.36].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.45), this.trimMat);
      arm.position.set(ax, 0.02, -0.18);
      this.bladeGroup.add(arm);
    });

    // Curved steel V-blade wings
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.1), this.bladeMat);
    leftWing.position.set(-0.42, 0.04, 0.08);
    leftWing.rotation.y = 0.24;
    leftWing.castShadow = true;
    leftWing.receiveShadow = true;
    this.bladeGroup.add(leftWing);

    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.1), this.bladeMat);
    rightWing.position.set(0.42, 0.04, 0.08);
    rightWing.rotation.y = -0.24;
    rightWing.castShadow = true;
    rightWing.receiveShadow = true;
    this.bladeGroup.add(rightWing);

    // Center V-spine & heavy rubber wear edge
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.58, 8), this.trimMat);
    spine.position.set(0, 0.04, 0.18);
    this.bladeGroup.add(spine);

    const wearEdge = new THREE.Mesh(
      new THREE.BoxGeometry(1.76, 0.08, 0.12),
      chassisMat,
    );
    wearEdge.position.set(0, -0.22, 0.08);
    this.bladeGroup.add(wearEdge);

    this.suspensionGroup.add(this.bladeGroup);
  }

  public updateSkin(skin: PlowSkin): void {
    this.bodyMat.color.set(skin.bodyHex);
    this.trimMat.color.set(skin.trimHex);
    this.bladeMat.color.set(skin.bladeHex);
    this.bedMat.color.set(skin.bedHex);
    this.beaconMat.color.set(skin.beaconHex);
    this.beaconMat.emissive.set(skin.beaconHex);
  }

  public setBladeWidthScale(scale: number): void {
    this.bladeGroup.scale.set(scale, 1, 1);
  }

  public updateMotionVisuals(
    forwardDistance: number,
    steerInput: number,
    pitch: number,
    roll: number,
    beaconPulse: number,
  ): void {
    this.wheelSpinAngle += forwardDistance / 0.32;
    for (const wheel of this.wheelMeshes) {
      wheel.rotation.x = this.wheelSpinAngle;
    }
    const targetSteer = steerInput * 0.42;
    for (const pivot of this.frontWheelPivots) {
      pivot.rotation.y = targetSteer;
    }
    this.suspensionGroup.rotation.x = pitch;
    this.suspensionGroup.rotation.z = roll;
    this.beaconMat.emissiveIntensity = 0.8 + beaconPulse * 0.9;
  }

  public setHeadlights(nightFactor: number): void {
    // Headlights gently glow during dusk and shine brightly at night
    const intensity = nightFactor * 26;
    for (const spot of this.headLights) {
      spot.intensity = intensity;
    }
    this.headLensMat.emissiveIntensity = 0.45 + nightFactor * 1.4;
  }
}
