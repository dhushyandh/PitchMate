import type {Side,ScoreState} from '../scoring-engine/index.ts';
export type MatchFilter='All'|'Live'|'Completed';
export type SharedMatchSummary={
 id:string; teams:[{name:string},{name:string}]; ground:string; overs:number;
 phase:ScoreState['phase']; scores:[{runs:number;wickets:number;balls:number}|null,{runs:number;wickets:number;balls:number}|null];
 result?:string; role:'active-scorer'|'representative'; activeSide:Side|null; verified:boolean; updatedAt:string;
};
export type SharedMatchPage={matches:SharedMatchSummary[];hasMore:boolean};
