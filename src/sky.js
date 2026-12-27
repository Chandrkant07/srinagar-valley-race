import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SKY = /* glsl */`
uniform sampler2D uNoise; uniform vec3 uSunDir;
vec3 evening(vec3 d){
  float h=max(d.y,0.), mu=max(dot(d,uSunDir),0.);
  vec3 low=mix(vec3(.50,.36,.52),vec3(1.35,.60,.34),pow(mu,3.));
  vec3 c=mix(low,vec3(.30,.40,.70),smoothstep(0.,.30,h)); c=mix(c,vec3(.09,.17,.42),smoothstep(.2,.85,h));
  c+=vec3(1.5,.62,.24)*pow(mu,18.)*.55+vec3(3.,1.5,.6)*pow(mu,220.);
  vec2 p=d.xz/(h+.16); // clouds on a flat layer, stretched by the wind
  float n=texture2D(uNoise,vec2(p.x*.055+p.y*.02,p.y*.10)).r*.62+texture2D(uNoise,p*vec2(.21,.33)+.3).g*.38;
  float cover=smoothstep(.47,.66,n)*smoothstep(.02,.14,h), core=smoothstep(.56,.78,n);
  vec3 pink=mix(vec3(1.0,.50,.52),vec3(1.9,.92,.60),pow(mu,4.)), under=vec3(.42,.32,.48);
  c=mix(c,mix(pink,under,core*.75),cover*.82);
  return mix(c,vec3(.30,.33,.46),smoothstep(0.,-.12,d.y)); // snow below the horizon
}
vec3 plain(vec3 d){ return mix(vec3(.55,.62,.70),mix(vec3(.42,.62,.82),vec3(.16,.36,.66),smoothstep(0.,.7,d.y)),smoothstep(-.06,.05,d.y)); }
`;
/** Evening sky painted into an HDR panorama. The same picture is the backdrop, the light and the reflections. */
export class Sky {
  constructor(renderer, scene, uniforms) {
    const paint = (w, h, day) => {
      const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
      const q = new FullScreenQuad(new THREE.ShaderMaterial({
        uniforms: { uNoise: uniforms.uNoise, uSunDir: uniforms.uSunDir },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `${SKY} varying vec2 vUv; void main(){ float t=(vUv.x-.5)*6.2831853, f=(vUv.y-.5)*3.1415927; gl_FragColor=vec4(${day ? 'plain' : 'evening'}(vec3(cos(t)*cos(f),sin(f),sin(t)*cos(f))),1.); }`,
      }));
      renderer.setRenderTarget(rt); q.render(renderer); renderer.setRenderTarget(null); q.material.dispose(); q.dispose();
      rt.texture.mapping = THREE.EquirectangularReflectionMapping; return rt;
    };
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = day => { const rt = paint(1024, 512, day), e = pmrem.fromEquirectangular(rt.texture).texture; rt.dispose(); return e; };
    this.evening = env(false); this.day = env(true); pmrem.dispose();
    this.panorama = paint(2048, 1024, false);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthWrite: false, uniforms: { map: { value: this.panorama.texture }, uSunDir: uniforms.uSunDir },
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=vec4(p.xy,p.w*.999999,p.w); }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uSunDir; varying vec3 d; void main(){ vec3 v=normalize(d);
        vec3 c=textureLod(map,vec2(atan(v.z,v.x)*.15915494+.5,asin(clamp(v.y,-1.,1.))*.31830989+.5),0.).rgb;
        c+=vec3(26.,15.,6.)*smoothstep(.99965,.99985,dot(v,uSunDir));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 10; this.dome.visible = false; scene.add(this.dome);
  }
}
