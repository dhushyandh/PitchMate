import {useState} from "react";
import {View,Text,Pressable} from 'react-native';
import {s} from './ui';
import {useTheme} from '../lib/theme';
type Role='captain'|'keeper';
export function RoleLegend(){const {palette}=useTheme();return <Text style={{color:palette.sub,fontSize:13,lineHeight:19}}>C · Captain     WK · Wicketkeeper</Text>}
export function SquadRoles({name,captain,keeper,onChange,disabled}:{name:string;captain?:string;keeper?:string;onChange?:(role:Role,remove:boolean)=>void;disabled?:boolean}){
 const {palette}=useTheme();
 return <View style={{flexDirection:'row'}}>{(['captain','keeper'] as const).map(role=>{
  const selected=(role==='captain'?captain:keeper)===name;
  if(!selected&&!onChange)return null;
  const tint=role==='captain'?'#6634AA':'#036E70';
  return <Pressable key={role} accessibilityRole="button" accessibilityLabel={(role==='captain'?'Captain':'Wicketkeeper')+' '+name} accessibilityState={{selected}} disabled={!onChange||disabled} onPress={()=>onChange?.(role,selected)} style={{width:44,height:44,justifyContent:'center',alignItems:'center'}}>
    <View style={{width:34,height:34,borderRadius:17,backgroundColor:selected?tint:palette.chipBg,borderWidth:1,borderColor:selected?tint:palette.cardBorder,alignItems:'center',justifyContent:'center'}}><Text style={[s.label,{fontSize:12,color:selected?'white':palette.sub}]}>{role==='captain'?'C':'WK'}</Text></View>
  </Pressable>
 })}</View>
}
export function DeleteSquad({name,onDelete,busy}:{name:string;onDelete:()=>void;busy:boolean}){
 const {palette}=useTheme();
 const [open,setOpen]=useState(false);
 return <View style={{gap:10,alignItems:'center',padding:10}}>
 {open&&<Text style={[s.body,{color:palette.ink,textAlign:'center'}]}>Delete {name} and its roster? This cannot be undone. Past scorecards stay available.</Text>}
 <View style={s.row}>{open&&<Pressable disabled={busy} onPress={()=>setOpen(false)} style={{padding:12}}><Text style={[s.label,{color:palette.ink}]}>Cancel</Text></Pressable>}
 <Pressable accessibilityRole="button" disabled={busy} onPress={()=>open?onDelete():setOpen(true)} style={{backgroundColor:open?palette.pink:palette.chipBg,borderColor:open?palette.pink:palette.cardBorder,borderWidth:1,borderRadius:22,padding:14}}><Text style={[s.label,{color:open?'white':palette.pink}]}>{open?'Confirm deletion':'Delete team'}</Text></Pressable></View>
 </View>
}
