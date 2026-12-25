import {supabase} from './cloud';
export type NotificationCategory =
  | 'team'
  | 'registration'
  | 'fixture'
  | 'scoring'
  | 'announcement'
  | 'discipline'
  | 'award';

export type AppNotification = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  route?: string;
};

export async function loadNotifications(user:string):Promise<AppNotification[]>{
  if(!supabase) throw Error('Sign in to load updates.');
  const {data,error}=await supabase.from('tournament_notifications')
    .select('id,category,title,body,route,read,createdAt:created_at')
    .eq('user_id',user).order('created_at',{ascending:false}).limit(100);
  if(error) throw error;
  return data as AppNotification[];
}

export async function markNotificationRead(user:string,id?:string){
  if(!supabase) throw Error('Sign in to save changes.');
  let query=supabase.from('tournament_notifications').update({read:true}).eq('user_id',user).eq('read',false);
  if(id)query=query.eq('id',id);
  const {error}=await query;
  if(error)throw error;
  return loadNotifications(user);
}
