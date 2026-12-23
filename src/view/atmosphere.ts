import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Q } from './quality.ts';
import { NIGHT, SUN_GLSL, THEME } from './theme.ts';

export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<6;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 7.3; a *= .5; } return s; }
`;

/** 遠くほど空気でかすむ。太陽の方は暖かい色、反対側は青くなる */
export const HAZE_GLSL = /* glsl */ `
vec3 hazeColor(vec3 dir){
  float s = max(dot(dir, ${SUN_GLSL}), 0.);
  return ${THEME.haze};
}
float hazeAmount(float dist){ return 1. - exp(-pow(dist * .00034, .95)); }
`;

export function installHaze(scene: THREE.Scene): void {
  scene.fog = new THREE.FogExp2(0xffffff, 1);
  const c = THREE.ShaderChunk as Record<string, string>;
  c.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vHazePos;\n#endif';
  c.fog_vertex = '#ifdef USE_FOG\nvHazePos = mvPosition.xyz;\n#endif';
  c.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vHazePos;\n${HAZE_GLSL}\n#endif`;
  c.fog_fragment = `#ifdef USE_FOG
    vec3 hazeDir = normalize(transpose(mat3(viewMatrix)) * vHazePos);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(hazeDir), hazeAmount(length(vHazePos)));
  #endif`;
}

// 夜空：天の川と、月のまわりのうす明かり
const NIGHT_SKY = /* glsl */ `
vec3 nightSky(vec3 d){
  float y = max(d.y, 0.), s = max(dot(d, SUN), 0.);
  vec3 col = mix(vec3(.030,.052,.110), vec3(.006,.011,.032), pow(y, .55));
  vec3 across = normalize(vec3(.55, .42, .72));
  float b = dot(d, across);
  vec3 along = normalize(cross(across, vec3(0., 1., 0.))), up = cross(along, across);
  vec2 p = vec2(dot(d, along), dot(d, up)) * 3.4 + b * vec2(1.6, 4.2);
  float cloud = fbm(p * 2.1 + 4.) * .75 + fbm(p * 6.3 + 9.) * .35;
  float band = exp(-b * b * 22.);
  float dark = smoothstep(.42, .62, fbm(p * 3.1 + 21.)) * exp(-b * b * 120.);
  col += mix(vec3(.050,.060,.105), vec3(.115,.088,.092), smoothstep(.3, .7, cloud)) * band * cloud * (1. - dark * .8) * 1.15;
  col += vec3(.16,.20,.30) * pow(s, 60.) * .8 + vec3(.10,.13,.20) * pow(s, 9.) * .35;
  float c = smoothstep(.52, .86, fbm(d.xz / (d.y + .16) * vec2(.9, 1.3) + 2.3));
  col = mix(col, vec3(.030,.040,.066) + vec3(.22,.27,.38) * pow(s, 12.), c * .55 * smoothstep(.02, .2, d.y));
  if (d.y < .0) return mix(hazeColor(d), vec3(.055,.070,.115), smoothstep(0., .35, -d.y));
  return mix(col, hazeColor(d), exp(-y * 11.));
}`;
// 星と月は、にじまないように毎回じかに描く
const STARS = /* glsl */ `
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 starLayer(vec3 d, float n, float few, float size){
  vec3 p = d * n, i = floor(p), f = fract(p) - .5;
  float h = h31(i);
  if (h < few) return vec3(0.);
  vec3 o = (vec3(h31(i + 11.), h31(i + 23.), h31(i + 37.)) - .5) * .6;
  float b = h31(i + 5.);
  return mix(vec3(.75,.86,1.2), vec3(1.2,.95,.72), h31(i + 51.)) * smoothstep(size, 0., length(f - o)) * (.25 + 2.2 * b * b * b);
}
vec3 stars(vec3 d){
  vec3 m = ${SUN_GLSL};
  float s = dot(d, m);
  float disc = smoothstep(.99962, .99970, s);
  vec3 u = normalize(cross(m, vec3(0.,1.,0.))), v = cross(u, m);
  vec2 q = vec2(dot(d, u), dot(d, v)) * 38.;
  float sea = smoothstep(.1, .5, sin(q.x * 3.1 + 1.) * sin(q.y * 3.7 + .4) + sin(q.x * 6.3 + q.y * 4.1) * .35);
  vec3 sky = (starLayer(d, 95., .955, .13) * 1.3 + starLayer(d, 210., .965, .24) * .55) * smoothstep(.02, .22, d.y);
  return sky * (1. - disc) + vec3(4.6, 4.7, 4.5) * (1. - sea * .45) * disc;
}`;
// 夜の雲海：月明かりの雲と、すき間からもれる町の明かり
const NIGHT_CLOUD = `mix(vec3(.014,.021,.042), vec3(.110,.140,.215), shade) + vec3(.09,.12,.19) * back * shade
            + vec3(.62,.33,.12) * smoothstep(.50, .74, vn(p * 1.7 + 8.)) * smoothstep(.62, .40, h) * (.35 + .65 * vn(p * 46.))`;

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }';

/** 空と雲を最初に1回だけ描いておき、あとは貼るだけにする */
export function createSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Mesh {
  const rt = new THREE.WebGLRenderTarget(Q.sky * 2, Q.sky, { type: THREE.HalfFloatType, depthBuffer: false });
  rt.texture.mapping = THREE.EquirectangularReflectionMapping;
  rt.texture.wrapS = THREE.RepeatWrapping;
  const bake = new FullScreenQuad(
    new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; ${NOISE_GLSL} ${HAZE_GLSL}
        const vec3 SUN = ${SUN_GLSL};
        float cover(vec2 p){ 
          vec2 w = vec2(fbm(p*.7+3.), fbm(p*.7+11.)) - .5;
          return smoothstep(.47, .80, fbm(p + w*1.4) + .10*vn(p*.35));
        }
        ${NIGHT ? NIGHT_SKY : ''}
        void main(){
          float az = (vUv.x - .5) * 6.2831853, el = (vUv.y - .5) * 3.1415927;
          vec3 d = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
          ${NIGHT ? 'gl_FragColor = vec4(nightSky(d), 1.); return;' : ''}
          float s = max(dot(d, SUN), 0.);
          float y = max(d.y, 0.);
          vec3 col = mix(vec3(.40,.56,.82), vec3(.055,.15,.40), pow(y, .5));
          col = mix(col, hazeColor(d), exp(-y * 9.));
          col += vec3(1.3,.72,.32) * pow(s, 10.) * .5 + vec3(2.,1.3,.7) * pow(s, 90.) * 1.2;
          if (d.y > .005) {
            vec2 p = d.xz / (d.y + .13) * vec2(1.15, 1.5) + 4.7;
            float c = cover(p);
            vec2 toSun = normalize(SUN.xz) * .16;
            float thick = cover(p + toSun) * .6 + cover(p + toSun*2.2) * .4;
            float lit = exp(-thick * 2.2);
            vec3 cc = mix(vec3(.27,.33,.47), vec3(1.55,1.12,.80), lit);
            cc += vec3(3.2,1.9,.95) * pow(s, 14.) * exp(-c * 3.) * 1.1;
            cc = mix(cc, hazeColor(d), exp(-y * 7.));
            col = mix(col, cc, c * .92 * smoothstep(.0, .10, d.y));
          } else {
            col = mix(hazeColor(d), vec3(.50,.56,.68), smoothstep(0., .35, -d.y));
          }
          gl_FragColor = vec4(col, 1.);
        }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  renderer.setRenderTarget(rt);
  bake.render(renderer);
  renderer.setRenderTarget(null);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(rt.texture).texture;
  scene.environmentIntensity = THEME.ambient;
  pmrem.dispose();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: rt.texture } },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform sampler2D map; ${NIGHT ? STARS : ''}
        void main(){
          vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(clamp(d.y,-1.,1.)) / 3.1415927 + .5);
          vec3 c = textureLod(map, uv, 0.).rgb;
          ${NIGHT ? 'c += stars(d);' : `float s = dot(d, ${SUN_GLSL});
          c += vec3(60.,42.,24.) * smoothstep(.99965, .99985, s);`}
          gl_FragColor = vec4(c, 1.);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 5;
  scene.add(sky);
  return sky;
}

/** 谷を埋める雲海 */
export function createCloudSea(scene: THREE.Scene, level: number): { mesh: THREE.Mesh; time: { value: number }; offset: { value: THREE.Vector2 } } {
  const time = { value: 0 };
  const offset = { value: new THREE.Vector2() };
  const geo = new THREE.RingGeometry(150, 11000, 96, 40);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { time, offset },
      vertexShader: /* glsl */ `varying vec3 vP; varying vec3 vRel; void main(){ vP = position; vec4 w = modelMatrix * vec4(position,1.); vRel = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP; varying vec3 vRel; uniform float time; uniform vec2 offset;
        ${NOISE_GLSL} ${HAZE_GLSL}
        float H(vec2 p){ return fbm(p + vec2(fbm(p*.6+time*.004), fbm(p*.6+5.))*1.1); }
        void main(){
          vec2 p = (vP.xz + offset) / 620. + time * .003;
          float h = H(p);
          vec2 s = normalize(${SUN_GLSL}.xz);
          float shade = clamp((h - H(p + s*.10)) * 3.2 + .5, 0., 1.);
          vec3 dir = normalize(vRel);
          float back = pow(max(dot(normalize(vec3(dir.x,0.,dir.z)), vec3(s.x,0.,s.y)), 0.), 4.);
          vec3 c = ${NIGHT ? NIGHT_CLOUD : 'mix(vec3(.30,.38,.56), vec3(1.15,.90,.72), shade) + vec3(1.1,.6,.28) * back * shade * .6'};
          c = mix(c, hazeColor(dir), hazeAmount(length(vRel)) * .85);
          float a = smoothstep(150., 700., length(vP.xz)) * smoothstep(.22, .42, h + .12);
          gl_FragColor = vec4(c, a);
        }`,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.position.y = level;
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  scene.add(mesh);
  return { mesh, time, offset };
}
