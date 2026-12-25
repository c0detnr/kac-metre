import test from 'node:test';
import assert from 'node:assert/strict';
import { appearance, loadAppearance, saveAppearance, sections } from './appearance.js';
import { createSoldier, previewOutfit, removeOutfit } from './soldier.js';
import { flagTexture } from './fabric.js';

test('bozuk kayıt yalnızca geçersiz alanları sıfırlar', () => {
  const input = {flag:'ua', camo:'snow', pack:'off', face:'constructor', skin:['dark'], unknown:1};
  assert.deepEqual(appearance(input), {...appearance(), flag:'ua', camo:'snow', pack:'off'});
  assert.deepEqual(appearance(null), appearance());
  for (const [,section] of sections) for (const [key,[,options]] of Object.entries(section)) {
    for (const value in options) assert.equal(appearance({[key]:value})[key],value);
  }
});

test('yerel kayıt, bozuk JSON ve depolama engeli', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let stored = '{';
  try {
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      setItem(key,text) { assert.equal(key,'km.soldier.1'); stored=text; },
      getItem() { return stored; },
    }});
    assert.deepEqual(loadAppearance(),appearance());
    const custom = appearance({camo:'digital',flag:'de',glasses:'yellow',mask:'hood',beard:'full'});
    assert.equal(saveAppearance(custom),true);
    assert.deepEqual(loadAppearance(),custom);
    Object.defineProperty(globalThis,'localStorage',{get(){throw new Error('depolama kapalı');}});
    assert.equal(saveAppearance(custom),false);
    assert.deepEqual(loadAppearance(),appearance());
  } finally {
    if (original) Object.defineProperty(globalThis,'localStorage',original);
    else delete globalThis.localStorage;
  }
});

test('her bayrak göğse ve sağ kola bağlı, önizleme geometri ve camları geçerli', () => {
  const flags = new Set();
  for (const [i,flag] of ['tr','ua','ru','de','us'].entries()) {
    const look = appearance({flag,helmet:['patrol','steel','fast'][i%3],face:['narrow','wide','angular'][i%3],
      mask:['open','hood','gaiter'][i%3], glasses:['clear','black','yellow','none'][i%4],bandage:'both'});
    const model = previewOutfit(look);
    const {geometry:g, skeleton} = model;
    const {surface,skinIndex,position} = g.attributes;
    const attached = new Set();
    for(let j=0;j<surface.count;j++) if(surface.getX(j)===3) attached.add(skeleton.bones[skinIndex.getX(j)].name);
    assert.deepEqual(attached,new Set(['chest','upArmR']));
    assert.equal(g.groups.length,look.glasses==='none'?1:2);
    assert.equal(g.groups.reduce((sum,group)=>sum+group.count,0),g.index.count);
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count,position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(g.index.array.every(k=>k<position.count));
    flags.add(flagTexture(flag).image.data.join());
    skeleton.dispose();
    removeOutfit(model);
  }
  assert.equal(flags.size,5);
});

test('görünüm değişimi iskeleti, silahları, pozu ve yaralanmayı korur', () => {
  const player = createSoldier({appearance:appearance()});
  player.setWeapon('aug');
  player.setBack('m416','reddot');
  player.setState('aim');
  player.update(.03);
  const mesh = player.group.children[0];
  const prior = mesh.getObjectByName('uniform');
  let disposed = false;
  prior.geometry.addEventListener('dispose',()=>disposed=true);
  player.setAppearance(appearance({pack:'off',vest:'off',knees:'off',gloves:'off',radio:'off',pouches:'off'}));
  assert.ok(disposed);
  assert.equal(mesh.getObjectByName('uniform').skeleton,mesh.skeleton);
  assert.equal(player.state,'aim');
  assert.equal(player.weapon,'aug');
  assert.equal(player.back,'m416');
  player.sever('legR');
  player.setAppearance(appearance({skin:'dark',mask:'hood'}));
  player.update(.03);
  assert.ok(player.severed.has('legR'));
  assert.equal(mesh.children.filter(child=>child.name==='uniform').length,1);
  player.dispose();
})
