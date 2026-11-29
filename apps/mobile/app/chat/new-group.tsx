import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, FlatList, View } from 'react-native';
import { GROUP_TITLE_MAX, type ConversationDTO, type UserDTO } from '@nusa/shared';
import { AppText, Button, Screen, TextField } from '../../src/components/ui';
import { UserRow } from '../../src/components/UserRow';
import { keys, useUserSearch } from '../../src/features/chats/hooks';
import { ApiError, api } from '../../src/services/api';
import { spacing, useTheme } from '../../src/theme';

export default function NewGroupScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<UserDTO[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQuery(input), 350);
    return () => clearTimeout(t);
  }, [input]);

  const { data } = useUserSearch(query);
  const isSelected = (u: UserDTO) => selected.some((s) => s.id === u.id);
  const toggle = (u: UserDTO) => setSelected((all) => (isSelected(u) ? all.filter((s) => s.id !== u.id) : [...all, u]));

  const create = async () => {
    setBusy(true);
    try {
      const conv = await api<ConversationDTO>('/conversations/group', { method: 'POST', body: { title: title.trim(), memberIds: selected.map((s) => s.id) } });
      await qc.invalidateQueries({ queryKey: keys.conversations });
      router.replace(`/chat/${conv.id}`);
    } catch (err) {
      Alert.alert('Could not create group', err instanceof ApiError ? err.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <TextField label="Group name" value={title} onChangeText={setTitle} maxLength={GROUP_TITLE_MAX} autoCapitalize="words" />
        <TextField label={`Add members (${selected.length} selected)`} value={input} onChangeText={setInput} placeholder="Search by name or @username" />
      </View>
      <FlatList
        data={data ?? []}
        keyExtractor={(u) => u.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <UserRow user={item} onPress={() => toggle(item)} right={<Ionicons name={isSelected(item) ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={isSelected(item) ? colors.primary : colors.textMuted} />} />
        )}
        ListHeaderComponent={
          selected.length > 0 ? (
            <AppText variant="caption" muted style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
              Selected: {selected.map((s) => s.displayName).join(', ')}
            </AppText>
          ) : null
        }
        style={{ flex: 1 }}
      />
      <View style={{ padding: spacing.lg }}>
        <Button title="Create group" onPress={create} loading={busy} disabled={!title.trim() || selected.length === 0} />
      </View>
    </Screen>
  );
}
