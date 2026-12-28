import Svg, { Path } from "react-native-svg";

export function BrandMark({ size = 38 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="SoftTech School Shield">
    <Path d="M50 5 88 19v29c0 23-15 38-38 48C27 86 12 71 12 48V19z" fill="#007A5E" />
    <Path d="m50 15 28 10v23c0 17-10 29-28 37C32 77 22 65 22 48V25z" fill="none" stroke="#fff" strokeWidth="2" />
    <Path d="M31 43q10-5 19 2 9-7 19-2v21q-10-5-19 2-9-7-19-2z" fill="#fff" />
    <Path d="M50 45v21" stroke="#007A5E" strokeWidth="2" />
    <Path d="m50 18 4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#FCD116" />
  </Svg>;
}
