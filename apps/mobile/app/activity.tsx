import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ACTIVITY_TEXT_MAX, ACTIVITY_TTL_HOURS, ACTIVITY_TYPES, type ActivityType } from '@nusa/shared';
import { Glass } from '../src/components/glass';
import { FadeIn } from '../src/components/motion';
import { AppText, Button, Screen, TextField } from '../src/components/ui';
import { useAuth } from '../src/features/auth/AuthContext';
import { ACTIVITY_META, useClearActivity, useSetActivity } from '../src/features/profile/hooks';
import { ApiError } from '../src/services/api';
import { radius, spacing, useTheme } from '../src/theme';
import { success, tap } from '../src/utils/haptics';

const PLACEHOLDER: Record<ActivityType, string> = {
  PLAYING: 'e.g. Chess',
  LISTENING: 'e.g. lo-fi beats',
  WATCHING: 'e.g. a movie',
  WORKING: 'e.g. a school project',
  STUDYING: 'e.g. for the exam',
  CUSTOM: 'e.g. On vacation',
};

export default function ActivityScreen() {
  const { colors } = useTheme();
  const { user, setUser } = useAuth();
  const [type, setType] = useState<ActivityType>(user?.activity?.type ?? 'PLAYING');
  const [text, setText] = useState(user?.activity?.text ?? '');
  const save = useSetActivity();
  const clear = useClearActivity();

  const fail = (err: unknown) => Alert.alert('Could not update', err instanceof ApiError ? err.message : 'Please try again.');

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
        <AppText muted>
          Let people see what you are up to on your profile. It disappears by itself after {ACTIVITY_TTL_HOURS} hours, and you can hide it any time in Privacy.
        </AppText>

        <FadeIn>
          <View style={styles.chips}>
            {ACTIVITY_TYPES.map((t) => {
              const active = t === type;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    tap();
                    setType(t);
                  }}
                  style={[styles.chip, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.rim : colors.border }]}
                >
                  <Ionicons name={ACTIVITY_META[t].icon as ComponentProps<typeof Ionicons>['name']} size={16} color={active ? colors.onPrimary : colors.text} />
                  <AppText variant="label" style={{ marginLeft: 6, color: active ? colors.onPrimary : colors.text }}>
                    {ACTIVITY_META[t].label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </FadeIn>

        <Glass rounded={radius.xl} style={{ padding: spacing.lg }}>
          <TextField
            label={ACTIVITY_META[type].verb ? ACTIVITY_META[type].verb : 'Status'}
            value={text}
            onChangeText={setText}
            maxLength={ACTIVITY_TEXT_MAX}
            placeholder={PLACEHOLDER[type]}
            autoCapitalize="sentences"
          />
          <Button
            title="Share activity"
            loading={save.isPending}
            disabled={!text.trim()}
            onPress={() =>
              save.mutate(
                { type, text: text.trim() },
                {
                  onSuccess: (me) => {
                    setUser(me);
                    success();
                  },
                  onError: fail,
                },
              )
            }
          />
          {user?.activity ? (
            <Button
              title="Clear activity"
              variant="secondary"
              loading={clear.isPending}
              style={{ marginTop: spacing.md }}
              onPress={() =>
                clear.mutate(undefined, {
                  onSuccess: (me) => {
                    setUser(me);
                    setText('');
                  },
                  onError: fail,
                })
              }
            />
          ) : null}
        </Glass>
        {!user?.settings.showActivity ? (
          <AppText variant="caption" style={{ color: colors.danger, marginTop: spacing.md }}>
            Your activity is hidden right now. Turn on “Show activity and online status” in Privacy so others can see it.
          </AppText>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.lg },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: 9, borderRadius: radius.pill, borderWidth: 1 },
});
