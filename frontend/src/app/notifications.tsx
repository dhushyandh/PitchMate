import {useCapabilities} from '../lib/capabilities';
import {useOnPull} from '../components/Refresh';
import {useCloud} from '../lib/cloud';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  inboxFor,
  type AppNotification,
} from '../lib/notifications';
import { Back, Body, Card, Empty, Heading, Screen, s } from '../components/ui';
import { useTheme } from '../lib/theme';

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const iconFor = (cat: AppNotification['category']): React.ComponentProps<typeof Ionicons>['name'] => {
  switch (cat) {
    case 'team': return 'people-outline';
    case 'registration': return 'clipboard-outline';
    case 'fixture': return 'calendar-outline';
    case 'scoring': return 'swap-horizontal-outline';
    case 'announcement': return 'megaphone-outline';
    case 'discipline': return 'shield-outline';
    case 'award': return 'trophy-outline';
  }
};

export default function NotificationsScreen(){
 const user=useCloud().session?.user.id;
 return user?<Inbox key={user} user={user}/>:<Screen><Back title="Notifications"/><Body>Sign in to see updates.</Body></Screen>;
}
function Inbox({user}:{user:string}) {
  const [failed,setFailed]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const { palette } = useTheme();
  const [items, setItems] = useState<AppNotification[]>([]);

  const {isConnected}=useCapabilities();
  const inbox=useMemo(()=>inboxFor(user),[user]);
  const [loading,setLoading]=useState(true);
  const reload=useCallback(()=>setRefresh(n=>n+1),[]);
  useOnPull(reload);
  useFocusEffect(useCallback(()=>{
    void refresh;
    let alive=true;
    async function load(){
      try{
        const cache=await inbox.cached();
        if(!alive)return;
        setItems(cache);
        if(cache.length)setLoading(false);
        if(!isConnected)return;
        const next=await inbox.sync();
        if(alive){setItems(next);setFailed(false)}
      }catch{if(alive)setFailed(true)}
      finally{if(alive)setLoading(false)}
    }
    void load();
    return ()=>{alive=false};
  },[inbox,refresh,isConnected]));

  const unread = useMemo(() => items.filter((n) => !n.read).length, [items]);

  const grouped = useMemo(() => {
    const map = new Map<string, AppNotification[]>();
    for (const item of items) {
      const label = dayLabel(item.createdAt);
      const list = map.get(label) ?? [];
      list.push(item);
      map.set(label, list);
    }
    return [...map.entries()];
  }, [items]);

  async function readOne(item: AppNotification) {
    if (!item.read) {
      await mark(item.id)
    }
    if (isConnected && item.route && /^\/tournaments\/(public|manage|online)\?id=[a-f0-9-]{36}$/i.test(item.route)) {
      router.push(item.route as never);
    }
  }

  async function mark(id?:string) {
    try{setItems(await inbox.mark(id)); reload()}catch{setFailed(true)}
  }

  return (
    <Screen compact>
      <Back
        title="Notifications"
        right={
          unread > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => void mark()} hitSlop={8}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>Mark all read</Text>
            </Pressable>
          ) : undefined
        }
      />

      {!isConnected?<Body muted>Offline · Read updates will sync when you reconnect.</Body>:failed?
        <Pressable onPress={reload}><Body>Could not refresh. Tap to retry.</Body></Pressable>:null}
      {loading?<View style={{paddingVertical:48,alignItems:'center',justifyContent:'center'}}><ActivityIndicator size="large" color={palette.accent}/></View>:!items.length&&(!isConnected||failed)?<Body>No saved updates on this device.</Body>:items.length === 0 ? (
        <Empty
          title="All caught up"
          detail="Registration updates and announcements from followed tournaments appear here."
        />
      ) : (
        grouped.map(([label, list]) => (
          <View key={label} style={{ gap: 8 }}>
            <Heading>{label}</Heading>
            {list.map((item) => (
              <Pressable key={item.id} onPress={() => void readOne(item)}>
                <Card
                  style={{
                    gap: 6,
                    borderColor: item.read ? palette.cardBorder : palette.accent,
                  }}
                >
                  <View style={s.row}>
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: item.read ? palette.chipBg : palette.accentSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name={iconFor(item.category)} size={18} color={palette.accent} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={s.between}>
                        <Text
                          style={{
                            flex: 1,
                            fontSize: 14,
                            fontWeight: item.read ? '600' : '800',
                            color: palette.ink,
                          }}
                        >
                          {item.title}
                        </Text>
                        {!item.read && (
                          <View
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              backgroundColor: palette.accent,
                              marginLeft: 6,
                            }}
                          />
                        )}
                      </View>
                      <Body muted>{item.body}</Body>
                      <Text style={{ fontSize: 11, color: palette.sub }}>
                        {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        ))
      )}
    </Screen>
  );
}
