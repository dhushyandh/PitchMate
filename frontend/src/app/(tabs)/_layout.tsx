import {Tabs} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {View,Text} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
const DARK='#17111F',ACTIVE='#D9B8FF',INACTIVE='#DFD5E6';
const tabs=[{name:'index',title:'Home',icon:'home-outline',active:'home'},{name:'matches',title:'Matches',icon:'clipboard-outline',active:'clipboard'},{name:'teams',title:'Teams',icon:'people-outline',active:'people'},{name:'profile',title:'Profile',icon:'person-circle-outline',active:'person-circle'}] as const;
export default function TabLayout(){
 const insets=useSafeAreaInsets();
 return <Tabs safeAreaInsets={{bottom:0}} screenOptions={{headerShown:false,tabBarShowLabel:false,tabBarHideOnKeyboard:true,tabBarActiveTintColor:ACTIVE,tabBarInactiveTintColor:INACTIVE,tabBarStyle:{position:'absolute',bottom:Math.max(insets.bottom,8)+8,left:12,right:12,borderRadius:27,height:72,padding:6,backgroundColor:DARK,borderTopWidth:0,borderWidth:1,borderColor:'#403047',shadowColor:'#23152D',shadowOpacity:.24,shadowRadius:16,shadowOffset:{width:0,height:5},elevation:6},tabBarItemStyle:{padding:0,margin:0,borderRadius:20},tabBarIconStyle:{width:'100%',height:'100%'}}}>{tabs.map(t=><Tabs.Screen key={t.name} name={t.name} options={{title:t.title,tabBarAccessibilityLabel:t.title,tabBarIcon:({focused})=><View style={{width:'100%',minWidth:58,height:57,borderRadius:18,backgroundColor:focused?'#392847':'transparent',alignItems:'center',justifyContent:'center',gap:4}}><Ionicons name={focused?t.active:t.icon} color={focused?ACTIVE:INACTIVE} size={23}/><Text style={{fontSize:10.5,fontWeight:focused?'800':'600',color:focused?ACTIVE:INACTIVE}}>{t.title}</Text></View>}}/>)}</Tabs>;
}
