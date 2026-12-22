import {Router} from 'express';
import {readFileSync} from 'node:fs';
const brandIcon=readFileSync(new URL('../assets/watch-icon.png',import.meta.url));
import {idSchema} from './schemas.ts';
// A static, credential-gated spectator page on the API host. No match content or
// credentials are embedded in its HTML, nor are any third-party scripts loaded.
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Live scorecard · Pitchmate</title><link rel="icon" href="/watch/assets/icon.png"><link rel="stylesheet" href="/watch/assets/watch.css"><script src="/watch/assets/watch.js" defer></script></head><body><main><header><div class="brand"><img class="mark" src="/watch/assets/icon.png" alt="Pitchmate"><div><strong>pitchmate<span class="accent">.</span></strong><small>Every ball. Every story.</small></div></div><span id="status" role="status">Connecting…</span></header><section class="hero" aria-live="polite"><p id="ground" class="muted"></p><div id="scores" class="scores"></div><p id="result" class="result">Opening scorecard…</p><div id="chase" class="chase" hidden></div><p id="fresh" class="muted"></p></section><section id="innings" aria-label="Innings scorecards"></section><footer>Read-only scorecard · Shared by a match representative</footer></main></body></html>';
const css=`
:root{font-family:system-ui,sans-serif;color:#241c32;background:#f6eafa;line-height:1.45;--muted:#74667f;--accent:#7642b9}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:linear-gradient(145deg,#fcf6fa,#e8dafe 55%,#f6dcef)}main{max-width:680px;margin:0 auto;padding:22px 15px 30px}header{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:18px}.brand{display:flex;align-items:center;gap:10px}.brand strong{font-size:23px;letter-spacing:-1px;display:block}.brand small{display:block;font-size:11px;color:var(--muted)}.accent{color:#a965db}.mark{display:grid;place-items:center;background:#21182e;color:white;width:44px;height:44px;border-radius:14px;font-size:23px;font-weight:800}#status{background:#fff9;padding:5px 10px;border-radius:99px;font-size:11px;font-weight:700;color:var(--accent);text-align:center}.hero,.card{background:#ffffffa8;border:1px solid white;border-radius:25px;padding:16px;margin-bottom:12px}.muted{font-size:12px;color:var(--muted);margin:0;text-align:center}.scores{display:grid;grid-template-columns:1fr 1fr;gap:12px;text-align:center;padding:14px 0}.team{min-width:0}.crest{border-radius:50%;color:white;background:linear-gradient(145deg,#7651a5,#342454);width:45px;height:45px;display:grid;place-items:center;margin:0 auto 6px;font-size:14px;font-weight:800}.team:nth-child(2) .crest{background:linear-gradient(145deg,#9b5d93,#60345d)}.team h2{font-size:14px;margin:3px 0;overflow-wrap:anywhere}.team .total{font-size:39px;line-height:1.1;font-weight:800;letter-spacing:-1.6px}.team small{color:var(--muted)}.result{margin:4px 0 8px;text-align:center;font-weight:800;color:var(--accent);font-size:17px;overflow-wrap:anywhere}.chase{padding:10px;margin:8px 0;background:#e9d7fa;border-radius:14px;font-size:13px;text-align:center;font-weight:700}.card h2{font-size:16px;margin:0 0 12px}.card h3{font-size:13px;margin:12px 0 6px}.tablewrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px;text-align:right}th,td{padding:8px 4px;border-bottom:1px solid #e7dded;white-space:nowrap}th{font-size:11px;color:var(--muted);font-weight:600}td:first-child,th:first-child{text-align:left;max-width:160px;white-space:normal;overflow-wrap:anywhere}.dismissed{display:block;font-size:10px;color:var(--muted)}.balls{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.ball{min-width:29px;height:29px;padding:0 5px;display:grid;place-items:center;border-radius:50%;background:#e9d9f8;font-size:12px;font-weight:700}.wicket{background:#f5d0df;color:#a52343}footer{text-align:center;font-size:11px;color:var(--muted);padding:8px}[hidden]{display:none!important}@media(min-width:520px){main{padding:26px}.hero,.card{padding:22px}}
`;
const js=`
'use strict';
const el=id=>document.getElementById(id);
const add=(parent,tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;parent.append(e);return e};
const status=el('status'),scores=el('scores'),innings=el('innings'),result=el('result'),fresh=el('fresh'),chase=el('chase');
const key=location.pathname.split('/').filter(Boolean).at(-1);
let token;
try{token=decodeURIComponent(location.hash.slice(1))}catch{token=''}
const overs=b=>Math.floor(b/6)+'.'+(b%6);
const rate=(r,b)=>b?(r*6/b).toFixed(2):'0.00';
let version=-1,stopped=false,loading=false,lastSuccess='';
function table(card,columns,rows){
 const t=add(add(card,'div',undefined,'tablewrap'),'table'),header=add(add(t,'thead'),'tr'),body=add(t,'tbody');
 for(const col of columns)add(header,'th',col);
 for(const row of rows){const tr=add(body,'tr');for(const cell of row){const td=add(tr,'td');if(typeof cell==='object'){add(td,'span',cell.name);if(cell.dismissal)add(td,'span',cell.dismissal,'dismissed')}else td.textContent=cell}}
}
function render(data){
 const state=data.scorecard;el('ground').textContent=[data.ground||'Local cricket',data.overs+' overs'].join(' · ');
 status.textContent=state.phase==='completed'?(data.verified?'Verified result':'Completed'):state.phase==='innings-break'?'Innings break':state.phase==='setup'?'Ready to start':'● Live';
 scores.replaceChildren();
 data.teams.forEach((team,n)=>{
  const box=add(scores,'div',undefined,'team'),initial=team.name.trim().split(/\\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();
  add(box,'div',initial,'crest');add(box,'h2',team.name);
  const inn=state.innings.find(i=>i.batting===n);
  add(box,'div',inn?inn.runs+'/'+inn.wickets:'—','total');add(box,'small',inn?overs(inn.balls)+' overs':'Yet to bat');
 });
 result.textContent=state.result|| (state.phase==='innings-break'?'Innings break':state.phase==='setup'?'Waiting for the first ball':data.teams[state.innings.at(-1).batting].name+' batting');
 let active=state.innings.at(-1);
 if(state.target&&state.phase==='scoring'&&state.innings.length===2&&active){const balls=Math.max(0,data.overs*6-active.balls),need=Math.max(0,state.target-active.runs);chase.hidden=false;chase.textContent='Target '+state.target+' · Need '+need+' from '+balls+' balls · RRR '+rate(need,balls)}else{chase.hidden=true}
 innings.replaceChildren();
 for(const i of [...state.innings].reverse()){
  const card=add(innings,'article',undefined,'card');add(card,'h2',data.teams[i.batting].name+' · '+i.runs+'/'+i.wickets+' ('+overs(i.balls)+')');
  if(i.deliveries.length){add(card,'h3','Recent deliveries');const balls=add(card,'div',undefined,'balls');for(const d of i.deliveries.slice(-12))add(balls,'span',d,d.includes('W')&&!d.includes('Wd')?'ball wicket':'ball')}
  add(card,'h3','Batting');table(card,['Batter','R','B','4s','6s','SR'],i.batters.map(b=>[{name:b.name+(b.name===i.striker?' *':''),dismissal:b.dismissal},b.runs,b.balls,b.fours,b.sixes,b.balls?(b.runs*100/b.balls).toFixed(1):'0.0']));
  add(card,'h3','Bowling');table(card,['Bowler','O','R','W','ECON'],i.bowlers.map(b=>[b.name,overs(b.balls),b.runs,b.wickets,rate(b.runs,b.balls)]));
 }
}
async function poll(){
 if(stopped||loading||document.hidden)return;
 loading=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch('/api/v1/public/matches/'+encodeURIComponent(decodeURIComponent(key)),{headers:{'X-Viewer-Credential':token},cache:'no-store',signal:controller.signal});
  if([400,401,403,404].includes(response.status)){stopped=true;status.textContent='Access ended';result.textContent='This viewer invitation is invalid, expired or replaced. Ask the match representative for a new link.';scores.replaceChildren();innings.replaceChildren();chase.hidden=true;fresh.textContent='';el('ground').textContent='';return}
  if(!response.ok)throw Error('Unavailable');
  const data=await response.json();
  if(data.version!==version){render(data);version=data.version}
  else status.textContent=data.scorecard.phase==='completed'?(data.verified?'Verified result':'Completed'):data.scorecard.phase==='innings-break'?'Innings break':data.scorecard.phase==='setup'?'Ready to start':'● Live';
  lastSuccess=new Date().toLocaleTimeString();fresh.textContent='Updated '+lastSuccess;
 }catch{status.textContent='Reconnecting';fresh.textContent=lastSuccess?'Last update '+lastSuccess:'Waiting for connection…'}finally{clearTimeout(timer);loading=false}
}
if(!token||token.length<8||token.length>128||!key){stopped=true;status.textContent='Link required';result.textContent='Open the full viewer link shared by the match representative.'}
else{
 let streamAlive=false;let streamAbort;
 async function stream(){if(stopped||document.hidden)return;streamAbort=new AbortController();
 try{
  const response=await fetch('/api/v1/public/matches/'+encodeURIComponent(decodeURIComponent(key))+'/stream',{headers:{'X-Viewer-Credential':token},cache:'no-store',signal:streamAbort.signal});
  if(!response.ok||!response.body)throw Error('Stream unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
  while(!stopped){const part=await reader.read();if(part.done)break;streamAlive=true;buffer+=decoder.decode(part.value,{stream:true});let end;while((end=buffer.indexOf('\\n\\n'))>=0){const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);if(frame.includes('event: update')||frame.includes('event: ready'))void poll();}if(buffer.length>65536)break;}
 }catch{}finally{streamAlive=false;streamAbort?.abort();if(!stopped)setTimeout(stream,5000);}
 }
 poll();void stream();setInterval(()=>{if(!streamAlive)void poll()},10000);
 // Periodic authoritative refresh handles missed broadcasts and expired/replaced invitations.
 setInterval(()=>void poll(),30000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll()});window.addEventListener('pagehide',()=>streamAbort?.abort());
}
`;
export function watchRouter(){
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store').set('Referrer-Policy','no-referrer').set('X-Robots-Tag','noindex, nofollow');next()});
 router.get('/assets/icon.png',(_req,res)=>res.type('image/png').send(brandIcon));
 router.get('/assets/watch.css',(_req,res)=>res.type('text/css').send(css));
 router.get('/assets/watch.js',(_req,res)=>res.type('application/javascript').send(js));
 router.get('/:id',(req,res)=>{if(!idSchema.safeParse(req.params.id).success){res.status(400).send('Invalid match ID');return}res.type('html').send(html)});
 return router;
}
