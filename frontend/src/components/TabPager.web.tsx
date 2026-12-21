import React, {forwardRef, useImperativeHandle, useState, type ReactNode} from 'react';
import {View} from 'react-native';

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
  const [active, setActive] = useState(initialPage);

  useImperativeHandle(ref, () => ({
    setPage: (index: number) => {
      setActive(index);
      onPageSelected(index);
    }
  }));

  return (
    <View style={{flex: 1}}>
      {pages[active]?.element ?? null}
    </View>
  );
});
