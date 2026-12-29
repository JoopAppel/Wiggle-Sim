import * as THREE from 'three';

/**
 * Scale-invariant, unconditionally stable 3D spring-bone solver inspired by Wiggle for Three.js.
 * Supports single chains (e.g. banana) as well as multi-limb humanoid/FBX/GLB rigs
 * with arbitrary rest rotations and non-unit armature scales.
 */
export class WiggleBone {
  constructor(targetBone, options = {}) {
    this.target = targetBone;
    this.parent = targetBone.parent;

    this.stiffness = options.stiffness ?? 600;
    this.damping = options.damping ?? 22;
    this.maxAngle = options.maxAngle ?? 0.85; // radians per joint

    this.originPosition = targetBone.position.clone();
    this.localLength = this.originPosition.length();
    this.restDir =
      this.localLength > 1e-6
        ? this.originPosition.clone().divideScalar(this.localLength)
        : new THREE.Vector3(0, 1, 0);

    this.currentPos = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.initialized = false;

    // Reusable scratch math objects (zero per-frame allocations)
    this._goalPos = new THREE.Vector3();
    this._parentWorldPos = new THREE.Vector3();
    this._invParentMatrix = new THREE.Matrix4();
    this._localCurrent = new THREE.Vector3();
    this._localDir = new THREE.Vector3();
    this._deltaQuat = new THREE.Quaternion();
    this._rotAxis = new THREE.Vector3();
  }

  reset() {
    this.target.updateWorldMatrix(true, false);
    this.target.getWorldPosition(this.currentPos);
    this.velocity.set(0, 0, 0);
    this.initialized = true;
  }

  update(dt) {
    if (!this.parent || this.localLength < 1e-5) return;

    this.parent.updateMatrixWorld(true);

    // Goal world position of this child bone based on parent's current transform
    this._goalPos.copy(this.originPosition).applyMatrix4(this.parent.matrixWorld);
    this._parentWorldPos.setFromMatrixPosition(this.parent.matrixWorld);
    const worldBoneLength = this._goalPos.distanceTo(this._parentWorldPos);
    if (worldBoneLength < 1e-5) return;

    if (!this.initialized) {
      this.currentPos.copy(this._goalPos);
      this.velocity.set(0, 0, 0);
      this.initialized = true;
      return;
    }

    // Sub-stepped implicit Euler spring integration (unconditionally stable for any k, c)
    const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
    const substeps = 4;
    const h = clampedDt / substeps;
    const k = this.stiffness;
    const c = this.damping;
    const denom = 1 + h * c + h * h * k;

    for (let s = 0; s < substeps; s++) {
      const dx = this._goalPos.x - this.currentPos.x;
      const dy = this._goalPos.y - this.currentPos.y;
      const dz = this._goalPos.z - this.currentPos.z;

      this.velocity.x = (this.velocity.x + h * k * dx) / denom;
      this.velocity.y = (this.velocity.y + h * k * dy) / denom;
      this.velocity.z = (this.velocity.z + h * k * dz) / denom;

      this.currentPos.x += h * this.velocity.x;
      this.currentPos.y += h * this.velocity.y;
      this.currentPos.z += h * this.velocity.z;
    }

    // Clamp reach proportionally to world-space bone length (scale-invariant!)
    const offset = this._localCurrent.copy(this.currentPos).sub(this._parentWorldPos);
    const dist = offset.length();
    const maxReach = worldBoneLength * 1.65;
    if (dist > maxReach) {
      offset.multiplyScalar(maxReach / dist);
      this.currentPos.copy(this._parentWorldPos).add(offset);
    }

    // Transform simulated world position into parent's local space
    this._invParentMatrix.copy(this.parent.matrixWorld).invert();
    this._localCurrent.copy(this.currentPos).applyMatrix4(this._invParentMatrix);
    if (this._localCurrent.lengthSq() < 1e-8) return;

    this._localDir.copy(this._localCurrent).normalize();

    // Rotate parent bone from restDir -> localDir, bounded by maxAngle
    const dot = Math.max(-1, Math.min(1, this.restDir.dot(this._localDir)));
    const rawAngle = Math.acos(dot);

    if (rawAngle > 1e-5) {
      this._rotAxis.crossVectors(this.restDir, this._localDir);
      const axisLen = this._rotAxis.length();
      if (axisLen > 1e-6) {
        this._rotAxis.divideScalar(axisLen);
        const clampedAngle = Math.min(rawAngle, this.maxAngle);
        this._deltaQuat.setFromAxisAngle(this._rotAxis, clampedAngle);
        this.parent.quaternion.multiply(this._deltaQuat);
        this.parent.updateMatrixWorld(true);
      }
    }
  }
}
