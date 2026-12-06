
(async function(){
"use strict";
const $=s=>document.querySelector(s);
const lbar=$('#lbar');lbar.style.width='25%';
const ITEMS=JSON.parse($('#items').textContent);
const rub=n=>Number(n||0).toLocaleString('ru-RU')+' ₽';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ACC='#e4002b';
/* ---------- «иммерсивные» буквы заголовков ---------- */
  function fxLetters(el) {
    if (!el) return;
    var k = 0;
    (function walk(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement("span"); w.className = "w";
            Array.from(part).forEach(function (ch) {
              var s = document.createElement("span"); s.className = "ch"; s.style.setProperty("--i", k++); s.textContent = ch; w.appendChild(s);
            });
            frag.appendChild(w);
          });
          c.parentNode.replaceChild(frag, c);
        } else if (c.nodeType === 1 && !c.classList.contains("ch") && !c.classList.contains("w")) walk(c);
      });
    })(el);
    el.classList.add("fx");
  }
document.querySelectorAll('.flogo,.loader .lg').forEach(fxLetters);
if(matchMedia('(hover: hover)').matches&&!still)addEventListener('pointermove',e=>{const r=document.documentElement.style;
  r.setProperty('--mx',(e.clientX/innerWidth*2-1).toFixed(3));r.setProperty('--my',(e.clientY/innerHeight*2-1).toFixed(3))},{passive:true});

/* без WebGL — обычный каталог */
if(!window.THREE||!(()=>{try{const c=document.createElement('canvas');return !!(c.getContext('webgl')||c.getContext('experimental-webgl'))}catch(e){return false}})()){
  location.replace('/cases/dazein/home.html');return;
}

/* ---------- текстуры карточек ---------- */
const W=512,H=720;
function loadImg(src){return new Promise(r=>{if(!src)return r(null);setTimeout(()=>r(null),4000);const im=new Image();im.decoding='async';im.onload=()=>r(im);im.onerror=()=>r(null);im.src=src})}
function drawCard(c,p,i,im){
  const g=c.getContext('2d');
  let gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#1d1d1d');gr.addColorStop(1,'#0d0d0d');g.fillStyle=gr;g.fillRect(0,0,W,H);
  // фото на светлой подложке — как карточки на сайте
  const px=24,py=24,pw=W-48,ph=520;
  g.fillStyle=['#ededed','#e7e7e7','#f0f0f0','#eaeaea'][i%4];g.fillRect(px,py,pw,ph);
  if(im){const k=Math.min(pw/im.width,ph/im.height)*.94,w=im.width*k,h=im.height*k;g.drawImage(im,px+(pw-w)/2,py+(ph-h)/2,w,h)}
  // номер и красная полоса
  g.fillStyle=ACC;g.fillRect(px,py,6,64);
  g.fillStyle='#101010';g.font='800 15px Inter';g.textAlign='left';g.fillText(String(i+1).padStart(2,'0'),px+18,py+30);
  if(p.old>p.p){g.fillStyle=ACC;g.fillRect(W-24-74,py+14,60,26);g.fillStyle='#fff';g.font='800 13px Inter';g.fillText('SALE',W-24-62,py+32)}
  // подписи
  g.fillStyle='#9c9c9c';g.font='600 14px Inter';g.fillText(String(p.b||'').toUpperCase(),px,py+ph+38);
  g.fillStyle='#f1f1f1';g.font='56px "Bebas Neue"';
  let name=String(p.n||'').toUpperCase();while(g.measureText(name).width>pw&&name.length>4)name=name.slice(0,-2)+'…';
  g.fillText(name,px,py+ph+92);
  g.font='800 20px Inter';g.fillStyle=p.old>p.p?ACC:'#f1f1f1';g.fillText(rub(p.p),px,py+ph+130);
  if(p.old>p.p){const w=g.measureText(rub(p.p)).width;g.fillStyle='#9c9c9c';g.font='500 16px Inter';const o=rub(p.old);g.fillText(o,px+w+14,py+ph+130);g.fillRect(px+w+14,py+ph+124,g.measureText(o).width,1.5)}
  g.fillStyle=ACC;g.font='56px "Bebas Neue"';g.textAlign='right';g.fillText('_',W-24,py+ph+92);
}
try{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2500))])}catch(e){}
lbar.style.width='50%';
const imgs=await Promise.all(ITEMS.map(p=>loadImg(p.img||('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(p.art.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" '))))));
ITEMS.forEach((p,i)=>{p.canvas=document.createElement('canvas');p.canvas.width=W;p.canvas.height=H;drawCard(p.canvas,p,i,imgs[i])});
lbar.style.width='75%';

/* ---------- сцена ---------- */
const canvas=$('#gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
// цвета выводятся как заданы (#e4002b): с sRGB-пересчётом и ACES красный уходил в розовый
renderer.outputEncoding=THREE.LinearEncoding;renderer.toneMapping=THREE.NoToneMapping;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0d0d0d);scene.fog=new THREE.FogExp2(0x0d0d0d,.05);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,200);camera.position.set(0,0,6);

scene.add(new THREE.AmbientLight(0xffffff,.22));
scene.add(new THREE.HemisphereLight(0xffffff,0x200008,.3));
const red=new THREE.PointLight(0xe4002b,2.2,20);red.position.set(-3,2,3);scene.add(red);
const white=new THREE.PointLight(0xffffff,1.3,18);white.position.set(3.5,1,3);scene.add(white);
const red2=new THREE.PointLight(0xe4002b,1.4,14);red2.position.set(2,-3,-1);scene.add(red2);

// объёмный логотип DASEIN STORE_ на первом экране — каждая буква отдельной 3D-деталью:
// лицо белое с чёрным контуром, толщина — чёрные слои позади. Буквы плавают и поворачиваются по отдельности.
const LW=1024,PX=3.7/LW,FONT='330px "Bebas Neue"',PAD=14,CH=300,BASE=262,LAYERS=18;
const logo=new THREE.Group(),letters=[],logoMats=[];
{
  const mg=document.createElement('canvas').getContext('2d');mg.font=FONT;
  const lines=[['DASEIN',330],['STORE_',650]];
  const w=Math.max(...lines.map(([t])=>mg.measureText(t).width)),x0=(LW-w)/2;
  let idx=0;
  lines.forEach(([text,base])=>{
    let x=x0;
    for(const chr of text){
      const cw=mg.measureText(chr).width,c=document.createElement('canvas');
      c.width=Math.ceil(cw)+PAD*2;c.height=CH;
      const g=c.getContext('2d');g.font=FONT;g.lineJoin='round';
      g.lineWidth=10;g.strokeStyle='#000';g.strokeText(chr,PAD,BASE);   // чёрный контур
      g.fillStyle='#fff';g.fillText(chr,PAD,BASE);                       // белое лицо
      const tex=new THREE.CanvasTexture(c);tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
      const geo=new THREE.PlaneGeometry(c.width*PX,CH*PX);
      const grp=new THREE.Group();
      for(let i=LAYERS-1;i>=0;i--){
        const k=i/(LAYERS-1);
        const col=i===0?0xffffff:new THREE.Color().setScalar(.09-.08*k).getHex(); // толщина: от тёмно-серого к чёрному
        const mat=new THREE.MeshBasicMaterial({map:tex,color:col,transparent:true,side:THREE.DoubleSide,alphaTest:i===0?0:.5,depthWrite:i!==0});
        const m=new THREE.Mesh(geo,mat);m.position.z=-i*.014;m.renderOrder=LAYERS-i;grp.add(m);logoMats.push(mat);
      }
      const cx=x-PAD+c.width/2,cy=base-BASE+CH/2;
      grp.position.set((cx-LW/2)*PX,(360-cy)*PX,0);
      grp.userData={x:grp.position.x,y:grp.position.y,i:idx++,dir:Math.sign(cx-LW/2)||1};
      logo.add(grp);letters.push(grp);
      x+=cw;
    }
  });
}
logo.position.set(1.4,.45,-1);logo.rotation.set(0,-.3,.04);scene.add(logo);
let logoY=.45;
function placeFigure(){ // ступни фигуры — чуть выше кромки подвала (в конце страницы), голова — ниже шапки
  if(!fig)return;
  const ft=document.querySelector('footer'),visH=2*Math.tan(camera.fov*Math.PI/360)*7;  // видимая высота сцены на расстоянии фигуры
  const footTop=ft?(innerHeight-ft.offsetHeight)/innerHeight:.75;                         // где начинается подвал, доля экрана
  const feet=Math.min(.82,footTop+.04),head=.12;   // доли экрана сверху; верх подвала — прозрачный градиент, ступни чуть ниже его начала
  let k=Math.min(1,Math.max(.6,(innerHeight-150)/520));
  k=Math.min(k,Math.max(.35,(feet-head)*visH/2.9));                                       // чтобы голова не уходила под шапку
  fig.obj.scale.setScalar(k);fig.obj.position.y=.05-(feet-.5)*visH;
}
function placeLogo(){ // на узком экране — по центру и меньше, чтобы не обрезался
  const half=Math.tan(camera.fov*Math.PI/360)*7*camera.aspect,narrow=innerWidth<760;
  const sc=Math.min(1,half*2*.86/3.7);logo.scale.setScalar(sc);
  logo.position.x=narrow?0:1.4;logoY=narrow?1.15:.45;
  [ringA,ringB,ringC].forEach(r=>{r.scale.setScalar(narrow?sc:1);r.position.x=logo.position.x})}
const cloth=logo; // кольца и прокрутка привязаны к логотипу
const ringA=new THREE.Mesh(new THREE.TorusGeometry(2.9,.016,8,220),new THREE.MeshBasicMaterial({color:0xe4002b,transparent:true,opacity:.9}));
const ringB=new THREE.Mesh(new THREE.TorusGeometry(3.4,.011,8,220),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95}));
const ringC=new THREE.Mesh(new THREE.TorusGeometry(3.15,.022,16,240),new THREE.MeshStandardMaterial({color:0x050505,metalness:.9,roughness:.22,transparent:true}));
ringA.position.copy(cloth.position);ringB.position.copy(cloth.position);ringC.position.copy(cloth.position);scene.add(ringA,ringB,ringC);

// пол
const grid=new THREE.GridHelper(200,160,0x3a0a12,0x1d1d1d);grid.position.set(0,-2.6,-40);grid.material.transparent=true;grid.material.opacity=.45;scene.add(grid);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x0d0d0d,metalness:.8,roughness:.45,transparent:true,opacity:.8}));
floor.rotation.x=-Math.PI/2;floor.position.set(0,-2.61,-40);scene.add(floor);

// рамы с товарами
const STEP=5.5,START=-5,frames=[];
const maxAniso=renderer.capabilities.getMaxAnisotropy();
ITEMS.forEach((p,i)=>{
  const grp=new THREE.Group(),left=i%2===0,x=left?-2.5:2.5,z=START-i*STEP;
  grp.position.set(x,.1,z);grp.rotation.y=left?.5:-.5;
  const tex=new THREE.CanvasTexture(p.canvas);tex.anisotropy=maxAniso;
  const pic=new THREE.Mesh(new THREE.PlaneGeometry(2.4,3.375),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
  pic.userData.pid=i;grp.add(pic);
  const back=new THREE.Mesh(new THREE.BoxGeometry(2.52,3.5,.08),new THREE.MeshStandardMaterial({color:0x161616,metalness:.9,roughness:.3}));
  back.position.z=-.06;back.userData.pid=i;grp.add(back);
  const line=new THREE.Mesh(new THREE.BoxGeometry(2.4,.025,.025),new THREE.MeshBasicMaterial({color:0xe4002b}));line.position.y=-1.9;grp.add(line);
  const pl=new THREE.PointLight(0xe4002b,.8,6);pl.position.set(0,-.5,1.4);grp.add(pl);
  const ped=new THREE.Mesh(new THREE.CylinderGeometry(.9,1,.12,48),new THREE.MeshStandardMaterial({color:0x1d1d1d,metalness:.7,roughness:.35}));
  ped.position.set(0,-2.55,.4);grp.add(ped);
  scene.add(grp);frames.push({grp,z,hover:0,bx:x,bs:1,br:left?.5:-.5});
});
const LAST=START-Math.max(ITEMS.length-1,0)*STEP;

// финал: «человек из мира» — частицы рассеяны по залу и к концу собираются в фигуру человека на тёмном фоне
const KNOTZ=LAST-13,O=window.D3OBJ,anim=[];
const wall=new THREE.Mesh(new THREE.PlaneGeometry(40,16),new THREE.MeshStandardMaterial({color:0x121212,metalness:.2,roughness:.85}));
wall.position.set(0,4,KNOTZ-1.6);scene.add(wall);
const fig=O.particleFigure(THREE,{height:2.9,count:innerWidth<760?4000:8000,size:.032});fig.obj.position.set(0,.1,KNOTZ);scene.add(fig.obj);
// реалистичная форма: частицы по поверхности 3D-модели человека — static/models/man.glb (Innerscene, тело MakeHuman, CC0),
// руки опущены по швам поворотом костей; если файла нет — манекен X Bot (Mixamo, из примеров three.js).
// Модель и загрузчик подгружаются в фоне после открытия страницы, до этого показывается упрощённая фигура.
{
  const gl=document.createElement('script');gl.src='/cases/dazein/static/js/GLTFLoader.js';
  const XBOT='https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/models/gltf/Xbot.glb';
  gl.onload=()=>O.bakeHumanPoints(THREE,'/cases/dazein/static/models/man.glb',fig.count,{clipName:'idle',atTime:.6,pose:O.relaxedArms},pts=>{
    if(pts){fig.setTargets(pts);return}
    O.bakeHumanPoints(THREE,XBOT,fig.count,{clipName:'idle',atTime:.6,anyClip:true},p2=>{if(p2)fig.setTargets(p2)});
  });
  document.head.appendChild(gl);
}
const BG0=new THREE.Color(0x0d0d0d),BG1=new THREE.Color(0x181818);

// падающие звёзды — вспыхивают в случайных местах вокруг камеры и летят в хаотичном порядке
const stars=O.shootingStars(THREE,{count:innerWidth<760?6:10,camera});scene.add(stars.obj);anim.push(stars);

// пыль
const PN=innerWidth<760?500:900,pg=new THREE.BufferGeometry(),pa=new Float32Array(PN*3);
for(let i=0;i<PN;i++){pa[i*3]=(Math.random()-.5)*16;pa[i*3+1]=Math.random()*8-2.5;pa[i*3+2]=8-Math.random()*(8-KNOTZ+12)}
pg.setAttribute('position',new THREE.BufferAttribute(pa,3));
const dust=new THREE.Points(pg,new THREE.PointsMaterial({color:0xf1f1f1,size:.022,transparent:true,opacity:.55,depthWrite:false}));scene.add(dust);
lbar.style.width='90%';

/* ---------- прокрутка → камера ---------- */
const collection=$('#collection');
collection.style.height=(Math.max(ITEMS.length,1)*85+60)+'vh';
let keys=[];
function buildKeys(){
  const max=Math.max(document.documentElement.scrollHeight-innerHeight,1);
  const c0=collection.offsetTop,c1=Math.max(c0+collection.offsetHeight-innerHeight,c0+innerHeight*.4);
  keys=[[0,6],[c0*.9,1.5],[c0+innerHeight*.35,START+6],[c1,LAST+5.5],[Math.max(max,c1+1),KNOTZ+7]];}
function zAt(s){for(let i=1;i<keys.length;i++){if(s<=keys[i][0]){const[a,za]=keys[i-1],[b,zb]=keys[i];const t=b>a?(s-a)/(b-a):1;const e=t*t*(3-2*t);return za+(zb-za)*e}}return keys[keys.length-1][1]}
// телефон: рамы по бокам, как на компьютере, но меньше и ближе к центру — помещаются в узкий экран
function placeFrames(){
  const narrow=innerWidth<760;
  frames.forEach((f,i)=>{const left=i%2===0;
    f.bx=narrow?(left?-.95:.95):(left?-2.5:2.5);f.bs=narrow?.56:1;f.br=narrow?(left?.35:-.35):(left?.5:-.5);
    f.grp.position.x=f.bx});
}
placeFrames();placeLogo();placeFigure();buildKeys();addEventListener('load',()=>{buildKeys();placeFigure()});

/* ---------- мышь, клики ---------- */
const mouse=new THREE.Vector2(9,9),sm={x:0,y:0},ray=new THREE.Raycaster();
let mx=innerWidth/2,my=innerHeight/2,rx=mx,ry=my,hovered=-1,camZ=6,hudIdx=-1;
const cur=$('#cur'),ringEl=$('#ring');
addEventListener('pointermove',e=>{mx=e.clientX;my=e.clientY;mouse.x=mx/innerWidth*2-1;mouse.y=-(my/innerHeight)*2+1;cur.style.transform=`translate(${mx-3}px,${my-3}px)`});
const isUI=t=>t.closest('a,button,input,label,form,.modal,.overlay,.dots,.top');
addEventListener('click',e=>{if(isUI(e.target))return;
  mouse.x=e.clientX/innerWidth*2-1;mouse.y=-(e.clientY/innerHeight)*2+1;ray.setFromCamera(mouse,camera);
  const hit=ray.intersectObjects(frames.map(f=>f.grp),true)[0];
  if(hit&&hit.object.userData.pid!==undefined)openModal(hit.object.userData.pid)});

const hud=$('#hud'),dots=$('#dots');
ITEMS.forEach((p,i)=>{const d=document.createElement('i');d.title=p.n;d.onclick=()=>scrollToItem(i);dots.appendChild(d)});
function itemY(i){const target=START-i*STEP+6;let lo=0,hi=document.documentElement.scrollHeight-innerHeight;
  for(let k=0;k<40;k++){const mid=(lo+hi)/2;zAt(mid)>target?lo=mid:hi=mid}return hi}
function scrollToItem(i){scrollTo({top:itemY(i),behavior:still?'auto':'smooth'})}
$('#hOpen').onclick=()=>hudIdx>=0&&openModal(hudIdx);

/* ---------- цикл ---------- */
const clock=new THREE.Clock();
function tick(){
  const t=still?0:clock.getElapsedTime();
  sm.x+=((mouse.x>5?0:mouse.x)-sm.x)*.05;sm.y+=((mouse.y>5?0:mouse.y)-sm.y)*.05;
  camZ+=(zAt(scrollY)-camZ)*(still?1:.075);
  const calm=1-Math.min(1,Math.max(0,(LAST+5.5-camZ)/6));   // к концу зала камера встаёт ровно — человек точно по центру
  camera.position.set((Math.sin(camZ*.25)*.35+sm.x*.6)*calm,.15+sm.y*.35*calm,camZ);
  camera.lookAt(sm.x*.8*calm,sm.y*.2*calm,camZ-6);

  const heroP=Math.min(scrollY/innerHeight,1);
  if(heroP<1){ // буквы плавают и поворачиваются каждая по-своему; при прокрутке логотип остаётся на месте и растворяется
    for(const L of letters){const u=L.userData,ph=u.i*.55;
      L.position.set(u.x,u.y+Math.sin(t*.9+ph)*.05,Math.sin(t*1.1+ph)*.16);
      L.rotation.y=Math.sin(t*.8+ph)*.28+sm.x*.25;
      L.rotation.x=Math.sin(t*.6+ph*1.3)*.14-sm.y*.2;
      L.rotation.z=Math.sin(t*.5+ph)*.04}
  }
  logo.visible=heroP<1;
  logo.position.y=logoY+Math.sin(t*.7)*.06;
  logo.rotation.y=-.3+Math.sin(t*.3)*.14+sm.x*.35;logo.rotation.x=-sm.y*.18;
  logoMats.forEach(m=>m.opacity=Math.max(0,1-heroP*1.4));
  ringA.rotation.set(Math.sin(t*.4)*.4,t*.25,0);ringB.rotation.set(t*.15,Math.cos(t*.3)*.5,0);
  ringC.rotation.set(1.1+Math.sin(t*.35)*.25,Math.cos(t*.25)*.4,t*.3);
  ringA.position.y=ringB.position.y=ringC.position.y=cloth.position.y;
  const rf=Math.max(0,1-heroP*1.3);   // кольца принадлежат первому экрану — растворяются вместе с логотипом и не перечёркивают зал
  ringA.visible=ringB.visible=ringC.visible=rf>0;ringA.material.opacity=.9*rf;ringB.material.opacity=.95*rf;ringC.material.opacity=rf;
  red.position.x=-3+Math.sin(t*.7)*1.5;white.position.y=1+Math.cos(t*.5)*1.5;

  ray.setFromCamera(mouse,camera);
  const hit=mouse.x<5&&frames.length?ray.intersectObjects(frames.map(f=>f.grp),true)[0]:null;
  const h=hit&&hit.distance<14?hit.object.userData.pid:-1;
  if(h!==hovered){hovered=h;ringEl.classList.toggle('hov',h>=0)}
  let best=-1,bd=1e9;
  frames.forEach((f,i)=>{f.hover+=((i===hovered?1:0)-f.hover)*.1;
    const near=camZ-f.z,fade=innerWidth<760?Math.min(1,Math.max(0,(near-.5)/.8)):1;   // телефон: рама исчезает, только когда камера уже рядом с ней
    f.grp.visible=fade>0;
    f.grp.position.y=.1+Math.sin(t*.8+i)*.08;const s=f.bs*(1+f.hover*.06)*fade;f.grp.scale.set(s,s,s);
    const left=i%2===0;f.grp.rotation.y=f.br-(left?1:-1)*f.hover*.2+sm.x*.05;
    const d=Math.abs(camZ-6-f.z);if(d<bd){bd=d;best=i}});
  const show=bd<2.6&&scrollY>innerHeight*.6&&!modal.classList.contains('open');
  if(show&&best!==hudIdx){hudIdx=best;const p=ITEMS[best];
    $('#hB').textContent=String(best+1).padStart(2,'0')+' — '+(p.b||p.cat||'');$('#hN').textContent=p.n;fxLetters($('#hN'));
    const pr=$('#hP');pr.className='pr'+(p.old>p.p?' sl':'');pr.innerHTML=esc(rub(p.p))+(p.old>p.p?'<s>'+esc(rub(p.old))+'</s>':'');
    [...dots.children].forEach((d,k)=>d.classList.toggle('on',k===best))}
  hud.classList.toggle('show',show);if(!show&&hudIdx!==-1){hudIdx=-1;[...dots.children].forEach(d=>d.classList.remove('on'))}

  // финал: чем ближе камера к концу зала, тем полнее собирается человек и чуть светлеет зал
  const endP=Math.min(1,Math.max(0,(LAST+5.5-camZ)/(LAST+5.5-(KNOTZ+7))));
  anim.forEach(a=>a.update(t));
  const lit=Math.min(1,Math.max(0,(endP-.35)/.5));
  fig.update(t,Math.min(1,Math.max(0,(endP-.15)/.75)));fig.obj.rotation.y=Math.sin(t*.3)*.4+sm.x*.5;
  scene.background.copy(BG0).lerp(BG1,lit*.8);scene.fog.color.copy(scene.background);
  dust.rotation.y=Math.sin(t*.05)*.05;
  rx+=(mx-rx)*.15;ry+=(my-ry)*.15;ringEl.style.transform=`translate(${rx-ringEl.offsetWidth/2}px,${ry-ringEl.offsetHeight/2}px)`;
  renderer.render(scene,camera);requestAnimationFrame(tick);
}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);placeFrames();placeLogo();placeFigure();buildKeys()});

/* ---------- окно товара (форма — настоящая POST /cart/add) ---------- */
const modal=$('#modal'),overlay=$('#overlay');let openIdx=0;
function openModal(i){const p=ITEMS[i];openIdx=i;
  $('#mPh').innerHTML=p.img?'<img src="'+esc(p.img)+'" alt="'+esc(p.n)+'">':p.art;
  $('#mB').textContent=[p.b,p.cat].filter(Boolean).join(' · ');$('#mN').textContent=p.n;fxLetters($('#mN'));
  const mp=$('#mP');mp.className='m-p'+(p.old>p.p?' sl':'');mp.innerHTML=esc(rub(p.p))+(p.old>p.p?'<s>'+esc(rub(p.old))+'</s>':'');
  $('#mD').textContent=p.d||'';$('#mD').style.display=p.d?'':'none';
  $('#mId').value=p.id;$('#mUrl').href=p.url;
  let first=true;const out=p.s.every(z=>z.q<=0);
  $('#mS').innerHTML=p.s.map(z=>{const dis=z.q<=0,chk=!dis&&first;if(chk)first=false;
    return '<label class="size"><input type="radio" name="s" value="'+esc(z.s)+'"'+(dis?' disabled':'')+(chk?' checked':'')+'><span>'+esc(z.s)+'</span></label>'}).join('');
  const buy=$('#mBuy');buy.disabled=out;buy.textContent=out?'Нет в наличии':'В корзину';buy.style.opacity=out?.5:1;
  modal.classList.add('open');overlay.classList.add('open');ringEl.classList.remove('hov');
  setTimeout(()=>$('#mBuy').focus({preventScroll:true}),50);}
function closeModal(){modal.classList.remove('open');overlay.classList.remove('open')}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeModal);overlay.onclick=closeModal;
addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});

/* ---------- сообщения сервера («Добавлено в корзину») ---------- */
let tt;function toast(m,err){const el=$('#toast');el.textContent=m;el.className='toast show'+(err?' err':'');clearTimeout(tt);tt=setTimeout(()=>el.classList.remove('show'),2600)}
// сообщения сервера («Добавлено в корзину», ошибки) — красной падающей звездой, а не плашкой с текстом
try{const fl=JSON.parse($('#flash').textContent);if(fl.length){const[c,m]=fl[fl.length-1];
  setTimeout(()=>{if(window.D3FX)D3FX.notify(c==='err'?'err':'ok',m,hud.classList.contains('show')?$('#hOpen'):null,$('.cart-link'));else toast(m,c==='err')},900)}}catch(e){}

// после добавления в корзину сервер возвращает на /3d — вернём посетителя к той же вещи
$('#mForm').addEventListener('submit',()=>{try{sessionStorage.setItem('d3i',String(openIdx))}catch(e){}});
try{const i=sessionStorage.getItem('d3i');if(i!==null&&ITEMS[+i]){sessionStorage.removeItem('d3i');history.scrollRestoration='manual';
  const y=itemY(+i);scrollTo(0,y);camZ=zAt(y)}}catch(e){}

tick();
lbar.style.width='100%';
setTimeout(()=>{$('#loader').classList.add('done');document.body.classList.remove('lock')},350);
})();
