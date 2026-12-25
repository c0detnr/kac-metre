import * as THREE from 'three';

// Yüz ölçüleri mm. Çene, elmacık kemiği ve burun köprüsü birlikte biçimlenir.
export function buildHead(m, bone, c, look) {
  const {face, beard, mask, glasses, helmet, accessory} = look;
  const [jaw, cheek, nose] = {angular:[58,75,119], narrow:[48,69,123], wide:[65,79,115]}[face];
  const hood = mask === 'hood', covered = mask !== 'open';
  const hair = '#30251f', rubber = '#232625', rim = '#484a41', black = '#111514';
  const tone = amount => new THREE.Color(c.skin).multiplyScalar(amount);
  const loft = (color, rings, extra) => m.loft({bone, color, n:24, rough:.76,
    rings:rings.map(row => row.map(value => value*.001)), ...extra});
  const blob = (color,x,y,z,w,h,d,tilt=0) => {
    const g = new THREE.SphereGeometry(1,12,8);
    g.scale(w*.001,h*.001,d*.001).rotateX(tilt).translate(x*.001,y*.001,z*.001);
    m.add(g,{bone,color,rough:.69});
  };
  const box = (color,x,y,z,w,h,d) => m.box(x*.001,y*.001,z*.001,w*.001,h*.001,d*.001,{bone,color,rough:.62});
  const line = (color, points, radius) => {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p).multiplyScalar(.001)));
    m.add(new THREE.TubeGeometry(path, points.length*2, radius*.001, 6), {bone,color});
  };
  loft(c.skin, [
    [1524,56,0,24,26],[1530,39,0,54,jaw*.7],[1541,21,0,73,jaw],
    [1559,12,0,84,jaw+5],[1577,7,0,91,cheek-5],[1601,4,0,94,cheek],
    [1614,2,0,94,cheek],[1628,0,0,94,cheek-1],[1642,0,0,99,cheek],
    [1656,0,0,99,76],[1685,0,0,94,75],[1714,-4,0,81,65],[1745,-5,0,44,36],
  ], {n:40, surface:!covered && beard!=='none' ? -2 : -1, sq:2.45, warp:p=>{
    if (p.x < .04) return;
    const z = Math.abs(p.z)*1000, y = p.y*1000;
    const hollow = (a,b,w,h) => Math.exp(-(((z-a)/w)**2 + ((y-b)/h)**2));
    p.x += .005*hollow(43,1602,20,12) - .007*hollow(32,1627,19,12) - .008*hollow(50,1570,18,24);
  }, tint:(p,col)=>{
    if (p.x < 0) col.multiplyScalar(.7);
    if (!hood && p.x < .012 && p.y > 1.58 + p.x*.26) col.lerp(new THREE.Color(hair),.78);
    if (p.x > .05 && p.y > 1.614 && p.y < 1.64) col.multiplyScalar(.64);
    if (hood && p.x < .046) col.set('#292d2c');
  }});
  for (const s of [-1,1]) {
    if (!hood && look.headset !== 'on') {
      blob(tone(.8),-4,1607,s*cheek,14,26,10);
      blob(tone(.46),-1,1608,s*(cheek+7),8,16,4);
    }
    const z = 31*s;
    blob(tone(.42),84,1625,z,6,7,17);
    blob('#a59684',86,1626,z,6,4.1,14);
    line(tone(.49),[[93,1627,s*17],[92,1630,z],[83,1628,s*45]],1.7);
    blob('#3c3426',91.6,1626,z,1.5,4.6,5);
    blob('#171514',93,1626,z,1,3,2.8);
    blob('#efe2c7',94,1627,z+1, .5,.75,.65);
    line(tone(.73),[[93,1622,s*17],[91,1621,z],[81,1624,s*46]],1.6);
    line(hair,[[96,1636,s*12],[94,1639,s*27],[87,1641,s*41],[78,1637,s*52]],3.3);
  }
  if (!covered) {
    loft(c.skin,[[1586,95,0,7,8],[1591,103,0,13,14],[1597,104,0,nose-104,11],
      [1605,100,0,nose-105,9],[1627,92,0,10,7],[1641,91,0,8,10]],{n:14});
    for (const s of [-1,1]) {
      blob(tone(.9),100,1593,s*10,7,5,5);
      blob(tone(.23),105,1589,s*10,4,1.7,3);
    }
    const lip = new THREE.Color(c.skin).lerp(new THREE.Color('#793d32'),.43);
    blob(lip,94,1569,0,4.2,3.7,21);
    blob(lip,94,1563,0,4.6,4,19);
    line(tone(.26),[[92,1565,-22],[98.5,1566,0],[92,1565,22]],1);
    if (beard === 'full') {
      loft(hair,[[1512,56,0,28,33],[1521,36,0,62,jaw*.87],[1541,19,0,83,jaw+4],
        [1556,12,0,86,jaw+9]], {wr:.065, sq:2.45,capB:false,warp:p=>{
          p.y += Math.max(0,Math.abs(p.z)-.026)*.88 + Math.max(0,.06-p.x)*.21;
        }});
    }
    if (beard === 'full') for (const s of [-1,1]) {
      line(hair,[[99,1579,s*2],[98,1578,s*14],[93,1574,s*24],[89,1566,s*29]],5);
    }
  } else {
    const fabric = hood ? '#292d2c' : c.scarf;
    loft(fabric,[[1496,4,0,68,72],[1510,8,0,83,78],[1530,14,0,89,82],
      [1544,12,0,96,85],[1555,13,0,90,82],[1566,11,0,98,83],
      [1578,12,0,94,82],[1595,11,0,102,85],[1600,10,0,105,87],[1604,9,0,104,85]],{
      wr:hood?.02:.07,sq:2.35,warp:p=>{
        if (p.y>1.588) p.y+=Math.max(0,.032-Math.abs(p.z))*.34;
      }});
    if (hood) {
      loft(fabric,[[1583,-33,0,76,71],[1620,-35,0,77,78],[1662,-32,0,82,77]], {sq:2.7});
      loft(fabric,[[1649,0,0,103,85],[1654,0,0,106,86],[1690,0,0,101,84]]);
      for(const s of [-1,1]) blob(fabric,-5,1625,s*66,78,53,22);
    }
  }
  // Kask feneri ve raylar başla aynı kemikte kalır.
  const steel = helmet === 'steel', patrol = helmet === 'patrol';
  const w = steel ? 145 : 130, h = steel ? 123 : 110;
  const shape = p => {
    if (p.y < 1.69) p.y += Math.min(0,p.x)*.38 + Math.max(0,p.x)*.12 -
      (patrol ? .041 : steel ? .022 : 0)*THREE.MathUtils.smoothstep(Math.abs(p.z),.056,.108);
  };
  loft(c.helmet,[[1662,-6,0,w-12,h-10],[1656,-6,0,w,h],[1668,-6,0,w,h],[1681,-6,0,129,108],
    [1712,-6,0,126,105],[1749,-8,0,111,93],[1780,-10,0,77,66],[1795,-10,0,43,36],[1799,-10,0,14,12]],
    {warp:shape,n:32,capA:false, surface:look.cover==='plain'?0:2,wr:steel?0:.018});
  loft(rubber,[[1658,-6,0,w-5,h-5],[1654,-6,0,w+1,h+1],[1661,-6,0,w+2,h+2],[1664,-6,0,w-3,h-3]],
    {warp:shape,n:32,capA:false,capB:false});
  loft(rubber,[[1654,-6,0,w,h],[1662,-6,0,91,70]],{warp:shape,n:32,capA:false,capB:false});
  for(const s of [-1,1]) {
    line(c.gear,[[29,1660,s*84],[19,1602,s*81],[54,1544,s*63],[73,1527,s*25]],4.6);
    if(!steel) {
      for(let i=-3;i<=3;i++) {
        const z = 108-i*i*.9;
        box(rubber,i*15-7,1685,s*(z-5),8,10,7);
        box(rim,i*15-7,1685,s*(z+3),5,7,2);
      }
    }
    if((look.headset === 'on')) {
      const offset = patrol || steel ? 10 : 0;
      loft(rubber,[[s*69,-6,1614,32,42],[s*(102+offset),-6,1614,36,45],[s*(111+offset),-6,1614,31,40]],{axis:'z',sq:2.6,n:16});
      loft(c.gear,[[s*(109+offset),-6,1614,31,40],[s*(119+offset),-6,1614,27,36],[s*(122+offset),-6,1614,21,28]],{axis:'z',sq:2.8,n:16});
      line(rim,[[-40,1610,s*(115+offset)],[-36,1643,s*(117+offset)],[-13,1678,s*110],[21,1643,s*(117+offset)],[27,1610,s*(115+offset)]],2.6);
      box(rubber,-6,1618,s*(122+offset),14,6,1.5);
    }
    if (glasses !== 'none') {
      line(black,[[6,1638,s*84],[69,1641,s*78],[106,1645,s*48],[112,1644,0]],3.8);
      line(black,[[110,1638,0],[111,1614,s*14],[100,1607,s*41],[83,1613,s*65],[76,1640,s*73]],2.3);
    }
  }
  if (accessory === 'mount') {
    box(rubber,120,1717,0,10,27,29);
    box(rim,133,1721,0,7,19,19);
    box(black,142,1725,0,5,12,13);
    for (const s of [-1,1]) box(rubber,145,1724,s*17,8,18,4);
    box(c.gear,-132,1705,0,13,23,37);
    box(rubber,-146,1705,0,3,24,9);
  } else if (accessory === 'lamp') {
    box(rubber,-4,1686,114,29,12,9);
    loft(rubber,[[-50,1686,127,11,11],[28,1686,127,11,11],[34,1686,127,16,16],[56,1686,127,16,16]],{axis:'x',n:12});
    blob('#c4cdba',56,1686,127,2,12,12);
  }
}

// Ayrı saydam geçiş, gözlerin cam arkasından seçilmesini sağlar.
export function addLenses(m,bone) {
  for (const s of [-1,1]) {
    const g = new THREE.PlaneGeometry(1,1,16,5);
    const p = g.attributes.position;
    for (let i=0;i<p.count;i++) {
      const t = .5 - s*p.getX(i), v = p.getY(i)+.5;
      const z = .003 + t*.071;
      const y = 1.606 + .022*Math.exp(-t*9) + .012*t*t;
      p.setXYZ(i,.113-.036*t*t, y+(1.643-y)*v, s*z);
    }
    g.computeVertexNormals();
    m.add(g,{bone,color:'#ffffff'});
  }
}
