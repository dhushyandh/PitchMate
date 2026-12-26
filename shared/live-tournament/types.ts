import type {FixtureView,Format,Leader,Standing,Tournament,TournamentView} from '../tournament/index.ts';
import type {Match,ScoreState,Team} from '../scoring-engine/index.ts';

export type Listing={registrationState?:'upcoming'|'open'|'closed';id:string;name:string;format:Format;overs:number;ground:string;phase:string;count:number};
export type LiveFixture=Omit<FixtureView,'match'> & {started:boolean;assigned:boolean;assignedToMe?:boolean;pendingInvite:boolean;canScore:boolean;version:number};
export type LiveTournamentDetail=Omit<TournamentView,'fixtures'> & {
 id:string;tournament:Tournament&{entries?:{team:Team;status:string;reason?:string}[]};public:boolean;role:'owner'|'scorer';revision:number;fixtures:LiveFixture[];
};
export type LiveListItem={id:string;sourceId:string;name:string;format:Format;squadCount:number;public:boolean;role:'owner'|'scorer'};
export type LiveMatch={match:Match;version:number;canScore:boolean;canUndo:boolean;notice:string};
export type FixtureInvite={id:string;fixture:string;code:string;expiresAt:string};
export type PublicFixture={key:string;round:string;status:FixtureView['status'];teams:[string,string];winner?:string;date?:string;time?:string;ground:string;result?:string;score?:ScoreState};
export type PublicTournament={phase?:string;teamNames?:string[];
 registration?:{state:'upcoming'|'open'|'closed';squadSize:number;regStartDate?:string;registrationDeadline?:string;timeZone?:string;eligibility?:string;instructions?:string;maxTeams?:number};
 name:string;format:Format;overs:number;squadCount:number;completed:number;total:number;finished:boolean;champion?:string;
 fixtures:PublicFixture[];table:(Omit<Standing,'team'|'seed'> & {teamName:string})[];leaders:{name:string;team:string;runs:number;wickets:number;matches:number;balls:number;bowledBalls:number;conceded:number;highScore:number;fours:number;sixes:number;batted:boolean;bowled:boolean}[];
};
export type TournamentPosterSource={name:string;format:Format;completed:number;total:number;finished:boolean;champion?:Team;table:Standing[];leaders:Leader[];origin:'offline'|'online'};
