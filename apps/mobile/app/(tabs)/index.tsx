import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { ChatListItem } from '../../src/components/ChatListItem';
import { AppText, Button, EmptyState, Screen } from '../../src/components/ui';
import { useAuth } from '../../src/features/auth/AuthContext';
import { useConversations } from '../../src/features/chats/hooks';
import { spacing, useTheme } from '../../src/theme';

export default function ChatsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { data, isLoading, isError, refetch, isRefetching } = useConversations();

  return (
    <Screen edges={[]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/chat/new-group')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Create a group" style={{ paddingHorizontal: spacing.md }}>
              <Ionicons name="people-outline" size={24} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : isError ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
          <AppText muted style={{ marginBottom: spacing.md }}>
            Could not load your chats.
          </AppText>
          <Button title="Try again" variant="secondary" onPress={() => void refetch()} />
        </View>
      ) : (
        <FlatList
          data={data}
          keyExtractor={(c) => c.id}
          renderItem={({ item }) => <ChatListItem conversation={item} myId={user!.id} onPress={() => router.push(`/chat/${item.id}`)} />}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />}
          contentContainerStyle={data?.length ? undefined : { flexGrow: 1 }}
          ListEmptyComponent={<EmptyState icon="chatbubble-ellipses-outline" title="No conversations yet" message="Open the People tab to find someone by username and say hello." />}
        />
      )}
    </Screen>
  );
}
