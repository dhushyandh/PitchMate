import {priority,type Roles} from '../../../shared/cricket/order';
import {useCallback,useMemo,useRef,useState} from 'react';
import {
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  eligibleIncomingBatters,
  oversText,
  runRate,
  type Bowler,
  type Innings,
  type PendingSelectionKind,
} from '../../../shared/scoring-engine/index';
import {analyzeInnings} from '../../../shared/scoring-engine/analytics';
import {useTheme} from '../lib/theme';

function initials(name:string){
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0,2)
    .map(part=>part[0])
    .join('')
    .toUpperCase() || '?';
}

export function ScoringPromptSheet({
  visible,
  kind,
  innings,
  battingRoles,bowlingRoles,
  battingSquad,
  bowlingSquad,
  busy,
  vibrate=false,
  onSelectBatter,
  onSelectBowler,
  onUndo,
  onDismiss,
}:{
  visible:boolean;
  kind:PendingSelectionKind;
  innings:Innings;
  battingRoles?:Roles; bowlingRoles?:Roles;
  battingSquad:readonly string[];
  bowlingSquad:readonly string[];
  busy:boolean;
  vibrate?:boolean;
  onSelectBatter:(name:string)=>Promise<boolean>|void;
  onSelectBowler:(name:string)=>Promise<boolean>|void;
  onUndo?:()=>void;
  onDismiss:()=>void;
}){
  const {palette,isDark}=useTheme();
  const [query,setQuery]=useState('');
  const lock=useRef(false);
  const [sheetY]=useState(()=>new Animated.Value(0));
  const surface=isDark?'#1E142C':'#FBF6FF';
  const rowBg=isDark?'#2A1D3D':'#FFFFFF';
  const closeWithSlide=useCallback(()=>{
    Animated.timing(sheetY,{toValue:520,duration:180,useNativeDriver:true}).start(()=>{
      sheetY.setValue(0);
      onDismiss();
    });
  },[sheetY,onDismiss]);
  const panResponder=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>true,
    onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dy)>6&&Math.abs(g.dy)>Math.abs(g.dx),
    onPanResponderMove:(_,g)=>{if(g.dy>0)sheetY.setValue(g.dy)},
    onPanResponderRelease:(_,g)=>{
      if(g.dy>95||g.vy>0.65)closeWithSlide();
      else Animated.spring(sheetY,{toValue:0,bounciness:4,useNativeDriver:true}).start();
    },
  }),[sheetY,closeWithSlide]);

  const isBatterStep=kind==='batter'||kind==='batter-and-bowler';
  const isSequential=kind==='batter-and-bowler';

  const analysis=useMemo(()=>analyzeInnings(innings),[innings]);
  const lastOver=analysis.overs.at(-1);
  const lastFall=analysis.falls.at(-1);
  const lastDismissed=useMemo(()=>{
    if(!lastFall)return undefined;
    return innings.batters.find(b=>b.name.toLocaleLowerCase()===lastFall.batter.toLocaleLowerCase());
  },[innings.batters,lastFall]);

  const batterRows=useMemo(()=>{
    const list=eligibleIncomingBatters(innings,battingSquad).sort((a,b)=>priority(battingRoles,a.name,'batter')-priority(battingRoles,b.name,'batter'));
    const q=query.trim().toLocaleLowerCase();
    return q?list.filter(item=>item.name.toLocaleLowerCase().includes(q)):list;
  },[innings,battingSquad,battingRoles,query]);

  const bowlerRows=useMemo(()=>{
    const stats=new Map<string,Bowler>();
    for(const b of innings.bowlers){
      stats.set(b.name.trim().toLocaleLowerCase(),b);
    }
    const seen=new Set<string>();
    const combined: {name:string;stats?:Bowler;blocked:boolean}[]=[];
    const lastLower=innings.lastBowler?.trim().toLocaleLowerCase()??'';
    for(const raw of [...innings.bowlers.map(b=>b.name),...bowlingSquad]){
      const clean=raw.trim();
      const key=clean.toLocaleLowerCase();
      if(!clean||seen.has(key))continue;
      seen.add(key);
      combined.push({
        name:clean,
        stats:stats.get(key),
        blocked:!!lastLower&&key===lastLower,
      });
    }
    // Eligible bowlers first, previous-over bowler disabled at the bottom.
    combined.sort((a,b)=>Number(a.blocked)-Number(b.blocked)||priority(bowlingRoles,a.name,'bowler')-priority(bowlingRoles,b.name,'bowler')||a.name.localeCompare(b.name));
    const q=query.trim().toLocaleLowerCase();
    return q?combined.filter(item=>item.name.toLocaleLowerCase().includes(q)):combined;
  },[innings.bowlers,innings.lastBowler,bowlingSquad,bowlingRoles,query]);

  async function pick(name:string){
    const clean=name.trim();
    if(!clean||busy||lock.current)return;
    lock.current=true;
    try{
      if(vibrate&&Platform.OS==='android'){
        try{Vibration.vibrate(14)}catch{/* ignore unsupported devices */}
      }
      const ok=isBatterStep?await onSelectBatter(clean):await onSelectBowler(clean);
      if(ok!==false)setQuery('');
    }finally{
      lock.current=false;
    }
  }

  const trimmedQuery=query.trim();
  const canCustomAdd=trimmedQuery.length>0&&(
    isBatterStep
      ?!innings.batters.some(b=>b.name.toLocaleLowerCase()===trimmedQuery.toLocaleLowerCase()&&!b.retiredHurt)
      :trimmedQuery.toLocaleLowerCase()!==(innings.lastBowler?.toLocaleLowerCase()??'')
  );

  if(!visible||!kind)return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
      accessibilityViewIsModal
    >
      <KeyboardAvoidingView
        behavior={Platform.OS==='ios'?'padding':'height'}
        style={{flex:1,justifyContent:'flex-end',backgroundColor:isDark?'#080311CC':'#1E122C94'}}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss selection sheet"
          onPress={closeWithSlide}
          style={{flex:1}}
        />
        <Animated.View
          style={{
            maxHeight:'78%',
            backgroundColor:surface,
            borderTopLeftRadius:30,
            borderTopRightRadius:30,
            borderTopWidth:1,
            borderColor:palette.cardBorder,
            paddingTop:6,
            paddingHorizontal:16,
            paddingBottom:Platform.OS==='ios'?26:16,
            gap:12,
            transform:[{translateY:sheetY}],
          }}
        >
          {/* Draggable pull bar + header */}
          <View {...panResponder.panHandlers} style={{paddingTop:6,paddingBottom:4,gap:12}}>
            <View style={{alignSelf:'center',width:42,height:5,borderRadius:3,backgroundColor:palette.divider}}/>

            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10}}>
            <View style={{flex:1,gap:2}}>
              {isSequential&&(
                <Text style={{fontSize:11,fontWeight:'800',color:palette.accent,letterSpacing:0.5}}>
                  STEP 1 OF 2 · WICKET ON FINAL BALL
                </Text>
              )}
              <Text style={{fontSize:19,fontWeight:'800',color:palette.ink}}>
                {isBatterStep?'Select incoming batter':'Select next bowler'}
              </Text>
            </View>
            {onUndo&&(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Undo last delivery"
                onPress={()=>{onDismiss();onUndo()}}
                style={{
                  flexDirection:'row',
                  alignItems:'center',
                  gap:4,
                  paddingHorizontal:10,
                  paddingVertical:7,
                  borderRadius:12,
                  backgroundColor:palette.chipBg,
                  borderWidth:1,
                  borderColor:palette.cardBorder,
                }}
              >
                <Ionicons name="arrow-undo-outline" size={15} color={palette.ink}/>
                <Text style={{fontSize:12,fontWeight:'700',color:palette.ink}}>Undo</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close sheet"
              onPress={closeWithSlide}
              style={{
                width:34,
                height:34,
                borderRadius:17,
                backgroundColor:rowBg,
                borderWidth:1,
                borderColor:palette.cardBorder,
                alignItems:'center',
                justifyContent:'center',
              }}
            >
              <Ionicons name="close" size={18} color={palette.ink}/>
            </Pressable>
          </View>
          </View>

          {/* Context summary pill */}
          {isBatterStep&&lastFall?(
            <View
              style={{
                flexDirection:'row',
                alignItems:'center',
                justifyContent:'space-between',
                padding:10,
                borderRadius:14,
                backgroundColor:isDark?'#3F1D2C':'#FCE8EE',
                borderWidth:1,
                borderColor:isDark?'#632941':'#F4C8D6',
              }}
            >
              <View style={{flex:1}}>
                <Text style={{fontSize:13,fontWeight:'800',color:palette.pink}} numberOfLines={1}>
                  Out: {lastFall.batter} ({lastFall.dismissal.replace('-',' ')})
                </Text>
                <Text style={{fontSize:11.5,fontWeight:'600',color:palette.sub}}>
                  {lastDismissed?`${lastDismissed.runs} (${lastDismissed.balls} balls) · `:''}Fell at {lastFall.score}/{lastFall.wicket} ({lastFall.overs} ov)
                </Text>
              </View>
              <Text style={{fontSize:11,fontWeight:'700',color:palette.pink}}>
                {innings.vacancy==='nonStriker'?'Non-striker':'Striker'}
              </Text>
            </View>
          ):!isBatterStep&&lastOver?(
            <View
              style={{
                flexDirection:'row',
                alignItems:'center',
                justifyContent:'space-between',
                padding:10,
                borderRadius:14,
                backgroundColor:palette.accentSoft,
                borderWidth:1,
                borderColor:palette.cardBorder,
              }}
            >
              <View style={{flex:1}}>
                <Text style={{fontSize:13,fontWeight:'800',color:palette.accent}}>
                  Over {lastOver.over} complete · {lastOver.bowler}
                </Text>
                <Text style={{fontSize:11.5,fontWeight:'600',color:palette.sub}}>
                  {lastOver.runs} {lastOver.runs===1?'run':'runs'} · {lastOver.wickets} {lastOver.wickets===1?'wicket':'wickets'} · Score {lastOver.total}/{lastOver.totalWickets}
                </Text>
              </View>
              <Ionicons name="checkmark-circle" size={20} color={palette.accent}/>
            </View>
          ):null}

          {/* Search / Custom name input */}
          <View
            style={{
              flexDirection:'row',
              alignItems:'center',
              gap:8,
              backgroundColor:palette.fieldBg,
              borderColor:palette.fieldBorder,
              borderWidth:1,
              borderRadius:14,
              paddingHorizontal:12,
              minHeight:46,
            }}
          >
            <Ionicons name="search-outline" size={18} color={palette.sub}/>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={isBatterStep?'Search or type new batter name…':'Search or type bowler name…'}
              placeholderTextColor={palette.placeholder}
              returnKeyType="done"
              onSubmitEditing={()=>{if(canCustomAdd)void pick(trimmedQuery)}}
              style={{flex:1,color:palette.ink,fontSize:14,paddingVertical:8}}
            />
            {query.length>0&&(
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')}>
                <Ionicons name="close-circle" size={18} color={palette.sub}/>
              </Pressable>
            )}
          </View>

          {canCustomAdd&&(
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={()=>void pick(trimmedQuery)}
              style={({pressed})=>({
                flexDirection:'row',
                alignItems:'center',
                gap:10,
                padding:12,
                borderRadius:14,
                backgroundColor:palette.accent,
                opacity:busy||pressed?0.8:1,
              })}
            >
              <Ionicons name="add-circle-outline" size={20} color="#FFFFFF"/>
              <Text style={{color:'#FFFFFF',fontWeight:'800',fontSize:14,flex:1}} numberOfLines={1}>
                Use “{trimmedQuery}”
              </Text>
            </Pressable>
          )}

          {/* Player list */}
          {isBatterStep?(
            <FlatList
              data={batterRows}
              keyExtractor={item=>item.name}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{gap:7,paddingBottom:8}}
              ListEmptyComponent={
                <Text style={{fontSize:13,color:palette.sub,textAlign:'center',paddingVertical:18}}>
                  No saved batters left — type a player name above to continue.
                </Text>
              }
              renderItem={({item})=>(
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${item.name}${item.returning?' (returning retired hurt)':''}`}
                  disabled={busy}
                  onPress={()=>void pick(item.name)}
                  style={({pressed})=>({
                    flexDirection:'row',
                    alignItems:'center',
                    gap:11,
                    paddingVertical:10,
                    paddingHorizontal:12,
                    borderRadius:15,
                    backgroundColor:item.returning?palette.accentSoft:rowBg,
                    borderWidth:1,
                    borderColor:item.returning?palette.accent:palette.cardBorder,
                    opacity:busy?0.55:pressed?0.75:1,
                  })}
                >
                  <View
                    style={{
                      width:36,
                      height:36,
                      borderRadius:18,
                      backgroundColor:item.returning?palette.accent:palette.card,
                      alignItems:'center',
                      justifyContent:'center',
                    }}
                  >
                    <Text style={{fontSize:12,fontWeight:'800',color:item.returning?'#FFFFFF':palette.accent}}>
                      {initials(item.name)}
                    </Text>
                  </View>
                  <View style={{flex:1,gap:1}}>
                    <Text style={{fontSize:14,fontWeight:'700',color:palette.ink}} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={{fontSize:11.5,fontWeight:'600',color:item.returning?palette.accent:palette.sub}}>
                      {item.returning?`Retired hurt · Return (${item.runs??0} off ${item.balls??0})`:battingRoles?.[item.name]??'Available to bat'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={palette.accent}/>
                </Pressable>
              )}
            />
          ):(
            <FlatList
              data={bowlerRows}
              keyExtractor={item=>item.name}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{gap:7,paddingBottom:8}}
              ListEmptyComponent={
                <Text style={{fontSize:13,color:palette.sub,textAlign:'center',paddingVertical:18}}>
                  No saved bowlers found — type a player name above.
                </Text>
              }
              renderItem={({item})=>{
                const st=item.stats;
                const figures=st
                  ?`${oversText(st.balls)} - ${st.runs} - ${st.wickets} - ${runRate(st.runs,st.balls)}`
                  :'0.0 - 0 - 0 - 0.00';
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.blocked?`${item.name}, bowled last over`:`Select ${item.name} to bowl`}
                    accessibilityState={{disabled:item.blocked||busy}}
                    disabled={item.blocked||busy}
                    onPress={()=>void pick(item.name)}
                    style={({pressed})=>({
                      flexDirection:'row',
                      alignItems:'center',
                      gap:11,
                      paddingVertical:10,
                      paddingHorizontal:12,
                      borderRadius:15,
                      backgroundColor:rowBg,
                      borderWidth:1,
                      borderColor:palette.cardBorder,
                      opacity:item.blocked?0.45:busy?0.55:pressed?0.75:1,
                    })}
                  >
                    <View
                      style={{
                        width:36,
                        height:36,
                        borderRadius:18,
                        backgroundColor:palette.accentSoft,
                        alignItems:'center',
                        justifyContent:'center',
                      }}
                    >
                      <Text style={{fontSize:12,fontWeight:'800',color:palette.accent}}>
                        {initials(item.name)}
                      </Text>
                    </View>
                    <View style={{flex:1,gap:1}}>
                      <Text style={{fontSize:14,fontWeight:'700',color:palette.ink}} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={{fontSize:11,fontWeight:'600',color:item.blocked?palette.pink:palette.sub}}>
                        {item.blocked?'Bowled previous over':bowlingRoles?.[item.name]??'O - R - W - Econ'}
                      </Text>
                    </View>
                    <Text style={{fontSize:12,fontWeight:'800',color:palette.ink,fontVariant:['tabular-nums']}}>
                      {figures}
                    </Text>
                  </Pressable>
                );
              }}
            />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
