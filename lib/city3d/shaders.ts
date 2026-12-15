import type * as THREE from "three";
/* Shader code recovered from the CapstoneConnect 3D scene. */

export const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww; // pin to the far plane: the sky never clips or z-fights
  }
`;

export const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uFog;
  uniform vec3 uSunGlow;
  uniform vec3 uSunDir;
  uniform float uGlowSize;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uZenith, pow(smoothstep(-0.02, 0.85, h), 0.6));
    col = mix(col, uFog, 1.0 - smoothstep(-0.03, 0.14, h));
    float s = max(dot(d, normalize(uSunDir)), 0.0);
    float halo = pow(s, mix(48.0, 4.0, uGlowSize)) * 0.6;
    float core = smoothstep(0.9994, 0.9998, s) * 1.4;
    float band = (1.0 - smoothstep(0.0, 0.35, abs(h))) * pow(s, 3.0) * 0.25;
    float glowFade = smoothstep(-0.04, 0.08, h);
    col += uSunGlow * (halo + band) * glowFade + mix(uSunGlow, vec3(1.0), 0.6) * core;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Patches a MeshStandardMaterial into animated water (river) or sea with surf (shore = true). */
export function waterPatch(shore: boolean) {
  return {
    vertex: (src: string) =>
      src
        .replace("#include <common>", "#include <common>\nvarying vec3 vWaterPos;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"),
    fragment: (src: string) =>
      (shore ? "#define WATER_SHORE\n" : "") +
      src
        .replace(
          "#include <common>",
          `#include <common>
        varying vec3 vWaterPos;
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform float uShimmer;
        uniform vec3 uSky;
        uniform vec3 uLagoon;
        uniform vec3 uFoam;
        uniform sampler2D uShore;
        uniform vec2 uFieldOrigin;
        uniform vec2 uFieldSize;
        uniform float uWaterline;
        uniform float uFlood;
        uniform float uNight;
        float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float wFbm(vec2 p) {
          float a = 0.5, s = 0.0;
          for (int i = 0; i < 4; i++) { s += a * wNoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
          return s;
        }
        vec2 waveSlope(vec2 p, vec2 dir, float len, float amp, float speed) {
          float k = 6.2831853 / len;
          return dir * (amp * k * cos(dot(dir, p) * k - uTime * speed * k));
        }`
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        vec2 wp = vWaterPos.xz;
        float broad = sin(wp.x * 0.021 + uTime * 0.12) * sin(wp.y * 0.017 - uTime * 0.09);
        vec3 waterColor = mix(uDeep, uShallow, 0.22 + 0.08 * broad);
        float flowStreak = 0.0;
        float riverMouth = 0.0;
        float seaAlpha = 1.0;
        #ifndef WATER_SHORE
          // Towards the mouth the current slackens and the colour eases into the sea's.
          riverMouth = 1.0 - smoothstep(-171.0, -138.0, wp.y);
          vec3 baseWater = waterColor;
          // River: flowing current — stretched fbm drifting downstream, with foam streaks.
          vec2 fp = vec2(wp.x * 0.09, wp.y * 0.035 - uTime * 0.22);
          float n1 = wFbm(fp);
          float n2 = wFbm(fp * 2.3 + vec2(0.0, -uTime * 0.15));
          flowStreak = smoothstep(0.6, 0.8, n1 * 0.6 + n2 * 0.5) * (1.0 - riverMouth * 0.85);
          waterColor = mix(waterColor, uShallow * 1.2, clamp((n1 - 0.45) * 0.45, 0.0, 0.3) * (1.0 - riverMouth));
          waterColor = mix(waterColor, uFoam, flowStreak * 0.16);
          // Same lake-blue as the open water so the river and the bay read as one body.
          waterColor = mix(waterColor, uLagoon, 0.32);
          waterColor = mix(waterColor, mix(baseWater, uLagoon, 0.62), riverMouth * 0.8);
        #endif
        // Flood: silty brown water.
        waterColor = mix(waterColor, vec3(0.42, 0.36, 0.25), uFlood * 0.55);
        #ifdef WATER_SHORE
          vec2 fuv = (wp - uFieldOrigin) / uFieldSize;
          bool inField = all(greaterThan(fuv, vec2(0.0))) && all(lessThan(fuv, vec2(1.0)));
          float shoreDist = inField ? texture2D(uShore, fuv).r * 127.5 : 127.5;
          float beyond = shoreDist - uWaterline;
          // Clear shallows: the sand shows through near the beach.
          seaAlpha = inField ? mix(0.38, 1.0, smoothstep(-0.5, 16.0, beyond)) : 1.0;
          waterColor = mix(waterColor, uLagoon, 0.32 + (1.0 - smoothstep(0.0, 45.0, beyond)) * 0.4);
          float breakup = 0.55 + 0.45 * sin(wp.x * 0.23 + uTime * 0.6) * sin(wp.y * 0.19 - uTime * 0.5);
          float edge = 1.0 - smoothstep(0.0, 1.6, beyond);
          float rollIn = 7.0 * (1.0 - fract(uTime * 0.14 + 0.02 * (wp.x + wp.y)));
          float swash = (1.0 - smoothstep(0.0, 1.1, abs(beyond - rollIn))) * (1.0 - rollIn / 7.0);
          waterColor = mix(waterColor, uFoam, clamp((edge * 0.5 + swash * 0.6) * breakup, 0.0, 1.0));
          seaAlpha = max(seaAlpha, clamp((edge * 0.5 + swash * 0.6) * breakup, 0.0, 1.0));
          // Swell lines rolling in towards the beach, steepening and breaking as they arrive.
          if (inField && beyond < 62.0) {
            for (int i = 0; i < 3; i++) {
              float fi = float(i);
              float ph = fract(uTime * 0.05 + fi / 3.0 + wNoise(wp * 0.02 + fi) * 0.12);
              float front = 56.0 * (1.0 - ph);
              float width = 0.7 + ph * 1.7;
              float band = 1.0 - smoothstep(0.0, width, abs(beyond - front));
              float broken = smoothstep(0.3, 0.68, wNoise(wp * 0.11 + vec2(fi * 7.3, uTime * 0.15)));
              waterColor = mix(waterColor, uFoam, band * broken * (0.12 + 0.62 * ph * ph) * smoothstep(0.0, 0.12, ph));
              float trough = 1.0 - smoothstep(0.0, width * 2.5, abs(beyond - front - width * 2.2));
              waterColor *= 1.0 - trough * 0.07 * ph;
            }
          }
          // Whitecaps riding the crests of the open-sea swell.
          float crest = sin(dot(wp, vec2(-0.71, -0.7)) * 0.2167 - uTime * 0.325) * 0.5 + 0.5;
          vec2 capUv = vec2(dot(wp, vec2(0.7, -0.71)) * 0.035, dot(wp, vec2(-0.71, -0.7)) * 0.16);
          float caps = smoothstep(0.9, 0.995, crest) * smoothstep(0.6, 0.8, wFbm(capUv + vec2(uTime * 0.02, 0.0)));
          float capFade = smoothstep(25.0, 80.0, beyond) * (1.0 - smoothstep(300.0, 800.0, length(vViewPosition)));
          waterColor = mix(waterColor, uFoam, caps * capFade * 0.3);
        #endif
        diffuseColor.rgb = waterColor;
        diffuseColor.a *= seaAlpha;`
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        {
          vec2 q = vWaterPos.xz;
          float viewDist = length(vViewPosition);
          vec2 slope = waveSlope(q, vec2(-0.71, -0.7), 29.0, 0.22, 1.5)
                     + waveSlope(q, vec2(0.83, 0.56), 13.0, 0.1, 1.1) * (1.0 - smoothstep(90.0, 260.0, viewDist))
                     + waveSlope(q, vec2(-0.45, 0.89), 7.0, 0.045, 0.9) * (1.0 - smoothstep(45.0, 140.0, viewDist));
          #ifndef WATER_SHORE
            vec2 fq = vec2(q.x * 0.25, q.y * 0.12 - uTime * 0.6);
            float c0 = wFbm(fq);
            vec2 g = vec2(wFbm(fq + vec2(0.15, 0.0)) - c0, wFbm(fq + vec2(0.0, 0.15)) - c0) / 0.15;
            slope += g * vec2(0.25, 0.12) * 0.9 * (1.0 - smoothstep(60.0, 240.0, viewDist)) * (1.0 - riverMouth);
          #else
            // Long ocean swell under the shorter wind waves.
            slope += waveSlope(q, vec2(-0.6, -0.8), 58.0, 0.42, 2.4) + waveSlope(q, vec2(0.2, -0.98), 37.0, 0.16, 1.9);
          #endif
          slope *= 1.0 - smoothstep(260.0, 650.0, viewDist);
          vec3 waveNormal = normalize(vec3(-slope.x, 1.0, -slope.y));
          normal = normalize((viewMatrix * vec4(waveNormal, 0.0)).xyz);
        }`
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += uSky * pow(1.0 - facing, 5.0) * 0.55;
        // City lights shimmering on the water at night.
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * uNight * (0.05 + flowStreak * 0.25) * pow(1.0 - facing, 2.0);`
        )
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
        reflectedLight.directSpecular *= 0.12 + 0.3 * uShimmer;
        reflectedLight.indirectSpecular *= 0.35;`
        ),
  };
}

export const SPLIT_TONE_FRAG = /* glsl */ `
  uniform vec3 shadowTint;
  uniform vec3 highlightTint;
  uniform float strength;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float luma = dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 tintColor = mix(shadowTint, highlightTint, smoothstep(0.15, 0.85, luma));
    outputColor = vec4(inputColor.rgb * mix(vec3(1.0), tintColor, strength), inputColor.a);
  }
`;

/** Gaussian-plume ground overlay: concentration bands for a toxic release. */
export const PLUME_FRAG = /* glsl */ `
  varying vec2 vXZ;
  uniform vec2 uSource;
  uniform vec2 uWind;     // unit vector the plume travels along
  uniform float uSpeed;   // m/s
  uniform float uRate;    // kg/s
  uniform float uFront;   // metres the cloud has travelled
  uniform float uTail;    // start of the cloud after the leak is stopped (-1 = none)
  uniform float uTime;
  void main() {
    vec2 d = vXZ - uSource;
    float down = dot(d, uWind);
    float cross = dot(d, vec2(-uWind.y, uWind.x));
    if (down < 1.0 || down > uFront || (uTail > 0.0 && down < uTail)) discard;
    float x = down;
    float sy = 0.16 * x * pow(1.0 + 0.0004 * x, -0.5);
    float sz = 0.14 * x * pow(1.0 + 0.0003 * x, -0.5);
    float c = (uRate * 1.0e6 / (3.14159 * uSpeed * sy * sz)) * exp(-(cross * cross) / (2.0 * sy * sy));
    float ppm = c * 24.45 / 70.9;
    if (ppm < 0.5) discard;
    vec3 col = ppm > 20.0 ? vec3(0.86, 0.2, 0.16) : ppm > 2.8 ? vec3(0.94, 0.51, 0.16) : vec3(0.93, 0.78, 0.16);
    float edgeFade = smoothstep(uFront, uFront - 40.0, down);
    float wisp = 0.85 + 0.15 * sin(vXZ.x * 0.08 + uTime * 0.7) * sin(vXZ.y * 0.07 - uTime * 0.5);
    float a = (ppm > 20.0 ? 0.62 : ppm > 2.8 ? 0.5 : 0.36) * edgeFade * wisp;
    gl_FragColor = vec4(col, a);
  }
`;

export const PLUME_VERT = /* glsl */ `
  varying vec2 vXZ;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vXZ = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** Soft scalar heat overlay sampled from a small data texture (AQI / temperature). */
export const HEAT_FRAG = /* glsl */ `
  varying vec2 vXZ;
  uniform sampler2D uData;
  uniform vec4 uBounds; // x0, z0, x1, z1
  uniform float uOpacity;
  void main() {
    vec2 uv = (vXZ - uBounds.xy) / (uBounds.zw - uBounds.xy);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;
    vec4 c = texture2D(uData, uv);
    float edge = smoothstep(0.0, 0.06, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
    gl_FragColor = vec4(c.rgb, c.a * uOpacity * edge);
  }
`;

/** Vintage film: sepia tone, grain, frame flicker, vertical scratches and gate vignette. */
export const FILM_FRAG = /* glsl */ `
  uniform float filmAmount;
  uniform float filmClock;
  float fh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    if (filmAmount <= 0.001) { outputColor = inputColor; return; }
    vec3 c = inputColor.rgb;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    vec3 sepia = vec3(l) * vec3(1.07, 0.92, 0.72);
    float frame = floor(filmClock * 18.0);
    float flicker = 0.94 + 0.06 * fh(vec2(frame, 3.1));
    float grain = (fh(uv * 913.0 + frame) - 0.5) * 0.12;
    float sx = fh(vec2(frame, 7.0));
    float scratch = step(0.86, fh(vec2(frame, 1.0))) * (1.0 - smoothstep(0.0, 0.0016, abs(uv.x - sx))) * 0.35;
    vec2 d = uv - 0.5;
    float gate = smoothstep(0.82, 0.32, length(d * vec2(1.05, 1.25)));
    vec3 film = (sepia * flicker + grain + scratch) * mix(0.55, 1.0, gate);
    outputColor = vec4(mix(c, film, filmAmount), inputColor.a);
  }
`;

/**
 * Foliage: every tree its own shade of deep green, from shaded forest green to
 * a muted olive, with a faint warm yellow on the sunlit, upward-facing leaves. Applied to the city's tree materials (and New Town's trees). With
 * vertex colours, only green-ish vertices are recoloured (trunks stay brown).
 */
/** Shared wind clock for all foliage (advanced by the engine every frame). */
export const FOLIAGE_WIND = { uWind: { value: 0 }, uGust: { value: 1 } };

export function patchFoliage(m: THREE.Material, opts: { base?: number; sway?: number; recolor?: boolean } = {}) {
  const base = (opts.base ?? 0.6).toFixed(2), sway = (opts.sway ?? 1).toFixed(2);
  const recolor = opts.recolor ?? true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = FOLIAGE_WIND.uWind;
    sh.uniforms.uGust = FOLIAGE_WIND.uGust;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFolW;\nvarying float vFolUp;\nuniform float uWind;\nuniform float uGust;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
  {
    vec4 fw = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      fw = instanceMatrix * fw;
    #endif
    vFolW = (modelMatrix * fw).xyz;
    vFolUp = normalize(mat3(modelMatrix) * objectNormal).y;
    // Wind: the whole crown leans and sways (more the higher above the base),
    // and each leaf cluster flutters on its own phase.
    float hgt = clamp((vFolW.y - ${base}) / 4.0, 0.0, 1.0);
    vec2 cellW = floor(vFolW.xz / 3.0);
    float ph = fract(sin(dot(cellW, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
    float t = uWind;
    float gust = 0.6 + 0.4 * sin(t * 0.37 + vFolW.x * 0.02) * sin(t * 0.21 + vFolW.z * 0.015);
    vec3 off = vec3(0.0);
    off.x = (sin(t * 1.3 + ph) * 0.11 + 0.06) * gust * hgt * hgt;
    off.z = sin(t * 1.05 + ph * 1.7) * 0.07 * gust * hgt * hgt;
    float lf = dot(vFolW, vec3(3.1, 2.3, 2.7));
    off += vec3(sin(t * 6.1 + lf), sin(t * 7.3 + lf * 1.3) * 0.6, cos(t * 5.7 + lf)) * 0.028 * hgt * uGust;
    off *= ${sway} * uGust;
    mvPosition.xyz += mat3(viewMatrix) * off;
    gl_Position = projectionMatrix * mvPosition;
  }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vFolW;
varying float vFolUp;
float folH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  {
    bool leaf = ${recolor ? "true" : "false"};
    #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
      leaf = leaf && vColor.g > vColor.r * 1.12;
    #endif
    if (leaf) {
      float cell = folH(floor(vFolW.xz / 3.5));
      float fine = folH(floor(vFolW.xz * 1.6) + floor(vFolW.y * 1.6) * 7.0);
      // Real foliage reads dark: deep green in the shade, a muted olive-green in the
      // light, and only a faint warm yellow where leaves catch the sun (linear RGB).
      vec3 dark = vec3(0.018, 0.055, 0.016);
      vec3 mid = vec3(0.04, 0.11, 0.026);
      vec3 olive = vec3(0.085, 0.15, 0.035);
      vec3 g = mix(dark, mid, smoothstep(0.0, 0.6, cell));
      g = mix(g, olive, smoothstep(0.55, 1.0, cell) * 0.7);
      g *= 0.8 + 0.35 * fine;
      // Inner, lower and downward-facing leaves sit in the crown's own shade.
      float top = smoothstep(0.2, 0.95, vFolUp);
      g *= mix(0.72, 1.0, smoothstep(-0.6, 0.4, vFolUp));
      g = mix(g, vec3(0.2, 0.22, 0.05), top * step(0.55, fine) * 0.35);
      diffuseColor.rgb = g;
    }
  }`,
      );
  };
  m.customProgramCacheKey = () => `urbanpulse-foliage-${base}-${sway}-${recolor}`;
  m.needsUpdate = true;
}

/* ------------------------------------------------------------ facades & windows */

const WORLD_VARY = (name: string) => `
varying vec3 ${name};`;

function worldVarying(sh: { vertexShader: string }, name: string) {
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", `#include <common>${WORLD_VARY(name)}`)
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
  {
    vec4 ww = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      ww = instanceMatrix * ww;
    #endif
    ${name} = (modelMatrix * ww).xyz;
  }`,
    );
}

/**
 * Facades: a slow, smooth colour drift across the city (value noise, ~35 m),
 * so neighbouring buildings painted with the same material still read as
 * different houses — warmer, cooler, lighter or darker — without seams.
 */
export function patchFacade(m: THREE.Material) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    worldVarying(sh, "vFacW");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>${WORLD_VARY("vFacW")}
float facH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float facN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(facH(i), facH(i + vec2(1, 0)), f.x), mix(facH(i + vec2(0, 1)), facH(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  {
    vec2 q = vFacW.xz / 35.0;
    float a = facN(q), b = facN(q + 17.3), c = facN(q * 1.7 + 41.0);
    vec3 tint = vec3(1.0 + (a - 0.5) * 0.22, 1.0 + (b - 0.5) * 0.14, 1.0 + (c - 0.5) * 0.24);
    diffuseColor.rgb *= tint * (0.9 + 0.2 * facN(q * 0.6 + 7.0));
  }`,
      );
  };
  m.customProgramCacheKey = () => "urbanpulse-facade";
  m.needsUpdate = true;
}

/** Shared night-window clock: night (0..1) and seconds. */
export const WINDOW_NIGHT = { uWinT: { value: 0 } };

/**
 * Lit windows at night: the glass is split into window-sized cells (2.2 m wide,
 * one per 3.1 m storey); each cell is on or off and warm or cool, and switches
 * now and then, so the city looks lived-in rather than uniformly glowing.
 */
export function patchWindows(m: THREE.Material) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uWinT = WINDOW_NIGHT.uWinT;
    worldVarying(sh, "vWinW");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>${WORLD_VARY("vWinW")}
uniform float uWinT;
float winH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  {
    float row = floor(vWinW.y / 3.1);
    float col = floor(vWinW.x / 2.2) + floor(vWinW.z / 2.2) * 13.0;
    float h = winH(vec2(col, row));
    float slot = floor(uWinT / 45.0 + h * 9.0);
    float on = step(0.38, winH(vec2(h * 91.0, slot)));
    vec3 tone = mix(vec3(1.0, 0.86, 0.62), vec3(0.78, 0.9, 1.15), step(0.82, h));
    tone = mix(tone, vec3(1.15, 0.7, 0.45), step(0.93, h));
    totalEmissiveRadiance *= on * tone * (0.65 + 0.7 * winH(vec2(row, col * 0.37)));
  }`,
      )
      // Mirror glass: each pane a slightly different flatness, so the reflections of sky and
      // neighbours break up pane by pane like real curtain walls.
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  {
    vec2 pane = vec2(floor(vWinW.x / 2.2) + floor(vWinW.z / 2.2) * 13.0, floor(vWinW.y / 3.1));
    roughnessFactor = mix(0.025, 0.13, winH(pane * 1.7 + 3.1));
  }`,
      );
  };
  m.customProgramCacheKey = () => "urbanpulse-windows";
  // Reflective, mirror-like glass (the environment shows in it).
  const sm = m as THREE.MeshStandardMaterial;
  if (sm.isMeshStandardMaterial) {
    sm.roughness = 0.05;
    sm.metalness = 0.88;
    sm.envMapIntensity = 1.5;
    if (sm.userData.base) Object.assign(sm.userData.base, { roughness: 0.05, metalness: 0.88 });
  }
  m.needsUpdate = true;
}

/**
 * Weathered metal. `rust` (0..1): iron and steel pick up rust in patches and streaks — heavier
 * low down, where rain splashes — going matt and losing their shine there. Every metal also
 * gets a fine shimmer: tiny glints that catch the light as you move. rust = 0 keeps a metal
 * polished (brass, gold) with just the shimmer.
 */
export function patchMetal(m: THREE.MeshStandardMaterial, rust: number) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey.bind(m);
  const uRust = { value: rust };
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uRust = uRust;
    worldVarying(sh, "vMetW");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>${WORLD_VARY("vMetW")}
uniform float uRust;
float metH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float metN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(metH(i), metH(i + vec3(1,0,0)), f.x), mix(metH(i + vec3(0,1,0)), metH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(metH(i + vec3(0,0,1)), metH(i + vec3(1,0,1)), f.x), mix(metH(i + vec3(0,1,1)), metH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float metF(vec3 p) { return metN(p) * 0.55 + metN(p * 2.3 + 11.0) * 0.3 + metN(p * 5.1 + 23.0) * 0.15; }
float metRust;
float metGlint;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  {
    vec3 w = vMetW;
    float patches = metF(w * 1.6);
    float streak = metF(vec3(w.x * 4.0, w.y * 0.5, w.z * 4.0));
    float low = 1.0 - smoothstep(0.2, 3.0, fract(w.y / 9.0) * 9.0);
    metRust = uRust * smoothstep(0.52, 0.78, patches * 0.62 + streak * 0.28 + low * 0.25);
    vec3 rc = mix(vec3(0.24, 0.09, 0.03), vec3(0.58, 0.28, 0.09), metN(w * 14.0));
    rc = mix(rc, vec3(0.42, 0.33, 0.24), step(0.8, metN(w * 30.0)) * 0.5); // flaking paint/scale
    diffuseColor.rgb = mix(diffuseColor.rgb, rc, metRust);
    // Shimmer: sparse glints whose pattern shifts with the view angle.
    vec3 vd = normalize(vViewPosition);
    float gl = metH(floor(w * 160.0) + floor(vd * 6.0));
    metGlint = smoothstep(0.985, 1.0, gl) * (1.0 - metRust);
  }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.92, metRust);
  roughnessFactor = mix(roughnessFactor, 0.05, metGlint);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
  metalnessFactor = mix(metalnessFactor, 0.15, metRust);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * metGlint * 0.6;`,
      );
  };
  m.customProgramCacheKey = () => `urbanpulse-metal|${prevKey()}`;
  m.userData.weathered = true;
  m.needsUpdate = true;
}

/**
 * Leather: a pebbled grain (a cellular bump), fine creases, and a sheen that varies with the
 * grain — worn a little lighter on the high points. Works on any MeshStandardMaterial; the
 * grain follows the mesh's own coordinates, so it moves with the object.
 */
export function patchLeather(m: THREE.MeshStandardMaterial, scale = 260) {
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLthr;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLthr = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vLthr;
vec3 lthH(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float lthCell(vec3 p) {
  vec3 i = floor(p), f = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z)); vec3 o = lthH(i + g);
    d = min(d, length(g + o - f));
  }
  return d;
}
float lthGrain;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  lthGrain = lthCell(vLthr * ${scale.toFixed(1)});
  float lthCrease = smoothstep(0.02, 0.0, abs(sin(vLthr.x * 37.0 + vLthr.y * 23.0 + vLthr.z * 11.0 + sin(vLthr.z * 9.0) * 2.0))) * 0.5;
  diffuseColor.rgb *= 0.9 + lthGrain * 0.2 - lthCrease * 0.15;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
  roughnessFactor = clamp(roughnessFactor + (lthGrain - 0.5) * 0.3, 0.15, 0.95);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
  {
    // Bump the normal by the grain (screen-space derivatives, as three.js does for bump maps).
    float h = lthGrain * 0.0016;
    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
    float dhx = dFdx(h), dhy = dFdy(h);
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
    normal = normalize(abs(det) * normal - grad);
  }`,
      );
  };
  m.customProgramCacheKey = () => `urbanpulse-leather|${prevKey()}`;
  m.needsUpdate = true;
}
