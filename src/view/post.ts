import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { HIGH, Q } from './quality.ts';
import { SUN, THEME } from './theme.ts';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));

/** 仕上げ：速さのぶれ、光のにじみ、朝日の光の筋、色の調整 */
export function createPost(renderer: THREE.WebGLRenderer) {
  const half = { type: THREE.HalfFloatType, depthBuffer: false } as const;
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  main.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  const blurred = new THREE.WebGLRenderTarget(4, 4, half);
  const rays = new THREE.WebGLRenderTarget(4, 4, half);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.7, 1.7);

  const blurU = { map: { value: main.texture }, depth: { value: main.depthTexture }, re: { value: new THREE.Matrix4() }, amount: { value: 0 }, aspect: { value: 1 } };
  const blur = quad(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D map, depth; uniform mat4 re; uniform float amount; uniform float aspect;
    void main(){
      vec4 c = texture2D(map, vUv);
      float d = texture2D(depth, vUv).r;
      vec4 q = re * vec4(vec3(vUv, d) * 2. - 1., 1.);
      vec2 v = (vUv - (q.xy / q.w * .5 + .5)) * amount;
      float l = length(v * vec2(aspect, 1.));
      v *= min(1., .085 / max(l, 1e-5));
      float me = c.a;
      if (me < .5 || l < .0006) { gl_FragColor = c; return; }
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 s = c.rgb; float w = 1.;
      for (int i = 0; i < ${Q.blurSamples}; i++) {
        vec4 t = texture2D(map, vUv + v * ((float(i) + j) / ${Q.blurSamples}. - .5));
        s += min(t.rgb, vec3(12.)) * t.a; w += t.a;
      }
      gl_FragColor = vec4(s / w, me);
    }`,
    blurU,
  );
  const rayU = { map: { value: main.texture }, depth: { value: main.depthTexture }, sun: { value: new THREE.Vector2() }, power: { value: 0 } };
  const rayPass = quad(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D map, depth; uniform vec2 sun; uniform float power;
    void main(){
      vec2 dir = (sun - vUv) * .85;
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 s = vec3(0.);
      for (int i = 0; i < ${Q.raySamples}; i++) {
        float t = (float(i) + j) / ${Q.raySamples}.;
        vec2 p = vUv + dir * t;
        vec3 c = texture2D(map, p).rgb * step(.99999, texture2D(depth, p).r);
        s += min(max(c - .75, 0.), 3.5) * (1. - t * .35);
      }
      gl_FragColor = vec4(s / ${Q.raySamples}. * power, 1.);
    }`,
    rayU,
  );
  const outU = { map: { value: blurred.texture }, rays: { value: rays.texture }, sun: rayU.sun, power: rayU.power, time: { value: 0 }, aspect: blurU.aspect };
  const out = quad(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D map, rays; uniform vec2 sun; uniform float power, time, aspect;
    vec3 aces(vec3 v){
      v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * v;
      vec3 a = v*(v+.0245786)-.000090537, b = v*(.983729*v+.4329510)+.238081;
      return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * (a/b), 0., 1.);
    }
    void main(){
      vec2 o = vUv - .5;
      float ca = dot(o,o) * .0022;
      vec3 c = vec3(texture2D(map, vUv + o*ca).r, texture2D(map, vUv).g, texture2D(map, vUv - o*ca).b);
      c += texture2D(rays, vUv).rgb * ${THEME.rays};
      // レンズに入る光
      vec2 ghost = -(sun - .5);
      for (int i = 1; i < 4; i++) {
        vec2 g = (o - ghost * float(i) * .33) * vec2(aspect, 1.);
        c += vec3(.10,.055,.03) * smoothstep(.045 * float(i), .0, length(g)) * power * .35 * ${THEME.flare};
      }
      c = aces(c * ${THEME.exposure});
      c = mix(c, c*c*(3.-2.*c), .42);
      c = mix(vec3(dot(c, vec3(.2126,.7152,.0722))), c, 1.10);
      c *= 1. - dot(o,o) * .62;
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1./2.4)) - .055, step(.0031308, c));
      c += (fract(sin(dot(gl_FragCoord.xy + fract(time) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022;
      gl_FragColor = vec4(c, 1.);
    }`,
    outU,
  );

  const vp = new THREE.Matrix4();
  const prev = new THREE.Matrix4();
  let first = true;
  const s = new THREE.Vector3();
  return {
    setSize(w: number, h: number) {
      main.setSize(w, h);
      blurred.setSize(w, h);
      rays.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      bloom.setSize(w * Q.bloom * 2, h * Q.bloom * 2);
      blurU.aspect.value = w / h;
    },
    render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number, time: number) {
      camera.updateMatrixWorld();
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (first) prev.copy(vp);
      first = false;
      blurU.re.value.copy(vp).invert().premultiply(prev);
      prev.copy(vp);
      // 1秒間のうち、シャッターが開いている長さで、ぶれの量を決める
      blurU.amount.value = dt > 0 ? Math.min(2, 1 / 95 / dt) : 0;
      s.copy(SUN).transformDirection(camera.matrixWorldInverse);
      const ahead = -s.z;
      s.copy(camera.position).addScaledVector(SUN, 1000).project(camera);
      rayU.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
      const edge = Math.max(Math.abs(s.x), Math.abs(s.y));
      rayU.power.value = ahead > 0 ? THREE.MathUtils.smoothstep(1.9 - edge, 0, 0.9) : 0;
      outU.time.value = time;

      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(blurred);
      blur.render(renderer);
      renderer.setRenderTarget(rays);
      rayPass.render(renderer);
      bloom.render(renderer, blurred, blurred, dt, false);
      renderer.setRenderTarget(null);
      out.render(renderer);
    },
    high: HIGH,
  };
}
