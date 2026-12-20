import {PixelRatio,Platform} from 'react-native';
import type Svg from 'react-native-svg';
import {Directory,File,Paths} from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Gallery from 'expo-media-library/legacy';
import {STORY} from './posters';

export function captureStory(svg:Svg):Promise<string>{
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(new Error('Image generation timed out. Please try again.')),15000);
  // iOS renders in points at the device's backing scale. Android/web use pixels.
  const scale=Platform.OS==='ios'?PixelRatio.get():1;
  try{svg.toDataURL(raw=>{clearTimeout(timeout);const data=raw?.replace(/^data:image\/png;base64,/,'').replace(/\s/g,'');if(!data||!data.startsWith('iVBOR'))reject(new Error('Could not render PNG.'));else resolve(data)}, {width:Math.round(STORY.width/scale),height:Math.round(STORY.height/scale)})}
  catch(error){clearTimeout(timeout);reject(error)}
 });
}
async function writeStory(base64:string,name:string){
 // Only share the image. No links, access codes, player account IDs or private profile data.
 const folder=new Directory(Paths.cache,'pitchmate-stories');
 if(!folder.exists)folder.create({idempotent:true,intermediates:true});
 // Bound the cache without deleting files that may still be used by a recent share target.
 for(const item of folder.list()){
  if(item instanceof File&&item.modificationTime&&Date.now()-item.modificationTime>86400000)try{item.delete()}catch{/* OS cache may already have removed it. */}
 }
 const file=new File(folder,name);
 file.create({overwrite:true});
 await file.write(base64,{encoding:'base64'});
 return file;
}
export async function shareStory(base64:string,name:string,mode:'share'|'save'){
 if(Platform.OS==='web'){
  const link=document.createElement('a');
  link.href='data:image/png;base64,'+base64;link.download=name;document.body.appendChild(link);link.click();link.remove();
  return 'downloaded' as const;
 }
 const file=await writeStory(base64,name);
 if(mode==='save'){
  // Expo’s legacy save API requires write permission below Android 13. No gallery reads.
  if(Platform.OS==='ios'||(Platform.OS==='android'&&Number(Platform.Version)<33)){
   const permission=await Gallery.requestPermissionsAsync(true,[]);
   if(!permission.granted)throw new Error('Allow Pitchmate to save images, or use Share image instead.');
  }
  await Gallery.saveToLibraryAsync(file.uri);
  return 'saved' as const;
 }
 if(!await Sharing.isAvailableAsync())throw new Error('Sharing is unavailable on this device. Try Save to gallery.');
 await Sharing.shareAsync(file.uri,{mimeType:'image/png',UTI:'public.png',dialogTitle:'Share Pitchmate story'});
 return 'shared' as const;
}
