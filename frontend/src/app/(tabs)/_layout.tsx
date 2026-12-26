import {useEffect,useMemo,useRef,useState} from 'react';
import {Keyboard,Pressable,View} from 'react-native';
import {usePathname} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg,{Circle,Line,Path,Rect} from 'react-native-svg';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TabClearance} from '../../components/ui';
import {TabPager,type TabPagerHandle} from '../../components/TabPager';
import {useTheme} from '../../lib/theme';
import HomeScreen from './index';
import MatchesScreen from './matches';
import TeamsScreen from './teams';
import ProfileScreen from './profile';

const MAIN_TABS=[
  {name:'index',route:'/',title:'Home'},
  {name:'matches',route:'/matches',title:'Matches'},
  {name:'teams',route:'/teams',title:'Teams'},
] as const;

const ALL_ROUTES=[...MAIN_TABS,{name:'profile',route:'/profile',title:'Profile'}] as const;

function BatBallIcon({color,filled,size=26}:{color:string;filled:boolean;size?:number}){
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28" fill="none">
      {/* Bat blade angled 45deg from bottom-left to top-right */}
      <Rect
        x="4.5"
        y="12.5"
        width="12.5"
        height="5.2"
        rx="1.8"
        transform="rotate(-45 10.75 15.1)"
        fill={filled?color:'none'}
        stroke={color}
        strokeWidth={filled?0:2}
      />
      {/* Bat handle */}
      <Line
        x1="15.4"
        y1="10.4"
        x2="21.5"
        y2="4.3"
        stroke={color}
        strokeWidth={filled?2.4:2}
        strokeLinecap="round"
      />
      {/* Cricket ball */}
      <Circle
        cx="19.8"
        cy="19.8"
        r="3.2"
        fill={filled?color:'none'}
        stroke={color}
        strokeWidth={filled?0:2}
      />
    </Svg>
  );
}

function NavIcon({name,color,focused}:{name:'index'|'matches'|'teams'|'profile';color:string;focused:boolean}){
  if(name==='matches')return <BatBallIcon color={color} filled={focused} size={27}/>;
  if(name==='index'){
    return (
      <Svg width={25} height={25} viewBox="0 0 24 24" fill="none">
        <Path
          d="M3.5 10.5L12 3.5l8.5 7V19a1.8 1.8 0 0 1-1.8 1.8h-4.2v-5a1.5 1.5 0 0 0-1.5-1.5h-2a1.5 1.5 0 0 0-1.5 1.5v5H5.3A1.8 1.8 0 0 1 3.5 19v-8.5z"
          stroke={color}
          strokeWidth={1.9}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if(name==='teams'){
    return <Ionicons name="people-outline" color={color} size={26}/>;
  }
  return <Ionicons name="person-outline" color={color} size={25}/>;
}

export default function TabLayout(){
  const insets=useSafeAreaInsets();
  const {palette,isDark}=useTheme();
  const pathname=usePathname();
  const pagerRef=useRef<TabPagerHandle>(null);

  const routeIndex=useMemo(()=>{
    const idx=ALL_ROUTES.findIndex(t=>pathname===t.route||(t.name!=='index'&&pathname.startsWith(t.route)));
    return idx>=0?idx:0;
  },[pathname]);

  const [activeIndex,setActiveIndex]=useState(routeIndex);
  const [keyboardOpen,setKeyboardOpen]=useState(false);
  const lastPathnameRef=useRef(pathname);

  // Sync pager ONLY when navigating directly to an explicit non-home tab route
  // (e.g. router.push('/(tabs)/profile') or router.push('/(tabs)/teams')).
  // Returning from a stacked screen like /settings or /player-editor keeps the
  // user on whichever tab they actually opened it from (even if pathname is '/').
  useEffect(()=>{
    if(pathname===lastPathnameRef.current)return;
    const prev=lastPathnameRef.current;
    lastPathnameRef.current=pathname;
    if(routeIndex>0){
      const isTabRoute=ALL_ROUTES.some(t=>t.name!=='index'&&(pathname===t.route||pathname.startsWith(t.route)));
      if(isTabRoute){
        pagerRef.current?.setPage(routeIndex);
        if(prev!==pathname){
          // Defer state update so it never triggers a synchronous render cascade.
          const id=requestAnimationFrame(()=>setActiveIndex(routeIndex));
          return()=>cancelAnimationFrame(id);
        }
      }
    }
  },[pathname,routeIndex]);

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

  // Exact match to the approved floating pill + detached profile circle design.
  const barBg=isDark?'#2D2136':'#1E1624';
  const barBorder=isDark?'#3F304B':'#2B2034';
  const activeCircle='#E1BFFF';
  const activeIconColor='#1E1624';
  const inactiveIconColor='#FFFFFF';
  const barHeight=68;
  const barBottom=Math.max(insets.bottom,8)+10;
  const activeSize=50;

  return (
    <View style={{flex:1,backgroundColor:palette.bg}}>
      <TabClearance.Provider value={keyboardOpen?0:barBottom+barHeight}>
      <TabPager
        ref={pagerRef}
        initialPage={routeIndex}
        onPageSelected={setActiveIndex}
        pages={pages}
      />

      </TabClearance.Provider>
      {!keyboardOpen&&(
        <View
          style={{
            position:'absolute',
            bottom:barBottom,
            left:14,
            right:14,
            flexDirection:'row',
            alignItems:'center',
            gap:10
          }}
        >
          {/* Main 3-tab floating pill: Home, Matches, Teams */}
          <View
            style={{
              flex:1,
              height:barHeight,
              borderRadius:barHeight/2,
              paddingHorizontal:10,
              flexDirection:'row',
              alignItems:'center',
              justifyContent:'space-around',
              backgroundColor:barBg,
              borderWidth:1,
              borderColor:barBorder,
              shadowColor:'#0A0414',
              shadowOpacity:isDark?.45:.28,
              shadowRadius:16,
              shadowOffset:{width:0,height:6},
              elevation:8
            }}
          >
            {MAIN_TABS.map((t,index)=>{
              const focused=activeIndex===index;
              return (
                <Pressable
                  key={t.name}
                  accessibilityRole="tab"
                  accessibilityLabel={t.title}
                  accessibilityState={{selected:focused}}
                  onPress={()=>selectTab(index)}
                  android_ripple={{color:'#E1BFFF26',borderless:true,radius:activeSize/2}}
                  style={({pressed})=>({
                    width:activeSize,
                    height:activeSize,
                    borderRadius:activeSize/2,
                    overflow:'hidden',
                    backgroundColor:focused?activeCircle:pressed?'#FFFFFF18':'transparent',
                    alignItems:'center',
                    justifyContent:'center'
                  })}
                >
                  <NavIcon
                    name={t.name}
                    focused={focused}
                    color={focused?activeIconColor:inactiveIconColor}
                  />
                </Pressable>
              );
            })}
          </View>

          {/* Detached floating Profile circle */}
          <View
            style={{
              width:barHeight,
              height:barHeight,
              borderRadius:barHeight/2,
              backgroundColor:barBg,
              shadowColor:'#0A0414',
              shadowOpacity:isDark?.45:.28,
              shadowRadius:16,
              shadowOffset:{width:0,height:6},
              elevation:8
            }}
          >
            <Pressable
              accessibilityRole="tab"
              accessibilityLabel="Profile"
              accessibilityState={{selected:activeIndex===3}}
              onPress={()=>selectTab(3)}
              android_ripple={{color:'#E1BFFF26',borderless:true,radius:barHeight/2}}
              style={({pressed})=>({
                width:barHeight,
                height:barHeight,
                borderRadius:barHeight/2,
                overflow:'hidden',
                backgroundColor:barBg,
                borderWidth:1,
                borderColor:barBorder,
                alignItems:'center',
                justifyContent:'center',
                opacity:pressed?.9:1
              })}
            >
              <View
                pointerEvents="none"
                style={{
                  width:activeSize,
                  height:activeSize,
                  borderRadius:activeSize/2,
                  overflow:'hidden',
                  backgroundColor:activeIndex===3?activeCircle:'transparent',
                  alignItems:'center',
                  justifyContent:'center'
                }}
              >
                <NavIcon
                  name="profile"
                  focused={activeIndex===3}
                  color={activeIndex===3?activeIconColor:inactiveIconColor}
                />
              </View>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}
