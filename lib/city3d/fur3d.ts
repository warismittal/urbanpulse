/**
 * Real-time fur and hair by shell texturing (the technique games use for
 * fur): the surface is drawn again as a stack of thin shells pushed out along
 * the normal, and each shell keeps only the pixels that lie inside a strand at
 * that height. Strands taper towards the tips, droop under gravity, are
 * darker at the roots (self-shadowing) and lighter at the tips; each vertex
 * carries its own fur length (0 = bare: nose, eyes, paw pads).
 *
 * All shells of a mesh draw as one instanced call.
 */
import * as THREE from "three";

export interface FurOpts {
  /** Shell count (more = denser, smoother fur). */
  shells: number;
  /** Strands per metre (higher = finer). */
  density: number;
  /** How far the tips sag, as a fraction of the length. */
  gravity?: number;
  /** Strand thickness at the root, 0–0.5 of a cell. */
  thickness?: number;
  /** Curl: twists strands as they grow (hair, poodles). */
  curl?: number;
  /**
   * Strands as long fibres instead of dots: cells stretched along the way hair falls (back and
   * down over the head), 1 = off, 0.15 = long streaks.
   */
  streak?: number;
}

/** Per-vertex fur length in metres (attribute "fur"). */
export function setFur(g: THREE.BufferGeometry, len: number) {
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n).fill(len);
  g.setAttribute("fur", new THREE.BufferAttribute(a, 1));
  return g;
}

/** Merge non-indexed parts keeping the named attributes (missing ones filled with `fill`). */
export function mergeAttrs(parts: THREE.BufferGeometry[], attrs: Record<string, { size: number; fill: number }>) {
  let n = 0;
  for (const p of parts) n += p.getAttribute("position").count;
  const out = new THREE.BufferGeometry();
  for (const [name, { size, fill }] of Object.entries(attrs)) {
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const p0 of parts) {
      const p = p0.index ? p0.toNonIndexed() : p0;
      if (name === "normal" && !p.getAttribute("normal")) p.computeVertexNormals();
      const a = p.getAttribute(name);
      const k = p.getAttribute("position").count * size;
      if (a && a.itemSize === size) arr.set(a.array as Float32Array, o);
      else arr.fill(fill, o, o + k);
      o += k;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}

const CACHE = new Map<string, THREE.MeshStandardMaterial>();

/** Shell material (vertex colours give the coat; the "fur" attribute the length). */
export function furMaterial(o: FurOpts) {
  const key = JSON.stringify(o);
  const hit = CACHE.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const g = (o.gravity ?? 0.35).toFixed(3), th = (o.thickness ?? 0.42).toFixed(3), curl = (o.curl ?? 0).toFixed(3);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float fur;
varying float vLayer;
varying vec3 vLoc;
varying float vFur;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float layer = (float(gl_InstanceID) + 1.0) / ${o.shells.toFixed(1)};
vLayer = layer;
vFur = fur;
vLoc = position;
transformed += normalize(objectNormal) * fur * layer;
transformed.y -= fur * ${g} * layer * layer;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vLayer;
varying vec3 vLoc;
varying float vFur;
float strandTone = 0.5;
float fh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
{
  if (vFur <= 0.0001) discard;
  vec3 q = vLoc * ${o.density.toFixed(1)};
  ${o.streak && o.streak < 1 ? `{
    // Hair falls back from the hairline and down the sides: squash the cells along that flow so
    // each strand is a long, separate fibre (with a slight wave), not a speckle.
    vec3 fd = normalize(vec3(vLoc.x * 3.0, -0.55 - max(0.0, -vLoc.z) * 6.0, -1.0));
    float along = dot(q, fd);
    q += fd * along * (${o.streak.toFixed(3)} - 1.0);
    q.x += sin(along * 0.9) * 0.35;
  }` : ""}
  float tw = ${curl} * vLayer * 6.2831;
  q.xz = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * q.xz;
  vec3 cell = floor(q);
  vec3 f = fract(q) - 0.5;
  vec3 jit = vec3(fh(cell), fh(cell + 17.3), fh(cell + 41.9)) - 0.5;
  float d = length(f - jit * 0.45);
  float len = 0.55 + 0.45 * fh(cell + 5.1);
  if (vLayer > len || d > ${th} * (1.0 - vLayer / len)) discard;
  strandTone = fh(cell + 3.7);
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
diffuseColor.rgb *= mix(0.5, 1.12, vLayer) * mix(0.78, 1.22, strandTone); // each strand its own shade`,
      );
  };
  m.customProgramCacheKey = () => "fur" + key;
  CACHE.set(key, m);
  return m;
}

/** The shell stack for a geometry that has "fur" and "color" attributes. */
export function furShells(geo: THREE.BufferGeometry, o: FurOpts) {
  const mesh = new THREE.InstancedMesh(geo, furMaterial(o), o.shells);
  const id = new THREE.Matrix4();
  for (let i = 0; i < o.shells; i++) mesh.setMatrixAt(i, id);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}
