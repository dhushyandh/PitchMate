import {IllustratedEmpty} from '../../components/CricketArt';
import {useCloud} from '../../lib/cloud';
import {recentMatches} from '../../lib/recent';
import {RecentRow} from '../../components/Highlights';
import {usePull} from '../../components/Refresh';
import {useCallback,useMemo,useRef,useState} from 'react';
import {FlatList,View} from 'react-native';
import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {derive} from '../../../../shared/scoring-engine/index';
import type {MatchFilter} from '../../../../shared/cricket/shared-match';
import {SharedList} from '../../components/SharedList';
import {useData} from '../../lib/data';
import {Action,Body,Chip,Heading,IconButton,Loading,Screen,Title,s} from '../../components/ui';

export default function Matches(){
 const pull=usePull();
 const {session}=useCloud();
 const {source}=useLocalSearchParams<{source?:string}>();
 const shared=!!session&&source==='shared';
  const {data,ready,error}=useData();
  const [filter,setFilter]=useState<MatchFilter>('All');
  const {bottom}=useSafeAreaInsets();
  const listRef=useRef<FlatList<{match:typeof data.matches[number];state:ReturnType<typeof derive>}>>(null);
  useFocusEffect(useCallback(()=>{
    listRef.current?.scrollToOffset({offset:0,animated:false});
  },[]));
  const visible=useMemo(()=>{
    return recentMatches(data.matches)
      .map(match=>({match,state:derive(match)}))
      .filter(({state})=>filter==='All'||(filter==='Completed'?state.phase==='completed':state.phase!=='completed'));
  },[data.matches,filter]);

  if(error)return <Screen><Body>{error}</Body></Screen>;
  if(!ready)return <Loading/>;

  return (
    <Screen scroll={false}>
      <FlatList ref={listRef} {...pull}
        data={shared?[]:visible}
        keyExtractor={item=>item.match.config.id}
        initialNumToRender={6}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{gap:14,paddingBottom:112+bottom}}
        ListHeaderComponent={
          <View style={{gap:14}}>
            <View style={s.between}>
              <Title>Matches</Title>
              <IconButton label="Create match" icon="add" onPress={()=>router.push('/create-match')}/>
            </View>
            {session&&<View style={s.row}><Chip label="On device" selected={!shared} onPress={()=>router.setParams({source:'local'})}/><Chip label="Shared" selected={shared} onPress={()=>router.setParams({source:'shared'})}/></View>}
            <View style={[s.row,{gap:6,flexWrap:'wrap'}]}>
              {(['All','Live','Completed'] as const).map(f=>(
                <Chip key={f} label={f} selected={filter===f} onPress={()=>setFilter(f)}/>
              ))}
            </View>
            <Action label="Tournaments" icon="trophy-outline" secondary onPress={()=>router.push('/tournaments')}/>

            {shared?<SharedList filter={filter}/>:<Heading>{filter==='Completed'?'Completed matches':filter==='Live'?'Live matches':'Recent matches'} ({visible.length})</Heading>}
          </View>
        }
        renderItem={({item})=><RecentRow match={item.match} state={item.state}/>}

        ListEmptyComponent={shared?undefined:<IllustratedEmpty kind="bag" title={filter==='Completed'?'No results yet':filter==='Live'?'No live matches':'No matches yet'} detail="Your scorecards will appear here."/>}
      />
    </Screen>
  );
}
