import React, {forwardRef, useImperativeHandle, useRef, type ReactNode} from 'react';
import {View} from 'react-native';
import PagerView from 'react-native-pager-view';

export interface TabPagerHandle {
  setPage: (index: number) => void;
}

interface TabPagerProps {
  initialPage: number;
  onPageSelected: (index: number) => void;
  pages: {key: string; element: ReactNode}[];
}

export const TabPager = forwardRef<TabPagerHandle, TabPagerProps>(function TabPager(
  {initialPage, onPageSelected, pages},
  ref
) {
  const pagerRef = useRef<PagerView>(null);

  useImperativeHandle(ref, () => ({
    setPage: (index: number) => {
      pagerRef.current?.setPage(index);
    }
  }));

  return (
    <PagerView
      ref={pagerRef}
      style={{flex: 1}}
      initialPage={initialPage}
      offscreenPageLimit={pages.length - 1}
      overScrollMode="never"
      onPageSelected={e => onPageSelected(e.nativeEvent.position)}
    >
      {pages.map(p => (
        <View key={p.key} style={{flex: 1}} collapsable={false}>
          {p.element}
        </View>
      ))}
    </PagerView>
  );
});
