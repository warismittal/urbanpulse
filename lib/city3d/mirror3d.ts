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
  /** One reflection pass at a time (mirrors don't reflect each other's passes). */
  static rendering = false;
  static after: (() => void)[] = [];
  private rt: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private tm = new THREE.Matrix4();
  /** Only reflect when the viewer is within this distance (m). */
  range = 12;
  /**
   * The room the mirror hangs in (in its parent's space): it only reflects while the camera is
   * inside it — so walls between you and it never cost a second render of the city.
   */
  room: THREE.Box3 | null = null;
  private lastFrame = -1;
  private far: number;

  constructor(w: number, h: number, o: { tint?: string; res?: number; far?: number; room?: THREE.Box3 } = {}) {
    const res = o.res ?? 512;
    const rt = new THREE.WebGLRenderTarget(res, Math.max(64, Math.round((res * h) / w)), { samples: 4 });
    const tm = new THREE.Matrix4();
    const mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: rt.texture }, textureMatrix: { value: tm }, tint: { value: new THREE.Color(o.tint ?? "#eef3f5") } },
      vertexShader: `
uniform mat4 textureMatrix;
varying vec4 vUv;
varying vec2 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = textureMatrix * vec4(position, 1.0);
  vLocal = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `
uniform sampler2D tDiffuse;
uniform vec3 tint;
varying vec4 vUv;
varying vec2 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
#include <logdepthbuf_pars_fragment>
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = texture2DProj(tDiffuse, vUv).rgb;
  // Real silvered glass: about 90 % reflective with a faint green-grey cast, a little darker
  // when seen at a grazing angle, and the softest haze of smudges catching the light.
  vec3 V = normalize(cameraPosition - vWorld);
  float graze = 1.0 - abs(dot(V, vNormalW));
  float smudge = smoothstep(0.55, 0.9, n2(vLocal * 7.0)) * smoothstep(0.4, 0.8, n2(vLocal * 2.3 + 5.0));
  vec3 col = c * tint * (0.92 - 0.08 * graze * graze) + vec3(0.035) * smudge + vec3(0.012);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    super(new THREE.PlaneGeometry(w, h), mat);
    this.rt = rt;
    this.tm = tm;
    this.far = o.far ?? 16;
    this.room = o.room ?? null;
    this.name = "mirror";
    this.castShadow = false;
    this.receiveShadow = false;
    const P = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), R = new THREE.Matrix4();
    const view = new THREE.Vector3(), look = new THREE.Vector3(), target = new THREE.Vector3();
    const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
    let busy = false;
    const size = new THREE.Vector2();
    const local = new THREE.Vector3();
    this.onBeforeRender = (renderer, scene, camera) => {
      if (busy || Mirror.rendering) return;
      // At most once a frame (post-processing can draw the scene more than once).
      const frame = renderer.info.render.frame;
      if (frame === this.lastFrame) return;
      P.setFromMatrixPosition(this.matrixWorld);
      C.setFromMatrixPosition(camera.matrixWorld);
      if (P.distanceTo(C) > this.range) return;
      if (this.room && this.parent) {
        local.copy(C);
        this.parent.worldToLocal(local);
        if (!this.room.containsPoint(local)) return;
      }
      this.lastFrame = frame;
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
      // The reflection is sampled in screen space, so render it at (most of) the screen's
      // resolution: a sharp, natural image rather than a blurry, blocky one.
      renderer.getDrawingBufferSize(size);
      const tw = Math.min(1600, Math.round(size.x * 0.6)), th = Math.min(1600, Math.round(size.y * 0.6));
      if (Math.abs(this.rt.width - tw) > 16 || Math.abs(this.rt.height - th) > 16) this.rt.setSize(tw, th);
      busy = true;
      Mirror.rendering = true;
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
      Mirror.rendering = false;
    };
  }

  dispose() {
    this.rt.dispose();
    (this.material as THREE.Material).dispose();
    this.geometry.dispose();
  }
}
