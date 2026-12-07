import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, View } from 'react-native';
import { GROUP_TITLE_MAX, type ConversationDTO, type MemberDTO } from '@nusa/shared';
import { AppText, Button, Divider, Screen, SectionHeader, TextField } from '../../../src/components/ui';
import { UserRow } from '../../../src/components/UserRow';
import { useAuth } from '../../../src/features/auth/AuthContext';
import { keys, useConversation, useUserSearch } from '../../../src/features/chats/hooks';
import { ApiError, api } from '../../../src/services/api';
import { spacing, useTheme } from '../../../src/theme';

export default function GroupInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { data: conv, isLoading } = useConversation(id);
  const [title, setTitle] = useState('');
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (conv?.title) setTitle(conv.title);
  }, [conv?.title]);
  useEffect(() => {
    const t = setTimeout(() => setQuery(input), 350);
    return () => clearTimeout(t);
  }, [input]);

  const { data: results } = useUserSearch(query);

  if (isLoading || !conv || !user) {
    return (
      <Screen>
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xxl }} />
      </Screen>
    );
  }

  const canManage = conv.myRole === 'OWNER' || conv.myRole === 'ADMIN';
  const memberIds = new Set(conv.members.map((m) => m.user.id));

  const refresh = (updated?: ConversationDTO) => {
    if (updated) qc.setQueryData(keys.conversation(id), updated);
    void qc.invalidateQueries({ queryKey: keys.conversations });
  };
  const fail = (err: unknown) => Alert.alert('Something went wrong', err instanceof ApiError ? err.message : 'Please try again.');

  const rename = () =>
    api<ConversationDTO>(`/conversations/${id}`, { method: 'PATCH', body: { title: title.trim() } }).then(refresh, fail);
  const add = (userId: string) =>
    api<ConversationDTO>(`/conversations/${id}/members`, { method: 'POST', body: { userIds: [userId] } }).then((c) => {
      refresh(c);
      setInput('');
    }, fail);
  const remove = (member: MemberDTO) =>
    Alert.alert('Remove member?', `${member.user.displayName} will no longer see this group.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => api(`/conversations/${id}/members/${member.user.id}`, { method: 'DELETE' }).then(() => void qc.invalidateQueries({ queryKey: keys.conversation(id) }).then(() => refresh()), fail),
      },
    ]);
  const leave = () =>
    Alert.alert('Leave group?', 'You will stop receiving messages from this group.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () =>
          api(`/conversations/${id}/members/${user.id}`, { method: 'DELETE' }).then(() => {
            qc.removeQueries({ queryKey: keys.conversation(id) });
            qc.removeQueries({ queryKey: keys.messages(id) });
            void qc.invalidateQueries({ queryKey: keys.conversations });
            router.dismissAll();
          }, fail),
      },
    ]);

  const canRemove = (m: MemberDTO) => m.user.id !== user.id && (conv.myRole === 'OWNER' || (conv.myRole === 'ADMIN' && m.role === 'MEMBER'));

  return (
    <Screen>
      <FlatList
        data={conv.members}
        keyExtractor={(m) => m.user.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <View style={{ padding: spacing.lg }}>
              <TextField label="Group name" value={title} onChangeText={setTitle} editable={canManage} maxLength={GROUP_TITLE_MAX} autoCapitalize="words" />
              {canManage && title.trim() && title.trim() !== conv.title ? <Button title="Save name" variant="secondary" onPress={rename} /> : null}
            </View>
            {canManage ? (
              <View style={{ paddingHorizontal: spacing.lg }}>
                <TextField label="Add a member" value={input} onChangeText={setInput} placeholder="Search by name or @username" />
                {query.trim().length >= 2
                  ? (results ?? [])
                      .filter((u) => !memberIds.has(u.id))
                      .map((u) => <UserRow key={u.id} user={u} onPress={() => void add(u.id)} right={<Ionicons name="add-circle-outline" size={24} color={colors.accent} />} />)
                  : null}
              </View>
            ) : null}
            <SectionHeader title={`${conv.members.length} members`} />
          </View>
        }
        renderItem={({ item }) => (
          <UserRow
            user={item.user}
            onPress={item.user.id === user.id ? undefined : () => router.push(`/user/${item.user.id}`)}
            subtitle={item.user.id === user.id ? 'You' : item.role === 'MEMBER' ? `@${item.user.username}` : `${item.role.toLowerCase()} · @${item.user.username}`}
            right={
              canRemove(item) ? (
                <Pressable onPress={() => remove(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${item.user.displayName}`}>
                  <Ionicons name="remove-circle-outline" size={24} color={colors.danger} />
                </Pressable>
              ) : null
            }
          />
        )}
        ItemSeparatorComponent={Divider}
        ListFooterComponent={
          <View style={{ padding: spacing.lg }}>
            <AppText variant="caption" muted style={{ marginBottom: spacing.md }}>
              Your role: {conv.myRole.toLowerCase()}
            </AppText>
            <Button title="Leave group" variant="danger" onPress={leave} />
          </View>
        }
      />
    </Screen>
  );
}
