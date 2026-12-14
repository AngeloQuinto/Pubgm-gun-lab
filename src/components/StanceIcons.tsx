/**
 * StanceIcons.tsx
 * Custom tactical silhouette SVG icons for Standing, Crouch, and Prone stances.
 * All three icons share the same coordinate scale (size / 100) so the soldier
 * proportions and stroke weights stay uniform across Standing, Crouch, and Prone.
 */
import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export interface StanceIconProps {
  size?: number;
  color?: string;
}

export const StandingStanceIcon: React.FC<StanceIconProps> = ({
  size = 18,
  color = '#FFFFFF',
}) => (
  <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
    {/* Head */}
    <Circle cx={30} cy={15} r={8.5} fill={color} />
    {/* Torso */}
    <Rect x={22} y={25} width={15.5} height={33} rx={7.75} fill={color} />
    {/* Rifle barrel */}
    <Line
      x1={40}
      y1={23}
      x2={89}
      y2={23}
      stroke={color}
      strokeWidth={4}
      strokeLinecap="round"
    />
    {/* Upper arm / rifle body */}
    <Line
      x1={31}
      y1={27.5}
      x2={60}
      y2={27.5}
      stroke={color}
      strokeWidth={4.8}
      strokeLinecap="round"
    />
    {/* Support arm */}
    <Path
      d="M 35 28 L 50 38.5 L 65 28"
      stroke={color}
      strokeWidth={4.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Back leg */}
    <Path
      d="M 26 63 L 22 80 L 15 93"
      stroke={color}
      strokeWidth={8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Front leg */}
    <Path
      d="M 36 62 L 46 78 L 51 93"
      stroke={color}
      strokeWidth={8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const CrouchStanceIcon: React.FC<StanceIconProps> = ({
  size = 18,
  color = '#FFFFFF',
}) => (
  <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
    {/* Head */}
    <Circle cx={30} cy={22} r={8.5} fill={color} />
    {/* Rifle barrel */}
    <Line
      x1={40}
      y1={31}
      x2={89}
      y2={31}
      stroke={color}
      strokeWidth={4}
      strokeLinecap="round"
    />
    {/* Upper arm / rifle body */}
    <Line
      x1={27}
      y1={36}
      x2={60}
      y2={36}
      stroke={color}
      strokeWidth={4.8}
      strokeLinecap="round"
    />
    {/* Trigger arm */}
    <Path
      d="M 32 40 L 38 49 L 49 38"
      stroke={color}
      strokeWidth={4.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Support arm */}
    <Path
      d="M 37 37 L 51 47.5 L 66 36.5"
      stroke={color}
      strokeWidth={4.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Tilted torso */}
    <Line
      x1={27}
      y1={39}
      x2={21}
      y2={61}
      stroke={color}
      strokeWidth={15.5}
      strokeLinecap="round"
    />
    {/* Kneeling back leg */}
    <Path
      d="M 21 63 L 37 82 L 14 82"
      stroke={color}
      strokeWidth={8.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Bent front leg */}
    <Path
      d="M 24 65 L 47 58 L 50 82"
      stroke={color}
      strokeWidth={8.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const ProneStanceIcon: React.FC<StanceIconProps> = ({
  size = 18,
  color = '#FFFFFF',
}) => (
  <Svg
    width={Math.round(size * 1.5)}
    height={size}
    viewBox="0 0 150 100"
    fill="none"
  >
    {/* Head */}
    <Circle cx={86} cy={35} r={8.8} fill={color} />
    {/* Rifle barrel */}
    <Line
      x1={96}
      y1={44}
      x2={145}
      y2={44}
      stroke={color}
      strokeWidth={4.2}
      strokeLinecap="round"
    />
    {/* Lower rifle / stock */}
    <Line
      x1={78}
      y1={49.5}
      x2={116}
      y2={49.5}
      stroke={color}
      strokeWidth={5}
      strokeLinecap="round"
    />
    {/* Far support arm */}
    <Path
      d="M 82 51 L 95 63 L 112 52.5"
      stroke={color}
      strokeWidth={5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Near support arm */}
    <Path
      d="M 74 49 L 86 64 L 100 52.5"
      stroke={color}
      strokeWidth={5.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Torso */}
    <Line
      x1={72}
      y1={50}
      x2={53}
      y2={58}
      stroke={color}
      strokeWidth={15.5}
      strokeLinecap="round"
    />
    {/* Back / upper leg */}
    <Path
      d="M 47 53 L 28 54 L 14 49"
      stroke={color}
      strokeWidth={7.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Ground / lower leg */}
    <Path
      d="M 50 59 L 28 63 L 8 63"
      stroke={color}
      strokeWidth={8.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
