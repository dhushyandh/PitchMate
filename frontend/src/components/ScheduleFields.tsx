import {useMemo,useState} from 'react';
import {Modal,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {useTheme} from '../lib/theme';
import {Action,s} from './ui';

/** Auto-formats numeric input into YYYY-MM-DD as the user types. */
export function formatDateInput(raw:string,prev=''):string{
  const digits=raw.replace(/\D/g,'').slice(0,8);
  const deleting=raw.length<prev.length;
  if(digits.length<=4){
    return !deleting&&digits.length===4?digits+'-':digits;
  }
  if(digits.length<=6){
    const base=digits.slice(0,4)+'-'+digits.slice(4);
    return !deleting&&digits.length===6?base+'-':base;
  }
  return digits.slice(0,4)+'-'+digits.slice(4,6)+'-'+digits.slice(6,8);
}

/** Auto-formats numeric input into 24-hour HH:mm as the user types. */
export function formatTimeInput(raw:string,prev=''):string{
  const digits=raw.replace(/\D/g,'').slice(0,4);
  const deleting=raw.length<prev.length;
  if(digits.length<=2){
    return !deleting&&digits.length===2?digits+':':digits;
  }
  return digits.slice(0,2)+':'+digits.slice(2,4);
}

const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const WEEKDAYS=['Su','Mo','Tu','We','Th','Fr','Sa'];
const TIME_PRESETS=['06:00','07:00','08:30','09:30','14:00','15:30','16:30','18:00','19:30'];

function pad(n:number){return String(n).padStart(2,'0')}
function toIso(y:number,m:number,d:number){return `${y}-${pad(m+1)}-${pad(d)}`}

function parseIso(value:string):{y:number;m:number;d:number}|null{
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if(!match)return null;
  const y=Number(match[1]),m=Number(match[2])-1,d=Number(match[3]);
  const dt=new Date(y,m,d);
  if(dt.getFullYear()!==y||dt.getMonth()!==m||dt.getDate()!==d)return null;
  return {y,m,d};
}

function parseTime(value:string):{h:number;min:number}|null{
  const match=/^(\d{2}):(\d{2})$/.exec(value.trim());
  if(!match)return null;
  const h=Number(match[1]),min=Number(match[2]);
  if(h<0||h>23||min<0||min>59)return null;
  return {h,min};
}

export function DateField({
  label='Date (optional)',
  value,
  onChangeText,
}:{
  label?:string;
  value:string;
  onChangeText:(next:string)=>void;
}){
  const {palette,isDark}=useTheme();
  const [open,setOpen]=useState(false);
  const now=useMemo(()=>new Date(),[]);
  const parsed=parseIso(value);
  const [viewYear,setViewYear]=useState(parsed?.y??now.getFullYear());
  const [viewMonth,setViewMonth]=useState(parsed?.m??now.getMonth());

  function openCalendar(){
    const current=parseIso(value);
    setViewYear(current?.y??now.getFullYear());
    setViewMonth(current?.m??now.getMonth());
    setOpen(true);
  }

  function shiftMonth(delta:number){
    const d=new Date(viewYear,viewMonth+delta,1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }

  const firstDay=new Date(viewYear,viewMonth,1).getDay();
  const daysInMonth=new Date(viewYear,viewMonth+1,0).getDate();
  const todayIso=toIso(now.getFullYear(),now.getMonth(),now.getDate());
  const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
  const tomorrowIso=toIso(tomorrow.getFullYear(),tomorrow.getMonth(),tomorrow.getDate());

  const cells:(number|null)[]=[];
  for(let i=0;i<firstDay;i++)cells.push(null);
  for(let d=1;d<=daysInMonth;d++)cells.push(d);
  while(cells.length%7!==0)cells.push(null);

  return (
    <View style={{gap:6}}>
      <Text style={[s.label,{color:palette.ink}]}>{label}</Text>
      <View
        style={{
          flexDirection:'row',
          alignItems:'center',
          backgroundColor:palette.fieldBg,
          borderColor:palette.fieldBorder,
          borderWidth:1,
          borderRadius:16,
          paddingLeft:14,
          paddingRight:6,
          minHeight:50,
        }}
      >
        <TextInput
          value={value}
          onChangeText={t=>onChangeText(formatDateInput(t,value))}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={palette.placeholder}
          keyboardType="number-pad"
          maxLength={10}
          style={{flex:1,minWidth:0,width:0,color:palette.ink,fontSize:15,paddingVertical:11}}
        />
        {value.length>0&&(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear date"
            onPress={()=>onChangeText('')}
            style={{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center'}}
          >
            <Ionicons name="close-circle" size={18} color={palette.sub}/>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open calendar"
          onPress={openCalendar}
          style={{
            width:38,
            height:38,
            borderRadius:13,
            backgroundColor:palette.accentSoft,
            alignItems:'center',
            justifyContent:'center',
          }}
        >
          <Ionicons name="calendar-outline" size={20} color={palette.accent}/>
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)} accessibilityViewIsModal>
        <View style={{flex:1,backgroundColor:'#0D0716A8',justifyContent:'center',padding:18}}>
          <View
            style={{
              backgroundColor:isDark?'#1E142C':'#FBF6FF',
              borderColor:palette.cardBorder,
              borderWidth:1,
              borderRadius:26,
              padding:16,
              gap:14,
            }}
          >
            <View style={s.between}>
              <Text style={{fontSize:17,fontWeight:'800',color:palette.ink}}>Select match date</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close calendar"
                onPress={()=>setOpen(false)}
                style={{width:36,height:36,borderRadius:18,backgroundColor:palette.chipBg,alignItems:'center',justifyContent:'center'}}
              >
                <Ionicons name="close" size={20} color={palette.ink}/>
              </Pressable>
            </View>

            <View style={{flexDirection:'row',gap:8}}>
              {[
                {label:'Today',iso:todayIso},
                {label:'Tomorrow',iso:tomorrowIso},
              ].map(q=>(
                <Pressable
                  key={q.label}
                  accessibilityRole="button"
                  onPress={()=>{onChangeText(q.iso);setOpen(false)}}
                  style={{
                    flex:1,
                    paddingVertical:9,
                    borderRadius:14,
                    backgroundColor:value===q.iso?palette.accent:palette.chipBg,
                    borderWidth:1,
                    borderColor:value===q.iso?palette.accent:palette.cardBorder,
                    alignItems:'center',
                  }}
                >
                  <Text style={{fontSize:13,fontWeight:'700',color:value===q.iso?'#FFFFFF':palette.ink}}>{q.label}</Text>
                </Pressable>
              ))}
            </View>

            <View style={s.between}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={()=>shiftMonth(-1)}
                style={{width:38,height:38,borderRadius:14,backgroundColor:palette.chipBg,alignItems:'center',justifyContent:'center'}}
              >
                <Ionicons name="chevron-back" size={20} color={palette.ink}/>
              </Pressable>
              <Text style={{fontSize:15,fontWeight:'800',color:palette.ink}}>
                {MONTHS[viewMonth]} {viewYear}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={()=>shiftMonth(1)}
                style={{width:38,height:38,borderRadius:14,backgroundColor:palette.chipBg,alignItems:'center',justifyContent:'center'}}
              >
                <Ionicons name="chevron-forward" size={20} color={palette.ink}/>
              </Pressable>
            </View>

            <View style={{flexDirection:'row'}}>
              {WEEKDAYS.map(w=>(
                <Text key={w} style={{flex:1,textAlign:'center',fontSize:12,fontWeight:'700',color:palette.sub}}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={{gap:4}}>
              {Array.from({length:cells.length/7},(_,row)=>(
                <View key={row} style={{flexDirection:'row'}}>
                  {cells.slice(row*7,row*7+7).map((day,col)=>{
                    if(day===null)return <View key={col} style={{flex:1,height:40}}/>;
                    const iso=toIso(viewYear,viewMonth,day);
                    const selected=iso===value;
                    const isToday=iso===todayIso;
                    return (
                      <Pressable
                        key={col}
                        accessibilityRole="button"
                        accessibilityLabel={iso}
                        onPress={()=>{onChangeText(iso);setOpen(false)}}
                        style={{
                          flex:1,
                          height:40,
                          alignItems:'center',
                          justifyContent:'center',
                        }}
                      >
                        <View
                          style={{
                            width:36,
                            height:36,
                            borderRadius:18,
                            backgroundColor:selected?palette.accent:isToday?palette.accentSoft:'transparent',
                            borderWidth:isToday&&!selected?1:0,
                            borderColor:palette.accent,
                            alignItems:'center',
                            justifyContent:'center',
                          }}
                        >
                          <Text
                            style={{
                              fontSize:13,
                              fontWeight:selected||isToday?'800':'600',
                              color:selected?'#FFFFFF':isToday?palette.accent:palette.ink,
                            }}
                          >
                            {day}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            <Action label="Done" onPress={()=>setOpen(false)}/>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function to12Hour(h24:number,min:number):{h12:number;min:number;period:'AM'|'PM'}{
  const period:'AM'|'PM'=h24>=12?'PM':'AM';
  const h12=h24%12===0?12:h24%12;
  return {h12,min,period};
}
function to24Hour(h12:number,min:number,period:'AM'|'PM'):string{
  const h24=period==='AM'?(h12===12?0:h12):(h12===12?12:h12+12);
  return `${pad(h24)}:${pad(min)}`;
}
function format12HourLabel(hhmm:string):string{
  const p=parseTime(hhmm);
  if(!p)return hhmm;
  const {h12,min,period}=to12Hour(p.h,p.min);
  return `${pad(h12)}:${pad(min)} ${period}`;
}

export function TimeField({
  label='Time (optional)',
  value,
  onChangeText,
}:{
  label?:string;
  value:string;
  onChangeText:(next:string)=>void;
}){
  const {palette,isDark}=useTheme();
  const [open,setOpen]=useState(false);
  const parsed=parseTime(value);
  const initial12=to12Hour(parsed?.h??9,parsed?.min??0);
  const [hour12,setHour12]=useState(initial12.h12);
  const [minute,setMinute]=useState(initial12.min);
  const [period,setPeriod]=useState<'AM'|'PM'>(initial12.period);

  // Local text draft when typing 12-hour time directly (e.g. "04:30").
  const displayText=parsed?`${pad(to12Hour(parsed.h,parsed.min).h12)}:${pad(parsed.min)}`:value;
  const activePeriod:'AM'|'PM'=parsed?to12Hour(parsed.h,parsed.min).period:period;

  function openPicker(){
    const current=parseTime(value);
    const t=to12Hour(current?.h??9,current?.min??0);
    setHour12(t.h12);
    setMinute(t.min);
    setPeriod(t.period);
    setOpen(true);
  }

  function stepHour(delta:number){setHour12(h=>((h-1+delta+12)%12)+1)}
  function stepMinute(delta:number){setMinute(m=>(m+delta+60)%60)}

  function handleTyping(raw:string){
    const formatted=formatTimeInput(raw,displayText);
    const m=/^(\d{2}):(\d{2})$/.exec(formatted);
    if(m){
      const hNum=Number(m[1]),mNum=Number(m[2]);
      if(hNum>=1&&hNum<=12&&mNum>=0&&mNum<=59){
        onChangeText(to24Hour(hNum,mNum,activePeriod));
        return;
      }
      if(hNum>=0&&hNum<=23&&mNum>=0&&mNum<=59){
        onChangeText(formatted);
        return;
      }
    }
    onChangeText(formatted);
  }

  function toggleInlinePeriod(next:'AM'|'PM'){
    setPeriod(next);
    const current=parseTime(value);
    if(current){
      const {h12,min}=to12Hour(current.h,current.min);
      onChangeText(to24Hour(h12,min,next));
    }
  }

  return (
    <View style={{gap:6}}>
      <Text style={[s.label,{color:palette.ink}]}>{label}</Text>
      <View
        style={{
          flexDirection:'row',
          alignItems:'center',
          gap:6,
          backgroundColor:palette.fieldBg,
          borderColor:palette.fieldBorder,
          borderWidth:1,
          borderRadius:16,
          paddingLeft:14,
          paddingRight:6,
          minHeight:50,
        }}
      >
        <TextInput
          value={displayText}
          onChangeText={handleTyping}
          placeholder="hh:mm"
          placeholderTextColor={palette.placeholder}
          keyboardType="number-pad"
          maxLength={5}
          style={{flex:1,minWidth:0,width:0,color:palette.ink,fontSize:15,paddingVertical:11}}
        />
        <View style={{flexDirection:'row',backgroundColor:palette.chipBg,borderRadius:10,padding:2,borderWidth:1,borderColor:palette.cardBorder}}>
          {(['AM','PM'] as const).map(p=>(
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{selected:activePeriod===p}}
              onPress={()=>toggleInlinePeriod(p)}
              style={{
                paddingHorizontal:8,
                paddingVertical:5,
                borderRadius:8,
                backgroundColor:activePeriod===p?palette.accent:'transparent',
              }}
            >
              <Text style={{fontSize:11,fontWeight:'800',color:activePeriod===p?'#FFFFFF':palette.sub}}>{p}</Text>
            </Pressable>
          ))}
        </View>
        {value.length>0&&(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear time"
            onPress={()=>onChangeText('')}
            style={{width:30,height:30,borderRadius:15,alignItems:'center',justifyContent:'center'}}
          >
            <Ionicons name="close-circle" size={18} color={palette.sub}/>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open time picker"
          onPress={openPicker}
          style={{
            width:38,
            height:38,
            borderRadius:13,
            backgroundColor:palette.accentSoft,
            alignItems:'center',
            justifyContent:'center',
          }}
        >
          <Ionicons name="time-outline" size={20} color={palette.accent}/>
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)} accessibilityViewIsModal>
        <View style={{flex:1,backgroundColor:'#0D0716A8',justifyContent:'center',padding:18}}>
          <View
            style={{
              backgroundColor:isDark?'#1E142C':'#FBF6FF',
              borderColor:palette.cardBorder,
              borderWidth:1,
              borderRadius:26,
              padding:16,
              gap:14,
            }}
          >
            <View style={s.between}>
              <Text style={{fontSize:17,fontWeight:'800',color:palette.ink}}>Select match time</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close time picker"
                onPress={()=>setOpen(false)}
                style={{width:36,height:36,borderRadius:18,backgroundColor:palette.chipBg,alignItems:'center',justifyContent:'center'}}
              >
                <Ionicons name="close" size={20} color={palette.ink}/>
              </Pressable>
            </View>

            <View
              style={{
                flexDirection:'row',
                alignItems:'center',
                justifyContent:'center',
                gap:12,
                backgroundColor:palette.chipBg,
                borderRadius:20,
                paddingVertical:14,
                paddingHorizontal:12,
                borderWidth:1,
                borderColor:palette.cardBorder,
              }}
            >
              <View style={{alignItems:'center',gap:6}}>
                <Pressable accessibilityRole="button" accessibilityLabel="Increase hour" onPress={()=>stepHour(1)} style={{width:44,height:36,borderRadius:12,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}>
                  <Ionicons name="chevron-up" size={20} color={palette.accent}/>
                </Pressable>
                <Text style={{fontSize:34,fontWeight:'800',color:palette.ink,fontVariant:['tabular-nums']}}>{pad(hour12)}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Decrease hour" onPress={()=>stepHour(-1)} style={{width:44,height:36,borderRadius:12,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}>
                  <Ionicons name="chevron-down" size={20} color={palette.accent}/>
                </Pressable>
                <Text style={{fontSize:11,fontWeight:'700',color:palette.sub}}>Hour</Text>
              </View>

              <Text style={{fontSize:34,fontWeight:'800',color:palette.accent,paddingBottom:18}}>:</Text>

              <View style={{alignItems:'center',gap:6}}>
                <Pressable accessibilityRole="button" accessibilityLabel="Increase minute" onPress={()=>stepMinute(5)} style={{width:44,height:36,borderRadius:12,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}>
                  <Ionicons name="chevron-up" size={20} color={palette.accent}/>
                </Pressable>
                <Text style={{fontSize:34,fontWeight:'800',color:palette.ink,fontVariant:['tabular-nums']}}>{pad(minute)}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Decrease minute" onPress={()=>stepMinute(-5)} style={{width:44,height:36,borderRadius:12,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}>
                  <Ionicons name="chevron-down" size={20} color={palette.accent}/>
                </Pressable>
                <Text style={{fontSize:11,fontWeight:'700',color:palette.sub}}>Minute</Text>
              </View>

              <View style={{gap:8,paddingBottom:18,marginLeft:4}}>
                {(['AM','PM'] as const).map(p=>(
                  <Pressable
                    key={p}
                    accessibilityRole="button"
                    accessibilityState={{selected:period===p}}
                    onPress={()=>setPeriod(p)}
                    style={{
                      paddingHorizontal:14,
                      paddingVertical:11,
                      borderRadius:14,
                      backgroundColor:period===p?palette.accent:palette.card,
                      borderWidth:1,
                      borderColor:period===p?palette.accent:palette.cardBorder,
                      alignItems:'center',
                    }}
                  >
                    <Text style={{fontSize:14,fontWeight:'800',color:period===p?'#FFFFFF':palette.ink}}>{p}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={{gap:6}}>
              <Text style={{fontSize:12,fontWeight:'700',color:palette.sub}}>Quick pick</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6}}>
                {TIME_PRESETS.map(p=>{
                  const selected=p===to24Hour(hour12,minute,period);
                  return (
                    <Pressable
                      key={p}
                      accessibilityRole="button"
                      onPress={()=>{const t=parseTime(p);if(t){const conv=to12Hour(t.h,t.min);setHour12(conv.h12);setMinute(conv.min);setPeriod(conv.period)}}}
                      style={{
                        paddingHorizontal:12,
                        paddingVertical:8,
                        borderRadius:12,
                        backgroundColor:selected?palette.accent:palette.chipBg,
                        borderWidth:1,
                        borderColor:selected?palette.accent:palette.cardBorder,
                      }}
                    >
                      <Text style={{fontSize:13,fontWeight:'700',color:selected?'#FFFFFF':palette.ink}}>{format12HourLabel(p)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <Action
              label={`Set ${pad(hour12)}:${pad(minute)} ${period}`}
              onPress={()=>{onChangeText(to24Hour(hour12,minute,period));setOpen(false)}}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
