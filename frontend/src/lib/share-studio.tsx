import {createContext,useContext,useState,type ReactNode} from 'react';
import {router} from 'expo-router';
import type {PosterSource} from './posters';

const Context=createContext<{source:PosterSource|null;open:(value:PosterSource)=>void}|null>(null);
export function ShareStudioProvider({children}:{children:ReactNode}){
 const [source,setSource]=useState<PosterSource|null>(null);
 function open(value:PosterSource){
  // Freeze the scoreboard at the moment the share screen opens, even while a live match continues.
  setSource(JSON.parse(JSON.stringify(value)) as PosterSource);
  router.push('/share-studio');
 }
 return <Context.Provider value={{source,open}}>{children}</Context.Provider>
}
export function useShareStudio(){const ctx=useContext(Context);if(!ctx)throw new Error('ShareStudioProvider missing');return ctx}
