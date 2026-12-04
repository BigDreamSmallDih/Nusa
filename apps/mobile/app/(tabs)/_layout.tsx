import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { TabBarBackground, useTabBarStyle } from '../../src/components/glass';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useTheme } from '../../src/theme';
import { tap } from '../../src/utils/haptics';

export default function TabsLayout() {
  const { colors } = useTheme();
  const tabBarStyle = useTabBarStyle();
  const { status } = useAuth();
  // The tabs need a signed-in user; never render them for any other state.
  if (status !== 'ready') return null;
  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle,
        tabBarBackground: () => <TabBarBackground />,
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: 'transparent' },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700', fontSize: 24, color: colors.text },
        headerTitleAlign: 'left',
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Chats', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={size} color={focused ? colors.accent : color} /> }} />
      <Tabs.Screen name="people" options={{ title: 'People', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'search' : 'search-outline'} size={size} color={focused ? colors.accent : color} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'settings' : 'settings-outline'} size={size} color={focused ? colors.accent : color} /> }} />
    </Tabs>
  );
}
