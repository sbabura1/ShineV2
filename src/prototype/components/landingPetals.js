// Petal dissolve: the landing copy erodes behind a ragged front and every bit of
// ink breaks away as a tumbling petal in the site's colours. Text is rasterised once on
// entry; after that one WebGL canvas draws the eroding text and every petal.
// Each petal's path is a pure function of time, so a frame never depends on
// the one before it.
const ERODE_S = 1.6;    // time for the erosion front to cross all of the copy
const LIFE_S = 1.9;     // flight time of one petal
const TOTAL_MS = (ERODE_S + LIFE_S) * 1000;
// Sign in takes over once every bit of ink has let go and the last petals are
// fading; the remaining petals keep drifting over it until TOTAL_MS.
const HANDOFF_MS = (ERODE_S + LIFE_S * 0.68) * 1000;
const VEIL_IN_MS = 300;   // the landing page dips to the page background...
const VEIL_OUT_MS = 450;  // ...and sign in fades up from it
// Share of petals in the theme's primary and secondary colours; the rest keep
// the colour of the ink they broke from.
const PRIMARY_SHARE = 0.34;
const SECONDARY_SHARE = 0.14;

// Resolve a theme custom property (any CSS colour syntax) to 0..1 RGB.
function themeColor(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!value || !probe) return fallback;
  probe.fillStyle = `rgb(${fallback.map(c => Math.round(c * 255)).join(',')})`;
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

function seededRandom(seed) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

// Resolve one clip-path coordinate (px, %, or calc() of those) against a size.
function resolveLength(value, size) {
  const term = (token) => (token.endsWith('%') ? parseFloat(token) / 100 * size : parseFloat(token) || 0);
  const calc = value.match(/^calc\((.*)\)$/);
  if (!calc) return term(value);
  // calc() here only ever adds and subtracts lengths.
  return calc[1].split(/\s+(?=[+-]\s)/).reduce((sum, part) => {
    const [, sign, token] = part.trim().match(/^([+-]?)\s*(.+)$/);
    return sum + (sign === '-' ? -term(token) : term(token));
  }, 0);
}

function splitTopLevel(text, separator) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const character of text) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (depth === 0 && separator.test(character)) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

// Paint a pseudo-element that is a filled polygon (its clip-path) onto the capture.
function drawPseudoShape(context, style, padding, bounds) {
  const polygon = style.clipPath?.match(/^polygon\((.*)\)$/);
  const fill = style.backgroundColor;
  if (!polygon || !fill || fill === 'rgba(0, 0, 0, 0)' || style.content === 'none') return;
  const left = parseFloat(style.left) || 0;
  const top = parseFloat(style.top) || 0;
  const width = bounds.width - left - (parseFloat(style.right) || 0);
  const height = bounds.height - top - (parseFloat(style.bottom) || 0);
  const parts = splitTopLevel(polygon[1], /,/);
  const rule = /^(evenodd|nonzero)$/.test(parts[0]) ? parts.shift() : 'nonzero';
  context.save();
  context.globalAlpha = parseFloat(style.opacity) || 1;
  context.fillStyle = fill;
  context.beginPath();
  parts.forEach((point, i) => {
    const [x, y] = splitTopLevel(point, /\s/);
    const px = padding + left + resolveLength(x, width);
    const py = padding + top + resolveLength(y, height);
    if (i) context.lineTo(px, py); else context.moveTo(px, py);
  });
  context.closePath();
  context.fill(rule);
  context.restore();
}

function captureText(element) {
  const style = getComputedStyle(element);
  const node = element.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent;
  const range = document.createRange();
  const lines = [];
  let offset = 0;

  // Ranges retain the browser's wrapping, kerning, and line positions. The
  // paragraph and the small label can therefore dissolve just like the title.
  for (const character of text) {
    range.setStart(node, offset);
    range.setEnd(node, offset + character.length);
    const rect = range.getBoundingClientRect();
    if (rect.width && rect.height) {
      const previous = lines.at(-1);
      if (previous && Math.abs(previous.top - rect.top) < 1) {
        previous.end = offset + character.length;
      } else {
        lines.push({ start: offset, end: offset + character.length, top: rect.top });
      }
    }
    offset += character.length;
  }
  if (!lines.length) return null;
  lines.forEach(line => {
    range.setStart(node, line.start);
    range.setEnd(node, line.end);
    line.bounds = range.getBoundingClientRect();
    line.text = text.slice(line.start, line.end);
    if (style.textTransform === 'uppercase') line.text = line.text.toUpperCase();
    if (style.textTransform === 'lowercase') line.text = line.text.toLowerCase();
  });

  const surface = element.closest('[data-petal-surface]');
  const left = Math.min(...lines.map(line => line.bounds.left));
  const top = Math.min(...lines.map(line => line.bounds.top));
  const right = Math.max(...lines.map(line => line.bounds.right));
  const bottom = Math.max(...lines.map(line => line.bounds.bottom));
  const bounds = surface?.getBoundingClientRect() || { left, top, right, bottom, width: right - left, height: bottom - top };
  const padding = 6;
  const width = Math.ceil(bounds.width) + padding * 2;
  const height = Math.ceil(bounds.height) + padding * 2;
  const resolution = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * resolution);
  canvas.height = Math.ceil(height * resolution);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Text capture unavailable');
  context.scale(resolution, resolution);
  if (surface) {
    const surfaceStyle = getComputedStyle(surface);
    context.fillStyle = surfaceStyle.backgroundColor;
    context.beginPath();
    const radius = parseFloat(surfaceStyle.borderTopLeftRadius) || 0;
    if (context.roundRect) context.roundRect(padding, padding, bounds.width, bounds.height, radius);
    else context.rect(padding, padding, bounds.width, bounds.height);
    context.fill();
    // Shaped surfaces draw their fill on pseudo-elements (e.g. the hexagon CTA).
    ['::before', '::after'].forEach(pseudo => drawPseudoShape(context, getComputedStyle(surface, pseudo), padding, bounds));
  }
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = style.color;
  context.textBaseline = 'alphabetic';
  context.fontKerning = style.fontKerning;
  context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
  const metrics = context.measureText(text);
  const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
  lines.forEach(line => {
    const baseline = (line.bounds.height - ascent - descent) / 2 + ascent;
    context.fillText(line.text, padding + line.bounds.left - bounds.left, padding + line.bounds.top - bounds.top + baseline);
  });
  return {
    element: surface || element, bounds, width, height, padding, resolution, canvas,
    cell: Math.max(3, Math.min(7.5, parseFloat(style.fontSize) * .055)),
    pixels: context.getImageData(0, 0, canvas.width, canvas.height),
  };
}

// Average ink colour of one cell, or null if the cell is (nearly) empty.
function cellInk(capture, x, y, size) {
  const { pixels, resolution } = capture;
  let r = 0; let g = 0; let b = 0; let weight = 0; let covered = 0; let samples = 0;
  const x1 = Math.min(capture.width, x + size) * resolution;
  const y1 = Math.min(capture.height, y + size) * resolution;
  for (let row = Math.floor(y * resolution); row < y1; row += 1) {
    for (let column = Math.floor(x * resolution); column < x1; column += 1) {
      const i = (row * pixels.width + column) * 4;
      const alpha = pixels.data[i + 3];
      samples += 1;
      if (alpha > 24) {
        covered += 1;
        r += pixels.data[i] * alpha; g += pixels.data[i + 1] * alpha; b += pixels.data[i + 2] * alpha;
        weight += alpha;
      }
    }
  }
  if (!samples || covered / samples < .12) return null;
  return [r / weight / 255, g / weight / 255, b / weight / 255];
}

function buildPetals(captures, budget, random, palette) {
  let scale = 1;
  let petals;
  do {
    petals = [];
    captures.forEach(capture => {
      const cell = capture.cell * scale;
      for (let y = 0; y < capture.height; y += cell) {
        for (let x = 0; x < capture.width; x += cell) {
          const ink = cellInk(capture, x, y, cell);
          if (!ink) continue;
          const pick = random();
          const color = pick < PRIMARY_SHARE ? palette.primary
            : pick < PRIMARY_SHARE + SECONDARY_SHARE ? palette.secondary : ink;
          petals.push({
            x: capture.bounds.left - capture.padding + x + cell / 2,
            y: capture.bounds.top - capture.padding + y + cell / 2,
            color,
            size: cell * (1.05 + random() * .55),
            seeds: [random(), random(), random()],
          });
        }
      }
    });
    scale *= Math.max(1.12, Math.sqrt(petals.length / budget));
  } while (petals.length > budget);
  return petals;
}

const SHARED_GLSL = `
uniform vec2 uViewport;   // CSS pixels
uniform float uTime;      // seconds since the dissolve began
uniform vec4 uSpan;       // left, right, top, bottom of all the copy (CSS px)

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// The moment a point of ink lets go: a left-to-right front with a ragged edge.
float erodeAt(vec2 p) {
  float sx = (p.x - uSpan.x) / max(uSpan.y - uSpan.x, 1.0);
  float sy = (p.y - uSpan.z) / max(uSpan.w - uSpan.z, 1.0);
  float n = noise(p * 0.028) * 0.62 + noise(p * 0.11) * 0.38;
  return clamp(sx * 0.62 + sy * 0.1 + n * 0.3 - 0.02, 0.0, 1.0) * ${ERODE_S.toFixed(3)};
}
vec4 toClip(vec2 p) { return vec4(p.x / uViewport.x * 2.0 - 1.0, 1.0 - p.y / uViewport.y * 2.0, 0.0, 1.0); }
`;

const TEXT_VERTEX = `
precision highp float;
${SHARED_GLSL}
attribute vec2 aPosition;   // CSS px
attribute vec2 aUv;
varying vec2 vUv;
varying vec2 vPage;
void main() {
  vUv = aUv;
  vPage = aPosition;
  gl_Position = toClip(aPosition);
}
`;

const TEXT_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
${SHARED_GLSL}
uniform sampler2D uTexture;
uniform vec3 uRim;
varying vec2 vUv;
varying vec2 vPage;
void main() {
  float left = erodeAt(vPage) - uTime;
  if (left <= 0.0) discard;
  vec4 ink = texture2D(uTexture, vUv);
  // The front glows in the primary colour just before the ink lets go.
  float front = 1.0 - smoothstep(0.0, 0.05, left);
  vec3 color = mix(ink.rgb, uRim * ink.a, front * 0.85);
  gl_FragColor = vec4(color, ink.a) * smoothstep(0.0, 0.02, left);
}
`;

const PETAL_VERTEX = `
precision highp float;
${SHARED_GLSL}
uniform float uReach;       // flight distance scale (smaller on phones)
attribute vec2 aCorner;     // -1..1
attribute vec2 aOrigin;     // CSS px
attribute vec3 aColor;
attribute vec4 aSeed;       // size, three randoms
varying vec2 vCorner;
varying vec3 vColor;
varying float vAlpha;
varying float vShade;
void main() {
  float age = uTime - erodeAt(aOrigin);
  if (age <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float life = ${LIFE_S.toFixed(3)};
  float r1 = aSeed.y; float r2 = aSeed.z; float r3 = aSeed.w;

  // Pop up and away, then a breeze carries the petal right while it sinks,
  // fluttering side to side as it goes.
  vec2 v0 = vec2(40.0 + r1 * 80.0, -(35.0 + r2 * 90.0));
  vec2 accel = vec2(150.0 + r3 * 140.0, 140.0 + r1 * 80.0);
  float wobble = 3.5 + r2 * 3.0;
  vec2 flutter = vec2(sin(age * wobble + r3 * 6.28), cos(age * wobble * 0.8 + r1 * 6.28) * 0.6) * (14.0 + r3 * 16.0) * age;
  vec2 pos = aOrigin + (v0 * age + 0.5 * accel * age * age + flutter) * uReach;

  // Tumble: spin in the plane while flipping about the petal's long axis.
  float spin = (r1 - 0.5) * 3.14 + age * (1.5 + r2 * 3.5) * (r3 < 0.5 ? -1.0 : 1.0);
  float flip = age * (2.5 + r1 * 5.0) + r2 * 3.14;
  float face = cos(flip);
  float grow = mix(1.0, 1.25, smoothstep(0.0, 0.25, age)) * mix(1.0, 0.45, smoothstep(0.5 * life, life, age));
  vec2 local = vec2(aCorner.x, aCorner.y * max(abs(face), 0.18) * 0.62) * aSeed.x * 0.5 * grow;
  float c = cos(spin); float s = sin(spin);
  pos += vec2(c * local.x - s * local.y, s * local.x + c * local.y);

  vCorner = aCorner;
  vColor = aColor;
  vShade = 0.62 + 0.38 * abs(face);
  vAlpha = 1.0 - smoothstep(0.55 * life, life, age);
  gl_Position = toClip(pos);
}
`;

const PETAL_FRAGMENT = `
precision mediump float;
varying vec2 vCorner;
varying vec3 vColor;
varying float vAlpha;
varying float vShade;
void main() {
  // Teardrop petal: rounded at one end, tapering towards the other.
  vec2 p = vCorner;
  float r = length(vec2(p.x, p.y * (1.3 + 0.5 * p.x)));
  float edge = 1.0 - smoothstep(0.78, 1.0, r);
  if (edge <= 0.0) discard;
  float vein = 1.0 - 0.12 * smoothstep(0.0, 0.9, abs(p.y) + (1.0 - abs(p.x)) * 0.1);
  vec3 color = vColor * vShade * vein;
  float alpha = edge * vAlpha;
  gl_FragColor = vec4(color * alpha, alpha);
}
`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader failed');
  return shader;
}

function link(gl, vertex, fragment) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Link failed');
  return program;
}

function createScene(canvas, captures, petals, reach, rim) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) throw new Error('WebGL unavailable');
  const textProgram = link(gl, TEXT_VERTEX, TEXT_FRAGMENT);
  const petalProgram = link(gl, PETAL_VERTEX, PETAL_FRAGMENT);

  const span = [Infinity, -Infinity, Infinity, -Infinity];
  captures.forEach(({ bounds }) => {
    span[0] = Math.min(span[0], bounds.left); span[1] = Math.max(span[1], bounds.right);
    span[2] = Math.min(span[2], bounds.top); span[3] = Math.max(span[3], bounds.bottom);
  });

  // One textured quad per captured element.
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const quads = captures.map(capture => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, capture.canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const x0 = capture.bounds.left - capture.padding;
    const y0 = capture.bounds.top - capture.padding;
    const x1 = x0 + capture.width;
    const y1 = y0 + capture.height;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      x0, y0, 0, 0, x1, y0, 1, 0, x0, y1, 0, 1,
      x0, y1, 0, 1, x1, y0, 1, 0, x1, y1, 1, 1,
    ]), gl.STATIC_DRAW);
    return { texture, buffer };
  });

  // Six vertices per petal, each carrying the petal's data.
  const STRIDE = 11;
  const corners = [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]];
  const data = new Float32Array(petals.length * 6 * STRIDE);
  petals.forEach((petal, p) => {
    corners.forEach((corner, k) => {
      data.set([corner[0], corner[1], petal.x, petal.y, ...petal.color, petal.size, ...petal.seeds], (p * 6 + k) * STRIDE);
    });
  });
  const petalBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, petalBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

  const locate = (program, names) => Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
  const textU = locate(textProgram, ['uViewport', 'uTime', 'uSpan', 'uTexture', 'uRim']);
  const petalU = locate(petalProgram, ['uViewport', 'uTime', 'uSpan', 'uReach']);
  const attribute = (program, name) => gl.getAttribLocation(program, name);
  const textA = { position: attribute(textProgram, 'aPosition'), uv: attribute(textProgram, 'aUv') };
  const petalA = ['aCorner', 'aOrigin', 'aColor', 'aSeed'].map(name => attribute(petalProgram, name));
  const used = new Set();
  const enable = (locations) => {
    used.forEach(location => gl.disableVertexAttribArray(location));
    used.clear();
    locations.forEach(location => { gl.enableVertexAttribArray(location); used.add(location); });
  };

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  return {
    draw(time) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(textProgram);
      gl.uniform2f(textU.uViewport, width, height);
      gl.uniform1f(textU.uTime, time);
      gl.uniform4fv(textU.uSpan, span);
      gl.uniform1i(textU.uTexture, 0);
      gl.uniform3fv(textU.uRim, rim);
      enable([textA.position, textA.uv]);
      gl.activeTexture(gl.TEXTURE0);
      quads.forEach(({ texture, buffer }) => {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.vertexAttribPointer(textA.position, 2, gl.FLOAT, false, 16, 0);
        gl.vertexAttribPointer(textA.uv, 2, gl.FLOAT, false, 16, 8);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      });

      gl.useProgram(petalProgram);
      gl.uniform2f(petalU.uViewport, width, height);
      gl.uniform1f(petalU.uTime, time);
      gl.uniform4fv(petalU.uSpan, span);
      gl.uniform1f(petalU.uReach, reach);
      enable(petalA);
      gl.bindBuffer(gl.ARRAY_BUFFER, petalBuffer);
      const bytes = 4;
      gl.vertexAttribPointer(petalA[0], 2, gl.FLOAT, false, STRIDE * bytes, 0);
      gl.vertexAttribPointer(petalA[1], 2, gl.FLOAT, false, STRIDE * bytes, 2 * bytes);
      gl.vertexAttribPointer(petalA[2], 3, gl.FLOAT, false, STRIDE * bytes, 4 * bytes);
      gl.vertexAttribPointer(petalA[3], 4, gl.FLOAT, false, STRIDE * bytes, 7 * bytes);
      gl.drawArrays(gl.TRIANGLES, 0, petals.length * 6);
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

export function dissolveLanding(root) {
  const animations = [];
  const hiddenSources = [];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const style = getComputedStyle(root);
  const easeOut = style.getPropertyValue('--ease-out').trim();
  const layer = document.createElement('div');
  layer.className = 'petal-dissolve-layer';
  layer.setAttribute('aria-hidden', 'true');
  const initialOpacity = root.style.opacity;
  let resolveFinished;
  let settled = false;
  let fallback;
  let frame = 0;
  let scene = null;
  let handedOff = false;
  let veilOut = null;
  const veil = document.createElement('div');
  veil.className = 'petal-dissolve-veil';
  const finished = new Promise(resolve => { resolveFinished = resolve; });

  // Remove the overlay once the petals and the veil have both finished.
  const cleanUp = () => {
    window.clearTimeout(fallback);
    cancelAnimationFrame(frame);
    scene?.dispose();
    scene = null;
    layer.remove();
  };

  const settle = (cancelled = false) => {
    if (settled) return;
    settled = true;
    window.clearTimeout(fallback);
    cancelAnimationFrame(frame);
    motion.removeEventListener('change', onMotionChange);
    // Keep the outgoing page hidden until React mounts sign in; cancelling
    // would otherwise briefly reveal the old type.
    root.style.opacity = cancelled ? initialOpacity : '0';
    animations.forEach(animation => animation.cancel());
    scene?.dispose();
    layer.remove();
    hiddenSources.forEach(({ element, visibility }) => { element.style.visibility = visibility; });
    resolveFinished({ cancelled });
  };
  const onMotionChange = () => { if (motion.matches) settle(); };

  // Hand over to sign in while the overlay is still up: React mounts it under
  // the veil, then the veil lifts and the last petals drift over it.
  const handOff = () => {
    if (handedOff || settled) return;
    handedOff = true;
    settled = true;
    window.clearTimeout(fallback);
    motion.removeEventListener('change', onMotionChange);
    root.style.opacity = '0';
    hiddenSources.forEach(({ element, visibility }) => { element.style.visibility = visibility; });
    resolveFinished({ cancelled: false });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      veilOut = veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VEIL_OUT_MS, easing: easeOut, fill: 'forwards' });
    }));
    // Even if frames stop (hidden tab), the overlay still goes away.
    fallback = window.setTimeout(cleanUp, TOTAL_MS - HANDOFF_MS + VEIL_OUT_MS + 500);
  };
  const cancel = () => { if (!handedOff) settle(true); };

  const fadeOut = () => {
    const inner = root.querySelector('.hero-inner');
    if (inner && typeof inner.animate === 'function') {
      const animation = inner.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: easeOut, fill: 'both' });
      animations.push(animation);
      animation.finished.then(() => settle()).catch(() => settle());
    } else {
      settle();
    }
    fallback = window.setTimeout(() => settle(), 220);
  };

  motion.addEventListener('change', onMotionChange);

  // Read all layout before drawing; nothing measures layout per frame.
  try {
    const textElements = [...root.querySelectorAll('[data-petal-text]')];
    const captures = motion.matches ? [] : textElements.map(captureText).filter(Boolean);
    if (!captures.length) {
      fadeOut();
      return { finished, cancel };
    }

    const mobile = window.innerWidth < 600;
    const palette = {
      primary: themeColor('--primary', [0.34, 0.85, 1]),
      secondary: themeColor('--secondary', [0.61, 0.71, 0.78]),
    };
    const petals = buildPetals(captures, mobile ? 3200 : 7500, seededRandom(20261106), palette);
    const canvas = document.createElement('canvas');
    layer.append(veil, canvas);
    document.body.append(layer);
    scene = createScene(canvas, captures, petals, mobile ? .6 : 1, palette.primary);

    // Swap the live copy for the canvas on the first drawn frame.
    scene.draw(0);
    captures.forEach(({ element }) => {
      hiddenSources.push({ element, visibility: element.style.visibility });
      element.style.visibility = 'hidden';
    });

    // Time from the first frame's own timestamp, so the clock and the frames agree.
    let start = null;
    let veilIn = null;
    const tick = (now) => {
      start ??= now;
      const elapsed = now - start;
      if (!veilIn && elapsed >= HANDOFF_MS - VEIL_IN_MS) {
        veilIn = veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VEIL_IN_MS, easing: 'ease-in-out', fill: 'forwards' });
      }
      if (elapsed >= HANDOFF_MS) handOff();
      if (elapsed >= TOTAL_MS) {
        scene.draw(TOTAL_MS / 1000);
        if (veilOut) veilOut.finished.then(cleanUp, cleanUp); else cleanUp();
        return;
      }
      scene.draw(elapsed / 1000);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // Navigation still completes if a browser cannot finish a decorative effect.
    fallback = window.setTimeout(handOff, HANDOFF_MS + 400);
  } catch {
    // No WebGL or no capture: fall back to a quick fade.
    scene?.dispose();
    scene = null;
    layer.remove();
    hiddenSources.forEach(({ element, visibility }) => { element.style.visibility = visibility; });
    hiddenSources.length = 0;
    if (!settled) fadeOut();
  }

  return { finished, cancel };
}
