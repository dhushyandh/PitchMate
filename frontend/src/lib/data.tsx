import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {loadData,saveData} from './storage';
import {EMPTY,type Data} from './local-data';
export type {SharedRef} from './local-data';
type Context = { data: Data; ready: boolean; error: string | null; commit: (fn:(d:Data)=>Data)=>Promise<void> };
const C=createContext<Context|null>(null);
export const id=()=>globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function DataProvider({children}:{children:ReactNode}){
  const [data,setData]=useState<Data>(EMPTY); const [ready,setReady]=useState(false); const [error,setError]=useState<string|null>(null);
  const value=useRef(EMPTY),loaded=useRef(false); const queue=useRef<Promise<void>>(Promise.resolve());
  useEffect(()=>{let active=true;(async()=>{try {const saved=await loadData(); if(active){value.current=saved;loaded.current=true;setData(value.current);setReady(true);}} catch(e){if(active)setError(e instanceof Error?e.message:'Unable to open saved matches');}})();return()=>{active=false};},[]);
  const commit=(fn:(d:Data)=>Data)=>{
    const task=queue.current.then(async()=>{ if(!loaded.current)throw new Error('Wait for saved matches to load.');const next=fn(value.current); await saveData(next,value.current); value.current=next;setData(next); });
    queue.current=task.catch(()=>{});return task;
  };
  return <C.Provider value={{data,ready,error,commit}}>{children}</C.Provider>;
}
export function useData(){const ctx=useContext(C);if(!ctx)throw new Error('DataProvider missing');return ctx;}
