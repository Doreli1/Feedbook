import Svg, { Circle, Path } from 'react-native-svg';

interface Props {
  size?: number;
  color?: string;
}

// Custom icon supplied by the user (2026-12-06, g-plate-share.svg) for
// "Split this item with table-mates" — a plate (the two concentric circles)
// with a plain "share" glyph (one node branching into two) centered on it.
// Replaces this same component's own earlier icon (a hand-translated
// "three friends around a dish" SVG, same user, same day) — kept the exact
// same size/color API (size sets both width and height on the same 0 0 512
// 512 viewBox) so every call site (AccountScreen.tsx's share icon, sized
// 32/28) keeps working unchanged, per the user's own request to size this
// one "like the existing icon is defined now".
//
// Unlike the earlier icon, this source SVG has no separate white "paper"
// fill to preserve — every stroke and every filled node is the source's
// one "ink" tone (#000), so `color` retints the whole icon directly, same
// single-tint convention as an Ionicons glyph.
export function ShareDishIcon({ size = 32, color = '#000000' }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={256} cy={256} r={200} strokeWidth={16} />
      <Circle cx={256} cy={256} r={150} strokeWidth={8} />
      <Path d="M 210 256 L 302 206 M 210 256 L 302 306" strokeWidth={14} />
      <Circle cx={200} cy={256} r={26} fill={color} />
      <Circle cx={310} cy={200} r={26} fill={color} />
      <Circle cx={310} cy={312} r={26} fill={color} />
    </Svg>
  );
}
