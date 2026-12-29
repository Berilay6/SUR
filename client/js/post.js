// Hafif işlem zinciri: sahne + silah -> çeyrek çözünürlükte parlama -> ton eşleme.
// three.js'in EffectComposer/UnrealBloom zinciri tümleşik ekran kartlarında kare süresinin üçte ikisini alıyordu.
import * as THREE from 'three';

const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
quad.frustumCulled = false; const cam = new THREE.Camera(), VS = 'varying vec2 u; void main(){ u = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fs, toneMapped = false) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), vertexShader: VS, fragmentShader: 'varying vec2 u; ' + fs, depthTest: false, depthWrite: false, toneMapped });
const target = (o) => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, depthBuffer: false, ...o }); // piksel başına 4 bayt, HDR

export class Post {
  constructor(renderer) {
    this.r = renderer; this.scene = target({ depthBuffer: true, samples: 4 }); this.a = [target(), target()]; this.b = [target(), target()]; this.px = new THREE.Vector2();
    this.bright = pass({ t: null, d: new THREE.Vector2() }, 'uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture2D(t, u + d * vec2(i < 2 ? -1. : 1., i % 2 == 0 ? -1. : 1.)).rgb, vec3(12.)); c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.05, 1.7, l), 1.); }');
    this.blur = pass({ t: null, d: new THREE.Vector2() }, 'uniform sampler2D t; uniform vec2 d; void main(){ gl_FragColor = vec4(texture2D(t, u).rgb * .227 + (texture2D(t, u + d * 1.385).rgb + texture2D(t, u - d * 1.385).rgb) * .316 + (texture2D(t, u + d * 3.231).rgb + texture2D(t, u - d * 3.231).rgb) * .0703, 1.); }');
    // FXAA son adıma gömülü: kenarı parlaklık farkından bulur, kenar boyunca karıştırır
    this.out = pass({ t: null, a: null, b: null, k: 0, f: 0, d: new THREE.Vector2() }, `uniform sampler2D t, a, b; uniform float k, f; uniform vec2 d;
      vec3 T(vec2 p){ vec3 c = texture2D(t, p).rgb; return c / (1. + max(c.r, max(c.g, c.b))); } float L(vec3 c){ return sqrt(dot(c, vec3(.3, .59, .11))); }
      vec3 fxaa(){ vec3 m = T(u); float M = L(m), nw = L(T(u + d * vec2(-1., 1.))), ne = L(T(u + d)), sw = L(T(u - d)), se = L(T(u + d * vec2(1., -1.))), lo = min(M, min(min(nw, ne), min(sw, se))), hi = max(M, max(max(nw, ne), max(sw, se)));
        if (hi - lo > max(.03, hi * .1)) { vec2 g = vec2(-(nw + ne - sw - se), ne + se - nw - sw); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((nw + ne + sw + se) * .03, .008)), -8., 8.) * d;
          vec3 A = .5 * (T(u - g / 6.) + T(u + g / 6.)), B = A * .5 + .25 * (T(u - g * .5) + T(u + g * .5)); float l = L(B); m = l < lo || l > hi ? A : B; }
        return m / max(1. - max(m.r, max(m.g, m.b)), .01); }
      void main(){ vec3 c = f > 0. ? fxaa() : texture2D(t, u).rgb; if (k > 0.) c += (texture2D(a, u).rgb * .5 + texture2D(b, u).rgb * .5) * k; gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`, true);
  }
  set(samples) { this.r.getDrawingBufferSize(this.px); const { x, y } = this.px; if (this.scene.samples !== samples) { this.scene.samples = samples; this.scene.dispose(); } this.scene.setSize(x, y); for (const [l, q] of [[this.a, 4], [this.b, 12]]) for (const t of l) t.setSize(Math.max(1, Math.ceil(x / q)), Math.max(1, Math.ceil(y / q))); }
  draw(mat, to, src, dx, dy) { quad.material = mat; mat.uniforms.t.value = src.texture; mat.uniforms.d?.value.set(dx, dy); this.r.setRenderTarget(to); this.r.render(quad, cam); }
  render(scene, camera, over, bloom, fxaa) {
    const { r, a, b, blur } = this; r.setRenderTarget(this.scene); r.clear(); r.render(scene, camera); if (over) { r.clearDepth(); r.render(...over); }
    if (bloom) {
      this.draw(this.bright, a[0], this.scene, 1 / this.scene.width, 1 / this.scene.height);
      this.draw(blur, a[1], a[0], 1 / a[0].width, 0); this.draw(blur, a[0], a[1], 0, 1 / a[0].height);
      this.draw(blur, b[0], a[0], 1 / b[0].width, 0); this.draw(blur, b[1], b[0], 0, 1 / b[0].height); this.draw(blur, b[0], b[1], 2 / b[0].width, 0); this.draw(blur, b[1], b[0], 0, 2 / b[0].height);
    }
    const o = this.out.uniforms; o.a.value = a[0].texture; o.b.value = b[1].texture; o.k.value = bloom ? 0.3 : 0; o.f.value = fxaa ? 1 : 0; this.draw(this.out, null, this.scene, 1 / this.scene.width, 1 / this.scene.height);
  }
}
