// Camera: OrbitControls, smooth focus tweens, Day/Sunset/Night lighting.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const THEMES = {
  day: {
    bg: 0x1b2a45,
    fog: 0x1b2a45,
    hemiSky: 0xbfd9ff,
    hemiGround: 0x334155,
    hemi: 0.95,
    sunColor: 0xfff3d6,
    sun: 1.7,
    sunPos: [18, 30, 12],
  },
  sunset: {
    bg: 0x241428,
    fog: 0x241428,
    hemiSky: 0xffb37a,
    hemiGround: 0x3b2a4a,
    hemi: 0.6,
    sunColor: 0xff9e57,
    sun: 1.25,
    sunPos: [-22, 12, 18],
  },
  night: {
    bg: 0x070b14,
    fog: 0x070b14,
    hemiSky: 0x3b82f6,
    hemiGround: 0x0f172a,
    hemi: 0.45,
    sunColor: 0x9db8ff,
    sun: 0.85,
    sunPos: [14, 26, -10],
  },
};

export class CameraRig {
  constructor(canvas, scene, { reducedMotion, lowPower }) {
    this.scene = scene;
    this.reducedMotion = reducedMotion;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    // Base framing fits a wide desktop view; narrow (portrait/mobile)
    // viewports shrink the horizontal field of view, so home/focus
    // distances scale up — otherwise the right edge of the office is
    // cropped at 390px (cosmetic, Tester G7).
    this.baseHomePos = new THREE.Vector3(26, 24, 33);
    this.homePos = this.baseHomePos.clone();
    this.homeTarget = new THREE.Vector3(0, 0, 0);
    this.camera.position.copy(this.homePos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(this.homeTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 70;

    this.hemi = new THREE.HemisphereLight(0x3b82f6, 0x0f172a, 0.45);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0x9db8ff, 0.85);
    this.sun.position.set(14, 26, -10);
    this.sun.castShadow = !lowPower;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -26;
    this.sun.shadow.camera.right = 26;
    this.sun.shadow.camera.top = 26;
    this.sun.shadow.camera.bottom = -26;
    scene.add(this.sun);
    scene.add(new THREE.AmbientLight(0x223044, 0.5));

    this.tween = null;
    this.setTheme("night");
  }

  /** Distance multiplier so the whole office fits narrow viewports. */
  fitScale() {
    const a = this.camera.aspect || 1;
    if (a >= 1.2) return 1;
    if (a >= 1) return 1.1;
    return Math.min(2.0, 1.25 / a);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const oldHome = this.homePos.clone();
    this.homePos.copy(this.baseHomePos).multiplyScalar(this.fitScale());
    // Still sitting at the (old) home framing — e.g. first layout after the
    // app unhides — so follow the new home instead of keeping a cropped view.
    // Once the user has orbited away, resizes never yank the camera.
    if (this.camera.position.distanceTo(oldHome) < 0.01) {
      this.camera.position.copy(this.homePos);
    }
  }

  reset() {
    this.flyTo(this.homePos, this.homeTarget);
  }

  focusRoom(room) {
    const target = new THREE.Vector3(room.x, 0, room.z);
    const dist = (Math.max(room.width, room.depth) * 1.5 + 6) * this.fitScale();
    const pos = new THREE.Vector3(room.x + dist * 0.55, dist * 0.75, room.z + dist * 0.62);
    this.flyTo(pos, target);
  }

  focusPoint(x, z) {
    const s = this.fitScale();
    const target = new THREE.Vector3(x, 0, z);
    const pos = new THREE.Vector3(x + 9 * s, 10 * s, z + 11 * s);
    this.flyTo(pos, target);
  }

  flyTo(pos, target) {
    if (this.reducedMotion) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: pos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      t: 0,
    };
  }

  setTheme(name) {
    const t = THEMES[name] ?? THEMES.night;
    this.scene.background = new THREE.Color(t.bg);
    this.scene.fog = new THREE.Fog(t.fog, 55, 110);
    this.hemi.color.setHex(t.hemiSky);
    this.hemi.groundColor.setHex(t.hemiGround);
    this.hemi.intensity = t.hemi;
    this.sun.color.setHex(t.sunColor);
    this.sun.intensity = t.sun;
    this.sun.position.set(...t.sunPos);
  }

  update(dt) {
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt / 0.9;
      const k = tw.t >= 1 ? 1 : 1 - Math.pow(1 - tw.t, 3);
      this.camera.position.lerpVectors(tw.fromPos, tw.toPos, k);
      this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, k);
      if (tw.t >= 1) this.tween = null;
    }
    this.controls.update();
  }
}
