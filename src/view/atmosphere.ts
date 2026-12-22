import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Q } from './quality.ts';

// 朝日の向き。進む先の左前、低い位置
export const SUN = new THREE.Vector3(-0.44, 0.215, -0.87).normalize();
const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;

export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<6;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 7.3; a *= .5; } return s; }
`;

/** 遠くほど空気でかすむ。太陽の方は暖かい色、反対側は青くなる */
export const HAZE_GLSL = /* glsl */ `
vec3 hazeColor(vec3 dir){
  float s = max(dot(dir, ${v3(SUN)}), 0.);
  return mix(vec3(.36,.50,.76), vec3(1.02,.68,.44), pow(s, 3.) * .72) + vec3(1.5,.85,.4) * pow(s, 24.) * .55;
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
        const vec3 SUN = ${v3(SUN)};
        float cover(vec2 p){ 
          vec2 w = vec2(fbm(p*.7+3.), fbm(p*.7+11.)) - .5;
          return smoothstep(.47, .80, fbm(p + w*1.4) + .10*vn(p*.35));
        }
        void main(){
          float az = (vUv.x - .5) * 6.2831853, el = (vUv.y - .5) * 3.1415927;
          vec3 d = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az));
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
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: rt.texture } },
      vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir; uniform sampler2D map;
        void main(){
          vec3 d = normalize(vDir);
          vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + .5, asin(clamp(d.y,-1.,1.)) / 3.1415927 + .5);
          vec3 c = textureLod(map, uv, 0.).rgb;
          float s = dot(d, ${v3(SUN)});
          c += vec3(60.,42.,24.) * smoothstep(.99965, .99985, s);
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
          vec2 s = normalize(${v3(SUN)}.xz);
          float shade = clamp((h - H(p + s*.10)) * 3.2 + .5, 0., 1.);
          vec3 dir = normalize(vRel);
          float back = pow(max(dot(normalize(vec3(dir.x,0.,dir.z)), vec3(s.x,0.,s.y)), 0.), 4.);
          vec3 c = mix(vec3(.30,.38,.56), vec3(1.15,.90,.72), shade) + vec3(1.1,.6,.28) * back * shade * .6;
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
