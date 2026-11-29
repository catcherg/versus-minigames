import { type ColorValue, StyleSheet, View } from 'react-native';

// Tab icons built from plain views: outlines drawn with borders. They stand in until the asset
// pass (task 9.2) and add no dependency. (A Skia canvas was tried first: the tab bar cross-fades
// two copies of each icon, and the hidden copy never redrew.)

export type TabIconName = 'home' | 'friends' | 'wallet' | 'profile';

type Props = { color: ColorValue; size: number; focused: boolean };

function Home({ color, w }: { color: ColorValue; w: number }) {
  return (
    <>
      <View style={[styles.roof, { borderColor: color, borderTopWidth: w, borderLeftWidth: w }]} />
      <View style={[styles.house, { borderColor: color, borderWidth: w }]} />
    </>
  );
}

function Person({ color, w, left }: { color: ColorValue; w: number; left: number }) {
  return (
    <>
      <View style={[styles.head, { left: left + 3.5, borderColor: color, borderWidth: w }]} />
      <View style={[styles.shoulders, { left, borderColor: color, borderWidth: w }]} />
    </>
  );
}

function Wallet({ color, w }: { color: ColorValue; w: number }) {
  return (
    <View style={[styles.coin, { borderColor: color, borderWidth: w }]}>
      <View style={[styles.coinRing, { borderColor: color, borderWidth: w }]} />
    </View>
  );
}

export function tabIcon(name: TabIconName) {
  function TabIcon({ color, size, focused }: Props) {
    const w = focused ? 2.5 : 2;
    return (
      <View
        style={[styles.box, { transform: [{ scale: size / 24 }] }]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        {name === 'home' ? <Home color={color} w={w} /> : null}
        {name === 'wallet' ? <Wallet color={color} w={w} /> : null}
        {name === 'profile' ? <Person color={color} w={w} left={4.5} /> : null}
        {name === 'friends' ? (
          <>
            <Person color={color} w={w} left={0.5} />
            <Person color={color} w={w} left={8.5} />
          </>
        ) : null}
      </View>
    );
  }
  return TabIcon;
}

const styles = StyleSheet.create({
  box: { width: 24, height: 24 },
  // A square turned 45°: its top and left borders are the two roof lines.
  roof: {
    position: 'absolute',
    left: 5.5,
    top: 4.5,
    width: 13,
    height: 13,
    transform: [{ rotate: '45deg' }],
    borderTopLeftRadius: 2,
  },
  house: {
    position: 'absolute',
    left: 5,
    top: 11.5,
    width: 14,
    height: 10,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  head: { position: 'absolute', top: 2.5, width: 8, height: 8, borderRadius: 4 },
  shoulders: {
    position: 'absolute',
    top: 13,
    width: 15,
    height: 8.5,
    borderTopLeftRadius: 7.5,
    borderTopRightRadius: 7.5,
    borderBottomWidth: 0,
  },
  coin: {
    position: 'absolute',
    left: 2,
    top: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinRing: { width: 9, height: 9, borderRadius: 4.5 },
});
