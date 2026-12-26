import {createInbox,type InboxState} from './inbox-store';
import {readPending,writePending} from './scoring-outbox';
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

async function loadNotifications(user:string):Promise<AppNotification[]>{
  if(!supabase) throw Error('Sign in to load updates.');
  const {data,error}=await supabase.from('tournament_notifications')
    .select('id,category,title,body,route,read,createdAt:created_at')
    .eq('user_id',user).order('created_at',{ascending:false}).limit(100);
  if(error) throw error;
  return data as AppNotification[];
}

export function inboxFor(user:string){
  const scope='pm-inbox:v1:'+user;
  return createInbox<AppNotification>({
    read:()=>readPending<InboxState<AppNotification>>(scope),
    save:state=>writePending(scope,state),
    fetchRows:()=>loadNotifications(user),
    async acknowledge(ids){
      if(!supabase)throw Error('Offline');
      const {error}=await supabase.from('tournament_notifications').update({read:true})
        .eq('user_id',user).in('id',ids);
      if(error)throw error;
    }
  });
}
