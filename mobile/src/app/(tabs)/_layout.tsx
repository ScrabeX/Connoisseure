import { Redirect } from 'expo-router';
import { Tabs, type BottomTabNavigationOptions } from 'expo-router/js-tabs';
import { Easing } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { SOFT, SWITCH } from '@/components/motion';
import { TabBar } from '@/components/tab-bar';
import { useTheme } from '@/components/theme';
import { useDemo } from '@/demo/store';

/** Wie beim Reiter: Die neue Seite kommt von der Seite, auf der ihr Tab liegt. Die alte ist da schon fast weg, so liegen nie zwei Texte lesbar übereinander. */
const change: BottomTabNavigationOptions = {
  transitionSpec: { animation: 'timing', config: { duration: SWITCH, easing: Easing.bezier(...SOFT) } },
  sceneStyleInterpolator: ({ current: { progress } }) => ({
    sceneStyle: {
      opacity: progress.interpolate({ inputRange: [-1, -0.6, 0, 0.6, 1], outputRange: [0, 0, 1, 0, 0] }),
      transform: [{ translateX: progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-25, 0, 25] }) }],
    },
  }),
};

export default function TabsLayout() {
  const { colors } = useTheme();
  const signedIn = useDemo((state) => state.signedIn);
  const still = useReducedMotion();
  if (!signedIn) return <Redirect href="/welcome" />;
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg }, ...(!still && change) }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="saved" />
      <Tabs.Screen name="friends" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
