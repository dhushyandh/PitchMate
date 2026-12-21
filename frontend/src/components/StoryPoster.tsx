import React from 'react';
import Svg,{Defs,LinearGradient,Stop,Rect,Circle,Path,G,Text as T} from 'react-native-svg';
import {BrandMarkPaths} from './BrandMark';
import {oversText,recordedTotal,runRate} from '../../../shared/scoring-engine/index';
import {initials,resultOf,statusOf,winnerOf,type PosterSource,type PosterKind,type PosterTheme,type PlayerPerformance,type ScorePage} from '../lib/posters';

const W=540,H=960;
const palettes={
 midnight:{bg:'#1B132A',end:'#49325F',primary:'#FDF5FF',muted:'#DCCCE9',accent:'#E2BFFF',panel:'#342744',border:'#6A527D',gold:'#FFD983'},
 lavender:{bg:'#F8F2FD',end:'#D9BEF6',primary:'#251936',muted:'#665174',accent:'#8043BA',panel:'#FFF8FF',border:'#D0B2EA',gold:'#9B5C17'}
};
type Palette=typeof palettes.midnight;
function shorten(value:string,max:number){const c=Array.from(value);return c.length>max?c.slice(0,max-1).join('')+'…':value}
function fit(value:string,size:number,width:number){return Math.max(11,Math.min(size,width/(Math.max(1,Array.from(value).length)*.62)))}
function Label({x,y,value,size=15,fill,weight='600',anchor='start',maxWidth=420,italic=false}:{x:number;y:number;value:string;size?:number;fill:string;weight?:'400'|'600'|'700'|'800'|'900';anchor?:'start'|'middle'|'end';maxWidth?:number;italic?:boolean}){
 const font=fit(value,size,maxWidth);const text=font===11?shorten(value,Math.floor(maxWidth/6.8)):value;
 return <T x={x} y={y} fill={fill} fontSize={font} fontFamily="sans-serif" fontWeight={weight} fontStyle={italic?'italic':'normal'} textAnchor={anchor}>{text}</T>
}
function Wordmark({p}:{p:Palette}){return <G transform="translate(48 108)">
 <Rect width={34} height={34} rx={10} fill="#21172D"/><G transform="scale(.34)"><BrandMarkPaths/></G>
 <Label x={44} y={24} value="pitchmate." size={24} fill={p.primary} weight="800" maxWidth={180}/>
 </G>}
function Crest({name,cx,cy,size,p}:{name:string;cx:number;cy:number;size:number;p:Palette}){
 return <G><Circle cx={cx} cy={cy} r={size/2+6} fill="none" stroke={p.border} strokeWidth={1.5}/><Circle cx={cx} cy={cy} r={size/2} fill={p.accent}/><Path d={`M${cx-size*.25} ${cy-size*.28} L${cx+size*.25} ${cy-size*.28} L${cx+size*.22} ${cy+size*.13} L${cx} ${cy+size*.3} L${cx-size*.22} ${cy+size*.13}Z`} stroke={p.bg} strokeWidth={1.8} fill="none"/><Label x={cx} y={cy+size*.09} value={initials(name)} size={size*.26} fill={p.bg} anchor="middle" weight="900" maxWidth={size*.62}/></G>
}
function Trophy({p,x,y}:{p:Palette;x:number;y:number}){
 return <G transform={`translate(${x} ${y})`}><Circle cx={0} cy={0} r={64} fill={p.panel} stroke={p.border} strokeWidth={1.3}/><Circle cx={0} cy={0} r={73} fill="none" stroke={p.border} strokeWidth={1} strokeDasharray="3 8"/><Path d="M-27 -30 H27 V-13 Q27 17 0 20 Q-27 17 -27 -13Z M-27 -21 H-45 V-10 Q-45 10 -24 10 M27 -21 H45 V-10 Q45 10 24 10 M0 20 V40 M-21 40 H21" fill="none" stroke={p.gold} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round"/><Path d="M0 -20 L4 -10 L15 -9 L7 -2 L10 9 L0 3 L-10 9 L-7 -2 L-15 -9 L-4 -10Z" fill={p.gold}/></G>
}
function Background({p}:{p:Palette}){return <><Defs><LinearGradient id="posterBg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={p.bg}/><Stop offset="1" stopColor={p.end}/></LinearGradient></Defs><Rect width={W} height={H} fill="url(#posterBg)"/><G opacity={.33}><Circle cx={520} cy={48} r={168} fill="none" stroke={p.border} strokeWidth={1.3}/><Circle cx={520} cy={48} r={144} fill="none" stroke={p.border} strokeWidth={1}/><Circle cx={520} cy={48} r={122} fill="none" stroke={p.border} strokeWidth={1}/><Path d="M-100 850L650 540M-100 875L650 565M-100 900L650 590" stroke={p.border} strokeWidth={1}/><Path d="M-20 45L520 -185M-20 63L520 -167" stroke={p.accent} strokeWidth={9} opacity={.28}/></G><Rect x={25} y={75} width={490} height={805} rx={29} fill="none" stroke={p.border} strokeWidth={1}/></>}
function Header({p,source,label}:{p:Palette;source:PosterSource;label:string}){return <><Wordmark p={p}/><Label x={490} y={129} value={label} size={12} fill={p.accent} weight="800" anchor="end" maxWidth={160}/><Path d="M48 158H492" stroke={p.border} strokeWidth={1}/><Label x={48} y={180} value={statusOf(source).toUpperCase()} size={12} fill={p.muted} weight="700" maxWidth={440}/></>}
function Footer({p,source,page}:{p:Palette;source:PosterSource;page?:string}){const date=source.config.createdAt?new Date(source.config.createdAt):null;const meta=[source.config.ground,source.config.overs+(source.config.overs===1?' over':' overs'),date&&!Number.isNaN(date.getTime())?date.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):''].filter(Boolean).join(' · ');return <><Path d="M48 818H492" stroke={p.border}/><Label x={48} y={842} value={meta} fill={p.muted} size={12} maxWidth={444}/><Label x={48} y={862} value="Every ball. Every story." fill={p.accent} size={11} maxWidth={300} weight="700"/>{page&&<Label x={492} y={862} value={page} fill={p.muted} size={11} anchor="end" maxWidth={120}/>}</>}
function TeamScore({source,side,cx,y,p}:{source:PosterSource;side:0|1;cx:number;y:number;p:Palette}){
 const team=source.config.teams[side],i=source.state.innings.find(x=>x.batting===side),total=recordedTotal(source.state,source.config,side);
 return <G><Crest name={team.name} cx={cx} cy={y} size={65} p={p}/><Label x={cx} y={y+61} value={team.name} size={20} fill={p.primary} anchor="middle" maxWidth={182} weight="700"/><Label x={cx} y={y+115} value={i?i.runs+'/'+i.wickets:total!==undefined?String(total):'—'} size={46} fill={p.primary} anchor="middle" maxWidth={184} weight="900"/><Label x={cx} y={y+140} value={i?oversText(i.balls)+' overs':total!==undefined?'Total only':'Not recorded'} size={14} fill={p.muted} anchor="middle" maxWidth={180}/></G>
}
function Results({source,p}:{source:PosterSource;p:Palette}){const winner=winnerOf(source),finished=source.state.phase==='completed';
 return <><Header p={p} source={source} label="MATCH RESULT"/>{finished&&winner?<Trophy p={p} x={270} y={276}/>:<Crest name={finished?'Match tied':'Live match'} cx={270} cy={276} size={106} p={p}/>}
 <Label x={270} y={385} value={finished?(winner?'VICTORY':'MATCH TIED'):'MATCH UPDATE'} size={52} fill={p.accent} weight="900" anchor="middle" maxWidth={430} italic/>
 {winner?<><Label x={270} y={436} value={winner.name} size={38} fill={p.primary} weight="900" anchor="middle" maxWidth={435}/><Label x={270} y={470} value={resultOf(source).startsWith(winner.name+' won by ')?'Won by '+resultOf(source).slice(winner.name.length+8):resultOf(source)} size={20} fill={p.muted} anchor="middle"/></>:<Label x={270} y={441} value={resultOf(source)} size={24} fill={p.primary} anchor="middle" maxWidth={420}/>}
 <Rect x={48} y={514} width={444} height={274} rx={22} fill={p.panel} stroke={p.border}/>
 <TeamScore source={source} side={0} cx={160} y={574} p={p}/><TeamScore source={source} side={1} cx={380} y={574} p={p}/>
 <Label x={270} y={584} value="VS" size={12} fill={p.muted} anchor="middle" weight="800"/>
 <Path d="M270 612V725" stroke={p.border} strokeWidth={1}/>
 <Label x={270} y={764} value={finished?'MATCH COMPLETE':source.state.phase==='innings-break'?'INNINGS BREAK':'SCORE SNAPSHOT'} size={12} fill={p.accent} anchor="middle" weight="800"/>
 <Footer p={p} source={source}/></>
}
function Scorecard({source,p,page,pageIndex,pageCount}:{source:PosterSource;p:Palette;page:ScorePage;pageIndex:number;pageCount:number}){
 const i=source.state.innings[page.innings],team=source.config.teams[i.batting];
 const extras=Object.values(i.extras).reduce((a,b)=>a+b,0);
 const groupStarts=page.rows.map((r,n)=>n===0||r.kind!==page.rows[n-1].kind);
 const groups=groupStarts.filter(Boolean).length;
 const gap=page.rows.length<=6?42:30;
 const step=Math.min(75,Math.floor((380-groups*gap)/Math.max(1,page.rows.length-1)));
 const rowPositions=page.rows.map((_,n)=>385+n*step+groupStarts.slice(0,n+1).filter(Boolean).length*gap);
 return <><Header p={p} source={source} label="SCORECARD"/>
 <Label x={48} y={225} value={team.name} size={34} fill={p.primary} weight="900" maxWidth={440}/>
 <Label x={48} y={286} value={i.runs+'/'+i.wickets} size={58} fill={p.accent} weight="900" maxWidth={250}/><Label x={490} y={262} value={'INNINGS '+(page.innings+1)} fill={p.muted} size={13} weight="800" anchor="end" maxWidth={150}/><Label x={490} y={287} value={oversText(i.balls)+' ov · Extras '+extras} fill={p.primary} size={15} anchor="end" maxWidth={190}/>
 <Label x={48} y={322} value={resultOf(source)} fill={p.muted} size={15} maxWidth={440}/>
 <Rect x={36} y={341} width={468} height={460} rx={19} fill={p.panel} stroke={p.border}/>
 {page.rows.map((r,n)=>{
  const newGroup=groupStarts[n];
  const headers=r.kind==='batting'?['R','B','4s','6s','SR']:['O','R','W','ECON'];
  const columns=r.kind==='batting'?[260,305,350,395,482]:[274,342,405,482];
  const rowY=rowPositions[n];
  const values=r.kind==='batting'?[r.player.runs,r.player.balls,r.player.fours,r.player.sixes,r.player.balls?(r.player.runs*100/r.player.balls).toFixed(1):'—']:[oversText(r.player.balls),r.player.runs,r.player.wickets,runRate(r.player.runs,r.player.balls)];
  const headingY=rowY-gap-7;
  return <G key={n}>{newGroup&&<><Label x={50} y={headingY} value={r.kind.toUpperCase()+(r.kind==='bowling'?' · '+source.config.teams[1-i.batting].name:'')} size={13} fill={p.accent} weight="800" maxWidth={190}/>{headers.map((h,k)=><Label key={h} x={columns[k]} y={headingY} value={h} fill={p.muted} size={11} anchor="end" maxWidth={55} weight="700"/>)}<Path d={`M50 ${headingY+9}H490`} stroke={p.border}/></>}
   <Label x={50} y={rowY} value={r.player.name} size={17} fill={p.primary} maxWidth={188} weight="700"/>
   {r.kind==='batting'&&<Label x={50} y={rowY+15} value={r.player.dismissal??'not out'} size={10} fill={p.muted} maxWidth={180} weight="400"/>}
   {values.map((v,k)=><Label key={k} x={columns[k]} y={rowY} value={String(v)} fill={p.primary} size={15} anchor="end" maxWidth={k===values.length-1?76:43} weight="700"/>)}
   <Path d={`M50 ${rowY+24}H490`} stroke={p.border} opacity={.48}/></G>
 })}
 {page.rows.length<=4&&<G><Path d="M50 756H490" stroke={p.border}/><Label x={50} y={781} value="INNINGS RUN RATE" size={12} fill={p.muted} weight="700"/><Label x={490} y={781} value={runRate(i.runs,i.balls)} size={19} fill={p.accent} weight="800" anchor="end" maxWidth={100}/></G>}
 <Footer p={p} source={source} page={`${pageIndex+1} / ${pageCount}`}/></>
}
function Player({source,p,player}:{source:PosterSource;p:Palette;player:PlayerPerformance}){
 const {bat,bowl}=player;
 const stats=[...(bat?[{value:String(bat.runs),label:'RUNS',sub:bat.balls+' balls · '+(bat.balls?(bat.runs*100/bat.balls).toFixed(1):'—')+' SR'},{value:bat.fours+' / '+bat.sixes,label:'4s / 6s',sub:'Boundaries'}]:[]),...(bowl?[{value:String(bowl.wickets),label:'WICKETS',sub:bowl.runs+' runs conceded'},{value:oversText(bowl.balls),label:'OVERS',sub:runRate(bowl.runs,bowl.balls)+' economy'}]:[])];
 return <><Header p={p} source={source} label="PLAYER AWARD"/>
 <Trophy p={p} x={270} y={270}/><Label x={270} y={376} value="PLAYER OF THE MATCH" size={29} fill={p.gold} anchor="middle" weight="900" maxWidth={448}/>
 <Label x={270} y={429} value={player.name} size={45} fill={p.primary} anchor="middle" weight="900" maxWidth={440} italic/>
 <Label x={270} y={460} value={source.config.teams[player.side].name} size={19} fill={p.muted} anchor="middle" weight="700" maxWidth={430}/>
 {stats.map((stat,index)=>{const x=48+(index%2)*228,y=489+Math.floor(index/2)*116;return <G key={stat.label}><Rect x={x} y={y} width={216} height={105} rx={15} fill={p.panel} stroke={p.border}/><Label x={x+108} y={y+22} value={stat.label} fill={p.muted} size={12} anchor="middle" weight="800"/><Label x={x+108} y={y+64} value={stat.value} fill={p.accent} size={39} anchor="middle" weight="900" maxWidth={190}/><Label x={x+108} y={y+88} value={stat.sub} fill={p.primary} size={12} anchor="middle" maxWidth={190}/></G>})}
 <Label x={270} y={752} value={resultOf(source)} fill={p.primary} size={17} anchor="middle" maxWidth={438} weight="700"/><Label x={270} y={780} value="Award selected by the sharer" fill={p.muted} size={12} anchor="middle" weight="400"/>
 <Footer p={p} source={source}/></>
}
export function StoryPoster({source,kind,theme,player,page,pageIndex,pageCount,width,posterRef}:{source:PosterSource;kind:PosterKind;theme:PosterTheme;player?:PlayerPerformance;page?:ScorePage;pageIndex:number;pageCount:number;width:number;posterRef:React.RefObject<Svg|null>}){
 const p=palettes[theme];
 return <Svg ref={posterRef} width={width} height={width*H/W} viewBox={`0 0 ${W} ${H}`} accessibilityLabel="Poster image preview"><Background p={p}/>{kind==='scorecard'&&page?<Scorecard source={source} p={p} page={page} pageIndex={pageIndex} pageCount={pageCount}/>:kind==='player'&&player?<Player source={source} p={p} player={player}/>:<Results source={source} p={p}/>}</Svg>
}
