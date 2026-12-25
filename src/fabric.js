import * as THREE from 'three';
import { Mesher, noise } from './rifle.js';

export const patterns = {
  forest: ['#555c40', '#31392b', '#87795a', '#272620'],
  steppe: ['#aa956c', '#796245', '#d3be96', '#514533'],
  digital: ['#686d63', '#474e4d', '#999c8b', '#292e30'],
  snow: ['#d5d6cf', '#969e9c', '#f2efe4', '#535d60'],
};
export const skinTones = { olive: '#b58261', light: '#daa786', tan: '#926046', dark: '#68412e' };

// Yüzey türü, renk ve pürüzlülükten bağımsızdır. Silah ve NPC geometrileri bu kanalı taşımaz.
export class Uniform extends Mesher {
  surfaces = [];
  add(geo, options) {
    const count = geo.attributes.position.count;
    for (let i = 0; i < count; i++) this.surfaces.push(options.surface ?? 0);
    return super.add(geo, options);
  }
  build() {
    const g = super.build();
    g.setAttribute('surface', new THREE.Float32BufferAttribute(this.surfaces, 1));
    return g;
  }
}

function texture(data, size) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Aynı doku önizlemede ve cephede, bind pozunun UV'lerinde kalır.
let grain;
function clothNoise() {
  if (grain) return grain;
  const n = 256, data = new Uint8Array(n*n*4);
  for (let i = 0; i < n*n; i++) {
    const x = i%n, y = Math.floor(i/n), u = x/n, v = y/n;
    const tile = (f, k) => {
      const a = u*f, b = v*f;
      const row = t => noise(a,t,k)*(1-u) + noise(a-f,t,k)*u;
      return row(b)*(1-v) + row(b-f)*v;
    };
    const fleck = noise(x,y,10);
    const field = tile(6,3)*.58 + tile(16,2)*.27 + tile(38,5)*.15;
    data.set([field*255, tile(9,6)*255, fleck*255, ((x + (y>>1))%3 ? 235 : 192)], i*4);
  }
  return grain = texture(data,n);
}

const flags = new Map();
function star(x,y) {
  const angle = Math.atan2(x,y) + Math.PI;
  const a = angle % (Math.PI*.4);
  return Math.hypot(x,y) * Math.cos(Math.min(a, Math.PI*.4-a) - Math.PI*.4) < .309;
}
function flagPixel(id,u,v) {
  const red = 0xc03032, white = 0xede7d4, blue = 0x254780;
  switch (id) {
    case 'tr': {
      const x = u*1.5-.5, y = v-.5;
      const moon = x*x+y*y < .0625 && (x-.063)**2+y*y > .04;
      return moon || star((x-.355)/.125,y/.125) ? white : red;
    }
    case 'ua': return v < .5 ? 0x2665ac : 0xf6ce48;
    case 'ru': return v < 1/3 ? white : v < 2/3 ? blue : red;
    case 'de': return v < 1/3 ? 0x191919 : v < 2/3 ? red : 0xe6b438;
    case 'us': {
      if (u >= .42 || v >= 7/13) return Math.floor(v*13)%2 ? white : red;
      const row = Math.round(v*18.57), col = Math.round(u/.07 - (row%2)*.5) + (row%2)*.5;
      return row > 0 && row < 10 && col > 0 && col < 6 &&
        star((u/.07-col)*4.2,(v*18.57-row)*2.1) ? white : 0x25375b;
    }
  }
}

export function flagTexture(id) {
  if (flags.has(id)) return flags.get(id);
  const n = 256, data = new Uint8Array(n*n*4);
  for (let i = 0; i < n*n; i++) {
    const x = i%n, y = Math.floor(i/n), u = (x+.5)/n, v = 1-(y+.5)/n;
    const d = Math.min(u,1-u, v*.66,(1-v)*.66);
    const edge = d < .036;
    const color = edge ? (d > .014 && d < .022 && (x+y)%9 < 6 ? 0xb1a787 : 0x39392d) :
      flagPixel(id,(u-.036)/.928,(v-.054)/.892);
    const k = .85 + ((x+Math.floor(y/2))%3)*.06;
    data.set([(color>>16)*k, ((color>>8)&255)*k, (color&255)*k, 255],i*4);
  }
  const flag = texture(data,n);
  flag.colorSpace = THREE.SRGBColorSpace;
  flag.wrapS = flag.wrapT = THREE.ClampToEdgeWrapping;
  flags.set(id, flag);
  return flag;
}

const amount = { none: 0, light: .48, heavy: 1, dry: 0, damp: .52, soaked: 1 };
export function uniformMaterial(base, look) {
  const material = base.clone();
  material.normalScale.setScalar(.46);
  const cap = look.cover === 'match' ? look.camo : look.cover;
  const palette = id => patterns[id]?.map(hex => new THREE.Color(hex));
  material.onBeforeCompile = shader => {
    base.onBeforeCompile(shader);
    const params = {
      cloth: clothNoise(), insignia: flagTexture(look.flag),
      suit: palette(look.camo), shell: palette(cap) ?? palette(look.camo),
      pixels: new THREE.Vector2(+(look.camo === 'digital'), +(cap === 'digital')),
      stains: new THREE.Vector4(amount[look.mud], amount[look.wet], amount[look.wear], amount[look.blood]),
    };
    for (const [key,value] of Object.entries(params)) shader.uniforms[key] = {value};
    shader.vertexShader = 'attribute float surface; varying float kind; varying vec3 rest;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nkind=surface; rest=position;');
    shader.fragmentShader = `
      varying float kind;
      varying vec3 rest;
      uniform sampler2D cloth, insignia;
      uniform vec3 suit[4], shell[4];
      uniform vec2 pixels;
      uniform vec4 stains;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 st = vMapUv;
      vec4 grain = texture2D(cloth,st);
      if (kind > 2.5) {
        diffuseColor.rgb = texture2D(insignia,st).rgb;
      } else if (kind > .5) {
        bool hat = kind > 1.5;
        float pixel = hat ? pixels.y : pixels.x;
        vec2 uvp = mix(st,(floor(st*46.)+.5)/46.,pixel);
        vec2 field = texture2D(cloth,uvp).rg;
        int i = field.r < .39 ? 1 : field.r > .61 ? 2 : field.g < .32 ? 3 : 0;
        diffuseColor.rgb *= (hat ? shell[i] : suit[i]) * grain.a * 1.18;
      }
      if (kind < -1.5) {
        float side = abs(rest.z);
        float edge = 1.552 + .93*side + .038*smoothstep(.058,.078,side);
        float beard = (1.-smoothstep(edge-.006,edge+.006,rest.y)) * smoothstep(-.03,.012,rest.x);
        float lip = length((rest.yz-vec2(1.578,0.))*vec2(135.,34.));
        float stubble = texture2D(cloth,st*2.8).b;
        beard = max(beard,1.-smoothstep(.72,1.2,lip));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.024,.017,.012),beard*(.34+.56*stubble));
      }
      float grit = grain.r*.56 + grain.g*.29 + grain.b*.15;
      float mud = stains.x*smoothstep(.61,.79,grit + .26*max(0.,1.-rest.y*1.25));
      float scuff = stains.z*smoothstep(.74,.88,grain.b*.56 + grain.g*.44);
      float blood = stains.w*smoothstep(.57,.69,grit + .14 -
        min(length(rest-vec3(.11,1.26,-.14)),length(rest-vec3(.07,.69,.14)))*1.85);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.39,.31,.20),scuff*.65);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.091,.054,.025),mud);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.18,.008,.005),blood);
      diffuseColor.rgb *= 1.-stains.y*.35;
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      roughnessFactor *= 1.-stains.y*(.55+.24*grain.g);
    `);
  };
  return material;
}
