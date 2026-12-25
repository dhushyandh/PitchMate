import type {CricketProfile} from './types.ts';
export type Roles=Record<string,CricketProfile['role']>;
export function priority(roles:Roles|undefined,name:string,mode:'batter'|'bowler'){
 const role=roles&&Object.hasOwn(roles,name)?roles[name]:undefined;
 if(!role)return 4;
 if(mode==='batter')return role==='Batter'?0:role==='All-rounder'?1:role==='Wicket-keeper'?2:3;
 return role==='Bowler'?0:role==='All-rounder'?1:role==='Batter'?2:3;
}
