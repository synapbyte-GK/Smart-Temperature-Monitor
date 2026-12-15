const $=id=>document.getElementById(id);
const CFG={'Room 1':{t:24,h:55},'Room 2':{t:27,h:60},'Outdoor':{t:32,h:70},'Server Room':{t:18,h:40}};
const COL={good:'#34d399',warn:'#fbbf24',bad:'#f87171'};
const LBL={good:'🟢 NORMAL',warn:'🟡 WARNING',bad:'🔴 DANGER'};
let S={unit:'C',interval:3000,warn:30,danger:35,hum:80,sound:false,url:''};
try{Object.assign(S,JSON.parse(localStorage.getItem('iot-pro')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('iot-pro',JSON.stringify(S))}catch(e){}};
let cur='Room 1',paused=false,timer=null,alerts=[],R={},liveOK=false,actx=null;

const U=c=>S.unit==='F'?c*9/5+32:c;
const f=c=>U(c).toFixed(1)+'°'+S.unit;
const lvl=(t,h)=>(t>S.danger||t<10)?'bad':(t>S.warn||h>S.hum)?'warn':'good';
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;

function init(){for(const n in CFG)R[n]={t:CFG[n].t,h:CFG[n].h,hist:[],min:Infinity,max:-Infinity,lv:'good'}}
function heatIdx(c,h){let T=c*9/5+32,HI=.5*(T+61+(T-68)*1.2+h*.094);
  if(HI>=80)HI=-42.379+2.04901523*T+10.14333127*h-.22475541*T*h-.00683783*T*T-.05481717*h*h+.00122874*T*T*h+.00085282*T*h*h-.00000199*T*T*h*h;
  return (HI-32)*5/9}
function dew(c,h){const g=Math.log(h/100)+17.62*c/(243.12+c);return 243.12*g/(17.62-g)}

async function readSensor(n,r){
  if(n==='Room 1'&&S.url){
    try{const j=await (await fetch(S.url,{cache:'no-store'})).json();liveOK=true;return{t:+j.temp,h:+j.hum}}
    catch(e){liveOK=false}
  }
  const c=CFG[n];let t=r.t+(c.t-r.t)*.1+(Math.random()-.5)*1.2,h=r.h+(c.h-r.h)*.1+(Math.random()-.5)*3;
  if(Math.random()<.03)t+=4;
  return{t:+t.toFixed(1),h:+Math.min(100,Math.max(10,h)).toFixed(1)}
}

async function tick(){
  if(paused)return;
  const now=new Date().toLocaleTimeString();
  for(const n in R){
    const r=R[n],v=await readSensor(n,r);
    r.t=v.t;r.h=v.h;r.min=Math.min(r.min,v.t);r.max=Math.max(r.max,v.t);
    const lv=lvl(v.t,v.h);
    if(lv!==r.lv){
      const msg={bad:`🔴 Critical: ${f(v.t)} / ${v.h}% in ${n}`,warn:`⚠️ Warning: ${f(v.t)} / ${v.h}% in ${n}`,good:`✅ ${n} back to normal`}[lv];
      addAlert(lv,msg,now);if(lv!=='good')beep(lv)
    }
    r.lv=lv;r.hist.push({time:now,t:v.t,h:v.h,lv});if(r.hist.length>100)r.hist.shift()
  }
  render()
}

function render(){
  // overview
  $('rooms').innerHTML=Object.keys(R).map(n=>{const r=R[n];return`<div class="card room ${n===cur?'on':''}" onclick="pick('${n}')">
    <span class="dot" style="background:${COL[r.lv]}"></span><b>${n}</b><div class="v">${f(r.t)}</div><small>💧 ${r.h}% · ${LBL[r.lv]}</small></div>`}).join('');
  const r=R[cur];document.querySelectorAll('.rn').forEach(e=>e.textContent=cur);
  const t=r.t,h=r.h,lv=r.lv;
  $('tv').textContent=f(t);$('hv').textContent=h+'%';
  $('tp').style.strokeDashoffset=220-Math.min(1,Math.max(0,t/50))*220;
  $('hp').style.strokeDashoffset=220-Math.min(1,Math.max(0,h/100))*220;
  pill('ts',LBL[lv],COL[lv]);
  const hl=h>S.hum?['🟡 HIGH',COL.warn]:h<30?['🟡 LOW',COL.warn]:['🟢 NORMAL',COL.good];pill('hs',...hl);
  $('hi').textContent=f(heatIdx(t,h));$('dp').textContent=f(dew(t,h));
  const ts=r.hist.map(x=>x.t);
  $('av').textContent=f(avg(ts));$('mm').textContent=f(r.min)+' / '+f(r.max);
  const d=ts.length>6?avg(ts.slice(-3))-avg(ts.slice(-6,-3)):0;
  $('tr').textContent=d>.3?'↗ Rising':d<-.3?'↘ Falling':'→ Stable';
  $('tr').style.color=d>.3?COL.bad:d<-.3?'#38bdf8':COL.good;
  // badge
  const live=cur==='Room 1'&&S.url;
  $('badgeTxt').textContent=paused?'PAUSED':live?(liveOK?'LIVE SENSOR':'OFFLINE → SIM'):'SIMULATION';
  $('badge').style.color=paused?COL.warn:live&&!liveOK?COL.bad:COL.good;
  $('sn').textContent=live&&liveOK?'ESP32/DHT22 ✓':'DHT22 (sim)';
  // table
  $('tb').innerHTML=r.hist.slice(-8).reverse().map(x=>`<tr><td>${x.time}</td><td style="color:${x.t>S.warn?COL.bad:COL.good}">${U(x.t).toFixed(1)}</td><td>${x.h}</td><td style="color:${COL[x.lv]}">${LBL[x.lv]}</td></tr>`).join('');
  // charts
  const w=+$('selWin').value,hh=r.hist.slice(-w);
  chart('c1',hh.map(x=>U(x.t)),'#06b6d4',U(0),U(50),'°');
  chart('c2',hh.map(x=>x.h),'#7c3aed',0,100,'%');
}
function pill(id,txt,c){const e=$(id);e.textContent=txt;e.style.cssText=`background:${c}22;color:${c};border-color:${c}55`}

function chart(id,data,color,min,max,unit){
  const cv=$(id),W=cv.parentElement.clientWidth-40,H=200,dpr=window.devicePixelRatio||1;
  cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';
  const x=cv.getContext('2d');x.scale(dpr,dpr);x.clearRect(0,0,W,H);
  const p={t:15,r:15,b:20,l:42},w=W-p.l-p.r,h=H-p.t-p.b;
  x.font='10px Inter';x.textAlign='right';
  for(let i=0;i<=4;i++){const y=p.t+h/4*i;x.strokeStyle='rgba(255,255,255,.05)';x.beginPath();x.moveTo(p.l,y);x.lineTo(p.l+w,y);x.stroke();
    x.fillStyle='#64748b';x.fillText((max-(max-min)/4*i).toFixed(0)+unit,p.l-5,y+3)}
  if(data.length<2)return;
  const Y=v=>p.t+h-Math.min(1,Math.max(0,(v-min)/(max-min)))*h,X=i=>p.l+i/(data.length-1)*w;
  // average line
  const a=Y(avg(data));x.setLineDash([4,4]);x.strokeStyle='rgba(255,255,255,.25)';x.beginPath();x.moveTo(p.l,a);x.lineTo(p.l+w,a);x.stroke();x.setLineDash([]);
  const path=()=>{x.beginPath();x.moveTo(X(0),Y(data[0]));for(let i=1;i<data.length;i++){const cx=(X(i-1)+X(i))/2;x.quadraticCurveTo(X(i-1),Y(data[i-1]),cx,(Y(data[i-1])+Y(data[i]))/2)}x.lineTo(X(data.length-1),Y(data[data.length-1]))};
  const g=x.createLinearGradient(0,p.t,0,p.t+h);g.addColorStop(0,color+'55');g.addColorStop(1,color+'00');
  path();x.lineTo(X(data.length-1),p.t+h);x.lineTo(X(0),p.t+h);x.fillStyle=g;x.fill();
  path();x.strokeStyle=color;x.lineWidth=2.5;x.stroke();
  x.beginPath();x.arc(X(data.length-1),Y(data[data.length-1]),5,0,7);x.fillStyle=color;x.fill();x.strokeStyle='#0a0a0f';x.lineWidth=2;x.stroke();
}

function addAlert(type,msg,time){
  alerts.unshift({type,msg,time});if(alerts.length>30)alerts.pop();
  $('al').innerHTML=alerts.map(a=>`<div class="al" style="background:${COL[a.type]}18;border-color:${COL[a.type]}33">${a.msg}<small>${a.time}</small></div>`).join('')
}
function beep(l){if(!S.sound)return;try{actx=actx||new AudioContext();const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=l==='bad'?880:520;g.gain.value=.08;o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+.25)}catch(e){}}

function pick(n){cur=n;render()}
function toggleUnit(){S.unit=S.unit==='C'?'F':'C';save();ui();render()}
function togglePause(){paused=!paused;ui();render()}
function toggleSound(){S.sound=!S.sound;save();ui();if(S.sound)beep('warn')}
function setInt(v){S.interval=+v;save();clearInterval(timer);timer=setInterval(tick,S.interval)}
function setT(k,v){S[k]=+v;save();ui();render()}
function setUrl(v){S.url=v.trim();liveOK=false;save();render()}
function resetAll(){init();alerts=[];$('al').innerHTML='';addAlert('good','✅ Data reset — monitoring restarted',new Date().toLocaleTimeString());tick()}
function exportCSV(){
  const rows=['room,time,temp_C,humidity_%,status'];
  for(const n in R)R[n].hist.forEach(x=>rows.push(`${n},${x.time},${x.t},${x.h},${x.lv}`));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));
  a.download='iot-readings.csv';a.click()
}
function ui(){
  $('bUnit').textContent='°'+S.unit;$('bPause').textContent=paused?'▶ Resume':'⏸ Pause';$('bPause').classList.toggle('on',paused);
  $('bSound').textContent=S.sound?'🔊 Sound on':'🔇 Sound off';$('bSound').classList.toggle('on',S.sound);
  $('wv').textContent=S.warn+'°C';$('dv').textContent=S.danger+'°C';$('uv').textContent=S.hum+'%';
  $('sw').value=S.warn;$('sd').value=S.danger;$('su').value=S.hum;$('selInt').value=S.interval;$('url').value=S.url
}
window.addEventListener('resize',render);
init();ui();addAlert('good','✅ System online — monitoring 4 zones',new Date().toLocaleTimeString());
tick();timer=setInterval(tick,S.interval);
