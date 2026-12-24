import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {router} from 'expo-router';
import {battingHands,playerRoles,type CricketProfile,type PlayerPage} from '../../../shared/cricket/types';
import {api,ApiHttpError,useCloud} from '../lib/cloud';
import {useData} from '../lib/data';
import {Action,Back,Body,Card,Chip,Field,Heading,Loading,Screen} from '../components/ui';
import {useFeedback} from '../components/Feedback';

const BOWLING_STYLES=[
  'Right-arm fast',
  'Right-arm medium',
  'Right-arm off-spin',
  'Right-arm leg-spin',
  'Left-arm fast',
  'Left-arm medium',
  'Left-arm orthodox',
  'Left-arm chinaman',
] as const;

export default function PlayerEditor(){
  const {session}=useCloud();
  if(session){
    return <CloudEditor key={session.user.id} token={session.access_token} name={String(session.user.user_metadata?.full_name??session.user.user_metadata?.name??'')}/>;
  }
  return <LocalEditor/>;
}

function ProfileForm({
  initial,
  busy,
  note,
  onSave,
}:{
  initial:CricketProfile;
  busy:boolean;
  note:string;
  onSave:(profile:CricketProfile)=>void;
}){
  const [draft,setDraft]=useState<CricketProfile>(initial);
  const set=<K extends keyof CricketProfile>(k:K,v:CricketProfile[K])=>setDraft(d=>({...d,[k]:v}));
  return (
    <Screen compact footer={<Action label="Save cricket profile" disabled={busy} onPress={()=>onSave(draft)}/>}>
      <Back title="Edit cricket profile"/>
      <Card>
        <Field label="Player name" value={draft.displayName} maxLength={70} onChangeText={v=>set('displayName',v)} placeholder="Your display name"/>
        <Field label="Location (optional)" value={draft.location} maxLength={80} onChangeText={v=>set('location',v)} placeholder="City or town"/>
        <Heading>Playing role</Heading>
        <View style={{flexDirection:'row',gap:7,flexWrap:'wrap'}}>
          {playerRoles.map(x=><Chip key={x} label={x} selected={draft.role===x} onPress={()=>set('role',x)}/>)}
        </View>
        <Heading>Batting style</Heading>
        <View style={{flexDirection:'row',gap:7,flexWrap:'wrap'}}>
          {battingHands.map(x=><Chip key={x} label={x} selected={draft.battingHand===x} onPress={()=>set('battingHand',x)}/>)}
        </View>
        <Heading>Bowling style (optional)</Heading>
        <View style={{flexDirection:'row',gap:7,flexWrap:'wrap'}}>
          {BOWLING_STYLES.map(x=>(
            <Chip
              key={x}
              label={x}
              selected={draft.bowlingStyle.trim().toLowerCase()===x.toLowerCase()}
              onPress={()=>set('bowlingStyle',draft.bowlingStyle.trim().toLowerCase()===x.toLowerCase()?'':x)}
            />
          ))}
        </View>
        <Field
          label="Custom bowling style (optional)"
          value={draft.bowlingStyle}
          maxLength={70}
          onChangeText={v=>set('bowlingStyle',v)}
          placeholder="e.g. Right-arm medium-fast"
        />
      </Card>
      <Body muted>{note}</Body>
    </Screen>
  );
}

function LocalEditor(){
  const {data,commit,ready}=useData();
  const {notify}=useFeedback();
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  if(!ready)return <Loading/>;
  const initial:CricketProfile=data.localProfile??{
    displayName:data.name.slice(0,70),
    role:'All-rounder',
    battingHand:'Not set',
    bowlingStyle:'',
    location:''
  };
  async function save(draft:CricketProfile){
    if(lock.current)return;
    const clean:CricketProfile={
      displayName:draft.displayName.trim(),
      role:draft.role,
      battingHand:draft.battingHand,
      bowlingStyle:draft.bowlingStyle.trim(),
      location:draft.location.trim(),
    };
    if(!clean.displayName){notify({title:'Enter your cricket name',tone:'warning'});return}
    lock.current=true;setBusy(true);
    try{
      await commit(d=>({...d,name:clean.displayName,localProfile:clean}));
      notify({title:'Local profile saved',detail:'Stored on this device.',tone:'success'});
      router.back();
    }catch{
      notify({title:'Profile not saved',detail:'Check your device storage and try again.',tone:'error'});
    }finally{lock.current=false;setBusy(false)}
  }
  return (
    <ProfileForm
      initial={initial}
      busy={busy}
      note="Your local profile is saved on this device. Sign in with Google anytime to build a verified cloud record."
      onSave={draft=>void save(draft)}
    />
  );
}

function CloudEditor({token,name}:{token:string;name:string}){
  const {notify}=useFeedback();
  const [initial,setInitial]=useState<CricketProfile|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const lock=useRef(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let active=true;
    void attempt;
    void api<PlayerPage>('/cricket/profile',{token})
      .then(p=>{if(active)setInitial(p.profile??{displayName:name.slice(0,70),role:'All-rounder',battingHand:'Not set',bowlingStyle:'',location:''})})
      .catch(e=>{if(active)setError(e instanceof ApiHttpError&&e.status===401?'Sign in again to edit your profile.':'Couldn’t load your profile. Check your connection and try again.')});
    return()=>{active=false};
  },[token,name,attempt]);
  if(error)return <Screen><Back title="Edit profile"/><Body>{error}</Body><Action label="Retry" onPress={()=>{setError('');retry(n=>n+1)}}/></Screen>;
  if(!initial)return <Loading/>;
  async function save(draft:CricketProfile){
    if(lock.current)return;
    if(!draft.displayName.trim()){notify({title:'Enter your cricket name',tone:'warning'});return}
    lock.current=true;setBusy(true);
    try{
      await api<CricketProfile>('/cricket/profile',{token,method:'PUT',body:draft});
      notify({title:'Cricket profile saved',tone:'success'});
      router.back();
    }catch(e){
      notify({title:'Profile not saved',detail:e instanceof ApiHttpError&&e.status===401?'Sign in again to save changes.':'Check your details and connection, then try again.',tone:'error'});
    }finally{lock.current=false;setBusy(false)}
  }
  return (
    <ProfileForm
      initial={initial}
      busy={busy}
      note="Career statistics are calculated from verified scorecards and cannot be edited manually."
      onSave={draft=>void save(draft)}
    />
  );
}
