// 効果音とBGM。音源ファイルなしで合成する（オリジナル）
const snd=(()=>{
 let ac,master,on=true,timer=0,step=0,next=0,heat=0,hush=false,hot=false,noise
 try{on=localStorage.getItem('bsSound')!=='off'}catch{}
 const hz=m=>440*2**((m-69)/12)
 function wake(){
  if(!on)return
  try{
   if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});master=ac.createGain();master.connect(ac.destination)
    noise=ac.createBuffer(1,ac.sampleRate*.5,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
   if(ac.state!=='running')ac.resume()
  }catch{}
 }
 const ok=()=>on&&ac&&ac.state==='running'
 function tone(a,b,len,vol,type='sine',t=ac.currentTime){
  const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+len)
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g).connect(master);o.start(t);o.stop(t+len+.02)
 }
 function hiss(len,vol,freq,type='lowpass',t=ac.currentTime){
  const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noise;f.type=type;f.frequency.value=freq
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);s.connect(f).connect(g).connect(master);s.start(t);s.stop(t+len+.02)
 }
 const fx={
  shot(){hiss(.2,.5,2600);tone(230,48,.17,.42,'triangle');hiss(.05,.22,5000,'highpass')},
  hit(n){[0,4,7,12,16,19].slice(0,n+1).forEach((k,i)=>tone(hz(69+k),hz(69+k),.13,.1,'square',ac.currentTime+i*.045))},
  ko(){tone(300,1300,.2,.14,'square');hiss(.22,.22,1500)},
  relief(){[72,76,79,84,88].forEach((m,i)=>tone(hz(m),hz(m),.35,.1,'triangle',ac.currentTime+.12+i*.06))},
  just(){tone(220,1760,.12,.26,'square');[88,95,100].forEach((m,i)=>tone(hz(m),hz(m),.4,.12,'triangle',ac.currentTime+.05+i*.04));hiss(.35,.28,4200)},
  twin(){tone(110,880,.35,.24,'sawtooth');[76,83,88,95].forEach((m,i)=>tone(hz(m),hz(m),.22,.1,'square',ac.currentTime+.12+i*.06));for(const d of [.05,.13])hiss(.05,.3,3200,'bandpass',ac.currentTime+d)},
  zap(){for(let i=0;i<5;i++)tone(1800-i*160,300,.07,.13,'sawtooth',ac.currentTime+.04+i*.06);for(let i=0;i<8;i++)tone(i%2?1319:1047,i%2?1319:1047,.12,.06,'triangle',ac.currentTime+.45+i*.17)},
  throw(){tone(500,1100,.18,.2,'sine');hiss(.2,.25,2500)},
  pop(){tone(900,1500,.08,.22,'square');hiss(.1,.3,3500)},
  barrier(){[72,79,84,91].forEach((m,i)=>tone(hz(m),hz(m),.45,.11,'triangle',ac.currentTime+i*.05));tone(200,800,.3,.15,'sine')},
  guard(){[2600,3300,2100].forEach((f,i)=>tone(f,f*.6,.12,.09,'triangle',ac.currentTime+.04+i*.05));tone(1200,1200,.25,.14,'triangle');tone(1800,1700,.3,.1,'triangle');hiss(.15,.25,3000)},
  dash(){tone(90,420,.35,.24,'sawtooth');hiss(.4,.32,1400)},
  vanish(){tone(700,90,.35,.2,'sine');hiss(.3,.2,900)},
  beat(n,v=0){const k=[1,1.33,.8][v];tone([0,196,233,277][n]*k,[0,150,180,215][n]*k,.16,.42,'triangle');hiss(.05,.3,2200,'bandpass')},
  leap(){tone(330,330,.2,.3,'triangle');tone(150,45,.28,.5,'sine');hiss(.14,.4,3000)},
  near(){tone(1500,2600,.16,.11,'triangle');tone(2000,3300,.2,.06,'sine',ac.currentTime+.05)},
  bump(){tone(130,60,.16,.34,'square');hiss(.12,.3,600)},
  warn(){tone(880,880,.07,.1,'square');tone(880,880,.07,.1,'square',ac.currentTime+.11)},
  hurt(){tone(420,70,.4,.28,'sawtooth');hiss(.3,.4,900)},
  full(){[76,83,88].forEach((m,i)=>tone(hz(m),hz(m),.22,.11,'triangle',ac.currentTime+i*.07))},
  stop(){tone(900,40,.75,.34,'sawtooth');hiss(.6,.3,1200);tone(1760,1760,.9,.07,'sine')},
  tick(){tone(1900,1700,.04,.13,'square')},
  go(){tone(90,1100,.3,.2,'sawtooth');hiss(.25,.3,3000)},
  up(){[0,4,7,12].forEach((k,i)=>tone(hz(64+k),hz(64+k),.14,.1,'triangle',ac.currentTime+i*.06))},
  over(){[64,63,62,57].forEach((m,i)=>tone(hz(m),hz(m)*.97,i===3?.8:.22,.18,'sawtooth',ac.currentTime+.15+i*.24))},
  goal(){[60,64,67,72].forEach((m,i)=>tone(hz(m),hz(m),.16,.14,'square',ac.currentTime+i*.11));for(const m of [72,76,79,84])tone(hz(m),hz(m),1.1,.1,'triangle',ac.currentTime+.48);hiss(.6,.2,4000,'bandpass',ac.currentTime+.48)},
  best(){[60,64,67,72,76,79,84].forEach((m,i)=>tone(hz(m),hz(m),.3,.12,'triangle',ac.currentTime+1.1+i*.09))}
 }
 // 追われるBGM。時間が進むと音が増えて速くなる
 const ROOT=[45,45,41,43],TUNE=[69,0,72,69,0,76,0,74,72,0,69,0,67,69,0,0, 69,0,72,74,0,76,0,79,77,76,0,72,0,74,0,0]
 function pump(){
  if(!ok())return
  if(hush){next=ac.currentTime+.05;return}
  if(next<ac.currentTime)next=ac.currentTime+.05
  while(next<ac.currentTime+.3){
   const s=step%16,b=(step>>4)%4,r=ROOT[b],t=next
   if(s%4===0){tone(140,42,.16,.34,'sine',t)}
   if(s%8===4)hiss(.12,.13,1700,'highpass',t)
   if(s%2===0)tone(hz(r+(s%8===6?12:0)),hz(r+(s%8===6?12:0)),.13,.13,'sawtooth',t)
   if(heat>0&&s%2===1)hiss(.03,.07,7500,'highpass',t)
   if(heat>1||hot){const n=TUNE[step%32];if(n)tone(hz(n),hz(n),.15,.055,'square',t)}
   if((heat>2||hot)&&s%2===0)tone(hz(r+24+[0,3,7,10][s/2%4]),hz(r+24+[0,3,7,10][s/2%4]),.1,.035,'triangle',t)
   step++;next+=15/(132+heat*9+(hot?28:0))
  }
 }
 return {
  wake,get on(){return on},
  play(name,...a){if(ok()&&document.getElementById('game').className!=='title')fx[name](...a)},
  music(v){clearInterval(timer);timer=0;if(v){step=0;next=0;heat=0;hush=false;pump();timer=setInterval(pump,80)}},
  heat(n){heat=Math.min(7,n)},
  quiet(v){hush=v},
  boost(v){hot=v},
  toggle(){on=!on;try{localStorage.setItem('bsSound',on?'on':'off')}catch{};if(on)wake();if(master)master.gain.value=on?1:0;return on}
 }
})()
