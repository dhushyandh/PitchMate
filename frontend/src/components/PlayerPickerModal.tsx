import {priority,type Roles} from '../../../shared/cricket/order';
import {useCallback,useMemo,useState} from 'react';
import {Animated,FlatList,KeyboardAvoidingView,Modal,PanResponder,Platform,Pressable,Text,TextInput,View} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {oversText,runRate,type Bowler} from '../../../shared/scoring-engine/index';
import {colors,Heading,s} from './ui';
import {useTheme} from '../lib/theme';

type PlayerPickerProps = {
  label: string;
  value: string;
  onChange: (name: string) => void;
  roles?:Roles;
  names: string[];
  mode: 'batter' | 'bowler';
  bowlers?: Bowler[];
  lastBowler?: string | null;
  excludeNames?: string[];
  placeholder?: string;
};

export function PlayerPickerField({
  label,
  value,
  onChange,
  names,roles,
  mode,
  bowlers = [],
  lastBowler = null,
  excludeNames = [],
  placeholder
}: PlayerPickerProps) {
  const {palette,isDark} = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sheetY] = useState(() => new Animated.Value(0));
  const closePicker = useCallback(() => {
    Animated.timing(sheetY, {toValue: 520, duration: 180, useNativeDriver: true}).start(() => {
      setOpen(false);
      sheetY.setValue(0);
    });
  }, [sheetY]);
  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => { if (g.dy > 0) sheetY.setValue(g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 95 || g.vy > 0.65) closePicker();
      else Animated.spring(sheetY, {toValue: 0, bounciness: 4, useNativeDriver: true}).start();
    }
  }), [sheetY, closePicker]);

  const bowlerMap = useMemo(() => {
    const m = new Map<string, Bowler>();
    for (const b of bowlers) {
      m.set(b.name.trim().toLocaleLowerCase(), b);
    }
    return m;
  }, [bowlers]);

  const excludeSet = useMemo(
    () => new Set(excludeNames.map(n => n.trim().toLocaleLowerCase())),
    [excludeNames]
  );

  const lastKey = lastBowler?.trim().toLocaleLowerCase() ?? null;

  const rows = useMemo(() => {
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const n of names) {
      const k = n.trim().toLocaleLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      combined.push(n.trim());
    }
    if (mode === 'bowler') {
      for (const b of bowlers) {
        const k = b.name.trim().toLocaleLowerCase();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        combined.push(b.name.trim());
      }
    }
    const q = query.trim().toLocaleLowerCase();
    return combined
      .filter(n => !q || n.toLocaleLowerCase().includes(q))
      .map(name => {
        const key = name.toLocaleLowerCase();
        const stats = bowlerMap.get(key);
        const isLast = mode === 'bowler' && lastKey === key;
        const excluded = excludeSet.has(key);
        return {name, stats, isLast, excluded};
      })
      .sort((a, b) => {
        if (a.isLast !== b.isLast) return a.isLast ? 1 : -1;
        if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
        const rank=priority(roles,a.name,mode)-priority(roles,b.name,mode);
        if(rank)return rank;
        if (mode === 'bowler' && (a.stats || b.stats)) {
          return (b.stats?.balls ?? -1) - (a.stats?.balls ?? -1) || a.name.localeCompare(b.name);
        }
        return a.name.localeCompare(b.name);
      });
  }, [roles,names, bowlers, bowlerMap, query, mode, lastKey, excludeSet]);

  const selectedStats = value ? bowlerMap.get(value.trim().toLocaleLowerCase()) : undefined;
  const trimmedQuery = query.trim();
  const queryKey=trimmedQuery.toLocaleLowerCase();
  const eligible=(name:string)=>{const k=name.trim().toLocaleLowerCase();return !!k&&k.length<=100&&k!==lastKey&&!excludeSet.has(k)};
  const canUseCustom=eligible(trimmedQuery)&&!rows.some(r=>r.name.toLocaleLowerCase()===queryKey);

  function choose(name: string) {
    if(!eligible(name))return;
    onChange(name.trim());
    setQuery('');
    setOpen(false);
  }

  return (
    <View style={{gap: 6}}>
      <Text style={[s.label,{color:palette.ink}]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Select ${label}`}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
        style={({pressed}) => ({
          backgroundColor: palette.fieldBg,
          borderColor: palette.fieldBorder,
          borderWidth: 1,
          borderRadius: 17,
          minHeight: 52,
          paddingHorizontal: 14,
          paddingVertical: 11,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          opacity: pressed ? 0.8 : 1
        })}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 15,
            fontWeight: value ? '700' : '500',
            color: value ? palette.ink : palette.placeholder
          }}
        >
          {value || placeholder || (mode === 'bowler' ? 'Tap to select bowler' : 'Tap to select batter')}
        </Text>
        {mode === 'bowler' && selectedStats && selectedStats.balls > 0 && (
          <Text style={{fontSize: 12, fontWeight: '700', color: palette.accent, fontVariant: ['tabular-nums']}}>
            {`${oversText(selectedStats.balls)} - ${selectedStats.runs} - ${selectedStats.wickets} - ${runRate(selectedStats.runs, selectedStats.balls)}`}
          </Text>
        )}
        <Ionicons name="chevron-down" size={18} color={palette.accent} />
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={closePicker}>
        <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex: 1, justifyContent: 'flex-end', backgroundColor: isDark ? '#090412CC' : '#24133380'}}>
          <Pressable style={{flex: 1}} onPress={closePicker} />
          <Animated.View
            style={{
              maxHeight: '78%',
              backgroundColor: isDark ? '#1E142C' : '#FBF6FF',
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              borderTopWidth: 1,
              borderColor: palette.cardBorder,
              paddingHorizontal: 18,
              paddingTop: 6,
              paddingBottom: 18,
              gap: 12,
              transform: [{translateY: sheetY}]
            }}
          >
            <View {...panResponder.panHandlers} style={{paddingTop: 6, paddingBottom: 4, gap: 12}}>
              <View style={{alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: palette.divider}} />
              <View style={s.between}>
                <Heading>{label}</Heading>
                <Pressable accessibilityLabel="Close picker" onPress={closePicker} style={{padding: 4}}>
                  <Ionicons name="close" size={22} color={palette.ink} />
                </Pressable>
              </View>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                backgroundColor: palette.fieldBg,
                borderRadius: 16,
                paddingHorizontal: 12,
                minHeight: 46,
                borderWidth: 1,
                borderColor: palette.fieldBorder
              }}
            >
              <Ionicons name="search-outline" size={18} color={palette.sub} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={`Search or type ${mode} name`}
                placeholderTextColor={palette.placeholder}
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => {
                  if(eligible(trimmedQuery)){const exact=rows.find(r=>r.name.toLocaleLowerCase()===queryKey);choose(exact?.name??trimmedQuery)}
                }}
                style={{flex: 1, fontSize: 15, color: palette.ink, paddingVertical: 8}}
              />
              {!!query && (
                <Pressable onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={18} color={colors.sub} />
                </Pressable>
              )}
            </View>

            {mode === 'bowler' && (
              <View style={[s.between, {paddingHorizontal: 10}]}>
                <Text style={{fontSize: 11, fontWeight: '700', color: colors.sub}}>BOWLER</Text>
                <Text style={{fontSize: 11, fontWeight: '700', color: colors.sub, fontVariant: ['tabular-nums']}}>
                  O      R      W     ECON
                </Text>
              </View>
            )}

            {!!trimmedQuery&&!eligible(trimmedQuery)&&<Text style={{fontSize:12,color:colors.pink}}>This player is unavailable. Choose another name.</Text>}
            {canUseCustom && (
              <Pressable
                accessibilityRole="button"
                onPress={() => choose(trimmedQuery)}
                style={{
                  backgroundColor: '#EADAF9',
                  borderRadius: 15,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
                <Text style={{fontSize: 14, fontWeight: '700', color: colors.accent}}>
                  Use &ldquo;{trimmedQuery}&rdquo;
                </Text>
              </Pressable>
            )}

            <FlatList
              data={rows}
              keyExtractor={item => item.name}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={5}
              contentContainerStyle={{gap: 7, paddingBottom: 16}}
              ListEmptyComponent={
                <Text style={{textAlign: 'center', color: colors.sub, fontSize: 14, paddingVertical: 20}}>
                  {trimmedQuery ? 'Tap above to add this player.' : 'No saved players yet — type a name above.'}
                </Text>
              }
              renderItem={({item}) => {
                const disabled = item.isLast || item.excluded;
                const selected = value.trim().toLocaleLowerCase() === item.name.toLocaleLowerCase();
                return (
                  <Pressable
                    accessibilityRole="button"
                    disabled={disabled}
                    onPress={() => choose(item.name)}
                    style={({pressed}) => ({
                      backgroundColor: selected ? palette.accentSoft : palette.card,
                      borderColor: selected ? palette.accent : palette.cardBorder,
                      borderWidth: 1,
                      borderRadius: 15,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      opacity: disabled ? 0.5 : pressed ? 0.78 : 1
                    })}
                  >
                    <View style={{flex: 1, gap: 2}}>
                      <Text numberOfLines={1} style={{fontSize: 15, fontWeight: '700', color: palette.ink}}>
                        {item.name}
                      </Text>
                      {item.isLast && (
                        <Text style={{fontSize: 11, fontWeight: '600', color: palette.pink}}>
                          Bowled previous over
                        </Text>
                      )}
                      {item.excluded && !item.isLast && (
                        <Text style={{fontSize: 11, fontWeight: '600', color: palette.sub}}>
                          {mode === 'batter' ? 'Already batted' : 'Unavailable'}
                        </Text>
                      )}
                    </View>
                    {mode === 'bowler' ? (
                      item.stats && (item.stats.balls > 0 || item.stats.runs > 0 || item.stats.wickets > 0) ? (
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: item.stats.wickets > 0 ? palette.accent : palette.ink,
                            fontVariant: ['tabular-nums']
                          }}
                        >
                          {`${oversText(item.stats.balls)} - ${item.stats.runs} - ${item.stats.wickets} - ${runRate(item.stats.runs, item.stats.balls)}`}
                        </Text>
                      ) : (
                        <Text style={{fontSize: 12, fontWeight: '600', color: palette.sub}}>Yet to bowl</Text>
                      )
                    ) : selected ? (
                      <Ionicons name="checkmark-circle" size={19} color={palette.accent} />
                    ) : (
                      <Ionicons name="chevron-forward" size={16} color={palette.sub} />
                    )}
                  </Pressable>
                );
              }}
            />
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
