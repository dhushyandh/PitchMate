import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {loadData,saveData} from './storage';
import {defaultPreferences,readPreferences,type Preferences} from './preferences';
import type { Match, Team } from '../../../shared/scoring-engine/index';
export type SharedRef={id:string;teams:[string,string];userId:string};
type Data = { matches: Match[]; teams: Team[]; name: string; sharedMatches:SharedRef[]; preferences:Preferences };
type Context = { data: Data; ready: boolean; error: string | null; commit: (fn:(d:Data)=>Data)=>Promise<void> };
const EMPTY:Data={matches:[],teams:[],name:'',sharedMatches:[],preferences:defaultPreferences};
const C=createContext<Context|null>(null);
export const id=()=>globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function DataProvider({children}:{children:ReactNode}){
  const [data,setData]=useState<Data>(EMPTY); const [ready,setReady]=useState(false); const [error,setError]=useState<string|null>(null);
  const value=useRef(EMPTY); const queue=useRef<Promise<void>>(Promise.resolve());
  useEffect(()=>{let active=true;(async()=>{try {const body=await loadData(); if(active){const saved=body?JSON.parse(body):{};value.current={...EMPTY,...saved,preferences:readPreferences(saved.preferences)};setData(value.current);setReady(true);}} catch(e){if(active)setError(e instanceof Error?e.message:'Unable to open saved matches');}})();return()=>{active=false};},[]);
  const commit=(fn:(d:Data)=>Data)=>{
    const task=queue.current.then(async()=>{ const next=fn(value.current); await saveData(JSON.stringify(next)); value.current=next;setData(next); });
    queue.current=task.catch(()=>{});return task;
  };
  return <C.Provider value={{data,ready,error,commit}}>{children}</C.Provider>;
}
export function useData(){const ctx=useContext(C);if(!ctx)throw new Error('DataProvider missing');return ctx;}
