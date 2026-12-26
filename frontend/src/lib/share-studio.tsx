import {useData} from './data';
import {createContext,useContext,useState,type ReactNode} from 'react';
import {router} from 'expo-router';
import type {TournamentPosterSource} from '../../../shared/live-tournament/types';
import type {PosterSource} from './posters';

const Context=createContext<{source:PosterSource|null;open:(value:PosterSource)=>void;tournamentSource:TournamentPosterSource|null;openTournament:(value:TournamentPosterSource)=>void}|null>(null);
export function ShareStudioProvider({children}:{children:ReactNode}){
 const {actor}=useData();
 const [source,setSource]=useState<PosterSource|null>(null);
 const [poster,setPoster]=useState<{actor:string|null;source:TournamentPosterSource}|null>(null);
 const tournamentSource=poster && poster.actor===actor?poster.source:null;
 function open(value:PosterSource){
  // Freeze the scoreboard at the moment the share screen opens, even while a live match continues.
  setSource(JSON.parse(JSON.stringify(value)) as PosterSource);
  router.push('/share-studio');
 }
 function openTournament(value:TournamentPosterSource){
  if(actor===undefined)return;
  setPoster({actor,source:JSON.parse(JSON.stringify(value)) as TournamentPosterSource});
  router.push('/tournaments/posters');
 }
 return <Context.Provider value={{source,open,tournamentSource,openTournament}}>{children}</Context.Provider>
}
export function useShareStudio(){const ctx=useContext(Context);if(!ctx)throw new Error('ShareStudioProvider missing');return ctx}
