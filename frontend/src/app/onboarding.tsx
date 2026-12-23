import {useRef,useState,type ComponentRef} from 'react';
import {
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {BrandLockup} from '../components/Brand';
import {Action,Body,ErrorBanner,Loading,Screen} from '../components/ui';
import {useTheme} from '../lib/theme';
import {useFeedback} from '../components/Feedback';
import {useCloud} from '../lib/cloud';
import {useData} from '../lib/data';

const SLIDES=[
  {
    key:'hero',
    eyebrow:'MATCHDAY READY',
    title:'Your game.\nYour scorecard.',
    subtitle:'Fast ball-by-ball scoring crafted for street, turf, and club cricket.',
  },
  {
    key:'scoring',
    eyebrow:'OFFLINE FIRST',
    title:'Score every ball,\nno internet needed.',
    subtitle:'Smart bowler & batter prompts, instant undo, and reliable local SQLite saves.',
  },
  {
    key:'community',
    eyebrow:'TEAMS & TOURNAMENTS',
    title:'One shared match.\nOne lasting record.',
    subtitle:'Hand over innings with a QR PIN, run leagues with live NRR, and grow your career stats.',
  },
] as const;

const THIS_OVER_PREVIEW=[
  {label:'1',bg:'#EDE4F7',fg:'#241C32'},
  {label:'4',bg:'#7642B9',fg:'#FFFFFF'},
  {label:'•',bg:'#EDE4F7',fg:'#74667F'},
  {label:'6',bg:'#16834A',fg:'#FFFFFF'},
  {label:'W',bg:'#C84267',fg:'#FFFFFF'},
  {label:'2',bg:'#EDE4F7',fg:'#241C32'},
] as const;

export default function Onboarding(){
  const {data,ready,error,commit}=useData();
  const {configured,session,loading,signIn,signingIn}=useCloud();
  const {notify}=useFeedback();
  const {palette,isDark}=useTheme();
  const {width,height}=useWindowDimensions();
  const {bottom}=useSafeAreaInsets();

  const [draft,setName]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [page,setPage]=useState(0);
  const pagerRef=useRef<ComponentRef<typeof ScrollView>>(null);
  const lock=useRef(false);

  const name=draft??data.name;
  const slideWidth=Math.max(280,width);
  const slideHeight=Math.max(245,Math.min(350,Math.round(height*0.41)));
  const cardSurface=isDark?'#1E142C':'#FFFFFF';
  const cardBorder=isDark?'#3C2A54':'#E6DAF4';
  const sheetBg=isDark?'#1B1228':'#FBF6FF';
  const sheetBorder=isDark?'#3A2850':'#E3D5F2';

  const goHome=()=>{
    if(router.canGoBack())router.back();
    else router.replace('/(tabs)');
  };

  function jumpTo(index:number){
    const next=Math.max(0,Math.min(SLIDES.length-1,index));
    setPage(next);
    pagerRef.current?.scrollTo({x:next*slideWidth,animated:true});
  }

  function onScrollEnd(e:NativeSyntheticEvent<NativeScrollEvent>){
    const next=Math.round(e.nativeEvent.contentOffset.x/slideWidth);
    if(next!==page&&next>=0&&next<SLIDES.length)setPage(next);
  }

  async function saveWelcome(){
    await commit(d=>({...d,name:name.trim()||d.name,preferences:{...d.preferences,welcomeSeen:true}}));
  }

  async function continueLocal(){
    if(lock.current)return;
    lock.current=true;setBusy(true);
    try{
      await saveWelcome();
      goHome();
    }catch{
      notify({title:'Could not save setup',detail:'Try again to keep your preferences.',tone:'error'});
    }finally{
      lock.current=false;setBusy(false);
    }
  }

  async function google(){
    if(lock.current)return;
    lock.current=true;setBusy(true);
    try{
      // Web redirects; persist before leaving. Native Android/iOS present the existing account chooser.
      if(Platform.OS==='web')await saveWelcome();
      const result=await signIn();
      if(result==='signed-in'){await saveWelcome();goHome()}
      else if(result==='cancelled')notify({title:'Sign-in cancelled',detail:'You can continue offline and sign in later.',tone:'info'});
    }catch(e){
      notify({title:'Sign in failed',detail:e instanceof Error?e.message:'Try again from your profile.',tone:'error'});
    }finally{
      lock.current=false;setBusy(false);
    }
  }

  if(!ready&&!error)return <Loading/>;
  if(error){
    return (
      <Screen>
        <BrandLockup large/>
        <ErrorBanner title="Could not open setup" message={error} onRetry={goHome} retryLabel="Back to home"/>
      </Screen>
    );
  }

  const isLast=page===SLIDES.length-1;

  return (
    <View style={{flex:1,backgroundColor:palette.bg}}>
      <LinearGradient
        colors={palette.gradient}
        locations={[0,0.35,0.72,1]}
        start={{x:0,y:0}}
        end={{x:1,y:1}}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={{flex:1}} edges={['top','left','right']}>
        <KeyboardAvoidingView
          style={{flex:1}}
          behavior={Platform.OS==='ios'?'padding':'height'}
          keyboardVerticalOffset={Platform.OS==='ios'?0:8}
        >
          {/* Top Header */}
          <View style={s.header}>
            <BrandLockup/>
            {router.canGoBack()?(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close getting started"
                onPress={goHome}
                style={[s.skipBtn,{backgroundColor:palette.circleBg,borderColor:palette.cardBorder}]}
              >
                <Text style={{fontSize:13,fontWeight:'700',color:palette.ink}}>Close</Text>
              </Pressable>
            ):!isLast?(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip intro"
                onPress={()=>jumpTo(SLIDES.length-1)}
                style={[s.skipBtn,{backgroundColor:palette.circleBg,borderColor:palette.cardBorder}]}
              >
                <Text style={{fontSize:13,fontWeight:'700',color:palette.sub}}>Skip</Text>
              </Pressable>
            ):(
              <View style={{width:56}}/>
            )}
          </View>

          {/* Swipeable Walkthrough */}
          <View style={{flex:1,justifyContent:'center'}}>
            <ScrollView
              ref={pagerRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              onMomentumScrollEnd={onScrollEnd}
              scrollEventThrottle={16}
              contentContainerStyle={{alignItems:'stretch'}}
              style={{flexGrow:0}}
            >
              {/* Slide 1: Hero Photo */}
              <View style={[s.slide,{width:slideWidth}]}>
                <ImageBackground
                  source={require('../../assets/onboarding-cricket.jpg')}
                  resizeMode="cover"
                  accessibilityLabel="Local cricket player batting at sunset"
                  imageStyle={{borderRadius:30}}
                  style={[s.heroImage,{height:slideHeight}]}
                >
                  <LinearGradient
                    colors={['rgba(24,14,40,0.08)','rgba(24,14,40,0.34)','rgba(20,11,34,0.92)']}
                    locations={[0,0.48,1]}
                    style={s.heroOverlay}
                  >
                    <View style={s.eyebrowPillLight}>
                      <View style={s.liveDot}/>
                      <Text style={s.eyebrowLight}>{SLIDES[0].eyebrow}</Text>
                    </View>
                    <Text accessibilityRole="header" style={s.heroTitle}>
                      {SLIDES[0].title}
                    </Text>
                    <Text style={s.heroSubtitle}>{SLIDES[0].subtitle}</Text>
                  </LinearGradient>
                </ImageBackground>
              </View>

              {/* Slide 2: Live Offline Scoring Preview */}
              <View style={[s.slide,{width:slideWidth}]}>
                <View style={[s.showcaseCard,{height:slideHeight,backgroundColor:cardSurface,borderColor:cardBorder}]}>
                  <View style={s.showcaseTopRow}>
                    <View style={[s.eyebrowPill,{backgroundColor:palette.accentSoft}]}>
                      <Ionicons name="flash" size={12} color={palette.accent}/>
                      <Text style={[s.eyebrowText,{color:palette.accent}]}>{SLIDES[1].eyebrow}</Text>
                    </View>
                    <View style={[s.statusPill,{backgroundColor:isDark?'#163325':'#E4F6EC'}]}>
                      <View style={{width:6,height:6,borderRadius:3,backgroundColor:palette.green}}/>
                      <Text style={{fontSize:11,fontWeight:'800',color:palette.green}}>Saved locally</Text>
                    </View>
                  </View>

                  <View style={[s.miniBoard,{backgroundColor:isDark?'#281B3B':'#F6EFFC',borderColor:cardBorder}]}>
                    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline'}}>
                      <View>
                        <Text style={{fontSize:12,fontWeight:'700',color:palette.sub}}>SAIDAPET XI</Text>
                        <Text style={{fontSize:34,fontFamily:'PlusJakartaSans_800ExtraBold',color:palette.ink,letterSpacing:-1}}>142/4</Text>
                      </View>
                      <View style={{alignItems:'flex-end'}}>
                        <Text style={{fontSize:12,fontWeight:'700',color:palette.sub}}>16.2 overs</Text>
                        <Text style={{fontSize:13,fontWeight:'800',color:palette.accent,marginTop:4}}>CRR 8.69</Text>
                      </View>
                    </View>
                    <View style={{height:1,backgroundColor:palette.divider}}/>
                    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
                      <Text style={{fontSize:11,fontWeight:'700',color:palette.sub}}>This over</Text>
                      <View style={{flexDirection:'row',gap:6}}>
                        {THIS_OVER_PREVIEW.map((b,idx)=>(
                          <View key={idx} style={[s.ballPill,{backgroundColor:b.bg}]}>
                            <Text style={{fontSize:11,fontWeight:'800',color:b.fg}}>{b.label}</Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>

                  <View style={{gap:6}}>
                    <Text style={[s.slideTitle,{color:palette.ink}]}>{SLIDES[1].title}</Text>
                    <Text style={[s.slideSubtitle,{color:palette.sub}]}>{SLIDES[1].subtitle}</Text>
                  </View>
                </View>
              </View>

              {/* Slide 3: Shared Matches & Career Preview */}
              <View style={[s.slide,{width:slideWidth}]}>
                <View style={[s.showcaseCard,{height:slideHeight,backgroundColor:cardSurface,borderColor:cardBorder}]}>
                  <View style={s.showcaseTopRow}>
                    <View style={[s.eyebrowPill,{backgroundColor:palette.accentSoft}]}>
                      <Ionicons name="trophy" size={12} color={palette.accent}/>
                      <Text style={[s.eyebrowText,{color:palette.accent}]}>{SLIDES[2].eyebrow}</Text>
                    </View>
                  </View>

                  <View style={{gap:10}}>
                    {[
                      {
                        icon:'qr-code-outline' as const,
                        title:'Match ID & PIN handover',
                        detail:'Pass scoring between team representatives securely.',
                      },
                      {
                        icon:'podium-outline' as const,
                        title:'Leagues & live NRR',
                        detail:'Fixtures, points table, playoffs, and shareable posters.',
                      },
                      {
                        icon:'stats-chart-outline' as const,
                        title:'Unified career profile',
                        detail:'Track batting, bowling, fielding, and milestones over time.',
                      },
                    ].map(item=>(
                      <View
                        key={item.title}
                        style={[s.featureRow,{backgroundColor:isDark?'#281B3B':'#F6EFFC',borderColor:cardBorder}]}
                      >
                        <View style={[s.featureIcon,{backgroundColor:palette.accentSoft}]}>
                          <Ionicons name={item.icon} size={19} color={palette.accent}/>
                        </View>
                        <View style={{flex:1,gap:2}}>
                          <Text style={{fontSize:14,fontWeight:'800',color:palette.ink}}>{item.title}</Text>
                          <Text style={{fontSize:12,lineHeight:17,color:palette.sub}}>{item.detail}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  <View style={{gap:6}}>
                    <Text style={[s.slideTitle,{color:palette.ink}]}>{SLIDES[2].title}</Text>
                    <Text style={[s.slideSubtitle,{color:palette.sub}]}>{SLIDES[2].subtitle}</Text>
                  </View>
                </View>
              </View>
            </ScrollView>

            {/* Pagination Dots + Next */}
            <View style={s.pagerControls}>
              <View style={{flexDirection:'row',alignItems:'center',gap:7}}>
                {SLIDES.map((sl,idx)=>(
                  <Pressable
                    key={sl.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Go to slide ${idx+1}`}
                    onPress={()=>jumpTo(idx)}
                    hitSlop={8}
                    style={[
                      s.dot,
                      {
                        width:idx===page?24:8,
                        backgroundColor:idx===page?palette.accent:(isDark?'#493563':'#D2BFE8'),
                      },
                    ]}
                  />
                ))}
              </View>
              {!isLast&&(
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next slide"
                  onPress={()=>jumpTo(page+1)}
                  style={[s.nextChip,{backgroundColor:palette.accentSoft}]}
                >
                  <Text style={{fontSize:12.5,fontWeight:'800',color:palette.accent}}>Next</Text>
                  <Ionicons name="arrow-forward" size={14} color={palette.accent}/>
                </Pressable>
              )}
            </View>
          </View>

          {/* Bottom Get Started Sheet */}
          <View
            style={[
              s.bottomSheet,
              {
                backgroundColor:sheetBg,
                borderColor:sheetBorder,
                paddingBottom:Math.max(18,bottom+10),
              },
            ]}
          >
            <View style={{gap:6}}>
              <Text style={{fontSize:17,fontFamily:'PlusJakartaSans_800ExtraBold',color:palette.ink,letterSpacing:-0.3}}>
                Let’s get started
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                maxLength={70}
                editable={!busy}
                placeholder="Your name (optional)"
                placeholderTextColor={palette.placeholder}
                autoCorrect={false}
                style={[
                  s.nameInput,
                  {
                    backgroundColor:palette.fieldBg,
                    borderColor:isDark?'#432F5C':'#DECFF0',
                    color:palette.ink,
                  },
                ]}
              />
            </View>

            <View style={{gap:9}}>
              {!session&&(
                <Action
                  label={signingIn?'Connecting…':'Continue with Google'}
                  icon="logo-google"
                  disabled={busy||loading||!configured||signingIn}
                  onPress={()=>void google()}
                />
              )}
              <Action
                label={session?'Continue to Pitchmate':'Continue offline'}
                icon={session?'arrow-forward':'phone-portrait-outline'}
                secondary={!session&&configured}
                disabled={busy||signingIn}
                onPress={()=>void continueLocal()}
              />
            </View>

            <Body muted>
              {session
                ?'Your local matches stay safe on this device.'
                :'No account needed for local scoring. Sign in anytime for teams & shared matches.'}
            </Body>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s=StyleSheet.create({
  header:{
    flexDirection:'row',
    alignItems:'center',
    justifyContent:'space-between',
    paddingHorizontal:18,
    paddingTop:8,
    paddingBottom:6,
  },
  skipBtn:{
    paddingHorizontal:14,
    paddingVertical:8,
    borderRadius:18,
    borderWidth:1,
  },
  slide:{
    paddingHorizontal:18,
    paddingVertical:6,
  },
  heroImage:{
    width:'100%',
    height:340,
    borderRadius:30,
    overflow:'hidden',
    justifyContent:'flex-end',
  },
  heroOverlay:{
    flex:1,
    padding:22,
    justifyContent:'flex-end',
    gap:10,
  },
  eyebrowPillLight:{
    alignSelf:'flex-start',
    flexDirection:'row',
    alignItems:'center',
    gap:6,
    paddingHorizontal:10,
    paddingVertical:5,
    borderRadius:20,
    backgroundColor:'rgba(255,255,255,0.18)',
  },
  liveDot:{
    width:6,
    height:6,
    borderRadius:3,
    backgroundColor:'#4ADE80',
  },
  eyebrowLight:{
    fontSize:10.5,
    fontWeight:'800',
    letterSpacing:0.9,
    color:'#FFFFFF',
  },
  heroTitle:{
    fontFamily:'PlusJakartaSans_800ExtraBold',
    color:'#FFFFFF',
    fontSize:31,
    lineHeight:37,
    letterSpacing:-1.1,
  },
  heroSubtitle:{
    color:'#EFE4FF',
    fontSize:13.5,
    lineHeight:20,
    maxWidth:290,
  },
  showcaseCard:{
    borderRadius:30,
    borderWidth:1,
    padding:18,
    justifyContent:'space-between',
    gap:10,
  },
  showcaseTopRow:{
    flexDirection:'row',
    alignItems:'center',
    justifyContent:'space-between',
  },
  eyebrowPill:{
    flexDirection:'row',
    alignItems:'center',
    gap:5,
    paddingHorizontal:10,
    paddingVertical:5,
    borderRadius:20,
  },
  eyebrowText:{
    fontSize:10.5,
    fontWeight:'800',
    letterSpacing:0.7,
  },
  statusPill:{
    flexDirection:'row',
    alignItems:'center',
    gap:5,
    paddingHorizontal:9,
    paddingVertical:4,
    borderRadius:20,
  },
  miniBoard:{
    borderRadius:20,
    borderWidth:1,
    padding:15,
    gap:12,
  },
  ballPill:{
    width:24,
    height:24,
    borderRadius:12,
    alignItems:'center',
    justifyContent:'center',
  },
  featureRow:{
    flexDirection:'row',
    alignItems:'center',
    gap:10,
    padding:10,
    borderRadius:15,
    borderWidth:1,
  },
  featureIcon:{
    width:36,
    height:36,
    borderRadius:12,
    alignItems:'center',
    justifyContent:'center',
  },
  slideTitle:{
    fontFamily:'PlusJakartaSans_800ExtraBold',
    fontSize:22,
    lineHeight:27,
    letterSpacing:-0.7,
  },
  slideSubtitle:{
    fontSize:13,
    lineHeight:19,
  },
  pagerControls:{
    flexDirection:'row',
    alignItems:'center',
    justifyContent:'space-between',
    paddingHorizontal:22,
    paddingTop:10,
    paddingBottom:12,
  },
  dot:{
    height:8,
    borderRadius:4,
  },
  nextChip:{
    flexDirection:'row',
    alignItems:'center',
    gap:4,
    paddingHorizontal:12,
    paddingVertical:7,
    borderRadius:16,
  },
  bottomSheet:{
    borderTopLeftRadius:30,
    borderTopRightRadius:30,
    borderTopWidth:1,
    borderLeftWidth:1,
    borderRightWidth:1,
    paddingHorizontal:20,
    paddingTop:18,
    gap:13,
  },
  nameInput:{
    height:48,
    borderRadius:15,
    borderWidth:1,
    paddingHorizontal:14,
    fontSize:15,
  },
});
