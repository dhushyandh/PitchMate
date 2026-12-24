import {useRef,useState} from 'react';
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
} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {router,useCanGoBack} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {BrandLockup} from '../components/Brand';
import {Action,Body,ErrorBanner,Loading,Screen} from '../components/ui';
import {useTheme} from '../lib/theme';
import {useFeedback} from '../components/Feedback';
import {useCloud} from '../lib/cloud';
import {useData} from '../lib/data';

const BENEFITS=[
  {icon:'flash-outline' as const,title:'Score offline',detail:'No internet needed'},
  {icon:'people-outline' as const,title:'Shared match',detail:'Live handover'},
  {icon:'stats-chart-outline' as const,title:'Career stats',detail:'Every innings'},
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
  const canGoBack=useCanGoBack();
  const lock=useRef(false);

  const name=draft??data.name;
  const compact=width<360||height<700;
  const heroHeight=Math.max(190,Math.min(310,Math.round(height*(compact?0.29:0.34))));
  const cardBg=isDark?'#1E142C':'#FFFFFF';
  const cardBorder=isDark?'#3C2A54':'#E6DAF4';

  const goHome=()=>{
    if(router.canGoBack())router.back();
    else router.replace('/(tabs)');
  };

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
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow:1,
              justifyContent:'space-between',
              paddingHorizontal:compact?14:20,
              paddingTop:compact?8:14,
              paddingBottom:Math.max(18,bottom+12),
              gap:compact?12:16,
              width:'100%',
              maxWidth:520,
              alignSelf:'center',
            }}
          >
            <View style={{gap:compact?12:15}}>
              {/* Header */}
              <View style={s.header}>
                <BrandLockup large={!compact}/>
                {canGoBack&&(
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close getting started"
                    onPress={goHome}
                    style={[s.closeBtn,{backgroundColor:palette.circleBg,borderColor:palette.cardBorder}]}
                  >
                    <Ionicons name="close" size={20} color={palette.ink}/>
                  </Pressable>
                )}
              </View>

              {/* Single Responsive Hero Image */}
              <ImageBackground
                source={require('../../assets/onboarding-cricket.jpg')}
                resizeMode="cover"
                accessibilityLabel="Local cricket player batting at sunset"
                imageStyle={{borderRadius:26}}
                style={[s.hero,{height:heroHeight}]}
              >
                <LinearGradient
                  colors={['rgba(24,14,40,0.06)','rgba(24,14,40,0.32)','rgba(20,11,34,0.92)']}
                  locations={[0,0.48,1]}
                  style={[s.heroOverlay,{padding:compact?16:20}]}
                >
                  <Text
                    accessibilityRole="header"
                    style={[s.heroTitle,{fontSize:compact?24:28,lineHeight:compact?29:34}]}
                  >
                    Your game.{'\n'}Your scorecard.
                  </Text>
                  <Text style={[s.heroSub,{fontSize:compact?12.5:13.5}]}>
                    Score every ball. Keep your cricket story.
                  </Text>
                </LinearGradient>
              </ImageBackground>

              {/* Compact Benefits Row */}
              <View style={{flexDirection:'row',gap:compact?6:8}}>
                {BENEFITS.map(b=>(
                  <View
                    key={b.title}
                    style={[
                      s.benefit,
                      {
                        backgroundColor:cardBg,
                        borderColor:cardBorder,
                        paddingVertical:compact?10:12,
                        paddingHorizontal:compact?6:8,
                      },
                    ]}
                  >
                    <Ionicons name={b.icon} size={compact?19:21} color={palette.accent}/>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={{fontSize:compact?11:12,fontWeight:'800',color:palette.ink,textAlign:'center'}}
                    >
                      {b.title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={{fontSize:compact?10:10.5,color:palette.sub,textAlign:'center'}}
                    >
                      {b.detail}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Simple Setup Card */}
            <View
              style={[
                s.card,
                {
                  backgroundColor:cardBg,
                  borderColor:cardBorder,
                  padding:compact?16:18,
                },
              ]}
            >
              <Text style={{fontSize:compact?18:20,fontFamily:'PlusJakartaSans_800ExtraBold',color:palette.ink,letterSpacing:-0.4}}>
                Let’s get started
              </Text>

              <View style={{gap:6}}>
                <Text style={{fontSize:12.5,fontWeight:'700',color:palette.ink}}>Your name (optional)</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  maxLength={70}
                  editable={!busy}
                  placeholder="Enter your name"
                  placeholderTextColor={palette.placeholder}
                  autoCorrect={false}
                  style={[
                    s.input,
                    {
                      backgroundColor:palette.fieldBg,
                      borderColor:isDark?'#432F5C':'#DECFF0',
                      color:palette.ink,
                    },
                  ]}
                />
              </View>

              <View style={{gap:9}}>
                {!session&&configured&&(
                  <Action
                    label={loading?'Checking account…':signingIn?'Connecting…':'Continue with Google'}
                    icon="logo-google"
                    disabled={busy||loading||signingIn}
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
                  :!configured?'Offline scoring is available. Google sign-in is unavailable in this build.'
                  :'No account needed for local scoring. Sign in anytime for teams and shared matches.'}
              </Body>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s=StyleSheet.create({
  header:{
    flexDirection:'row',
    alignItems:'center',
    justifyContent:'center',
    position:'relative',
    minHeight:48,
  },
  closeBtn:{
    position:'absolute',
    right:0,
    width:38,
    height:38,
    borderRadius:19,
    borderWidth:1,
    alignItems:'center',
    justifyContent:'center',
  },
  hero:{
    width:'100%',
    borderRadius:26,
    overflow:'hidden',
    justifyContent:'flex-end',
  },
  heroOverlay:{
    flex:1,
    justifyContent:'flex-end',
    gap:6,
  },
  heroTitle:{
    fontFamily:'PlusJakartaSans_800ExtraBold',
    color:'#FFFFFF',
    letterSpacing:-0.9,
  },
  heroSub:{
    color:'#F0E4FF',
    lineHeight:19,
    maxWidth:280,
  },
  benefit:{
    flex:1,
    borderWidth:1,
    borderRadius:18,
    alignItems:'center',
    gap:4,
  },
  card:{
    borderWidth:1,
    borderRadius:26,
    gap:12,
  },
  input:{
    height:48,
    borderRadius:15,
    borderWidth:1,
    paddingHorizontal:14,
    fontSize:15,
  },
});
