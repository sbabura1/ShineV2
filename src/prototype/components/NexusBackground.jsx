import React, { useEffect, useRef } from 'react';
import './nexus-background.css';

/*
 * Light cove: lanes of light pour down a back wall, round a curved cove and run
 * out across a mirrored floor toward the viewer. Pulses travel along every lane
 * and each lane carries a soft halo so dense regions bloom together.
 *
 * The scene is real 3D (wall plane z = 0, cove radius 1, floor y = 0) seen from a
 * level camera with a lens shift, so the wall lanes stay perfectly vertical while
 * the floor lanes fan out in perspective. Each lane is a screen-space ribbon whose
 * path is evaluated analytically in the vertex shader.
 */

const LANE_COUNT = 168;
// Read from the --stream-* custom properties; the fragment shader weights blue most.
const PALETTE = ['blue', 'cyan', 'ice', 'gold', 'coral'];

// Scene, in world units (cove radius = 1).
const SCENE = {
  focal: 2,          // vertical focal length (≈53° field of view)
  horizon: -0.07,    // lens shift: horizon position in NDC
  camY: 1.254,
  camZ: 10.15,
  wallTop: 7.6,
  floorEnd: 9.0,     // floor runs out past the bottom edge of the screen
  bandWidth: 0.5,    // the wall band covers the middle half of the screen
};
const WALL_LEN = SCENE.wallTop - 1;
const COVE_LEN = Math.PI / 2;
const FLOOR_LEN = SCENE.floorEnd - 1;
const PATH_LEN = WALL_LEN + COVE_LEN + FLOOR_LEN;

const VERTEX_SHADER = `
precision highp float;
attribute vec4 aLane;   // u (-1..1), seed, brightness, width scale
attribute vec2 aPath;   // arc length along the lane, side (-1 / +1)
uniform vec2 uViewport; // device pixels
uniform float uAspect;
uniform float uHalfWidth;
uniform float uMirror;
uniform float uDpr;
varying float vS;
varying float vSide;
varying float vCore;
varying float vSigma;
varying float vFade;
varying vec2 vLane;

const float FOCAL = ${SCENE.focal.toFixed(4)};
const float HORIZON = ${SCENE.horizon.toFixed(4)};
const vec3 CAMERA = vec3(0.0, ${SCENE.camY.toFixed(4)}, ${SCENE.camZ.toFixed(4)});
const float WALL_TOP = ${SCENE.wallTop.toFixed(4)};
const float WALL_LEN = ${WALL_LEN.toFixed(5)};
const float COVE_LEN = ${COVE_LEN.toFixed(5)};

vec3 lanePoint(float s, float x) {
  if (s <= WALL_LEN) return vec3(x, WALL_TOP - s, 0.0);
  if (s <= WALL_LEN + COVE_LEN) {
    float a = s - WALL_LEN;
    return vec3(x, 1.0 - sin(a), 1.0 - cos(a));
  }
  return vec3(x, 0.0, 1.0 + s - WALL_LEN - COVE_LEN);
}

vec4 project(vec3 p) {
  vec3 v = p - CAMERA;
  float w = -v.z;
  return vec4(FOCAL / uAspect * v.x, FOCAL * v.y + HORIZON * w, 0.0, w);
}

void main() {
  float s = aPath.x;
  // The mirror image only needs the wall and cove; floor points collapse to the
  // cove's end so their triangles have no area.
  if (uMirror > 0.5) s = min(s, WALL_LEN + COVE_LEN);
  float x = aLane.x * uHalfWidth;
  vec3 p = lanePoint(s, x);
  vec3 q = lanePoint(s + 0.02, x);
  float height = p.y;
  if (uMirror > 0.5) { p.y = -p.y; q.y = -q.y; }

  vec4 cp = project(p);
  vec4 cq = project(q);
  vec2 half_ = uViewport * 0.5;
  vec2 dir = cq.xy / cq.w * half_ - cp.xy / cp.w * half_;
  dir = length(dir) > 1e-5 ? normalize(dir) : vec2(0.0, -1.0);
  vec2 normal = vec2(-dir.y, dir.x);

  // Lane width: a thin strip in world space, never thinner than a hairline.
  float worldHalf = 0.0068 * aLane.w;
  float core = clamp(worldHalf * FOCAL * half_.y / cp.w, 0.55 * uDpr, 1.9 * uDpr);
  float sigma = max(core * 2.6, 2.4 * uDpr);
  float extent = core + sigma * 3.0;
  cp.xy += normal * aPath.y * extent / half_ * cp.w;
  gl_Position = cp;

  float depth = cp.w;
  float edge = 1.0 - 0.7 * smoothstep(0.45, 1.0, abs(aLane.x));
  float top = mix(0.55, 1.0, smoothstep(WALL_TOP, WALL_TOP * 0.7, height));
  float near = mix(0.06, 1.0, smoothstep(2.2, CAMERA.z * 0.9, depth));
  float fade = aLane.z * edge * top * near;
  if (uMirror > 0.5) fade *= 0.42 * exp(-height * 1.15);

  vS = s;
  vSide = aPath.y * extent;
  vCore = core;
  vSigma = sigma;
  vFade = fade;
  vLane = aLane.yw;
}
`;

const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 uViewport;
uniform float uTime;
uniform float uHalo;
uniform float uPulse;
uniform vec3 uColors[5];
varying float vS;
varying float vSide;
varying float vCore;
varying float vSigma;
varying float vFade;
varying vec2 vLane;

const float PATH_LEN = ${PATH_LEN.toFixed(4)};

vec3 tone(float seed) {
  float i = floor(fract(seed * 7.13) * 10.0);
  // blue, ice, blue, cyan, gold, blue, ice, coral, blue, gold
  if (i < 1.0) return uColors[0];
  if (i < 2.0) return uColors[2];
  if (i < 3.0) return uColors[0];
  if (i < 4.0) return uColors[1];
  if (i < 5.0) return uColors[3];
  if (i < 6.0) return uColors[0];
  if (i < 7.0) return uColors[2];
  if (i < 8.0) return uColors[4];
  if (i < 9.0) return uColors[0];
  return uColors[3];
}

void main() {
  float d = abs(vSide);
  float core = 1.0 - smoothstep(vCore - 0.6, vCore + 0.6, d);
  float halo = exp(-0.5 * d * d / (vSigma * vSigma));

  float seed = vLane.x;
  float speed = 1.35 + fract(seed * 13.7) * 1.2;
  float period = PATH_LEN * (0.75 + fract(seed * 3.1) * 0.7);
  float tail = 0.9 + fract(seed * 5.3) * 1.4;
  float phase = fract((vS - uTime * speed) / period + seed);
  float pulse = exp((phase - 1.0) * period / tail);

  vec3 color = tone(seed);
  float lane = 0.5 * core + uHalo * 0.2 * halo;
  float glow = pulse * (1.5 * core + uHalo * 0.75 * halo) * uPulse;

  // Keep the lanes quiet behind the headline and tagline.
  vec2 uv = gl_FragCoord.xy / uViewport;
  float r = length((vec2(uv.x, 1.0 - uv.y) - vec2(0.5, 0.44)) / 0.52);
  float textMask = r < 0.48 ? mix(0.26, 0.42, r / 0.48) : mix(0.42, 1.0, clamp((r - 0.48) / 0.52, 0.0, 1.0));

  float intensity = (lane + glow) * vFade * textMask;
  vec3 lit = mix(color, vec3(1.0), clamp(glow * 0.4, 0.0, 0.6));
  gl_FragColor = vec4(lit * intensity, intensity);
}
`;

function buildGeometry() {
  // Arc-length samples: sparse on straight runs, dense round the cove.
  const samples = [];
  for (let i = 0; i < 14; i++) samples.push((i / 14) * WALL_LEN);
  for (let i = 0; i < 28; i++) samples.push(WALL_LEN + (i / 28) * COVE_LEN);
  for (let i = 0; i <= 26; i++) samples.push(WALL_LEN + COVE_LEN + Math.pow(i / 26, 1.6) * FLOOR_LEN);

  const perLane = samples.length * 2;
  const lane = new Float32Array(LANE_COUNT * perLane * 4);
  const path = new Float32Array(LANE_COUNT * perLane * 2);
  const index = new Uint16Array(LANE_COUNT * (samples.length - 1) * 6);

  // Even lanes first, so narrow screens can draw only the first half.
  const order = [];
  for (let i = 0; i < LANE_COUNT; i += 2) order.push(i);
  for (let i = 1; i < LANE_COUNT; i += 2) order.push(i);

  let li = 0;
  order.forEach((laneIndex, slot) => {
    const noise = Math.sin((laneIndex + 1) * 127.1) * 43758.5453;
    const random = noise - Math.floor(noise);
    const u = -1 + (laneIndex / (LANE_COUNT - 1)) * 2 + (random - 0.5) * (1.4 / LANE_COUNT);
    const bright = laneIndex % 9 === 0 ? 1 : 0.45 + random * 0.5;
    const width = laneIndex % 9 === 0 ? 1.5 : 0.8 + random * 0.4;
    const base = slot * perLane;
    samples.forEach((s, k) => {
      for (let side = 0; side < 2; side++) {
        const v = base + k * 2 + side;
        lane.set([u, random, bright, width], v * 4);
        path.set([s, side ? 1 : -1], v * 2);
      }
      if (k < samples.length - 1) {
        const a = base + k * 2;
        index.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], li);
        li += 6;
      }
    });
  });

  return { lane, path, index, indicesPerLane: (samples.length - 1) * 6 };
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log || 'Shader failed to compile');
  }
  return shader;
}

function createRenderer(gl) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Link failed');
  gl.useProgram(program);

  const geometry = buildGeometry();
  const bind = (data, name, size) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  };
  bind(geometry.lane, 'aLane', 4);
  bind(geometry.path, 'aPath', 2);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.index, gl.STATIC_DRAW);

  const uniform = (name) => gl.getUniformLocation(program, name);
  const u = {
    viewport: uniform('uViewport'),
    aspect: uniform('uAspect'),
    halfWidth: uniform('uHalfWidth'),
    mirror: uniform('uMirror'),
    dpr: uniform('uDpr'),
    time: uniform('uTime'),
    halo: uniform('uHalo'),
    pulse: uniform('uPulse'),
    colors: uniform('uColors[0]'),
  };

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw({ width, height, dpr, time, colors, light, compact }) {
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const aspect = width / height;
      gl.uniform2f(u.viewport, width, height);
      gl.uniform1f(u.aspect, aspect);
      gl.uniform1f(u.halfWidth, (SCENE.bandWidth * aspect * SCENE.camZ) / SCENE.focal);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.halo, light ? 0.35 : 1);
      gl.uniform1f(u.pulse, light ? 0.7 : 1);
      gl.uniform3fv(u.colors, colors);
      const lanes = compact ? LANE_COUNT / 2 : LANE_COUNT;
      const count = lanes * geometry.indicesPerLane;
      gl.uniform1f(u.mirror, 0);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
      gl.uniform1f(u.mirror, 1);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
  };
}

function readColors(element) {
  const style = getComputedStyle(element);
  const colors = new Float32Array(PALETTE.length * 3);
  PALETTE.forEach((name, i) => {
    const hex = style.getPropertyValue(`--stream-${name}`).trim().replace('#', '');
    const value = parseInt(hex.length === 3 ? hex.replace(/./g, '$&$&') : hex, 16) || 0;
    colors[i * 3] = ((value >> 16) & 255) / 255;
    colors[i * 3 + 1] = ((value >> 8) & 255) / 255;
    colors[i * 3 + 2] = (value & 255) / 255;
  });
  return colors;
}

export default function NexusBackground() {
  const container = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    const host = container.current;
    const surface = canvas.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const state = { width: 0, height: 0, dpr: 1, colors: null, light: false, compact: false };
    let gl = null;
    let renderer = null;
    let frame = 0;
    let elapsed = 7.5; // start mid-flow so pulses are already on every lane
    let last = 0;

    const setup = () => {
      gl = surface.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
      if (!gl) return;
      try {
        renderer = createRenderer(gl);
      } catch (error) {
        console.warn('Nexus background unavailable:', error);
        renderer = null;
      }
    };

    const render = () => {
      if (!renderer || !state.width) return;
      renderer.draw({ ...state, time: elapsed });
    };

    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      elapsed += Math.min((now - (last || now)) / 1000, 0.1);
      last = now;
      render();
    };

    const updatePlayback = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (renderer && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
      else render();
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(host.clientWidth * dpr));
      const height = Math.max(1, Math.round(host.clientHeight * dpr));
      surface.width = width;
      surface.height = height;
      Object.assign(state, { width, height, dpr, compact: host.clientWidth <= 600 });
      render();
    };

    const updateTheme = () => {
      state.colors = readColors(host);
      state.light = document.documentElement.dataset.theme === 'light';
      render();
    };

    const onLost = (event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      frame = 0;
      renderer = null;
    };
    const onRestored = () => {
      setup();
      updatePlayback();
    };

    setup();
    updateTheme();
    resize();
    updatePlayback();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    const themeObserver = new MutationObserver(updateTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    reduced.addEventListener('change', updatePlayback);
    document.addEventListener('visibilitychange', updatePlayback);
    surface.addEventListener('webglcontextlost', onLost);
    surface.addEventListener('webglcontextrestored', onRestored);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      reduced.removeEventListener('change', updatePlayback);
      document.removeEventListener('visibilitychange', updatePlayback);
      surface.removeEventListener('webglcontextlost', onLost);
      surface.removeEventListener('webglcontextrestored', onRestored);
    };
  }, []);

  return (
    <div ref={container} className="nexus-stream-background" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
