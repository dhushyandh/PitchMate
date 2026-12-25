import {useState} from "react";
import {View,Text,Pressable} from 'react-native';
import {s} from './ui';
import {useTheme} from '../lib/theme';
type Role='captain'|'vice-captain'|'keeper';
export function RoleLegend(){const {palette}=useTheme();return <Text style={{color:palette.sub,fontSize:12.5,lineHeight:19}}>C · Captain    VC · Vice-captain    WK · Wicketkeeper</Text>}
export function SquadRoles({name,captain,viceCaptain,keeper,onChange,disabled}:{name:string;captain?:string;viceCaptain?:string;keeper?:string;onChange?:(role:Role,remove:boolean)=>void;disabled?:boolean}){
 const {palette}=useTheme();
 const defs:{role:Role;label:string;title:string;tint:string;selected:boolean}[]=[
  {role:'captain',label:'C',title:'Captain',tint:'#6634AA',selected:captain===name},
  {role:'vice-captain',label:'VC',title:'Vice-captain',tint:'#4B5FC4',selected:viceCaptain===name},
  {role:'keeper',label:'WK',title:'Wicketkeeper',tint:'#036E70',selected:keeper===name},
 ];
 return <View style={{flexDirection:'row',alignItems:'center'}}>{defs.map(d=>{
  if(!d.selected&&!onChange)return null;
  if(d.role==='vice-captain'&&!d.selected&&!onChange)return null;
  return <Pressable key={d.role} accessibilityRole="button" accessibilityLabel={d.title+' '+name} accessibilityState={{selected:d.selected}} disabled={!onChange||disabled} onPress={()=>onChange?.(d.role,d.selected)} style={{width:38,height:40,justifyContent:'center',alignItems:'center'}}>
    <View style={{minWidth:30,height:30,paddingHorizontal:4,borderRadius:15,backgroundColor:d.selected?d.tint:palette.chipBg,borderWidth:1,borderColor:d.selected?d.tint:palette.cardBorder,alignItems:'center',justifyContent:'center'}}><Text style={[s.label,{fontSize:10.5,color:d.selected?'white':palette.sub}]}>{d.label}</Text></View>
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
