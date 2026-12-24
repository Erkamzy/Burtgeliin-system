import React from 'react';
import Svg, { Path } from 'react-native-svg';

const paths = {
  take: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  mine: 'M6 8h12l1 12H5zM9 8V7a3 3 0 0 1 6 0v1',
  history: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4M12 8v4l3 2',
  admin: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  search: 'M5 11a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15.5 15.5L20 20',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M14 5l-7 7 7 7',
  next: 'M10 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  out: 'M4 9l8-4 8 4M4 9v8l8 4 8-4V9M12 13V3M8.5 6.5L12 3l3.5 3.5',
  person: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c.8-4 4-6 8-6s7.2 2 8 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  jobs: 'M5 5h14v15H5zM9 3v4M15 3v4M8.5 13.5l2.5 2.5 4.5-5',
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7',
} as const;
export type IconName = keyof typeof paths;

export const Icon = ({ name, size = 24, color, fill }: { name: IconName; size?: number; color: string; fill?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? color : 'none'} stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
    <Path d={paths[name]} />
  </Svg>
);
