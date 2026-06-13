/* ============================================================
   Hero scene: GPU particle field (Three.js)
   - A plane of points displaced by simplex noise in the vertex
     shader; crests pick up the accent color.
   - Desktop: the field swells under the pointer (raycast to a
     ground plane). Touch devices: a slow autonomous drift.
   - prefers-reduced-motion: a single still frame, tracked live.
   - Render loop pauses when the hero is offscreen or the tab is
     hidden. A failed CDN import or WebGL failure falls back to
     the CSS wash (.hero--flat).
   ============================================================ */

const mount = document.getElementById("scene");
const hero = document.querySelector(".hero");
const reduceQ = window.matchMedia("(prefers-reduced-motion: reduce)");
const smallQ = window.matchMedia("(max-width: 799px)");
const finePointer = window.matchMedia("(pointer: fine)").matches;

function fallbackFlat() {
  hero.classList.add("hero--flat");
}

// Dynamic import so a blocked CDN degrades to the CSS wash instead
// of silently killing the whole module.
import("three").then(
  (THREE) => {
    try {
      initScene(THREE);
    } catch (err) {
      fallbackFlat();
    }
  },
  fallbackFlat
);

function maxDpr() {
  return Math.min(window.devicePixelRatio, smallQ.matches ? 1.5 : 2);
}

function initScene(THREE) {
  const isSmall = smallQ.matches; // grid density is fixed at build time

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(maxDpr());
  renderer.setSize(mount.clientWidth, mount.clientHeight);
  renderer.setClearColor(0x000000, 0);
  mount.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, mount.clientWidth / mount.clientHeight, 0.1, 60);
  camera.position.set(0, 4.6, 9);
  camera.lookAt(0, 0.3, 0);

  // ---- Point grid geometry ----
  const COLS = isSmall ? 130 : 220;
  const ROWS = isSmall ? 80 : 130;
  const WIDTH = 30;
  const DEPTH = 18;
  const count = COLS * ROWS;

  const positions = new Float32Array(count * 3);
  const rand = new Float32Array(count);
  let i = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let cIdx = 0; cIdx < COLS; cIdx++) {
      positions[i * 3] = (cIdx / (COLS - 1) - 0.5) * WIDTH;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = (r / (ROWS - 1) - 0.5) * DEPTH;
      rand[i] = Math.random();
      i++;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aRand", new THREE.BufferAttribute(rand, 1));

  const uniforms = {
    uTime: { value: reduceQ.matches ? 7.0 : 0.0 },
    uMouse: { value: new THREE.Vector2(100, 100) }, // far away = no bump
    uSize: { value: isSmall ? 40.0 : 48.0 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uBase: { value: new THREE.Color("#8d8d99") },
    uAccent: { value: new THREE.Color("#f94d1f") },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uMouse;
      uniform float uSize;
      uniform float uPixelRatio;
      attribute float aRand;
      varying float vMix;
      varying float vFade;

      // 2D simplex noise (Ian McEwan, Ashima Arts; MIT)
      vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m*m; m = m*m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }

      void main() {
        vec3 pos = position;

        float n1 = snoise(vec2(pos.x * 0.14 + uTime * 0.22, pos.z * 0.16 - uTime * 0.08));
        float n2 = snoise(vec2(pos.x * 0.4 - uTime * 0.12, pos.z * 0.45 + uTime * 0.18));
        float elevation = n1 * 1.3 + n2 * 0.35;

        // Pointer swell
        float d = distance(pos.xz, uMouse);
        float bump = exp(-d * d * 0.22) * 1.6;
        elevation += bump;

        pos.y = elevation;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * (1.0 / -mv.z) * (0.7 + aRand * 0.6 + bump * 0.5);

        vMix = smoothstep(0.45, 1.55, elevation + bump * 0.8);

        // fade points toward the plane's edges
        float ex = smoothstep(15.0, 9.0, abs(position.x));
        float ez = smoothstep(9.0, 4.0, abs(position.z));
        vFade = ex * ez * (0.5 + aRand * 0.5);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase;
      uniform vec3 uAccent;
      varying float vMix;
      varying float vFade;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float dist = length(uv);
        if (dist > 0.5) discard;
        float alpha = smoothstep(0.5, 0.18, dist) * vFade;
        vec3 color = mix(uBase, uAccent, vMix);
        gl_FragColor = vec4(color, alpha * 0.9);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  // ---- Pointer tracking (desktop): project to ground plane ----
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const mouseTarget = new THREE.Vector2(100, 100);

  let inView = true;
  let rafId = null;

  if (finePointer) {
    window.addEventListener("pointermove", (e) => {
      if (!inView || reduceQ.matches) return; // no work while paused
      ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, hit)) {
        mouseTarget.set(hit.x, hit.z);
      }
    }, { passive: true });
  }

  // ---- Render loop, paused when hero offscreen / tab hidden ----
  const clock = new THREE.Clock();

  function frame() {
    rafId = null;
    const t = uniforms.uTime.value + Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value = t;

    if (finePointer) {
      uniforms.uMouse.value.lerp(mouseTarget, 0.07);
    } else {
      // ambient drift on touch devices
      uniforms.uMouse.value.set(Math.sin(t * 0.35) * 7.0, Math.cos(t * 0.22) * 3.0);
    }

    renderer.render(scene, camera);
    schedule();
  }

  function schedule() {
    if (!reduceQ.matches && inView && !document.hidden && rafId === null) {
      rafId = requestAnimationFrame(frame);
    }
  }

  // Track reduced-motion live: stop mid-session when enabled,
  // resume when disabled.
  reduceQ.addEventListener("change", () => {
    if (reduceQ.matches && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      renderer.render(scene, camera); // settle on a clean still frame
    } else {
      clock.getDelta(); // discard time spent paused
      schedule();
    }
  });

  new IntersectionObserver((entries) => {
    inView = entries[0].isIntersecting;
    schedule();
  }).observe(mount);

  document.addEventListener("visibilitychange", schedule);

  window.addEventListener("resize", () => {
    const w = mount.clientWidth;
    const h = mount.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(maxDpr()); // re-clamp when moving between monitors
    renderer.setSize(w, h);
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
    if (reduceQ.matches) renderer.render(scene, camera);
  });

  // First paint (also the only paint under reduced motion)
  renderer.render(scene, camera);
  schedule();
}
