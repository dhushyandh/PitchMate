import {useRef,useState} from 'react';
import {Platform,Text,View,useWindowDimensions} from 'react-native';
import type Svg from 'react-native-svg';
import {Action,Back,Body,Card,Chip,Heading,Screen,s} from '../../components/ui';
import {useTheme} from '../../lib/theme';
import {TournamentPoster} from '../../components/TournamentPoster';
import {useShareStudio} from '../../lib/share-studio';
import {captureStory,shareStory} from '../../lib/poster-export';
import {leadersFor,posterKinds,tablePages,type TournamentPosterKind} from '../../lib/tournament-posters';
import type {PosterTheme} from '../../lib/posters';
import type {TournamentPosterSource} from '../../../../shared/live-tournament/types';
import {useFeedback} from '../../components/Feedback';
export default function TournamentPosters(){const {tournamentSource}=useShareStudio();return tournamentSource?<Studio key={tournamentSource.name+':'+tournamentSource.completed} source={tournamentSource}/>:<Screen><Back title="Tournament posters"/><Body>Open a tournament to create a poster.</Body></Screen>}
function Studio({source}:{source:TournamentPosterSource}){
 const {palette}=useTheme();
 const kinds=posterKinds(source),[kind,setKind]=useState<TournamentPosterKind>(kinds[0]??'table'),[theme,setTheme]=useState<PosterTheme>('midnight'),[index,setIndex]=useState(0),[busy,setBusy]=useState(false);const ref=useRef<Svg|null>(null),lock=useRef(false),{width,height}=useWindowDimensions(),{notify}=useFeedback();
 const pages=kind==='table'?tablePages(source.table).length:1,options=kinds.map(k=>({k,label:k==='table'?'Points table':k==='champion'?'Champion':k==='runs'?'Runs leader':'Wickets leader'}));
 const canExport=kinds.includes(kind)&&!busy;
 async function save(mode:'save'|'share'){if(!canExport||!ref.current||lock.current)return;lock.current=true;setBusy(true);try{const png=await captureStory(ref.current),result=await shareStory(png,'Pitchmate-Tournament-'+kind+'-'+(index+1)+'-'+Date.now()+'.png',mode);if(result!=='shared')notify({title:result==='downloaded'?'PNG downloaded':'Saved to gallery',tone:'success'})}catch(e){notify({title:'Could not create poster',detail:String(e),tone:'error'})}finally{lock.current=false;setBusy(false)}}
 if(!kinds.length)return <Screen><Back title="Tournament posters"/><Card><Heading>No awards yet</Heading><Body>Score tournament matches to unlock player awards and champion posters.</Body></Card></Screen>;
 return <Screen compact footer={<View style={s.row}><View style={{flex:1}}><Action label={busy?'Creating…':Platform.OS==='web'?'Download PNG':'Save to gallery'} icon="download-outline" disabled={!canExport} secondary={Platform.OS!=='web'} onPress={()=>void save('save')}/></View>{Platform.OS!=='web'&&<View style={{flex:1}}><Action label="Share image" icon="share-social-outline" disabled={!canExport} onPress={()=>void save('share')}/></View>}</View>}><Back title="Tournament posters"/><Heading>Share the tournament</Heading><Body muted>1080 × 1920 PNG · Instagram Stories and WhatsApp</Body><View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{options.map(x=><Chip key={x.k} label={x.label} selected={kind===x.k} onPress={()=>{if(!busy){setKind(x.k);setIndex(0)}}}/>)}</View>
 <View style={{alignItems:'center'}}><View style={{overflow:'hidden',borderRadius:17,borderWidth:2,borderColor:'white',backgroundColor:'#21172D'}}><TournamentPoster source={source} kind={kind} theme={theme} index={index} width={Math.max(145,Math.min(width-60,270,height*.32))} posterRef={ref}/></View></View>
 {kind==='table'&&pages>1&&<View style={s.between}><Action label="Previous" secondary disabled={index===0||busy} onPress={()=>setIndex(n=>n-1)}/><Text style={{fontWeight:'700',color:palette.ink}}>Page {index+1}/{pages}</Text><Action label="Next" secondary disabled={index===pages-1||busy} onPress={()=>setIndex(n=>n+1)}/></View>}
 {(kind==='runs'||kind==='wickets')&&leadersFor(source,kind).length>0&&<Body muted>{source.finished?'Final tournament leader based on recorded scorecards.':'Current leader based on completed fixtures; this is not a final award.'}</Body>}
 <Heading>Poster style</Heading><View style={s.row}><Chip label="Midnight" selected={theme==='midnight'} onPress={()=>!busy&&setTheme('midnight')}/><Chip label="Lavender" selected={theme==='lavender'} onPress={()=>!busy&&setTheme('lavender')}/></View></Screen>
}
