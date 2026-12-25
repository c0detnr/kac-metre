import { MathUtils } from 'three';
const { smoothstep } = MathUtils;

export function deformGround(groundY, geometries, left, width) {
  const scars = [];
  const tiles = geometries.map((geo,i) => ({
    geo, base:geo.attributes.position.array.slice(), normals:geo.attributes.normal.array.slice(),
    left:left+i*width, dirty:false,
  }));
  // Aynı çanak ve yükselmiş kenar hem geometriyi hem hareket/çarpışma yüksekliğini değiştirir.
  function offset(x,z) {
    let depth = 0, lip = 0;
    for (const hole of scars) {
      const dx = x-hole.x, dz = z-hole.z;
      if (Math.abs(dx)>hole.r*1.4 || Math.abs(dz)>hole.r*1.4) continue;
      const d = Math.hypot(dx,dz)/hole.r;
      depth = Math.max(depth, .26*hole.r*(1-smoothstep(d,0,1)));
      lip = Math.max(lip, .095*hole.r*(1-smoothstep(Math.abs(d-1),0,.37)));
    }
    // Tahta yolun altını oyma.
    return (lip-depth)*smoothstep(-z, .05,.77);
  }
  function refresh(tile) {
    const {geo,base} = tile, p = geo.attributes.position;
    for (let i=0; i<p.count; i++) p.setY(i,base[i*3+1]+offset(p.getX(i),p.getZ(i)));
    p.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }
  return {
    groundY(x,z=0) { return groundY(x,z)+offset(x,z); },
    crater(x,z,r) {
      z = Math.min(z,-.84);
      if (scars.some(h=>h.r>=r && Math.hypot(h.x-x,h.z-z)<.35)) return;
      scars.push({x,z,r});
      for (const tile of tiles) if (x+r*1.4>=tile.left && x-r*1.4<=tile.left+width) {
        tile.dirty = true;
        refresh(tile);
      }
    },
    clearCraters() {
      scars.length = 0;
      for (const tile of tiles) if (tile.dirty) {
        const {position,normal} = tile.geo.attributes;
        position.array.set(tile.base);
        normal.array.set(tile.normals);
        position.needsUpdate = normal.needsUpdate = true;
        tile.geo.computeBoundingSphere();
        tile.dirty = false;
      }
    },
  };
}
