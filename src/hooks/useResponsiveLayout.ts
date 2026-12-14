import { useWindowDimensions } from 'react-native';

export interface ResponsiveLayout {
  width: number;
  height: number;
  isLandscape: boolean;
  /** True when viewport is wide enough for 2-column layouts (landscape phones, tablets, desktop web). */
  isWide: boolean;
}

export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isWide = width >= 680;
  return { width, height, isLandscape, isWide };
}
