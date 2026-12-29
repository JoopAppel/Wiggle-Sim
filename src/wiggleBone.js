import * as THREE from '../vendor/three.module.min.js';

/**
 * Unconditionally stable 3D spring-bone solver inspired by Wiggle for Three.js.
 * Tracks each child bone's world position with a sub-stepped implicit damped spring
 * and rotates its parent bone toward the spring-lagged direction without stretching.
 */
export class WiggleBone {
  constructor(targetBone, options = {}) {
    this.target = targetBone;
    this.parent = targetBone.parent;

    this.stiffness = options.stiffness ?? 600;
    this.damping = options.damping ?? 22;
    this.maxAngle = options.maxAngle ?? 0.9; // radians per joint

    this.originPosition = targetBone.position.clone();
    this.boneLength = this.originPosition.length();
    this.restDir = this.originPosition.clone().normalize();

    this.currentPos = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.initialized = false;

    // Reusable scratch math objects (zero GC churn per frame)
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
    if (!this.parent || this.boneLength < 1e-5) return;

    this.parent.updateMatrixWorld(true);

    // Goal world position of this child bone based on parent's current transform
    this._goalPos.copy(this.originPosition).applyMatrix4(this.parent.matrixWorld);

    if (!this.initialized) {
      this.currentPos.copy(this._goalPos);
      this.velocity.set(0, 0, 0);
      this.initialized = true;
      return;
    }

    // Clamp dt and integrate with 4 implicit Euler substeps (unconditionally stable for any k, c)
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

    // Keep currentPos within a sane radius around parent so ultra-fast whips stay snappy
    this._parentWorldPos.setFromMatrixPosition(this.parent.matrixWorld);
    const offset = this._localCurrent.copy(this.currentPos).sub(this._parentWorldPos);
    const dist = offset.length();
    const maxReach = this.boneLength * 1.65;
    if (dist > maxReach) {
      offset.multiplyScalar(maxReach / dist);
      this.currentPos.copy(this._parentWorldPos).add(offset);
    }

    // Transform simulated world position into parent's local space
    this._invParentMatrix.copy(this.parent.matrixWorld).invert();
    this._localCurrent.copy(this.currentPos).applyMatrix4(this._invParentMatrix);
    if (this._localCurrent.lengthSq() < 1e-8) return;

    this._localDir.copy(this._localCurrent).normalize();

    // Compute bounded rotation from restDir -> localDir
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
