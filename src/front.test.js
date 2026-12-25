import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFront, fronts } from './front.js';
import { WEATHERS, parseForce } from './rules.js';

function field() {
  const me={index:8,x:80}, a={post:9,x:88.5,phase:'burst',lastShot:.3};
  const log=[], mood={time:'night',weather:'rain'};
  const threats={shells:[],shell(x,player,target){ this.shells.push({x,target}); }};
  const front=createFront({
    me, allies:{list:[a]}, threats, audio:{hush(seconds){log.push(seconds);},flare(){}},
    render:{flare(){}},random:()=>.2,
    change(time,weather){Object.assign(mood,{time,weather});},
  });
  const tick=(seconds,dynamic=false)=>{
    for(let i=0;i<seconds*30;i++) front.update(1/30,mood,dynamic);
  };
  return {me,a,log,mood,threats,front,tick};
}

test('Yan mevziye atılan mermi sabit kalır, kaçan asker için telsiz çalmaz',()=>{
  const {front,threats,tick,a,log}=field();
  tick(18);
  a.x=95;
  const hit=threats.shells.pop();
  assert.equal(hit.x,88.5);
  front.impact(hit.target,true);
  tick(14);
  assert.deepEqual(log,[]);
});

test('Dost kaybından sonra çatışma kısılır, telsiz çağrısı yapılmaz',()=>{
  const {front,threats,tick,a,log}=field();
  tick(18);
  const hit=threats.shells.pop();
  a.dead=true;
  front.impact(hit.target,true);
  tick(14);
  assert.deepEqual(log,[12]);
  a.dead=false;
  tick(75);
  assert.ok(threats.shells.every(s=>!s.target));
});

test('Önceden ölen dost ve el sıfırlaması eski isabeti geçersiz kılar',()=>{
  for(const alive of [true,false]) {
    const {front,threats,tick,a,log}=field();
    front.demo(); tick(2);
    a.dead=true;
    if(alive) front.reset();
    front.impact(threats.shells.pop().target,alive);
    tick(13);
    assert.deepEqual(log,[]);
  }
});

test('Sabit hava korunur, değişken havada vakit ve yağış ilerler',()=>{
  const {mood,tick}=field();
  tick(150);
  assert.deepEqual(mood,{time:'night',weather:'rain'});
  tick(44,true);
  assert.equal(mood.weather,'fog');
  tick(70,true);
  assert.equal(mood.time,'morning');
  for(const name of WEATHERS) {
    assert.equal(parseForce('?weather='+name,[]).weather,name);
    assert.ok(fronts[name].every(n=>n!==name && WEATHERS.includes(n)));
  }
});
