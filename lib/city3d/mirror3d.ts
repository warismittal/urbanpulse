/**
 * Real mirrors: a plane that renders the scene again from the reflected camera into a texture
 * and shows it (the same method as three.js's Reflector, with an oblique near plane so nothing
 * behind the glass leaks in). To stay cheap a mirror only renders while the camera is in front
 * of it and close by, at a modest resolution, with a short far plane (the room, not the city).
 *
 * `Mirror.before` / `Mirror.after` hooks run round each reflection pass — the ride uses them to
 * show your head in the mirror even while you look through your own eyes.
 */
import * as THREE from "three";

export class Mirror extends THREE.Mesh {
  static before: (() => void)[] = [];
  static after: (() => void)[] = [];
  private rt: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private tm = new THREE.Matrix4();
  /** Only reflect when the viewer is within this distance (m). */
  range = 14;
  private far: number;

  constructor(w: number, h: number, o: { tint?: string; res?: number; far?: number } = {}) {
    const res = o.res ?? 512;
    const rt = new THREE.WebGLRenderTarget(res, Math.max(64, Math.round((res * h) / w)), { samples: 4 });
    const tm = new THREE.Matrix4();
    const mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: tm }, tint: { value: new THREE.Color(o.tint ?? "#eef3f5") } },
      vertexShader: `
uniform mat4 textureMatrix;
varying vec4 vUv;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = textureMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `
uniform sampler2D tDiffuse;
uniform vec3 tint;
varying vec4 vUv;
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec4 c = texture2DProj(tDiffuse, vUv);
  // A faint silvering tint and a touch of edge darkening, like real glass.
  vec2 e = abs(vUv.xy / vUv.w - 0.5);
  gl_FragColor = vec4(c.rgb * tint * (1.0 - 0.08 * smoothstep(0.38, 0.5, max(e.x, e.y))), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    super(new THREE.PlaneGeometry(w, h), mat);
    this.rt = rt;
    this.tm = tm;
    this.far = o.far ?? 40;
    this.name = "mirror";
    this.castShadow = false;
    this.receiveShadow = false;
    const P = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), R = new THREE.Matrix4();
    const view = new THREE.Vector3(), look = new THREE.Vector3(), target = new THREE.Vector3();
    const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
    let busy = false;
    this.onBeforeRender = (renderer, scene, camera) => {
      if (busy) return;
      P.setFromMatrixPosition(this.matrixWorld);
      C.setFromMatrixPosition(camera.matrixWorld);
      if (P.distanceTo(C) > this.range) return;
      R.extractRotation(this.matrixWorld);
      N.set(0, 0, 1).applyMatrix4(R);
      view.subVectors(P, C);
      if (view.dot(N) > 0) return; // looking at the back
      view.reflect(N).negate().add(P);
      R.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(R).add(C);
      target.subVectors(P, look).reflect(N).negate().add(P);
      const vc = this.cam;
      vc.position.copy(view);
      vc.up.set(0, 1, 0).applyMatrix4(R).reflect(N);
      vc.lookAt(target);
      vc.updateMatrixWorld();
      // Same lens as the viewer, shorter reach: a mirror shows the room.
      const pc = camera as THREE.PerspectiveCamera;
      vc.fov = pc.fov;
      vc.aspect = pc.aspect;
      vc.near = pc.near;
      vc.far = Math.min(pc.far, this.far);
      vc.updateProjectionMatrix();
      this.tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      this.tm.multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse).multiply(this.matrixWorld);
      // Oblique near plane on the mirror (nothing behind the glass).
      plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(vc.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = vc.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x;
      e[6] = clip.y;
      e[10] = clip.z + 1 - 0.003;
      e[14] = clip.w;
      busy = true;
      this.visible = false;
      for (const f of Mirror.before) f();
      const prevRT = renderer.getRenderTarget();
      const xr = renderer.xr.enabled, sh = renderer.shadowMap.autoUpdate;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.rt);
      renderer.state.buffers.depth.setMask(true);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, vc);
      renderer.xr.enabled = xr;
      renderer.shadowMap.autoUpdate = sh;
      renderer.setRenderTarget(prevRT);
      const vp = (camera as THREE.PerspectiveCamera & { viewport?: THREE.Vector4 }).viewport;
      if (vp !== undefined) renderer.state.viewport(vp);
      for (const f of Mirror.after) f();
      this.visible = true;
      busy = false;
    };
  }

  dispose() {
    this.rt.dispose();
    (this.material as THREE.Material).dispose();
    this.geometry.dispose();
  }
}
