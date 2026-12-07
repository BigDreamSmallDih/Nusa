import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { TabBarBackground, useTabBarStyle } from '../../src/components/glass';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useChannels } from '../../src/features/channels/hooks';
import { useConversations } from '../../src/features/chats/hooks';
import { useTheme } from '../../src/theme';
import { tap } from '../../src/utils/haptics';

export default function TabsLayout() {
  const { colors } = useTheme();
  const tabBarStyle = useTabBarStyle();
  const { status } = useAuth();
  const { data: conversations } = useConversations(status === 'ready');
  const totalUnread = (conversations ?? []).reduce((sum, c) => sum + (c.unreadCount > 0 ? 1 : 0), 0);
  const { data: channels } = useChannels(status === 'ready');
  const channelUnread = (channels ?? []).reduce((sum, c) => sum + (c.unreadCount > 0 ? 1 : 0), 0);

  if (status !== 'ready') return null;
  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle,
        tabBarBackground: () => <TabBarBackground />,
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: 'transparent' },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700', fontSize: 28, letterSpacing: -0.4, color: colors.text },
        headerTitleAlign: 'left',
        sceneStyle: { backgroundColor: 'transparent' },
        animation: 'fade',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Chats',
          tabBarBadge: totalUnread > 0 ? (totalUnread > 99 ? '99+' : totalUnread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.onPrimary, fontSize: 11, fontWeight: '700' },
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="channels"
        options={{
          title: 'Channels',
          tabBarBadge: channelUnread > 0 ? (channelUnread > 99 ? '99+' : channelUnread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.onPrimary, fontSize: 11, fontWeight: '700' },
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'megaphone' : 'megaphone-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="people"
        options={{
          title: 'People',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'people' : 'people-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'cog' : 'cog-outline'} size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
