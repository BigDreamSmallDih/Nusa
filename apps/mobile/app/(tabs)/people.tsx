import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, View } from 'react-native';
import { useTabInset } from '../../src/components/glass';
import { FIND_CODE_REGEX } from '@nusa/shared';
import { AppText, Button, EmptyState, Screen, TextField } from '../../src/components/ui';
import { UserRow } from '../../src/components/UserRow';
import { useStartDirectChat, useUserSearch } from '../../src/features/chats/hooks';
import { useRedeemFindCode } from '../../src/features/profile/hooks';
import { ApiError } from '../../src/services/api';
import { spacing, useTheme } from '../../src/theme';

export default function PeopleScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const start = useStartDirectChat();
  const redeem = useRedeemFindCode();
  const inset = useTabInset();

  // Debounce so every keystroke does not hit the rate-limited search endpoint.
  useEffect(() => {
    const t = setTimeout(() => setQuery(input), 350);
    return () => clearTimeout(t);
  }, [input]);

  const { data, isFetching } = useUserSearch(query);
  const isCode = FIND_CODE_REGEX.test(input.trim());
  const tooShort = isCode || query.trim().replace(/^@/, '').length < 2;

  const findByCode = () =>
    redeem.mutate(input.trim(), {
      onSuccess: (found) => {
        setInput('');
        router.push(`/user/${found.id}`);
      },
      onError: (err) => Alert.alert('Code not accepted', err instanceof ApiError ? err.message : 'Please try again.'),
    });

  return (
    <Screen edges={[]}>
      <View style={{ padding: spacing.lg, paddingBottom: 0 }}>
        <TextField value={input} onChangeText={setInput} placeholder="Name, @username or N-code" returnKeyType="search" />
        {isCode ? <Button title="Find with code" icon="key-outline" onPress={findByCode} loading={redeem.isPending} style={{ marginBottom: spacing.md }} /> : null}
      </View>
      {isFetching && !isCode ? <ActivityIndicator color={colors.accent} style={{ marginBottom: spacing.sm }} /> : null}
      <FlatList
        data={tooShort ? [] : data}
        keyExtractor={(u) => u.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <UserRow
            user={item}
            onPress={() =>
              start.mutate(item.id, {
                onSuccess: (conv) => router.push(`/chat/${conv.id}`),
                onError: (err) => Alert.alert('Could not open chat', err instanceof ApiError ? err.message : 'Please try again.'),
              })
            }
          />
        )}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: inset }}
        ListEmptyComponent={
          tooShort ? (
            <EmptyState icon="search-outline" title="Find people" message="Type a name or @username, or enter a one-time code like N-AbCde." />
          ) : isFetching ? null : (
            <EmptyState icon="person-outline" title="No one found" message="Check the spelling of the username." />
          )
        }
        ListFooterComponent={<AppText />}
      />
    </Screen>
  );
}
