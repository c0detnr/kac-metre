import * as THREE from 'three';

export function buildKit(m,B,c,look) {
  const vest = look.vest !== 'off', pack = look.pack === 'on';
  const belt = '#34342c', trim = '#252822', tape = '#756e55';
  const chest = { bone:B.chest };
  const box = (color,x,y,z,a,b,d,bone=B.chest) =>
    m.box(x,y,z,a,b,d,{bone,color, bevel:Math.min(.003,a*.4,b*.4,d*.4)});
  const front = vest ? .155 : .132;
  // Arma tabanları, göğüs plakası ve sağ kolun eğimini izler.
  const badge = (width, bone, shoulder) => {
    const g = new THREE.PlaneGeometry(width,width*.66,16,4);
    const p = g.attributes.position;
    for(let i=0;i<p.count;i++) {
      const x = p.getX(i), y = p.getY(i);
      if(shoulder) p.setXYZ(i,x,1.37+y,.259+y*.06-x*x*6.2);
      else p.setXYZ(i,front+.014-y*.18,1.337+y,-x);
    }
    g.computeVertexNormals();
    g.userData.keepUv = true;
    m.add(g,{bone,surface:3,color:'#fff'});
  };
  m.loft({axis:'z',bone:B.upArmR,n:16,sq:5,color:c.gear,rings:[
    [.227,0,1.368,.059,.056],[.25,0,1.368,.06,.052],[.256,0,1.368,.056,.048]],
    warp:p=>{p.z+= (p.y-1.37)*.06-p.x*p.x*6.2;}});
  badge(.103,B.upArmR,true);
  m.prism([[front-.03,1.299],[front+.017,1.299],[front+.003,1.375],[front-.038,1.375]],0,.053,{...chest,color:belt});
  badge(.091,B.chest,false);
  if (vest) {
    for(const y of [1.248,1.279,1.307,1.338,1.369]) {
      for(let i=-3;i<=3;i++) {
        const x = .155 - Math.abs(i)**3*.00052 - Math.max(0,y-1.32)*.23;
        box(c.pouch,x,y,i*.036,.004,.009,.016);
      }
    }

    box(c.pouch,.02,1.13,.19,.05,.06,.022);
    box(belt,.02,1.17,.21,.051,.014,.005);
  }
  if (pack || vest) for(const s of [-1,1]) {
    const z = s*.105;
    m.prism([[pack?-.31:-.14,1.424],[-.11,1.478],[-.03,1.488],[.09,1.451],[front,1.315],
      [front-.015,1.31],[.076,1.437],[-.035,1.467],[-.105,1.458],[pack?-.31:-.14,1.405]],z,.023,{...chest,color:c.gear});
    box(trim,front-.026,1.381,z,.014,.019,.026);
    box(c.pouch,front-.011,1.381,z,.004,.01,.018);
  }
  if (look.pouches !== 'off') {
    if (!vest) box(c.gear,.125,1.15,0,.013,.054,.129);
    for(const z of look.pouches==='three'?[-.085,0,.085]:[-.044,.044]) {
      box(c.pouch,front+.02,1.145,z,.027,.07,.038);
      box(trim,front+.019,1.221,z,.018,.02,.032);
      box(c.gear,front+.026,1.205,z,.028,.016,.04);
      box(belt,front+.053,1.183,z,.004,.036,.01);
      box(tape,front+.058,1.165,z,.002,.009,.008);
      for(const y of [1.103,1.132]) box(c.gear,front+.048,y,z,.003,.009,.036);
    }
  }
  if (look.radio==='on') {
    if (!pack && !vest) box(belt,-.091,1.293,-.113,.038,.055,.038);
    box(c.pouch,-.135,1.295,-.139,.038,.08,.031);
    box(trim,-.135,1.362,-.139,.032,.035,.026);
    m.loft({...chest,color:trim,n:8,rough:.6,rings:[[1.39,-.134,-.154,.008,.008],[1.415,-.134,-.154,.008,.008],[1.735,-.186,-.18,.003,.003]]});
    const path = new THREE.CatmullRomCurve3([[-.11,1.38,-.14],[-.065,1.48,-.138],[.035,1.47,-.13],[front,1.39,-.103]].map(p=>new THREE.Vector3(...p)));
    m.add(new THREE.TubeGeometry(path,16,.005,6),{...chest,color:trim});
    box(trim,front+.001,1.366,-.098,.017,.034,.023);
    for(let i=-2;i<=2;i++) box('#57554c',front+.019,1.367+i*.008,-.098,.002,.0018,.015);
  }
  if(pack) {
    for (const s of [-1,1]) {
      box(c.gear,-.337,1.18,s*.075,.04,.10,.009);
      box(trim,-.373,1.195,s*.075,.009,.021,.015);
      box(c.pouch,-.382,1.195,s*.075,.003,.012,.009);
      box(c.pouch,-.235,1.23,s*.145,.068,.117,.024);
      for(const y of [1.162,1.24,1.302]) box(c.gear,-.235,y,s*.17,.064,.011,.004);
      m.loft({axis:'z',...chest,color:belt,n:14,rings:[[s*.115,-.21,1.005,.061,.061],[s*.14,-.21,1.005,.061,.061]]});
    }
    for(const y of [1.302,1.337,1.372]) for(let i=-2;i<=2;i++)
      box(c.gear,-.333+Math.abs(i)*.005,y,i*.041,.007,.011,.019);
    box(c.pouch,-.317,1.403,0,.012,.026,.102);
    box(trim,-.332,1.389,0,.004,.003,.09);
    box(tape,-.338,1.373,-.078,.004,.016,.004);
  }
  for(const s of [-1,1]) {
    const arm = s>0?B.foreR:B.foreL, hand = s>0?B.handR:B.handL, z = s*.185;
    m.loft({bone:arm,color:c.gear,n:14,rings:[[.888,0,z,.039,.039],[.9,0,z,.042,.041],[.928,0,z,.042,.041],[.93,0,z,.039,.039]]});
    if(look.gloves!=='off') for(let i=0;i<4;i++) box(c.gear,i*.019-.028,.81,z+s*.023,.008,.015,.005,hand);
    const foot = s>0?B.footR:B.footL;
    for(let i=0;i<4;i++) {
      const y = .094+i*.014, x = .058-i*.002;
      const lace = new THREE.CatmullRomCurve3([[-.031,-.005],[0,0],[.031,.005]].map(([offset,dy])=>
        new THREE.Vector3(x-Math.abs(offset)*.53,y+dy*(i%2?1:-1),s*.095+offset)));
      m.add(new THREE.TubeGeometry(lace,6,.0025,5),{bone:foot,color:'#43392b'});
    }
  }
  const wrap = (bone,y,z,r) => {
    for(let i=0;i<5;i++) {
      const h = y+i*.016, radius = r+i*.0017;
      m.loft({bone,color:i%2?'#bbb39a':'#d5ceb5',n:16,wr:.045,capA:false,capB:false,
        rings:[[h,0,z,radius,radius],[h+.002,0,z,radius+.002,radius+.002],[h+.021,0,z,radius+.001,radius+.001]],
        warp:p=>{p.y+=p.x*.14;}});
    }
  };
  if(['both','arm'].includes(look.bandage)) wrap(B.foreL,.952,-.185,.049);
  if(['both','leg'].includes(look.bandage)) wrap(B.shankR,.31,.095,.077);
}
