import Svg,{Circle,G,Path} from 'react-native-svg';
import {BRAND_MARK as M} from '../lib/brand-mark';

export function BrandMarkPaths({light=false}:{light?:boolean}){
 const main=light?M.background:M.white;
 const bg=light?'#F8F1FF':M.background;
 return <G>{M.stumps.map((d,n)=><Path key={n} d={d} fill={main}/>)}<Path d={M.trail} fill={M.lavender} stroke={bg} strokeWidth="2" strokeLinejoin="round"/><Circle {...M.ball} fill={main}/><Path d={M.seams} stroke={bg} strokeWidth="1.75" strokeLinecap="round" fill="none"/></G>;
}
export function BrandMark({size=40,light=false}:{size?:number;light?:boolean}){
 return <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Pitchmate cricket motion logo"><BrandMarkPaths light={light}/></Svg>
}
