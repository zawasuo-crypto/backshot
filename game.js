// 1マス=1。バックショットの数値は攻略記事の値、★は仮の値
const SHOT={startup:.02,back:4,range:8.5, dash:.28/*★後退の秒数*/,rest:.08/*★硬直*/,width:.62/*★弾の太さ*/}
// 時止め：命中で溜まり、満タン(100)で使える
const STOP={sec:3,hit:5,chain:5/*連続で増える上限*/,near:8,block:15,rest:.05/*停止中の硬直*/,startup:.01/*停止中の発射までの間*/,range:24/*停止中の射程*/,dash:.18/*停止中の後退時間*/,lag:3.5/*明けた後ふらつく秒数*/,slow:.5/*その間の速さ*/}
// ジャストショット：触られる直前(win秒以内)に当てる。突進も止まる
const JUST={win:.14,touch:.72,gauge:30,push:22,stun:.95}
// 二丁拳銃：突進にジャストを合わせると発動。1回で2発×2連射、下がる距離は2倍
const TWIN={sec:5,back:8,range:14,width:.95,gap:.36,rest:.04,gauge:3/*増えた弾1発ごとのゲージ*/}
// アーマータックル：構え中も突進中も、ジャスト以外では止まらない。twice からは2連続（柱に当たっても2回目が来る）
const TK={from:500/*m〜*/,twice:1000/*m〜*/,see:8/*この距離から構える*/,aim:.6,again:.42/*2回目の構え*/,v:19/*速さ*/,run:.6/*走る秒数*/,lock:.1/*走り出すこの秒数前まで狙い続ける*/,rest:.45}
// 奇襲：影になって消え、3拍（first, +gap, +gap）鳴らして4拍目に目の前へ瞬間移動する。4拍目に撃つとジャストになる
const AMB={from:1000/*m〜*/,rate:.7,first:.4,gap:.5,dist:3.8,near:1.35/*現れる近さ*/,early:.1/*この秒数だけ早撃ちも成功*/,strike:.17/*現れてから斬るまで*/,ring:1.5,stun:2}
// 奇襲のリズム：3拍と「ドン」の時刻（秒）。late からは早打ちと溜めも混ざる
const LATE=2000/*m〜*/,BEATS=[{t:[.4,.9,1.4,1.9],col:'#7a3fd0',lit:'#c9a6ff'},{t:[.4,.72,1.04,1.36],col:'#d0581f',lit:'#ffc08a'},{t:[.4,.7,1,1.95],col:'#1f6fd0',lit:'#9fd4ff'}]
// ウサギ投げ：撃てば消える。ジャストで撃ち落とすとバリア
const BUN={aim:.6,speed:8.5,life:1.7,size:.34,touch:.62,just:2,bar:10/*バリアの秒数。1回防ぐと消える*/}
const GOAL=3000/*m：ゴールモードの長さ*/
const LIVES=3
const $=id=>document.getElementById(id),game=$('game'),cv=$('view'),c=cv.getContext('2d')
const TAU=Math.PI*2,rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),hyp=Math.hypot
let course='endless'/*か 'goal'*/,far=0/*ゴールモードの最長*/,fast=0/*最速タイム*/,buns=[],W=0,H=0,U=30,state='title',mid=.5,zoom=1,P,foes,parts,pops,tracers,time,stat,shake=0,freeze=0,level,spawnIn,hold=null,walls=new Map(),cam={x:0,y:0},best=0,last=null,queue=null,rich=!matchMedia('(prefers-reduced-motion: reduce)').matches
try{best=Number(localStorage.getItem('bsBestM'))||JSON.parse(localStorage.getItem('bsRank')||'[]')[0]?.d||0;const f=localStorage.getItem('bsFx');if(f)rich=f==='max';far=Number(localStorage.getItem('bsGoalM'))||0;fast=Number(localStorage.getItem('bsGoalT'))||0}catch{}

function size(){const d=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;c.setTransform(d,0,0,d,0,0);U=Math.max(26,Math.min(W/10.4,H/16,50))*zoom}
addEventListener('resize',size);size()

// ---- 地形：マスの塊ごとに柱を置く。無限に続く
const CH=6
function hash(x,y,k){let h=(x*374761393+y*668265263+k*1274126177+seed)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
let stopFrom=0,seed=1,streak=0,gauge=0,stop=0,stored=0,flash=0,tickAt=0,twin=0
function chunk(x,y){
 const key=x+','+y;let w=walls.get(key)
 if(w)return w
 w=[]
 if(x||Math.abs(y)>1){ // スタート地点と、その正面（追っ手が出る所）・真後ろ（最初に下がる所）には置かない
  if(hash(x,y,1)<.74){const long=hash(x,y,2)<.4,v=hash(x,y,3)<.5;const a=long?(v?1:3):1.3,b=long?(v?3:1):1.3;w.push({x:x*CH+(hash(x,y,4)-.5)*3,y:y*CH+(hash(x,y,5)-.5)*3,w:a/2,h:b/2,long})}
 }
 if(walls.size>600)walls.clear()
 walls.set(key,w);return w
}
function near(x,y,r,f){for(let i=Math.floor((x-r)/CH+.5)-1;i<=Math.floor((x+r)/CH+.5)+1;i++)for(let j=Math.floor((y-r)/CH+.5)-1;j<=Math.floor((y+r)/CH+.5)+1;j++)for(const w of chunk(i,j))f(w)}
// 円を柱の外へ押し出す。ぶつかったら法線を返す
function push(o,r){
 let hit=null
 near(o.x,o.y,2,w=>{
  const qx=clamp(o.x,w.x-w.w,w.x+w.w),qy=clamp(o.y,w.y-w.h,w.y+w.h);let dx=o.x-qx,dy=o.y-qy,d=hyp(dx,dy)
  if(d>=r)return
  if(d<1e-6){const px=w.w-Math.abs(o.x-w.x),py=w.h-Math.abs(o.y-w.y);if(px<py){dx=Math.sign(o.x-w.x)||1;dy=0;o.x=w.x+dx*(w.w+r)}else{dx=0;dy=Math.sign(o.y-w.y)||1;o.y=w.y+dy*(w.h+r)}}
  else{dx/=d;dy/=d;o.x=qx+dx*r;o.y=qy+dy*r}
  hit={x:dx,y:dy}
 })
 return hit
}
// 弾が柱に当たるまでの距離
function reach(x,y,dx,dy,max){
 let best=max
 near(x+dx*max/2,y+dy*max/2,max/2+2,w=>{
  let a=0,b=best
  for(const [o,d,m,h] of [[x,dx,w.x,w.w],[y,dy,w.y,w.h]]){
   if(Math.abs(d)<1e-9){if(Math.abs(o-m)>h)return}
   else{let p=(m-h-o)/d,q=(m+h-o)/d;if(p>q)[p,q]=[q,p];a=Math.max(a,p);b=Math.min(b,q);if(a>b)return}
  }
  best=Math.min(best,a)
 })
 return best
}

// ---- 進行
function reset(){
 seed=Math.random()*1e9|0;walls.clear()
 P={x:0,y:0,bar:0,a:Math.PI/2,mode:'idle',t:0,life:LIVES,safe:0,vx:0,vy:0,blocked:false}
 buns=[];foes=[];parts=[];pops=[];tracers=[];time=0;level=0;spawnIn=.2;streak=gauge=stop=stored=flash=twin=0;snd.boost(false);gaugeDraw();shake=freeze=0;hold=queue=null
 stage=stageOld=0;wipe=9;stat={over:false,km:0,just:0,stops:0,shots:0,hits:0,chain:0,near:0,dist:0};cam.x=cam.y=0
}
function setState(s){state=s;game.className=s}
function begin(){mid=.5;zoom=1;size();snd.wake();reset();last=null;setState('play');snd.music(true);spawn();call('逃げろ！','#ffe14d');hint('相手を押して狙い、離すと発射！')}
// 自己ベストまでの残り。近づくと光り、超えると金色のまま走る
function goal(){
 if(course==='goal'){const e=$('goal'),left=Math.max(0,GOAL-Math.floor(stat.dist)),t='ゴールまで あと'+left+'m';if(e.textContent!==t)e.textContent=t;e.className=left<=200?'near':'';$('time').classList.remove('over');return}
 const e=$('goal'),left=best-Math.round(stat.dist),over=stat.over,near=!over&&left<=Math.max(50,Math.min(200,best*.1))
 const t=best<30?'':over?'自己ベスト更新中！':near?'ベストまで あと'+Math.max(1,left+1)+'m':'ベスト '+best+'m';if(e.textContent!==t)e.textContent=t
 e.className=over?'over':near?'near':'';$('time').classList.toggle('over',over)
}
function tip(t){hint(t);$('hint').style.top='66%';setTimeout(()=>{if($('hint').textContent===t)hint('')},2600)}
function hint(t){$('hint').style.top='';if(state==='title')t='';$('hint').textContent=t;$('hint').classList.toggle('on',!!t)}
// 頭上の体力ゲージ：Lvと区切りの付いた青いマス。1回触られると1マス消える
function hpBar(o){
 const s=toScreen(o.x,o.y),w=U*2.7,h=U*.36,x=s.x-w/2+U*.2,y=s.y-U*2.3,lw=U*.82,g=U*.07,cw=(w-lw-g*(LIVES+1))/LIVES
 c.fillStyle='#26306e';c.fillRect(x-2,y-2,w+4,h+g*.6+4);c.fillStyle='#fff';c.fillRect(x,y,w,h+g*.6)
 c.textBaseline='middle';c.textAlign='center'
 c.fillStyle='#111827';c.font='800 '+U*.3+"px 'Hiragino Sans','Noto Sans JP',sans-serif";c.fillText('Lv'+(level+1),x+lw*.52,y+h*.58)
 for(let i=0;i<LIVES;i++){const on=i<o.life,blink=i===o.life&&P.mode==='down';c.fillStyle=on?'#3d55f5':blink?'#ff4a5c':'#40434d';c.fillRect(x+lw+g+i*(cw+g),y+g,cw,h-g*1.4)}
 c.fillStyle='#4a86f0';const dx=x-U*.32,dy=y-U*.02;c.beginPath();c.moveTo(dx,dy-U*.46);c.quadraticCurveTo(dx+U*.27,dy-U*.06,dx+U*.24,dy+U*.1);c.lineTo(dx,dy+U*.36);c.lineTo(dx-U*.24,dy+U*.1);c.quadraticCurveTo(dx-U*.27,dy-U*.06,dx,dy-U*.46);c.fill()
 let ty=y-h*.95;const timer=(v,max,col)=>{c.fillStyle='#2a0f24';c.beginPath();c.roundRect(x-3,ty-3,w+6,h*.6+6,5);c.fill();c.fillStyle=v<1.2&&Math.floor(v*10)%2?'#fff':col;c.fillRect(x,ty,w*v/max,h*.6);ty-=h*.85}
 if(twin>0)timer(twin,TWIN.sec,'#ffc21f');if(P.bar>0)timer(P.bar,BUN.bar,'#4fe3bd')
 c.textBaseline='alphabetic'
}
function call(t,color='#fff',top=''){if(state!=='play'&&!last?.win)return;const e=$('call');e.textContent=t;e.style.color=color;e.style.top=top;e.style.fontSize=t.length>7?'min('+(72/t.length).toFixed(1)+'vw,46px)':'';e.getAnimations().forEach(a=>a.cancel());e.animate([{opacity:0,transform:'scale('+(rich?2:1.1)+') rotate(-6deg)'},{opacity:1,transform:'scale(1) rotate(-3deg)',offset:.15},{opacity:1,transform:'scale(1) rotate(-3deg)',offset:.75},{opacity:0,transform:'scale(1.05) rotate(-3deg)'}],{duration:1050})}
const buzz=p=>{try{if(snd.on&&state!=='title')navigator.vibrate?.(p)}catch{}}
// 最初は5、だんだん15に近づいて頭打ち。うまければ5000mに届く
const speed=()=>15-10*Math.exp(-time/75)
function spawn(){
 // 追っ手は1人だけ
 const a=state==='title'?(Math.random()<.5?.15:Math.PI-.15):P.a/*向いている正面*/,f={x:P.x+Math.cos(a)*7,y:P.y+Math.sin(a)*7,stun:0,kx:0,ky:0,ph:0,mode:'chase',t:4,side:1,run:0,fx:0,fy:0,face:1}
 push(f,.4);foes=[f]
}
function burst(x,y,n,colors,v=6,o={}){if(!rich)n=Math.ceil(n*.35);for(let i=0;i<n;i++){const a=rnd(0,TAU),s=rnd(.2,1)*v;parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:0,life:rnd(.25,.6),color:colors[i%colors.length],r:rnd(.06,.16),...o})}}
const pop=(x,y,text,color='#fff',s=.62,life=.8)=>pops.push({x,y,text,color,s,t:0,life})
function gaugeDraw(){
 const b=$('ult'),full=gauge>=100&&stop<=0
 b.style.setProperty('--g',(stop>0?stop/STOP.sec*100:gauge)+'%');b.classList.toggle('full',full);b.classList.toggle('on',stop>0);b.disabled=!full
}
function charge(n){
 if(stop>0||gauge>=100)return
 gauge=Math.min(100,gauge+n);gaugeDraw()
 if(gauge>=100){snd.play('full');buzz([20,30,20]);pop(P.x,P.y-3.1,'時止めOK！','#7df0ff',.75);if(!stat.stops)hint('「時止め」ボタンで相手の時間が止まる！')}
}
function useStop(){
 if(state!=='play'||gauge<100||stop>0)return
 gauge=0;stop=STOP.sec;stored=0;stopFrom=stat.dist;flash=.14;tickAt=stop-.5;stat.stops++;snd.wake();snd.quiet(true);snd.play('stop');buzz(60);call('時よ止まれ！','#7df0ff');hint('');shake=.3;gaugeDraw()
 if(P.mode==='rest')P.t=STOP.rest
 for(const f of foes)if(f.mode==='hide'){f.mode='chase';f.t=2} // 影のまま止めたら姿を現す
}
function endStop(){
 stop=0;snd.quiet(false);snd.play('go');gaugeDraw()
 const f=foes[0];if(!f)return
 // 明けた直後：当てた分がまとめて届く → ひるむ → しばらくふらつく。引き離した距離は消さない
 const n=Math.min(10,stored),x=f.x-P.x,y=f.y-P.y,l=hyp(x,y)||1,k=14+n*7,gain=Math.round(stat.dist-stopFrom)
 f.mode='chase';f.t=STOP.lag+2.5;f.stun=1+n*.15;f.lag=STOP.lag
 if(stored){f.kx=x/l*k;f.ky=y/l*k;burst(f.x,f.y,20+n*10,['#ff3d86','#fff','#ffe14d','#7df0ff'],7+n*2);snd.play('ko')}
 call(stored?stored+'発ドン！！':'','#ffe14d');shake=.35+n*.05;freeze=.12;flash=.05;buzz([50,30,80]);snd.play('relief')
 hint('');burst(P.x,P.y,30,['#7df0ff','#fff','#ffe14d'],9);if(gain>0)pop(P.x,P.y-3.1,'+'+gain+'m','#7df0ff',.7,1.6)
 stored=0
}
const pace=f=>speed()*(f.lag>0?STOP.slow:1)
const justR=f=>JUST.touch+(f.mode==='rush'?(f.tk?TK.v:15)*.11:f.mode==='blink'?1.4:Math.min(2,pace(f)*JUST.win))
// 本当に触られそうな時だけ（ひるみ中・構え中・無敵中は対象外）
const danger=f=>stop<=0&&P.safe<=0&&f.stun<=0&&(f.mode==='chase'||f.mode==='rush'||f.mode==='blink')
// 進む向きは後ろ（画面の上）で固定。狙いと反対側へ、左右60度までの斜め後ろに振れる
const SWAY=Math.PI/3
function retreat(a){const k=clamp(Math.atan2(-Math.cos(a),Math.sin(a)),-SWAY,SWAY);return [Math.sin(k),-Math.cos(k)]}
const backLen=()=>twin>0?TWIN.back:SHOT.back
const shotLen=()=>Math.max(stop>0?STOP.range:0,twin>0?TWIN.range:SHOT.range)
function startTwin(){twin=TWIN.sec;snd.boost(true);snd.play('twin');burst(P.x,P.y,46,['#ffe14d','#ff3d86','#fff'],14)}
// second=二丁拳銃の2連射目
function fire(second){
 // 奇襲はタイミングだけの勝負：4拍目に撃てば、向きに関係なく相手のほうへ撃つ
 let auto=null
 if(!second&&stop<=0)for(const f of foes){
  // 3拍目のあと、ドンより早く撃つと奇襲を弾けなくなる（連射しながら下がるだけでは抜けられない）
  if(!second&&stop<=0&&f.mode==='hide'&&!f.miss&&f.ht>Math.min(f.tm[2],f.tm[3]-.5)&&f.ht<f.tm[3]-AMB.early){f.miss=1;pop(P.x,P.y-3.1,'早い！','#c9a6ff',.7);snd.play('tick')}
  if(f.mode==='hide'&&!f.miss&&f.ht>=f.tm[3]-AMB.early)blink(f)
  if(f.mode==='blink'&&!f.miss&&stop<=0){auto=f;P.a=Math.atan2(f.y-P.y,f.x-P.x)}
 }
 const dx=Math.cos(P.a),dy=Math.sin(P.a),two=twin>0,n=two?2:1,len=reach(P.x,P.y,dx,dy,shotLen());let hits=0,closest=9,just=false,parry=false,shade=false
 if(!second)stat.shots++
 for(const b of buns){
  const rx=b.x-P.x,ry=b.y-P.y,al=rx*dx+ry*dy,off=Math.abs(rx*dy-ry*dx),d=hyp(rx,ry);if(al<-.2||al>len+.3||off>(two?TWIN.width:SHOT.width)+BUN.size)continue
  b.dead=1;hits+=n;burst(b.x,b.y,22,['#fff','#ffc4dd','#f39abf'],9);snd.play('pop');const good=!second&&stop<=0&&d<=BUN.just
  charge(good?JUST.gauge:STOP.hit)
  if(good){P.bar=BUN.bar;stat.just++;freeze=.13;flash=.05;shake=.4;call('10秒バリア！','#7dffd8');snd.play('barrier');buzz([30,20,60]);burst(P.x,P.y,36,['#7dffd8','#fff','#ffe14d'],12)}
 }
 buns=buns.filter(b=>!b.dead)
 for(const f of foes){
  if(f.mode==='hide'){shade=true;continue}
  const rx=f.x-P.x,ry=f.y-P.y,al=rx*dx+ry*dy,off=Math.abs(rx*dy-ry*dx);closest=Math.min(closest,hyp(rx,ry))
  if(f!==auto&&(al<-.2||al>len+.3||off>(two?TWIN.width:SHOT.width)+.32))continue
  if(stop>0){hits+=n;stored+=n;burst(f.x,f.y,8,['#7df0ff','#fff'],3);pop(f.x,f.y-1.7,stored+'発ストック','#7df0ff',.6);continue}
  if(!second&&!(f.miss&&f.mode==='blink')&&danger(f)&&hyp(rx,ry)<=justR(f)){just=true;parry=f.mode!=='chase'}
  hits+=n;charge(second?TWIN.gauge*2:(just?JUST.gauge:0)+STOP.hit+(two?TWIN.gauge:0)+Math.min(STOP.chain,streak)+(!just&&hyp(rx,ry)<1.9?STOP.near:0)+(f.mode==='aim'&&time<=40&&!f.tk?STOP.block:0));const armor=f.mode==='rush'||f.mode==='blink'||(f.mode==='aim'&&(time>40||f.tk)) // 突進は止められない。40秒からは構えも止まらない
  if(just){f.stun=parry&&f.amb?AMB.stun:JUST.stun;if(parry&&f.amb){f.dz=1;P.short=true/*演出が見えるよう、この1発だけ短く下がる*/;stat.tw=time+.8;snd.play('zap');burst(f.x,f.y,40,['#7df0ff','#fff','#ffe14d'],16)}const pw=parry&&f.amb?4:JUST.push;f.kx=dx*pw;f.ky=dy*pw;f.mode='chase';f.t=2;burst(f.x,f.y,34,['#ffe14d','#fff','#ffb02e'],13)}
  else if(!armor){f.stun=Math.max(f.stun,.08,.5-time*.006);const kb=Math.max(2.5,7.5-time*.06);if(!f.dz&&hyp(f.kx,f.ky)<kb){f.kx=dx*kb;f.ky=dy*kb}if(f.mode!=='chase'){f.mode='chase';f.t=Math.max(1,3-time*.025);pop(f.x,f.y-1.5,'阻止！','#7df0ff',.7)}}
  burst(f.x,f.y,16,['#ff3d86','#fff','#ffe14d'],8)
 }
 for(const k of two?[-1,1]:[0]){const x=P.x-dy*k*TWIN.gap,y=P.y+dx*k*TWIN.gap,l=two?reach(x,y,dx,dy,shotLen()):len;tracers.push({x:x+dx*.7,y:y+dy*.7,dx,dy,len:Math.max(.2,l-.7),t:0,just,two});burst(x+dx*.8,y+dy*.8,7,['#fff','#ffe14d'],4)}
 snd.play('shot');buzz(18);shake=Math.max(shake,two?.22:.16)
 if(hits){
  const old=streak;streak+=hits;stat.hits+=hits;stat.chain=Math.max(stat.chain,streak);snd.play('hit',Math.min(5,streak));freeze=stat.tw&&just?.22:just?.13:two?.015:.035
  if(just){stat.just++;if(stat.tw)call('スタン！','#7df0ff',dy<.2?'63%':'');else call(parry?'二丁拳銃！！':'ジャストショット！','#ffe14d');snd.play('just');buzz([30,20,60]);shake=.5;flash=.05;burst(P.x,P.y,18,['#ffe14d','#fff'],9);if(parry)startTwin()}
  else if(Math.floor(streak/(two?10:5))>Math.floor(old/(two?10:5))){call(streak+'連続ヒット！','#ffe14d');shake=.3;snd.play('up');burst(P.x,P.y,30,['#ffe14d','#ff3d86','#fff'],10)}
  else if(streak>1&&stop<=0)pop(P.x,P.y-3.1,streak+' HIT','#ffe14d',.6)
 }else if(!second&&!shade)streak=0
 if(!second&&closest<1.9&&stop<=0&&!just){stat.near++;pop(P.x,P.y-3.1,'ギリギリ!!','#ff5f86',.75);snd.play('near')}
}
// 横か後ろの、柱にふさがれていない方向に影を出す
// タックルの1回目が終わったら、すぐ次の構えに入る
function again(f){if(f.tk!==2)return false;f.tk=1;f.mode='aim';f.t=TK.again;snd.play('warn');return true}
// 4拍目：狙った場所のすぐ横へ瞬間移動
// 奇襲の相手は、下がっても横へ逃げても付いてくる
function stick(f){f.tx=P.x;f.ty=P.y;f.x=P.x+Math.cos(f.ang)*AMB.near;f.y=P.y+Math.sin(f.ang)*AMB.near;push(f,.38)}
function blink(f){
 burst(f.x,f.y,16,['#7a3fd0','#2a0f24','#c9a6ff'],5)
 stick(f);f.mode='blink';f.t=AMB.strike;f.face=f.tx<f.x?-1:1
 snd.play('leap');burst(f.x,f.y,30,['#fff','#c9a6ff','#7a3fd0'],10);shake=Math.max(shake,.22);buzz(30);if(stat.amb===1)hint('')
}
function ambush(f,dx,dy){
 const base=Math.atan2(-dy,-dx),c=[1.5,-1.5,2.1,-2.1,2.8].map(k=>({a:base+k,s:reach(P.x,P.y,Math.cos(base+k),Math.sin(base+k),AMB.dist+.5)+Math.random()*.6})).sort((a,b)=>b.s-a.s)
 burst(f.x,f.y,26,['#7a3fd0','#2a0f24','#c9a6ff'],6);snd.play('vanish');stat.amb=(stat.amb||0)+1
 let rh=0;if(stat.dist>=LATE){stat.rh=(stat.rh||0)+1;rh=stat.rh<3?stat.rh:Math.floor(Math.random()*3);if(stat.rh===1)tip('奇襲のリズムが変わった！ 輪が重なる瞬間に撃て')}
 Object.assign(f,{mode:'hide',ang:c[0].a,ht:0,beat:0,miss:0,rh,tm:BEATS[rh].t,amb:1,last:1,fx:0,fy:0});if(stat.amb===1){hint('奇襲！ 影が3回鳴ったら、次で撃て');$('hint').style.top='66%'}
}
function hurt(f){
 if(P.safe>0)return
 if(P.bar>0){ // バリア：1回だけ攻撃を防いで割れ、相手をはじく
  P.bar=0;P.safe=1;snd.play('guard');buzz(40);shake=Math.max(shake,.3);burst(P.x,P.y,46,['#7dffd8','#fff','#1c9c86'],13);parts.push({ring:1,x:P.x,y:P.y,vx:0,vy:0,t:0,life:.35})
  for(const g of foes){const d=hyp(g.x-P.x,g.y-P.y)||1;if(d<4){g.kx=(g.x-P.x)/d*18;g.ky=(g.y-P.y)/d*18;g.stun=.8;g.mode='chase';g.t=1.5}}
  return
 }
 queue=null;P.life--;P.safe=1.7;P.mode='down';P.t=0;const a=Math.atan2(P.y-f.y,P.x-f.x);P.vx=Math.cos(a)*7;P.vy=Math.sin(a)*7
 streak=0;snd.play('hurt');buzz([60,40,60]);shake=.55;freeze=.1;burst(P.x,P.y,26,['#e3123f','#fff','#2a0f24'],8)
 for(const g of foes){const d=hyp(g.x-P.x,g.y-P.y)||1;if(d<4){g.kx=(g.x-P.x)/d*13;g.ky=(g.y-P.y)/d*13;g.stun=.9;g.mode='chase';g.t=1.5}}
 if(P.life<=0)finish()
}
const mmss=s=>s<60?s.toFixed(1)+'秒':Math.floor(s/60)+'分'+Math.floor(s%60)+'秒'
function finish(win){
 if(stop>0||stored){stop=stored=0}snd.quiet(false);gaugeDraw();twin=0;snd.boost(false);buns=[];setState('dead');hint('');snd.music(false);snd.play(win?'goal':'over');P.safe=0
 const dist=Math.round(stat.dist),s=Math.floor(time*10)/10,save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};let rec,had,line
 last={d:dist,s,win,course}
 if(win){rec=!fast||s<fast;had=fast>0;if(rec)save('bsGoalT',fast=s);save('bsGoalM',far=GOAL);line='最速タイム '+mmss(fast)}
 else if(course==='goal'){rec=dist>far;had=far>0;if(rec)save('bsGoalM',far=dist);line='ゴールまで あと'+(GOAL-dist)+'m'}
 else{rec=dist>best;had=best>0;if(rec)save('bsBestM',best=dist);line='自己ベスト '+best+'m'}
 $('mode').textContent=course==='goal'?'ゴールモード':'エンドレスモード'
 $('head').textContent=win?'ゴール！':'つかまった！'
 $('result').innerHTML=win?mmss(s).replace(/(分|秒)/g,'<small>$1</small>'):dist+'<small>m</small>'
 $('rec').textContent=rec&&had?(win?'最速タイム更新！':'自己ベスト更新！'):line
 $('stats').innerHTML=[win?['逃げた距離',dist+'m']:['逃げた時間',mmss(s)],['ジャストショット',stat.just+'回'],['最大連続ヒット',stat.chain+'回'],['時止め',stat.stops+'回']].map(([a,b])=>'<div>'+a+'<b class="big">'+b+'</b></div>').join('')
 if(win){freeze=0;$('time').firstChild.data=GOAL;goal();call('ゴール！！','#ffe14d');shake=.4;buzz([40,30,40,30,120]);for(let i=0;i<5;i++)burst(P.x+(i-2)*1.6,P.y-1-(i&1)*1.5,24,['#ffe14d','#fff','#ff3d86','#7df0ff','#7dffd8'],10)}
 setTimeout(()=>{if(state!=='dead')return;setState('over');if(rec&&had&&!win){snd.play('best')}},win?1900:1000)
}
function aim(h){
 // 押している（離した）画面の位置へ向く
 const s=toScreen(P.x,P.y),dx=h.x-s.x,dy=h.y-s.y
 if(hyp(dx,dy)>8)P.a=Math.atan2(dy,dx)
}
const ready=()=>!!hold
function step(dt){
 time+=dt;P.safe=Math.max(0,P.safe-dt);P.t+=dt
 // 押して狙う → 離したら発射。後退中や硬直中に離した分は、動けるようになった瞬間に出る
 if(P.mode==='idle'||P.mode==='charge'){
  if(queue){aim(queue);queue=null;P.mode='start';P.t=0}
  else if(hold){aim(hold);P.mode='charge'}
  else P.mode='idle'
 }else if(P.mode==='start'){
  if(P.t>=(stop>0?STOP.startup:SHOT.startup)){fire();P.mode='back';P.t=0;P.blocked=false;P.done=0;P.second=twin>0;[P.rx,P.ry]=retreat(P.a);P.over=!!foes[0]&&foes[0].y<P.y-.3;P.back=P.short?1.8:backLen();P.short=false;if(stat.shots>=3)hint('');else if(stat.shots<3)hint('いいぞ！ 押して狙って、離して撃つ')}
 }else if(P.mode==='back'){
  const k=Math.min(1,P.t/(stop>0?STOP.dash:SHOT.dash)),goal=P.back*(1-(1-k)**2),n=Math.ceil((goal-P.done)/.2)
  for(let i=0,s=(goal-P.done)/Math.max(1,n);i<n;i++){
   const ox=P.x,oy=P.y;P.x+=P.rx*s;P.y+=P.ry*s;const h=push(P,.38)
   stat.dist+=hyp(P.x-ox,P.y-oy)
   if(h&&!P.blocked&&P.rx*h.x+P.ry*h.y<-.6){P.blocked=true;pop(P.x,P.y-3.1,'下がれない！','#fff',.62);snd.play('bump');shake=Math.max(shake,.25);burst(P.x-h.x*.4,P.y-h.y*.4,8,['#fff','#b9a7d6'],4)}
  }
  P.done=goal;if(P.second&&k>=.45){P.second=false;fire(true)}
  if(rich&&Math.random()<.8)parts.push({ghost:1,x:P.x,y:P.y,a:P.a,t:0,life:.22,vx:0,vy:0})
  if(k>=1){P.mode='rest';P.t=0}
 }else if(P.mode==='rest'){if(P.t>=(twin>0?TWIN.rest:stop>0?STOP.rest:SHOT.rest))P.mode='idle'}
 else if(P.mode==='down'){P.x+=P.vx*dt;P.y+=P.vy*dt;P.vx*=Math.exp(-6*dt);P.vy*=Math.exp(-6*dt);push(P,.38);if(P.t>.45)P.mode='idle'}

 if(course==='goal'&&state==='play'&&stat.dist>=GOAL){stat.dist=GOAL;finish(true);return}
 const lv=Math.min(14,Math.floor(time/15));if(lv>level){level=lv;snd.heat(lv);snd.play('up');call('スピードアップ！','#7df0ff')}
 wipe+=dt;const sg=stageAt(stat.dist);if(sg!==stage){stageOld=stage;stage=sg;wipe=0;if(sg!==0&&STAGES[sg].at%1000)snd.play('relief')}
 const km=Math.floor(stat.dist/1000);if(km>stat.km){stat.km=km;call(km*1000+'m 突破！','#ffe14d');snd.play('relief');burst(P.x,P.y,40,['#ffe14d','#fff','#7df0ff'],11);buzz([30,30,60])}
 if(course==='endless'&&best>=30&&!stat.over&&Math.round(stat.dist)>best){stat.over=true;call('自己ベスト更新！','#ffe14d');snd.play('relief');flash=Math.max(flash,.05);shake=Math.max(shake,.3);burst(P.x,P.y,50,['#ffe14d','#fff','#ff3d86'],12);buzz([30,30,30,30,80])}
 if(!foes.length){spawnIn-=dt;if(spawnIn<=0)spawn()}

 if(stop>0){stop-=dt;gaugeDraw();if(stop<=tickAt&&stop>0){snd.play('tick');tickAt-=.5}if(stop<=0)endStop();else return}
 if(stat.tw&&time>=stat.tw){stat.tw=0;call('二丁拳銃！！','#ffe14d')}
 if(P.bar>0){P.bar=Math.max(0,P.bar-dt);if(!P.bar)snd.play('tick')}
 for(const b of buns){
  b.t+=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;const at={x:b.x,y:b.y}
  if(rich)parts.push({x:b.x,y:b.y,vx:0,vy:0,t:0,life:.3,color:'#ffc4dd',r:.16})
  if(b.t>BUN.life||push(at,BUN.size)){b.dead=1;burst(b.x,b.y,8,['#fff','#ffc4dd'],4)}
  else if(P.safe<=0&&state==='play'&&hyp(b.x-P.x,b.y-P.y)<BUN.touch){b.dead=1;burst(b.x,b.y,14,['#fff','#ffc4dd','#f39abf'],7);hurt(b)}
 }
 buns=buns.filter(b=>!b.dead)
 for(const f of foes)if(f.bare>0)f.bare-=dt
 if(twin>0){twin-=dt;if(twin<=0){twin=0;snd.boost(false);snd.play('tick')}}
 for(const f of foes){
  f.t-=dt
  f.x+=f.kx*dt;f.y+=f.ky*dt;const q=Math.exp(-7*dt);f.kx*=q;f.ky*=q
  const dx=P.x-f.x,dy=P.y-f.y,d=hyp(dx,dy)||1
  if(f.stun>0){f.stun-=dt;if(f.stun<=0)f.dz=0;push(f,.38);continue}
  if(f.lag>0)f.lag-=dt
  let mx=dx/d,my=dy/d,v=pace(f)
  if(f.mode==='chase'){
   if(time>12&&d>2.2){f.ph+=dt*5.5;const s=Math.sin(f.ph)*Math.min(1.1,(time-12)*.05);[mx,my]=[mx-my*s,my+mx*s];const l=hyp(mx,my);mx/=l;my/=l}
   const tk=stat.dist>=TK.from,far=tk?TK.see:6.5;if(time>18&&f.t<=0&&d<far&&d>2&&stat.dist>=LATE&&!f.thrown&&(!stat.bun||Math.random()<.35)){f.mode='throw';f.t=BUN.aim;f.thrown=1;f.last=0;f.fx=dx/d;f.fy=dy/d;snd.play('warn');stat.bun=(stat.bun||0)+1;if(stat.bun===1)tip('ウサギ投げ！ 撃ち落とせば消える')}
   else if(time>18&&f.t<=0&&d<far&&d>2&&stat.dist>=AMB.from&&!f.last&&(!stat.amb||(stat.dist>=LATE&&!stat.rh)||Math.random()<AMB.rate)){f.thrown=0;ambush(f,dx,dy)}
   else if(time>18&&f.t<=0&&d<far&&d>2){f.last=f.amb=f.thrown=0;f.tk=!tk?0:stat.dist>=TK.twice?2:1;f.mode='aim';f.t=tk?TK.aim:Math.max(.42,.62-time*.002);if(f.tk>(stat.tk||0)){stat.tk=f.tk;tip(f.tk===2?'今度は2連続！ 1回目を弾けば止まる':'アーマータックル！ ジャストでしか止まらない')}f.fx=dx/d;f.fy=dy/d;snd.play('warn')}
   
  }else if(f.mode==='hide'){
   v=0;f.kx=f.ky=0;f.ht+=dt
   {f.tx=P.x;f.ty=P.y;f.x=P.x+Math.cos(f.ang)*AMB.dist;f.y=P.y+Math.sin(f.ang)*AMB.dist;push(f,.38)}
   if(f.beat<3&&f.ht>=f.tm[f.beat]){f.beat++;snd.play('beat',f.beat,f.rh);buzz(14)}
   if(f.ht>=f.tm[3])blink(f)
  }else if(f.mode==='throw'){v=0;f.fx=dx/d;f.fy=dy/d
   if(f.t<=0){f.mode='tired';f.t=.7;f.amb=0;f.bare=1.2;snd.play('throw');buns.push({bun:1,x:f.x+f.fx*.5,y:f.y+f.fy*.5,vx:f.fx*BUN.speed,vy:f.fy*BUN.speed,t:0})}
  }else if(f.mode==='blink'){v=0;f.kx=f.ky=0;stick(f)
   if(f.t<=0){f.mode='tired';f.t=1;parts.push({slash:1,x:f.tx,y:f.ty,a:f.ang,vx:0,vy:0,t:0,life:.22});if(state==='play')hurt(f)}
  }else if(f.mode==='aim'){v=0;if(f.t>(f.tk?TK.lock:.2)){f.fx=dx/d;f.fy=dy/d}if(f.t<=0){f.mode='rush';f.t=f.tk?TK.run:.45;if(f.tk)snd.play('dash')}}
  else if(f.mode==='rush'){mx=f.fx;my=f.fy;v=f.tk?TK.v:15;if(rich)parts.push({x:f.x,y:f.y,vx:0,vy:0,t:0,life:.25,color:f.tk?'#ff5a6e':'#9fe3ff',r:f.tk?.3:.22});if(f.t<=0&&!again(f)){f.mode='tired';f.t=(f.tk?TK.rest:.6)+(f.y<P.y?.8:0)/*追い越したら、向き直るのに時間がかかる*/}}
  else if(f.mode==='tired'){v=0;if(f.t<=0){f.mode='chase';f.t=rnd(2,3.4)*Math.max(.45,1-time*.007)}}
  f.face=mx<0?-1:1;f.run+=v*dt
  f.x+=mx*v*dt;f.y+=my*v*dt
  const h=push(f,.38)
  if(h){ // 柱に沿って回り込む
   if(f.mode==='rush'){if(!again(f)){f.mode='tired';f.t=1.1}snd.play('bump');burst(f.x,f.y,8,['#fff'],4)}
   else if(mx*h.x+my*h.y<-.3){if(!f.slide)f.side=(-h.y*mx+h.x*my)>=0?1:-1;f.slide=.35;f.x+=-h.y*f.side*v*dt;f.y+=h.x*f.side*v*dt;push(f,.38)}
  }
  f.slide=Math.max(0,(f.slide||0)-dt)
  if(d>16&&!(f.lag>0)&&f.mode!=='hide'&&!(f.tk&&(f.mode==='aim'||f.mode==='rush'))){f.x=P.x-dx/d*13;f.y=P.y-dy/d*13;push(f,.4)} // 画面の外で追いつかせる
  if(hyp(P.x-f.x,P.y-f.y)<.72&&state==='play'&&f.mode!=='hide'&&f.mode!=='blink'&&!(f.amb&&f.mode==='tired')&&!(P.over&&P.mode==='back'&&(f.mode==='chase'||f.mode==='tired'))/*後ろにいる相手の横は、下がりながらすり抜ける*/)hurt(f)
 }
}
function tickFx(dt){
 for(const p of parts){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;const q=Math.exp(-4*dt);p.vx*=q;p.vy*=q}
 parts=parts.filter(p=>p.t<p.life);for(const p of pops)p.t+=dt;pops=pops.filter(p=>p.t<p.life);for(const t of tracers)t.t+=dt;tracers=tracers.filter(t=>t.t<.16)
 shake=Math.max(0,shake-dt*1.4);flash=Math.max(0,flash-dt)
 const k=1-Math.exp(-9*dt);cam.x+=(P.x-cam.x)*k;cam.y+=(P.y-cam.y)*k
}

// ---- 描画
const toScreen=(x,y)=>({x:W/2+(x-cam.x)*U,y:H*mid+(y-cam.y)*U})
function ell(x,y,rx,ry,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill()}
function box(x,y,w,h,r,col){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
// ---- ステージ：進んだ距離で景色だけが変わる（柱の配置や難しさは同じ）
// a,b=床の市松 lane=じゅうたんの2色とふち wall=柱の上・正面・飾り
const STAGES=[
 {at:0,name:'大理石の回廊',a:'#d7cfe8',b:'#c4b9dc',lane:['#bd1d44','#b3173c','#f0c24b'],wall:[],kind:'marble'},
 {at:500,name:'ネオン街',dark:1,a:'#30295c',b:'#251f4a',lane:['#c4217c','#b01a6c','#39e1ff'],wall:['#3a3f6b','#23264a','#39e1ff'],kind:'neon'},
 {at:1000,name:'南の島',a:'#f5e7bf',b:'#e8d3a0',lane:['#4cc4dc','#42b8d2','#ffffff'],sea:1,wall:['#c08a4e','#8c5d30','#6f4722'],kind:'crate'},
 {at:1500,name:'鳥居の参道',a:'#d3dcc4',b:'#b9c7a7',lane:['#d0412a','#bf3622','#f0c24b'],leaf:1,wall:['#2c2a33','#d8432b','#a92c19'],kind:'fence'},
 {at:2000,name:'夜の遊園地',dark:1,a:'#50398f',b:'#412d79',lane:['#ff7ac2','#f066b2','#ffd84d'],star:1,wall:['#ff5d7a','#fff3e0','#ff5d7a'],kind:'tent'},
 {at:3000,name:'工事現場',a:'#e0cda8',b:'#cdb78d',lane:['#6b6f7a','#5f636e','#f2c21a'],haz:1,wall:['#f0b323','#c98d10','#24252b'],kind:'haz'},
 {at:4000,name:'紅の帝都',dark:1,a:'#2c706a',b:'#225b57',lane:['#b02238','#9d1b30','#f0c24b'],lat:1,wall:['#1d2a33','#a8202f','#e9b949'],kind:'palace'},
 {at:5000,name:'電脳空間',dark:1,a:'#171e44',b:'#101634',lane:['#2a4fc9','#2344b2','#8fe0ff'],dense:1,wall:['#24408f','#142457','#7fb0ff'],kind:'neon'}
]
let stage=0,stageOld=0,wipe=9 // wipe=切り替わってからの秒数
const stageAt=d=>{let n=0;STAGES.forEach((t,i)=>{if(d>=t.at)n=i});return n}
const wipeR=()=>wipe>=.9?1e9:(wipe/.9)**1.6*Math.hypot(W,H)/U
const themeAt=(x,y)=>STAGES[hyp(x-P.x,y-P.y)<wipeR()?stage:stageOld]
const mod=(v,n)=>((v%n)+n)%n
function star(x,y,r,col){c.fillStyle=col;c.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,q=i&1?r*.45:r;c.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}c.fill()}
function floor(){
 if(wipe<.9){paint(STAGES[stageOld]);const s=toScreen(P.x,P.y),r=wipeR()*U;c.save();c.beginPath();c.arc(s.x,s.y,r,0,TAU);c.clip();paint(STAGES[stage]);c.restore();c.strokeStyle='#fff';c.lineWidth=7;c.beginPath();c.arc(s.x,s.y,r,0,TAU);c.stroke()}
 else paint(STAGES[stage])
}
function paint(t){
 c.fillStyle=t.a;c.fillRect(0,0,W,H)
 const x0=Math.floor(cam.x-W/2/U)-1,x1=cam.x+W/2/U+1,y0=Math.floor(cam.y-H*mid/U)-1,y1=cam.y+H*(1-mid)/U+1
 for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
  const s=toScreen(x,y),lane=mod(x,14),on=lane>2&&lane<6,h=hash(x,y,9)
  if(on){
   c.fillStyle=t.lane[(x+y)&1];c.fillRect(s.x,s.y,U+1,U+1)
   if(t.sea&&h<.4){c.strokeStyle='#ffffff9c';c.lineWidth=2;c.beginPath();c.arc(s.x+U*.5,s.y+U*.6,U*.24,Math.PI*1.15,Math.PI*1.85);c.stroke()}
   if(lane!==4){
    if(t.haz){const ex=lane===3?s.x:s.x+U*.82;c.fillStyle=t.lane[2];c.fillRect(ex,s.y,U*.18,U+1);c.fillStyle='#24252b';for(let k=0;k<2;k++){const yy=s.y+U*k*.5;c.beginPath();c.moveTo(ex,yy+U*.2);c.lineTo(ex+U*.18,yy);c.lineTo(ex+U*.18,yy+U*.24);c.lineTo(ex,yy+U*.44);c.fill()}}
    else{c.fillStyle=t.lane[2];c.fillRect(lane===3?s.x+U*.12:s.x+U*.8,s.y,U*.08,U+1)}
   }
   continue
  }
  if((x+y)&1){c.fillStyle=t.b;c.fillRect(s.x,s.y,U+1,U+1)}
  if(t.lat&&!((x+y)&1)){c.strokeStyle='#f0c24b50';c.lineWidth=1.5;c.beginPath();c.moveTo(s.x+U*.5,s.y+U*.16);c.lineTo(s.x+U*.84,s.y+U*.5);c.lineTo(s.x+U*.5,s.y+U*.84);c.lineTo(s.x+U*.16,s.y+U*.5);c.closePath();c.stroke()}
  if(h<.14){
   if(t.leaf){c.fillStyle=h<.07?'#d95b32':'#e8a13a';c.beginPath();c.ellipse(s.x+U*.5,s.y+U*.5,U*.17,U*.08,h*50,0,TAU);c.fill()}
   else if(t.star)star(s.x+U*.5,s.y+U*.5,U*(.12+h),['#ffd84d','#ff9ad2','#7df0ff'][Math.floor(h*300)%3])
   else if(!t.lat){c.strokeStyle=t.dark?'#ffffff26':'#ffffff66';c.lineWidth=1.5;c.beginPath();c.moveTo(s.x+U*.2,s.y+U*.75);c.quadraticCurveTo(s.x+U*.4,s.y+U*.3,s.x+U*.85,s.y+U*.2);c.stroke()}
  }
  if(t.sea&&h>.975)star(s.x+U*.5,s.y+U*.5,U*.22,'#f08a5d')
  if(t.dense&&h>.93){c.fillStyle=h>.965?'#ff3d5570':'#4a7dff80';c.fillRect(s.x+3,s.y+3,U-6,U-6)}
 }
}
function pillar(w){
 const t=themeAt(w.x,w.y),[top,front,deco]=t.wall,s=toScreen(w.x,w.y),a=w.w*U,b=w.h*U,z=U*.85,L=s.x-a,T=s.y-b-z,F=s.y+b-z,wd=a*2,hd=b*2
 if(t.kind==='marble'){
  c.fillStyle='#2a0f2440';c.beginPath();c.roundRect(s.x-a+U*.22,s.y-b+U*.2,wd,hd,6);c.fill()
  box(L,T,wd,hd+z,5,'#4c2a63');box(L,F,wd,z,5,'#3a1d4f')
  c.fillStyle='#5f3a79';for(let x=L+U*.18;x<s.x+a-U*.12;x+=U*.34)c.fillRect(x,F+4,U*.12,z-9)
  box(L,T,wd,hd,5,'#8a63a8');box(L+4,T+4,wd-8,hd-8,4,'#9d78b9');return
 }
 c.fillStyle='#10102038';c.beginPath();c.roundRect(L+U*.22,s.y-b+U*.2,wd,hd,5);c.fill()
 box(L,T,wd,hd+z,4,INK);box(L+2,F,wd-4,z-2,2,front);box(L+2,T+2,wd-4,hd-2,2,top)
 c.save();c.beginPath();c.rect(L+2,T+2,wd-4,hd+z-4);c.clip()
 if(t.kind==='box'){c.fillStyle='#2b2f38';for(let x=L+U*.2;x<L+wd-4;x+=U*.26)c.fillRect(x,F+5,U*.09,z-12);c.strokeStyle=deco;c.lineWidth=3;c.strokeRect(L+7,T+7,wd-14,hd-14)}
 else if(t.kind==='neon'){c.strokeStyle=deco;c.lineWidth=2.5;c.strokeRect(L+5,T+5,wd-10,hd-10);c.fillStyle=t.dense?deco+'70':'#ffd84d';for(let x=L+U*.18,k=0;x<L+wd-U*.2;x+=U*.32,k++)for(let y=0;y<2;y++)if((k*3+y*5+Math.round(w.x))%4)c.fillRect(x,F+U*(.16+y*.34),U*.16,U*.2)}
 else if(t.kind==='crate'){c.strokeStyle=deco;c.lineWidth=2.5;for(let x=L+U*.32;x<L+wd;x+=U*.32){c.beginPath();c.moveTo(x,T);c.lineTo(x,F+z);c.stroke()}c.lineWidth=4;c.strokeRect(L+4,F+3,wd-8,z-8);c.beginPath();c.moveTo(L+4,F+z-6);c.lineTo(L+wd-4,F+4);c.stroke()}
 else if(t.kind==='fence'){c.fillStyle='#474452';c.fillRect(L,T+hd*.42,wd,U*.12);c.fillStyle=deco;c.fillRect(L,F+z*.28,wd,U*.1);c.fillRect(L,F+z*.62,wd,U*.1);c.fillStyle='#f4e3c0';for(let x=L+U*.3;x<L+wd;x+=U*.62)c.fillRect(x,F,U*.1,z)}
 else if(t.kind==='tent'){c.fillStyle=deco;for(let x=L,k=0;x<L+wd;x+=U*.26,k++)if(k&1)c.fillRect(x,F,U*.26,z);c.fillStyle='#fff3e0';for(let x=L,k=0;x<L+wd;x+=U*.26,k++)if(k&1)c.fillRect(x,T,U*.26,hd);c.fillStyle='#ffd84d';for(let x=L+U*.13;x<L+wd;x+=U*.26){c.beginPath();c.arc(x,F,U*.13,0,Math.PI);c.fill()}}
 else if(t.kind==='haz'){c.fillStyle=deco;for(let x=L-z;x<L+wd;x+=U*.52){c.beginPath();c.moveTo(x,F+z*.8);c.lineTo(x+z*.45,F+z*.3);c.lineTo(x+z*.45+U*.26,F+z*.3);c.lineTo(x+U*.26,F+z*.8);c.fill()}c.strokeStyle='#ffd766';c.lineWidth=3;c.strokeRect(L+7,T+7,wd-14,hd-14)}
 else{c.fillStyle=deco;c.fillRect(L,F,wd,U*.12);c.fillRect(L,F+z-U*.16,wd,U*.08);for(let x=L+U*.33;x<L+wd-4;x+=U*.65){c.beginPath();c.arc(x,F+z*.52,U*.1,0,TAU);c.fill()}c.strokeStyle=deco;c.lineWidth=2;c.strokeRect(L+7,T+7,wd-14,hd-14)}
 c.restore()
}
// バリア：六角形の膜。残り2秒で点滅
function shield(){
 if(P.bar<2&&Math.floor(P.bar*7)%2)return
 const s=toScreen(P.x,P.y),y=s.y-U*.35,q=performance.now()/1400
 c.save();const g=c.createRadialGradient(s.x,y,U*.5,s.x,y,U*1.5);g.addColorStop(0,'#7dffd800');g.addColorStop(1,'#7dffd878');c.fillStyle=g
 for(const [R,w,a] of [[1.45,4,q],[1.25,1.5,-q]]){c.beginPath();for(let i=0;i<6;i++)c.lineTo(s.x+Math.cos(a+i*TAU/6)*U*R,y+Math.sin(a+i*TAU/6)*U*R);c.closePath();if(w>2)c.fill();c.strokeStyle=w>2?'#1c9c86':'#e9fffa';c.lineWidth=w+(w>2?2:0);c.stroke();if(w>2){c.strokeStyle='#7dffd8';c.lineWidth=3;c.stroke()}}
 c.restore()
}
// 暗いステージで体の後ろに出る光。自分は青、相手は赤
function halo(s,u,col){if(!STAGES[stage].dark)return;const y=s.y-u*.28,g=c.createRadialGradient(s.x,y,u*.15,s.x,y,u*.85);g.addColorStop(0,col+'c0');g.addColorStop(.5,col+'70');g.addColorStop(1,col+'00');c.fillStyle=g;c.fillRect(s.x-u,y-u,u*2,u*2)}
// 切り替わった時の看板
function banner(){
 if(wipe>2.4||!stage||state!=='play')return
 const t=STAGES[stage],k=Math.min(1,wipe*5,(2.4-wipe)*4),h=40,y=Math.min(H*.285,toScreen(P.x,P.y).y-116);c.save();c.globalAlpha=k;c.fillStyle='#10142ae0';c.fillRect(0,y-h/2,W,h);c.fillStyle=t.haz||t.sea?'#ffe14d':t.lane[2];c.fillRect(0,y-h/2,W,3);c.fillRect(0,y+h/2-3,W,3)
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';c.font="22px 'Dela Gothic One','Hiragino Sans',sans-serif";c.fillText(t.name,W/2+(1-k)*60,y+1);c.restore()
}
// 線つきの図形
const INK='#24101f'
function shape(col,f,lw=2.2){c.beginPath();f();c.closePath();c.fillStyle=col;c.fill();if(lw){c.strokeStyle=INK;c.lineWidth=lw;c.lineJoin='round';c.stroke()}}
const poly=(...p)=>()=>p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
const oval=(x,y,a,b)=>()=>c.ellipse(x,y,a,b,0,0,TAU)
function ribbon(col,w,x,y,...q){c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(...q);c.stroke()}
// 殺し屋：赤ピンクの髪、黒いヘアバンド、メガネ、棺桶型の銃。u=大きさ
function gunner(o,ghost){
 const s=toScreen(o.x,o.y),u=U*1.5,dx=Math.cos(o.a),dy=Math.sin(o.a),f=dx<0?-1:1,back=dy<-.45,mv=o.mode==='back'?1:0,tm=performance.now()/1000
 c.save();if(ghost)c.globalAlpha=.25*(1-o.t/o.life);else{if(twin>0){const y=s.y-u*.2,g=c.createRadialGradient(s.x,y,u*.2,s.x,y,u*1.15);g.addColorStop(0,'#ffe14dd0');g.addColorStop(.5,'#ff7a3c70');g.addColorStop(1,'#ff7a3c00');c.fillStyle=g;c.fillRect(s.x-u*1.2,y-u*1.2,u*2.4,u*2.4)}else halo(s,u,'#5aa2ff');ell(s.x,s.y+u*.2,u*.36,u*.13,'#24101f55')}
 c.translate(s.x,s.y-u*.02)
 const coffin=()=>{c.save();c.translate(-dx*u*.12,-u*.2-dy*u*.06);c.rotate(f*-.16);shape('#2b2430',poly([-u*.5*f,-u*.13],[u*.32*f,-u*.17],[u*.52*f,-u*.05],[u*.52*f,u*.09],[u*.32*f,u*.17],[-u*.5*f,u*.12]));c.fillStyle='#e8247c';c.fillRect(-u*.42,-u*.075,u*.84,u*.05);c.restore()}
 const gun=(k=0)=>{if(!k&&!ghost&&twin>0&&state!=='title'){const q=dx<0?1:-1;gun(q);gun(-q);return}const gx=dx*u*.16-dy*k*u*.2,gy=-u*.16+dy*u*.1+dx*k*u*.15;c.save();c.translate(gx,gy);c.rotate(Math.atan2(dy,dx));if(dx<0)c.scale(1,-1)
  shape('#2b2430',poly([-u*.08,-u*.09],[u*.36,-u*.09],[u*.36,-u*.05],[u*.6,-u*.05],[u*.6,u*.03],[u*.3,u*.03],[u*.24,u*.1],[-u*.08,u*.1]));c.fillStyle='#e8247c';c.fillRect(u*.02,-u*.055,u*.28,u*.035);for(let i=0;i<3;i++){c.fillStyle='#f0c24b';c.fillRect(u*(.04+i*.06),u*.05,u*.035,u*.08)}
  shape('#c01762',oval(0,u*.03,u*.075,u*.07));c.restore()}
 if(!back)coffin();else gun()
 // 足とコート
 for(const k of [-1,1])shape('#17121b',oval(k*u*.1,u*.2,u*.09,u*.055),1.5)
 const sw=dx*u*.26*mv+Math.sin(tm*5)*u*.015
 shape('#e8247c',poly([-u*.17,-u*.08],[u*.17,-u*.08],[u*.32+sw,u*.17],[u*.1+sw,u*.13],[-u*.1+sw,u*.17],[-u*.32+sw,u*.14]))
 shape('#241c28',poly([-u*.17,-u*.3],[u*.17,-u*.3],[u*.2,-u*.02],[u*.17+sw*.6,u*.16],[u*.02+sw*.4,-u*.0],[-u*.17+sw*.6,u*.16],[-u*.2,-u*.02]))
 if(!back){shape('#c01762',poly([-u*.17,-u*.32],[u*.17,-u*.32],[u*.05*f,-u*.09]),1.5);c.fillStyle='#f0c24b';for(let i=0;i<4;i++)c.fillRect(-u*.13+i*u*.075,-u*.075,u*.035,u*.07);c.fillStyle='#ff7db4';c.fillRect(-u*.2,-u*.0,u*.4,u*.035)}
 // 頭
 const hx=dx*u*.03,hy=-u*.52
 ribbon(INK,u*.045,hx-f*u*.24,hy-u*.1,hx-f*u*.42,hy-u*.12+Math.sin(tm*7)*u*.04,hx-f*u*(.5+.12*mv),hy+u*.1)
 ribbon(INK,u*.045,hx-f*u*.24,hy-u*.08,hx-f*u*.36,hy,hx-f*u*(.4+.12*mv),hy+u*.2)
 shape('#f6cfb2',oval(hx,hy,u*.27,u*.25))
 const spikes=(low)=>poly([hx-u*.29,hy+low],[hx-u*.35,hy-u*.1],[hx-u*.29,hy-u*.13],[hx-u*.31,hy-u*.27],[hx-u*.19,hy-u*.25],[hx-u*.13,hy-u*.38],[hx-u*.02,hy-u*.29],[hx+u*.09,hy-u*.39],[hx+u*.15,hy-u*.27],[hx+u*.29,hy-u*.29],[hx+u*.28,hy-u*.14],[hx+u*.35,hy-u*.08],[hx+u*.29,hy+low])
 if(back){shape('#f0407a',spikes(u*.17));c.fillStyle=INK;c.fillRect(hx-u*.3,hy-u*.09,u*.6,u*.07)}
 else{
  c.save();c.beginPath();c.rect(hx-u,hy-u,u*2,u*.94);c.clip();shape('#f0407a',spikes(-u*.0));c.restore()
  c.fillStyle=INK;c.fillRect(hx-u*.29,hy-u*.12,u*.58,u*.065)
  shape('#f0407a',poly([hx-u*.27,hy-u*.17],[hx+u*.27,hy-u*.17],[hx+u*.2,hy-u*.04],[hx+u*.12,hy-u*.12],[hx+u*.02,hy-u*.02],[hx-u*.07,hy-u*.12],[hx-u*.19,hy-u*.03]),1.3)
  const ex=hx+dx*u*.05,ey=hy+u*.055
  c.strokeStyle=INK;c.lineWidth=u*.03;for(const k of [-1,1]){c.fillStyle='#ffffffcc';c.beginPath();c.roundRect(ex+k*u*.115-u*.085,ey-u*.05,u*.17,u*.11,u*.02);c.fill();c.stroke();c.fillStyle='#2b7f86';c.fillRect(ex+k*u*.115-u*.02+dx*u*.03,ey-u*.03,u*.05,u*.07)}
  c.beginPath();c.moveTo(ex-u*.03,ey);c.lineTo(ex+u*.03,ey);c.stroke();c.beginPath();c.moveTo(ex-u*.04,hy+u*.17);c.lineTo(ex+u*.05,hy+u*.165);c.stroke()
 }
 if(back)coffin();else gun()
 c.restore()
}
// 人形の少女：水色のボブ、左右で違う瞳、白いフリル、つぎはぎウサギ
function bunny(u){
 for(const k of [-1,1]){c.save();c.translate(k*u*.07,-u*.14);c.rotate(k*.28);shape(k>0?'#f39abf':'#fff',oval(0,-u*.13,u*.055,u*.15),1.6);c.restore()}
 shape('#fbe6ee',oval(0,u*.14,u*.13,u*.13),1.6);shape('#fff',oval(0,-u*.03,u*.16,u*.14),1.6);shape('#cdeec6',oval(u*.04,u*.17,u*.05,u*.05),1);c.fillStyle='#f39abf';c.beginPath();c.arc(-u*.06,u*.02,u*.035,0,TAU);c.arc(u*.07,u*.02,u*.035,0,TAU);c.fill();c.fillStyle=INK;c.fillRect(-u*.075,-u*.06,u*.035,u*.045);c.fillRect(u*.04,-u*.06,u*.035,u*.045)
 c.strokeStyle=INK;c.lineWidth=1.4;c.beginPath();c.moveTo(-u*.13,-u*.09);c.lineTo(u*.02,-u*.14);for(let i=0;i<3;i++){c.moveTo(-u*.1+i*u*.045,-u*.13);c.lineTo(-u*.08+i*u*.045,-u*.08)}c.stroke()
}
function bunDraw(b){
 const s=toScreen(b.x,b.y),u=U*1.9;ell(s.x,s.y+U*.35,U*.34,U*.14,'#24101f55');c.save();c.translate(s.x,s.y-U*.25);c.rotate(b.t*13);bunny(u);c.restore()
}
// スタン中：足元に残り時間の輪、体に稲妻、頭上を回る大きな星
function dizzy(o,s,u){
 const k=o.stun/AMB.stun,y=s.y+u*.2;c.save();c.lineCap='round'
 for(const [col,w,e] of [['#10142a90',9,1],['#7df0ff',6,k]]){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.ellipse(s.x,y,u*.95,u*.42,0,-Math.PI/2,-Math.PI/2+TAU*e);c.stroke()}
 const n=Math.floor(o.stun*14),z=(i,q)=>hash(n,i,q)-.5
 for(let i=0;i<4;i++){const a=(i+hash(n,i,3))*TAU/4,p=[];for(let j=0;j<5;j++){const l=u*(.3+j*.17);p.push([s.x+Math.cos(a)*l+z(i*9+j,5)*u*.22,s.y-u*.3+Math.sin(a)*l*.8+z(i*9+j,6)*u*.22])}
  for(const [col,w] of [['#1c6fd6',6],['#e9fdff',2.5]]){c.strokeStyle=col;c.lineWidth=w;c.beginPath();p.forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}}
 c.strokeStyle='#ffe14d90';c.lineWidth=3;c.beginPath();c.ellipse(s.x,s.y-u*.98,u*.5,u*.15,0,0,TAU);c.stroke();c.restore()
 for(let i=0;i<5;i++){const a=o.stun*7+i*TAU/5;text('★',s.x+Math.cos(a)*u*.5,s.y-u*(.88-Math.sin(a)*.15),U*(.52+Math.sin(a)*.12),'#ffe14d')}
}
function sprinter(o){
 if(o.mode==='hide'){ // 床の影。拍ごとに輪が縮み、点が1つずつ灯る
  const s=toScreen(o.x,o.y),B=BEATS[o.rh],l0=o.beat?o.tm[o.beat-1]:0,k=o.beat?clamp((o.ht-l0)/(o.tm[o.beat]-l0),0,1):0,a=Math.min(1,o.ht/.25),z=1+Math.max(0,.35-k)*(o.beat?1:0)
  c.save();c.globalAlpha=a;ell(s.x,s.y,U*1.05*z,U*.62*z,B.col+'b0');ell(s.x,s.y,U*.85*z,U*.48*z,'#1a0a24')
  for(const e of [-1,1])ell(s.x+e*U*.22,s.y-U*.03,U*.1,U*.13,e<0?'#5f93ff':'#ff4a8f')
  c.strokeStyle=o.beat>2?'#ff3d5c':B.lit;c.lineWidth=4;const w=U*(2.5-1.5*k);if(o.beat){c.beginPath();c.ellipse(s.x,s.y,w,w*.62,0,0,TAU);c.stroke()}
  for(let i=0;i<4;i++){const on=i<o.beat,x=s.x+((o.tm[i]-o.tm[0])/(o.tm[3]-o.tm[0])-.5)*U*1.7;ell(x,s.y-U*1.15,U*(i===3?.24:.17),U*(i===3?.24:.17),'#1a0a24');ell(x,s.y-U*1.15,U*(i===3?.17:.11),U*(i===3?.17:.11),on?'#ffe14d':i===3?'#ff3d5c':'#6b5a7a')}
  c.restore();return
 }
 const s=toScreen(o.x,o.y),u=U*1.42,f=o.face||1,st=o.stun>0,go=!st&&o.mode!=='throw'&&o.mode!=='aim'&&o.mode!=='tired',w=go?Math.sin(o.run*2.2):0,b=go?Math.abs(w)*u*.09:0,rush=o.mode==='rush'
 c.save();halo(s,u,'#ff5068');ell(s.x,s.y+u*.2,u*.34,u*.12,'#24101f55')
 if(o.mode==='aim')c.translate(rnd(-1,1)*1.5,0)
 c.translate(s.x,s.y-b);c.rotate((rush?.32:go?.1:0)*f+(st?-.22*f:0))
 // ウサギのぬいぐるみを引きずる
 c.save();if(o.mode==='throw'){c.translate(f*u*.1,-u*1.12+Math.sin(o.t*30)*u*.03);c.scale(1.35,1.35)}else{c.translate(-f*u*.36,-u*.08+w*u*.04);c.rotate(-f*(.35+w*.14))}
 if(!(o.bare>0))bunny(u);c.restore()
 // 足・ドレス
 for(const k of [-1,1]){c.strokeStyle=INK;c.lineWidth=u*.09;c.lineCap='round';c.beginPath();c.moveTo(k*u*.07,u*.04);c.lineTo(k*u*.08+k*w*u*.13*f,u*.19-Math.max(0,k*w)*u*.08);c.stroke();c.strokeStyle='#fff';c.lineWidth=u*.05;c.stroke()}
 shape('#fff',()=>{c.moveTo(-u*.11,-u*.27);c.lineTo(u*.11,-u*.27);c.lineTo(u*.3,u*.08);for(let i=0;i<5;i++)c.quadraticCurveTo(u*(.24-i*.12),u*.17,u*(.18-i*.12),u*.08)})
 c.strokeStyle='#b7a9d3';c.lineWidth=1.6;c.beginPath();for(const k of [-.12,0,.12]){c.moveTo(k*u*.5,-u*.16);c.lineTo(k*u*1.2,u*.07)}c.stroke()
 shape('#24101f',oval(f*u*.03,-u*.1,u*.055,u*.055),0);c.fillStyle='#fff';c.beginPath();c.arc(f*u*.03,-u*.1,u*.025,0,TAU);c.fill()
 c.strokeStyle='#fbe3da';c.lineWidth=u*.075;c.beginPath();c.moveTo(f*u*.13,-u*.21);c.lineTo(f*u*(rush?.42:.3),-u*(.16+w*.05));c.moveTo(-f*u*.13,-u*.21);c.lineTo(-f*u*.3,-u*.1);c.stroke()
 shape('#fff',oval(0,-u*.27,u*.17,u*.05),1.5);c.fillStyle=INK;c.fillRect(-u*.09,-u*.325,u*.18,u*.045)
 // 頭
 const hy=-u*.53,sw=-f*u*(rush?.12:go?.05:0)
 ribbon(INK,u*.035,-u*.27,hy+u*.05,-u*.4+sw,hy+u*.08,-u*.42+sw*1.6,hy+u*(.24+w*.03));ribbon(INK,u*.035,u*.27,hy+u*.05,u*.4+sw,hy+u*.08,u*.42+sw*1.6,hy+u*(.24-w*.03))
 shape('#a9d8f2',()=>{c.moveTo(-u*.32,hy);c.bezierCurveTo(-u*.36,hy-u*.42,u*.36,hy-u*.42,u*.32,hy);c.quadraticCurveTo(u*.36+sw*.5,hy+u*.18,u*.24+sw,hy+u*.26);c.lineTo(-u*.24+sw,hy+u*.26);c.quadraticCurveTo(-u*.36+sw*.5,hy+u*.18,-u*.32,hy)})
 shape('#fde7de',oval(f*u*.02,hy+u*.04,u*.24,u*.2),0)
 shape('#c8e9fa',()=>{c.moveTo(-u*.28,hy+u*.07);c.quadraticCurveTo(-u*.3,hy-u*.3,0,hy-u*.3);c.quadraticCurveTo(u*.3,hy-u*.3,u*.28,hy+u*.07);c.lineTo(u*.2,hy-u*.04);c.lineTo(u*.1,hy-u*.01);c.lineTo(0,hy-u*.05);c.lineTo(-u*.1,hy-u*.01);c.lineTo(-u*.2,hy-u*.04)},1.5)
 if(st){c.strokeStyle=INK;c.lineWidth=u*.035;c.beginPath();for(const k of [-1,1]){c.moveTo(k*u*.16+f*u*.02,hy+u*.02);c.lineTo(k*u*.06+f*u*.02,hy+u*.07);c.lineTo(k*u*.16+f*u*.02,hy+u*.12)}c.stroke()}
 else for(const k of [-1,1]){const x=k*u*.11+f*u*.04;ell(x,hy+u*.07,u*.06,u*.075,INK);ell(x,hy+u*.08,u*.042,u*.053,k<0?'#2f6bff':'#e0206c');ell(x-u*.02,hy+u*.045,u*.017,u*.02,'#fff');c.fillStyle='#ff9ec066';c.beginPath();c.arc(k*u*.17+f*u*.03,hy+u*.15,u*.035,0,TAU);c.fill()}
 c.strokeStyle='#a04a5c';c.lineWidth=u*.022;c.beginPath();if(rush||o.mode==='aim')c.arc(f*u*.04,hy+u*.15,u*.035,0,Math.PI);else{c.moveTo(f*u*.04-u*.02,hy+u*.17);c.lineTo(f*u*.04+u*.02,hy+u*.17)}c.stroke()
 for(const k of [-1,1]){for(let i=0;i<5;i++){const a=i/5*TAU;ell(k*u*.29+Math.cos(a)*u*.045,hy+u*.06+Math.sin(a)*u*.045,u*.04,u*.04,'#fff')}c.strokeStyle=INK;c.lineWidth=1.2;c.beginPath();c.arc(k*u*.29,hy+u*.06,u*.085,0,TAU);c.stroke();ell(k*u*.29,hy+u*.06,u*.028,u*.028,INK)}
 c.restore()
 if(o.dz&&st)dizzy(o,s,u)
 else if(o.lag>0)for(let i=0;i<4;i++){const a=((o.lag||0)+(o.stun>0?o.stun:0))*5+i*TAU/4;text('★',s.x+Math.cos(a)*u*.38,s.y-u*(.92-Math.sin(a)*.1),U*.34,'#ffe14d')} // ふらつき中
 if(o.mode==='aim')text(o.tk===2?'！！':'！',s.x,s.y-u*1.0,U*1.1,'#ff3d86')
}
function text(t,x,y,px,col){c.font=px+"px 'Dela Gothic One','Hiragino Sans',sans-serif";c.textAlign='center';c.lineJoin='round';c.strokeStyle='#2a0f24';c.lineWidth=px*.28;c.strokeText(t,x,y);c.fillStyle=col;c.fillText(t,x,y)}
// ゴールの帯：残り20mから見えてくる
function goalLine(){
 const left=GOAL-stat.dist;if(course!=='goal'||left>20||state==='title')return
 const s=toScreen(P.x,P.y-left),q=U*.42,y=s.y-q*1.5,o=((s.x%(q*2))+q*2)%(q*2)-q*2
 for(let k=0;k<3;k++)for(let x=o,i=0;x<W+q;x+=q,i++){c.fillStyle=(i+k)&1?'#fff':'#1c1426';c.fillRect(x,y+k*q,q+1,q+1)}
 c.fillStyle='#ffe14d';c.fillRect(0,y-5,W,5);c.fillRect(0,y+q*3,W,5);text('ゴール',W/2,y-U*.35,U*.9,'#ffe14d')
}
function draw(){
 c.save();if(shake>0&&rich)c.translate(rnd(-1,1)*shake*26,rnd(-1,1)*shake*26)
 floor()
 goalLine()
 // 下がる先と射程の目安
 if(state==='play'){
  const dx=Math.cos(P.a),dy=Math.sin(P.a),a=toScreen(P.x,P.y),hot=ready()||P.mode==='start'
  const bl=Math.max(0,reach(P.x,P.y,...retreat(P.a),backLen()+.4)-.4),[bx,by]=retreat(P.a),e=toScreen(P.x+bx*bl,P.y+by*bl),bad=bl<2.2
  if(P.mode!=='back'){c.setLineDash([U*.18,U*.2]);c.strokeStyle=bad?'#ff2f4f':STAGES[stage].dark?'#ffffffb8':'#2a0f24a0';c.lineWidth=3;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(e.x,e.y);c.stroke();c.setLineDash([]);c.beginPath();c.ellipse(e.x,e.y+U*.2,U*.42,U*.24,0,0,TAU);c.stroke();if(bad){c.beginPath();c.moveTo(e.x-U*.2,e.y);c.lineTo(e.x+U*.2,e.y+U*.4);c.moveTo(e.x+U*.2,e.y);c.lineTo(e.x-U*.2,e.y+U*.4);c.stroke()}}
  if(hot){const l=reach(P.x,P.y,dx,dy,shotLen()),aw=twin>0?TWIN.width:SHOT.width,f=toScreen(P.x+dx*l,P.y+dy*l);c.lineCap='butt';for(const [q,w] of [['#8a5a0060',U*aw*2+5],['#ffe14d88',U*aw*2]]){c.strokeStyle=q;c.lineWidth=w;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(f.x,f.y);c.stroke()}}
  for(const f of foes)if(f.mode==='aim'||f.mode==='rush'){const s=toScreen(f.x,f.y),l=reach(f.x,f.y,f.fx,f.fy,f.tk?TK.v*TK.run:6.7);c.strokeStyle='#e3123f66';c.lineWidth=U*.9;c.lineCap='butt';c.beginPath();c.moveTo(s.x,s.y);c.lineTo(s.x+f.fx*l*U,s.y+f.fy*l*U);c.stroke()}
 }
 const still=stop>0
 const tg=foes[0]
 if(state==='play'&&tg&&stop<=0&&(tg.mode==='hide'&&tg.beat||tg.mode==='blink')){ // 奇襲：外の輪が縮んで、内の輪に重なった時が4拍目
  const s=toScreen(tg.tx,tg.ty),on=tg.mode==='blink',left=on?0:Math.max(0,tg.tm[3]-tg.ht),red=tg.beat>2;if(tg.miss)c.globalAlpha=.35;c.beginPath();c.arc(s.x,s.y,AMB.ring*U,0,TAU);c.fillStyle=on?'#ffe14dc0':red?'#e3123f40':'#7a3fd030';c.fill();c.strokeStyle=on?'#fff':red?'#ff4a62':'#c9a6ff';c.lineWidth=on?6:3;c.stroke()
  if(!on){c.beginPath();c.arc(s.x,s.y,(AMB.ring+left*2.1)*U,0,TAU);c.strokeStyle='#ffe14d';c.lineWidth=5;c.stroke()}
  c.globalAlpha=1
 }else if(state==='play'&&tg&&danger(tg)&&hyp(tg.x-P.x,tg.y-P.y)<4.5){ // この輪に入った瞬間がジャストの合図
  const s=toScreen(P.x,P.y),r=justR(tg),inn=danger(tg)&&hyp(tg.x-P.x,tg.y-P.y)<=r;c.beginPath();c.arc(s.x,s.y,r*U,0,TAU);if(inn){c.fillStyle='#ffe14d88';c.fill()}c.strokeStyle=inn?'#fff':'#e08a00';c.lineWidth=inn?5:2.5;c.stroke()
 }
 if(state==='play')for(const b of buns){const d=hyp(b.x-P.x,b.y-P.y);if(d<5){const s=toScreen(P.x,P.y),inn=d<=BUN.just;c.beginPath();c.arc(s.x,s.y,BUN.just*U,0,TAU);if(inn){c.fillStyle='#7dffd888';c.fill()}c.strokeStyle=inn?'#fff':'#ff7ab0';c.lineWidth=inn?5:2.5;c.stroke()}}
 if(state==='play')for(const f of foes)if(f.mode==='throw'){const s=toScreen(f.x,f.y);c.setLineDash([U*.25,U*.25]);c.strokeStyle='#ff5f9ecc';c.lineWidth=U*.16;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(s.x+f.fx*9*U,s.y+f.fy*9*U);c.stroke();c.setLineDash([])}
 const list=[{y:P.y,d:()=>{if(!(state==='play'&&P.safe>0&&P.bar<=0&&Math.floor(P.safe*12)%2))gunner(P)}},...foes.map(f=>({y:f.y,d:()=>sprinter(f)})),...buns.map(b=>({y:b.y,d:()=>bunDraw(b)}))]
 near(cam.x,cam.y,Math.max(W,H)/2/U+2,w=>list.push({y:w.y+w.h-.35,d:()=>pillar(w)}))
 for(const p of parts)if(p.ghost)gunner(p,true);else if(p.ring){const s=toScreen(p.x,p.y),k=p.t/p.life;c.save();c.globalAlpha=1-k;c.strokeStyle='#7dffd8';c.lineWidth=7*(1-k)+1;c.beginPath();for(let i=0;i<6;i++)c.lineTo(s.x+Math.cos(i*TAU/6)*U*(1.45+k*1.8),s.y-U*.35+Math.sin(i*TAU/6)*U*(1.45+k*1.8));c.closePath();c.stroke();c.restore()}else if(p.slash){const s=toScreen(p.x,p.y),k=p.t/p.life;c.save();c.translate(s.x,s.y);c.rotate(p.a+.9);c.globalAlpha=1-k;for(const [col,w] of [['#7a3fd0',U*.5],['#fff',U*.2]]){c.strokeStyle=col;c.lineWidth=w*(1-k);c.lineCap='round';c.beginPath();c.arc(0,0,U*1.15,-1.2+k*.8,.7+k*.8);c.stroke()}c.restore()}
 list.sort((a,b)=>a.y-b.y).forEach(o=>o.d())
 if(still){ // 世界だけ色を失い、自分だけ動ける
  c.save();c.globalCompositeOperation='saturation';c.fillStyle='#777';c.fillRect(-30,-30,W+60,H+60);c.globalCompositeOperation='multiply';c.fillStyle='#a9a4e0';c.fillRect(-30,-30,W+60,H+60);c.restore()
  const s=toScreen(P.x,P.y),k=stop/STOP.sec;c.lineCap='butt';c.strokeStyle='#ffffff55';c.lineWidth=U*.12;c.beginPath();c.arc(s.x,s.y,U*1.75,0,TAU);c.stroke();c.strokeStyle='#7df0ff';c.beginPath();c.arc(s.x,s.y,U*1.75,-Math.PI/2,-Math.PI/2+TAU*k);c.stroke()
  for(let i=0;i<12;i++){const a=i/12*TAU;c.fillStyle='#fff';c.fillRect(s.x+Math.cos(a)*U*1.52-2,s.y+Math.sin(a)*U*1.52-2,4,4)}
  gunner(P)
 }
 for(const t of tracers){const k=1-t.t/.16,s=toScreen(t.x,t.y),e=toScreen(t.x+t.dx*t.len,t.y+t.dy*t.len);c.lineCap='round';for(const [col,w] of [['#ff7a3c',.95],['#ffe14d',.6],['#fff',.28]]){c.strokeStyle=col;c.lineWidth=U*w*k*(t.just?1.7:t.two?.72:1);c.beginPath();c.moveTo(s.x,s.y-U*.15);c.lineTo(e.x,e.y-U*.15);c.stroke()}}
 if(P.bar>0)shield()
 if(state==='play'||state==='pause'||state==='dead')hpBar(P)
 for(const p of parts)if(!p.ghost&&!p.slash&&!p.ring){const s=toScreen(p.x,p.y);c.globalAlpha=1-p.t/p.life;ell(s.x,s.y-U*.2,p.r*U,p.r*U,p.color)}
 c.globalAlpha=1
 for(const p of pops){const s=toScreen(p.x,p.y-p.t*.9);c.globalAlpha=Math.min(1,(p.life-p.t)*4);const px=U*p.s*(1+Math.max(0,.12-p.t)*5),half=p.text.length*px*.5+8;text(p.text,clamp(s.x,half,W-half),s.y,px,p.color)}
 c.globalAlpha=1
 banner()
 if(flash>0&&rich){c.save();c.globalCompositeOperation='difference';c.fillStyle='#fff';c.fillRect(-30,-30,W+60,H+60);c.restore()}
 // 画面外の敵の方向
 if(state==='play')for(const f of [...foes,...buns]){
  const s=toScreen(f.x,f.y),m=22;if(s.x>-6&&s.x<W+6&&s.y>-6&&s.y<H+6)continue
  const x=clamp(s.x,m,W-m),y=clamp(s.y,m+62,H-m),a=Math.atan2(s.y-y,s.x-x);c.save();c.translate(x,y);c.rotate(a);const hot=f.bun||f.mode==='aim'||f.mode==='rush'||f.mode==='throw';if(hot)c.scale(1.7,1.7);c.fillStyle=hot?'#ff3d5c':'#7fd0f7';c.strokeStyle='#2a0f24';c.lineWidth=4;c.beginPath();c.moveTo(14,0);c.lineTo(-9,-12);c.lineTo(-9,12);c.closePath();c.stroke();c.fill();c.restore()
 }
 c.restore()
}
// タイトルの後ろで動く見本
let demoT=0
function demo(dt){
 demoT-=dt;P.safe=9;P.life=LIVES
 if(P.mode==='idle'&&demoT<=0&&foes.length){const f=foes.slice().sort((a,b)=>hyp(a.x-P.x,a.y-P.y)-hyp(b.x-P.x,b.y-P.y))[0];if(f&&hyp(f.x-P.x,f.y-P.y)<2.3){P.a=Math.atan2(f.y-P.y,f.x-P.x);P.mode='start';P.t=0;demoT=.25}}
 step(dt);if(time>9)time=5;level=0
}
let prev=performance.now()
function loop(now){
 const dt=Math.min(.034,(now-prev)/1000);prev=now
 if(state==='play'||state==='title'||state==='dead'){
  if(freeze>0&&rich)freeze-=dt
  else if(state==='play'){step(dt);$('time').firstChild.data=Math.round(stat.dist);goal()}
  else if(state==='title')demo(dt)
  tickFx(state==='dead'?dt*.35:dt);draw()
 }
 requestAnimationFrame(loop)
}
// ---- 入力（最後に触れた指を使う）
cv.addEventListener('pointerdown',e=>{if(state!=='play'||e.button)return;e.preventDefault();snd.wake();hold={id:e.pointerId,x:e.clientX,y:e.clientY};try{cv.setPointerCapture(e.pointerId)}catch{}})
cv.addEventListener('pointermove',e=>{if(hold?.id===e.pointerId){hold.x=e.clientX;hold.y=e.clientY}})
cv.addEventListener('pointerup',e=>{
 if(hold?.id!==e.pointerId)return
 const h={x:e.clientX,y:e.clientY};hold=null
 if(state!=='play'||P.mode==='down')return
 queue=h
})
for(const n of ['pointercancel','lostpointercapture'])cv.addEventListener(n,e=>{if(hold?.id===e.pointerId)hold=null})
cv.addEventListener('contextmenu',e=>e.preventDefault())
function pause(){if(state==='play'){hold=queue=null;setState('pause');snd.music(false)}}
function toTitle(){last=null;course='endless';mid=.27;zoom=1.75;size();reset();setState('title');hint('');labels()}
function labels(){$('snd').textContent='音：'+(snd.on?'ON':'OFF');$('fxb').textContent='演出：'+(rich?'派手':'ひかえめ');$('bestg').textContent=fast?'最速 '+mmss(fast):far?'自己ベスト '+far+'m':GOAL+'mでゴール';$('beste').textContent=best?'自己ベスト '+best+'m':'どこまでも続く'}
$('start').onclick=()=>{course='endless';begin()}
$('startg').onclick=()=>{course='goal';begin()}
$('again').onclick=begin
$('stop').onclick=pause
$('ult').addEventListener('pointerdown',e=>{e.preventDefault();useStop()})
$('ult').onclick=useStop
addEventListener('keydown',e=>{if(e.code==='Space'&&state==='play'){e.preventDefault();if(!e.repeat)useStop()}})
$('resume').onclick=()=>{snd.wake();setState('play');snd.music(true);snd.heat(level);snd.quiet(stop>0)}
$('quit').onclick=toTitle
$('home').onclick=toTitle
$('copy').onclick=async()=>{
 const url=location.host.endsWith('github.io')?' '+location.href.split('#')[0]:''
 const t='「逃げろ！バックショット」'+(last.win?'のゴールモードを'+mmss(last.s)+'でクリア！（':(last.course==='goal'?'のゴールモード':'')+'で'+last.d+'m逃げた！（'+mmss(last.s)+'・')+'最大'+stat.chain+'連続ヒット）'+url
 let ok=true;try{await navigator.clipboard.writeText(t)}catch{ok=false}
 $('copy').textContent=ok?'コピーしました':'コピーできませんでした';setTimeout(()=>$('copy').textContent='結果をコピー',1600)
}
// 遊び方動画
$('howb').onclick=()=>{$('howp').classList.add('on');const v=$('howv');v.currentTime=0;v.play()?.catch(()=>{})}
$('howx').onclick=()=>{$('howv').pause();$('howp').classList.remove('on')}
$('snd').onclick=()=>{snd.toggle();labels()}
$('fxb').onclick=()=>{rich=!rich;try{localStorage.setItem('bsFx',rich?'max':'mild')}catch{};labels()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
toTitle();requestAnimationFrame(loop)
