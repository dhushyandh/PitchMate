import {useEffect,useMemo,useRef,useState} from 'react';
import {Keyboard,Pressable,Text,View} from 'react-native';
import {usePathname} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TabPager,type TabPagerHandle} from '../../components/TabPager';
import {useTheme} from '../../lib/theme';
import HomeScreen from './index';
import MatchesScreen from './matches';
import TeamsScreen from './teams';
import ProfileScreen from './profile';

const tabs=[
  {name:'index',route:'/',title:'Home',icon:'home-outline',active:'home'},
  {name:'matches',route:'/matches',title:'Matches',icon:'clipboard-outline',active:'clipboard'},
  {name:'teams',route:'/teams',title:'Teams',icon:'people-outline',active:'people'},
  {name:'profile',route:'/profile',title:'Profile',icon:'person-circle-outline',active:'person-circle'}
] as const;

export default function TabLayout(){
  const insets=useSafeAreaInsets();
  const {palette}=useTheme();
  const pathname=usePathname();
  const pagerRef=useRef<TabPagerHandle>(null);

  const routeIndex=useMemo(()=>{
    const idx=tabs.findIndex(t=>pathname===t.route||(t.name!=='index'&&pathname.startsWith(t.route)));
    return idx>=0?idx:0;
  },[pathname]);

  const [activeIndex,setActiveIndex]=useState(routeIndex);
  const [keyboardOpen,setKeyboardOpen]=useState(false);

  // Sync pager when another screen navigates directly to a tab route (e.g. /(tabs)/profile).
  useEffect(()=>{
    if(routeIndex!==activeIndex&&pathname!=='/'){
      pagerRef.current?.setPage(routeIndex);
    }
  },[routeIndex,pathname,activeIndex]);

  useEffect(()=>{
    const show=Keyboard.addListener('keyboardDidShow',()=>setKeyboardOpen(true));
    const hide=Keyboard.addListener('keyboardDidHide',()=>setKeyboardOpen(false));
    return()=>{show.remove();hide.remove()};
  },[]);

  const pages=useMemo(()=>[
    {key:'index',element:<HomeScreen/>},
    {key:'matches',element:<MatchesScreen/>},
    {key:'teams',element:<TeamsScreen/>},
    {key:'profile',element:<ProfileScreen/>}
  ],[]);

  function selectTab(index:number){
    setActiveIndex(index);
    pagerRef.current?.setPage(index);
  }

  return (
    <View style={{flex:1,backgroundColor:palette.bg}}>
      <TabPager
        ref={pagerRef}
        initialPage={routeIndex}
        onPageSelected={setActiveIndex}
        pages={pages}
      />

      {!keyboardOpen&&(
        <View
          style={{
            position:'absolute',
            bottom:Math.max(insets.bottom,8)+8,
            left:12,
            right:12,
            borderRadius:27,
            height:72,
            padding:6,
            flexDirection:'row',
            alignItems:'center',
            backgroundColor:palette.navBg,
            borderWidth:1,
            borderColor:palette.navBorder,
            shadowColor:'#0A0414',
            shadowOpacity:.3,
            shadowRadius:16,
            shadowOffset:{width:0,height:5},
            elevation:6
          }}
        >
          {tabs.map((t,index)=>{
            const focused=activeIndex===index;
            return (
              <Pressable
                key={t.name}
                accessibilityRole="tab"
                accessibilityLabel={t.title}
                accessibilityState={{selected:focused}}
                onPress={()=>selectTab(index)}
                style={{
                  flex:1,
                  height:57,
                  borderRadius:18,
                  backgroundColor:focused?palette.navActiveBg:'transparent',
                  alignItems:'center',
                  justifyContent:'center',
                  gap:4
                }}
              >
                <Ionicons
                  name={focused?t.active:t.icon}
                  color={focused?palette.navActive:palette.navInactive}
                  size={23}
                />
                <Text
                  style={{
                    fontSize:10.5,
                    fontWeight:focused?'800':'600',
                    color:focused?palette.navActive:palette.navInactive
                  }}
                >
                  {t.title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
