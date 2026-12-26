import {generateFixtures,tournamentView,type Tournament,type TournamentView} from './index.ts';

export type Control={kind:'redraw';order:string[]}|{kind:'swap';a:string;b:string}|{kind:'disqualify';team:string;reason:string}|{kind:'pause'|'cancel';reason:string}|{kind:'resume'|'start'};
function check(condition:unknown,message:string):asserts condition{
 if(!condition)throw new Error(message);
}
export function changeCompetition(t:Tournament,view:TournamentView,p:Control):Tournament{
 const phase=t.phase??'live';
 check(!t.archived&&!view.finished&&phase!=='cancelled','Tournament is closed.');
 if(p.kind==='pause'||p.kind==='cancel'||p.kind==='disqualify')check(typeof p.reason==='string'&&p.reason.trim().length>=3&&p.reason.length<=200,'Give a reason (3–200 characters).');
 const next={...t};
 let action:string=p.kind;
 if(p.kind==='swap'||p.kind==='redraw'){
  check(!Object.values(t.edits).some(edit=>edit.locked)&&!t.excluded?.length&&phase!=='registration'&&!view.fixtures.some(f=>f.match||f.edit.noResult||f.edit.tieWinnerId),'Pairings lock after the first result or scorecard.');
  if(p.kind==='redraw'){
   const byId=new Map(t.teams.map(team=>[team.id,team]));
   check(p.order.length===byId.size&&new Set(p.order).size===byId.size&&p.order.every(id=>byId.has(id)),'Choose each approved team exactly once.');
   next.teams=p.order.map(id=>byId.get(id)!);
   action='Updated tournament draw';
  }else{
  const a=t.teams.findIndex(x=>x.id===p.a),b=t.teams.findIndex(x=>x.id===p.b);
  check(a>=0&&b>=0&&a!==b,'Choose two different teams.');
  next.teams=[...t.teams];[next.teams[a],next.teams[b]]=[t.teams[b],t.teams[a]];
  action+=' · '+t.teams[a].name+' / '+t.teams[b].name;
  }
 }else if(p.kind==='disqualify'){
  const team=t.teams.find(x=>x.id===p.team);
  check(team&&!t.excluded?.includes(p.team),'Choose an eligible team.');
  check(t.teams.length-(t.excluded?.length??0)>1,'Cancel the competition instead.');
  next.excluded=[...(t.excluded??[]),p.team];
  if(!t.bracketSeeds&&view.fixtures.some(f=>f.stage!=='league'&&f.match))next.bracketSeeds=view.table.filter(r=>!r.disqualified).map(r=>r.team.id);
  const updated=tournamentView(next,view.fixtures.flatMap(f=>f.match?[f.match]:[]),false,new Map(view.fixtures.flatMap(f=>f.score?[[f.matchId,f.score] as const]:[])));
  check(!updated.needsReview,'A later scorecard depends on this team.');
  action+=' · '+team.name;
 }else if(p.kind==='cancel'){next.phase='cancelled'}
 else if(p.kind==='pause'){check(phase==='live','Only a live tournament can pause.');next.phase='paused'}
 else if(p.kind==='resume'){check(phase==='paused','Only paused tournaments can resume.');next.phase='live'}
 else{check(p.kind==='start'&&phase==='scheduled'&&generateFixtures(t).length,'Close registration first.');next.phase='live'}
 next.history=[...(t.history??[]),{action,reason:'reason' in p?p.reason?.trim()??'':'',at:new Date().toISOString()}].slice(-100);
 return next;
}
