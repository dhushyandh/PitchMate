import {Image,Text,View} from 'react-native';
import {useTheme} from '../lib/theme';

export const BRAND={name:'Pitchmate',tagline:'Every ball. Every story.',ink:'#21172D',lavender:'#D9B8FF',pink:'#F2D7F2'};
export function BrandLockup({large=false}:{large?:boolean}){
 const {palette,isDark}=useTheme();
 return (
  <View style={{flexDirection:'row',alignItems:'center',gap:large?12:9}}>
   <Image source={require('../../assets/icon.png')} accessibilityIgnoresInvertColors style={{width:large?65:40,height:large?65:40,borderRadius:large?20:13}}/>
   <View>
    <Text style={{color:isDark?'#FFFFFF':palette.ink,fontSize:large?32:23,fontFamily:'PlusJakartaSans_800ExtraBold',letterSpacing:-1.25}}>
     pitchmate<Text style={{color:isDark?'#D9B8FF':'#B37AE6'}}>.</Text>
    </Text>
    {large&&<Text style={{color:isDark?'#E4D5F5':palette.sub,fontSize:13,fontFamily:'PlusJakartaSans_600SemiBold'}}>{BRAND.tagline}</Text>}
   </View>
  </View>
 );
}
