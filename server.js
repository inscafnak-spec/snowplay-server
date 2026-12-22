const express=require('express'),http=require('http'),{Server}=require('socket.io');
const app=express(),srv=http.createServer(app),io=new Server(srv,{cors:{origin:true}});
app.get('/health',(q,r)=>r.json({ok:true,v:2}));
const R=2000,rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0];
const clean=(s,d)=>String(s||d).replace(/[<>&"']/g,'').slice(0,14)||d;
const code=s=>String(s||'GENEL').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)||'GENEL';
/* ---- Kar yılanı ---- */
const arenas=new Map(),COL=['#e63946','#2a9d5c','#c5a059','#3a86ff','#b55dd9','#ff8c42'];
const spot=()=>{const a=rnd(0,7),d=Math.sqrt(Math.random())*R*.85;return[Math.cos(a)*d,Math.sin(a)*d]};
const food=(x,y,v)=>({x:x|0,y:y|0,v,c:Math.random()*6|0});
function snake(id,name,bot){const[x,y]=spot(),a=rnd(0,7);return{id,name,bot,x,y,a,ta:a,boost:false,m:10,color:pick(COL),path:[],safe:40}}
const rad=s=>11+Math.min(22,Math.sqrt(s.m));
function die(w,s){w.s.delete(s.id);s.path.forEach((p,i)=>{if(i%3==0)w.f.push(food(p[0]+rnd(-12,12),p[1]+rnd(-12,12),3))});if(!s.bot)io.to(s.id).emit('dead',s.m|0)}
function tick(w){
 let bots=[...w.s.values()].filter(s=>s.bot).length;
 while(bots++<10){const id='b'+Math.random();w.s.set(id,snake(id,pick(['Rudolf','Buz','Kardan','Çıtır','Pofuduk','Elf','Zencefil','Yıldız']),true))}
 for(const s of w.s.values()){
  if(s.bot){if(Math.hypot(s.x,s.y)>R-250)s.ta=Math.atan2(-s.y,-s.x);else if(Math.random()<.05)s.ta+=rnd(-1.5,1.5)}
  const d=Math.atan2(Math.sin(s.ta-s.a),Math.cos(s.ta-s.a));s.a+=Math.max(-.22,Math.min(.22,d));
  const fast=s.boost&&s.m>12;if(fast){s.m-=.25;if(Math.random()<.2){const t=s.path[s.path.length-1];if(t)w.f.push(food(t[0],t[1],1))}}
  for(let k=fast?2:1;k--;){s.x+=Math.cos(s.a)*9;s.y+=Math.sin(s.a)*9;s.path.unshift([s.x|0,s.y|0])}
  s.path.length=Math.min(s.path.length,14+s.m*.7|0);if(s.safe)s.safe--;
  const r=rad(s);w.f=w.f.filter(f=>{if(Math.abs(f.x-s.x)<r+14&&Math.abs(f.y-s.y)<r+14){s.m+=f.v;return false}return true});
 }
 for(const s of [...w.s.values()]){
  let hit=Math.hypot(s.x,s.y)>R;
  if(!hit&&!s.safe)for(const o of w.s.values()){if(o!==s&&o.path.some(p=>Math.hypot(p[0]-s.x,p[1]-s.y)<rad(o)+4)){hit=true;break}}
  if(hit)die(w,s);
 }
 while(w.f.length<600)w.f.push(food(...spot(),1));if(w.f.length>1200)w.f.splice(0,w.f.length-1200);
 const all=[...w.s.values()],top=[...all].sort((a,b)=>b.m-a.m).slice(0,8).map(s=>[s.name,s.m|0,s.id]);
 for(const id of w.p){const me=w.s.get(id);if(!me)continue;const near=(x,y)=>Math.abs(x-me.x)<1100&&Math.abs(y-me.y)<800;
  io.to(id).volatile.emit('state',{top,map:all.map(s=>[s.x|0,s.y|0]),f:w.f.filter(f=>near(f.x,f.y)),
   s:all.filter(s=>s.path.some(p=>near(p[0],p[1]))).map(s=>({id:s.id,n:s.name,c:s.color,r:rad(s),m:s.m|0,a:s.a,p:s.path.filter((p,i)=>i%2==0)}))})}
}
/* ---- Tombala ---- */
const halls=new Map();
function card(){const rows=[0,1,2].map(()=>[...Array(9).keys()].sort(()=>Math.random()-.5).slice(0,5));
 const g=rows.map(()=>Array(9).fill(0));
 for(let c=0;c<9;c++){const lo=c?c*10:1,hi=c==8?90:c*10+9,use=[0,1,2].filter(r=>rows[r].includes(c)),set=new Set();
  while(set.size<use.length)set.add(lo+(Math.random()*(hi-lo+1)|0));[...set].sort((a,b)=>a-b).forEach((n,i)=>g[use[i]][c]=n)}return g}
const PRIZE=['1. Çinko','2. Çinko','Tombala'];
function send(h){io.to('t:'+h.code).emit('hall',{code:h.code,host:h.host,on:!!h.timer,drawn:h.drawn,stage:h.stage,log:h.log,players:[...h.p.values()].map(p=>p.name)})}
function stop(h){clearInterval(h.timer);h.timer=null}
function start(h){if(h.timer)return;h.bag=[...Array(90).keys()].map(i=>i+1).sort(()=>Math.random()-.5);h.drawn=[];h.stage=0;h.log=[];
 for(const[id,p]of h.p){p.card=card();io.to(id).emit('card',p.card)}
 h.timer=setInterval(()=>{if(h.bag.length)h.drawn.push(h.bag.pop());else stop(h);send(h)},4500);send(h)}
io.on('connection',so=>{
 let w,h;
 so.on('play',d=>{const c=code(d?.room);if(!w){w=arenas.get(c);if(!w){w={code:c,s:new Map(),f:[],p:new Set()};w.t=setInterval(()=>tick(w),50);arenas.set(c,w)}w.p.add(so.id)}w.s.set(so.id,snake(so.id,clean(d?.name,'Oyuncu')))});
 so.on('input',d=>{const s=w?.s.get(so.id);if(s&&Number.isFinite(d?.a)){s.ta=d.a;s.boost=!!d.boost}});
 so.on('tombala',(d,cb)=>{if(h||typeof cb!='function')return;const c=d?.room?code(d.room):Math.random().toString(36).slice(2,8).toUpperCase();
  h=halls.get(c);if(!h){h={code:c,host:so.id,p:new Map(),drawn:[],stage:0,log:[]};halls.set(c,h)}
  const p={name:clean(d?.name,'Oyuncu'),card:card()};h.p.set(so.id,p);so.join('t:'+c);cb({code:c,card:p.card});send(h)});
 so.on('start',()=>{if(h&&h.host==so.id)start(h)});
 so.on('claim',()=>{const p=h?.p.get(so.id);if(!p||!h.timer)return;
  const done=p.card.filter(r=>r.every(n=>!n||h.drawn.includes(n))).length;
  if(done<=h.stage)return so.emit('msg','Henüz '+PRIZE[h.stage]+' olmadı.');
  h.log.push(PRIZE[h.stage]+': '+p.name);io.to('t:'+h.code).emit('msg','🎉 '+p.name+' '+PRIZE[h.stage]+' yaptı!');
  if(++h.stage>2)stop(h);send(h)});
 so.on('disconnect',()=>{
  if(w){w.p.delete(so.id);w.s.delete(so.id);if(!w.p.size){clearInterval(w.t);arenas.delete(w.code)}}
  if(h){h.p.delete(so.id);if(!h.p.size){stop(h);halls.delete(h.code)}else{if(h.host==so.id)h.host=h.p.keys().next().value;send(h)}}});
});
srv.listen(process.env.PORT||3000,()=>console.log('SnowPlay çalışıyor'));
