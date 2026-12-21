import {useState} from "react";
import {View,Text,Pressable} from 'react-native';
import {s,colors} from './ui';
type Role='captain'|'keeper';
export function RoleLegend(){return <Text style={{color:colors.sub,fontSize:13,lineHeight:19}}>C · Captain     WK · Wicketkeeper</Text>}
export function SquadRoles({name,captain,keeper,onChange,disabled}:{name:string;captain?:string;keeper?:string;onChange?:(role:Role,remove:boolean)=>void;disabled?:boolean}){
 return <View style={{flexDirection:'row'}}>{(['captain','keeper'] as const).map(role=>{
  const selected=(role==='captain'?captain:keeper)===name;
  if(!selected&&!onChange)return null;
  const tint=role==='captain'?'#6634AA':'#036E70';
  return <Pressable key={role} accessibilityRole="button" accessibilityLabel={(role==='captain'?'Captain':'Wicketkeeper')+' '+name} accessibilityState={{selected}} disabled={!onChange||disabled} onPress={()=>onChange?.(role,selected)} style={{width:44,height:44,justifyContent:'center',alignItems:'center'}}>
    <View style={{width:34,height:34,borderRadius:17,backgroundColor:selected?tint:'#FFF9',borderWidth:1,borderColor:selected?tint:'#D9CDE4',alignItems:'center',justifyContent:'center'}}><Text style={[s.label,{fontSize:12,color:selected?'white':colors.sub}]}>{role==='captain'?'C':'WK'}</Text></View>
  </Pressable>
 })}</View>
}
export function DeleteSquad({name,onDelete,busy}:{name:string;onDelete:()=>void;busy:boolean}){
 const [open,setOpen]=useState(false);
 return <View style={{gap:10,alignItems:'center',padding:10}}>
 {open&&<Text style={[s.body,{textAlign:'center'}]}>Delete {name} and its roster? This cannot be undone. Past scorecards stay available.</Text>}
 <View style={s.row}>{open&&<Pressable disabled={busy} onPress={()=>setOpen(false)} style={{padding:12}}><Text style={s.label}>Cancel</Text></Pressable>}
 <Pressable accessibilityRole="button" disabled={busy} onPress={()=>open?onDelete():setOpen(true)} style={{backgroundColor:open?'#A92D50':'#FFF9',borderRadius:22,padding:14}}><Text style={[s.label,{color:open?'white':'#A92D50'}]}>{open?'Confirm deletion':'Delete team'}</Text></Pressable></View>
 </View>
}
