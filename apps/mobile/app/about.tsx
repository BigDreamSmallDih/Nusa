import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { APP_TAGLINE, SUPPORT_EMAIL } from '@nusa/shared';
import { Glass } from '../src/components/glass';
import { FadeIn } from '../src/components/motion';
import { AppText, Divider, Screen } from '../src/components/ui';
import { VerifiedBadge } from '../src/components/VerifiedBadge';
import { spacing, useTheme } from '../src/theme';

const LOGO = require('../assets/logo.png');

function LinkRow({ icon, title, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; title: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', padding: spacing.lg, backgroundColor: pressed ? colors.surface : 'transparent' })}>
      <Ionicons name={icon} size={22} color={colors.accent} />
      <AppText style={{ flex: 1, marginLeft: spacing.md }}>{title}</AppText>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function AboutScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
        <FadeIn style={{ alignItems: 'center', marginVertical: spacing.xl }}>
          <Image source={LOGO} style={{ width: 200, height: 66, tintColor: colors.text }} resizeMode="contain" accessibilityLabel="NUSA" />
          <AppText muted style={{ marginTop: spacing.md }}>
            {APP_TAGLINE}
          </AppText>
          <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
            Version {Constants.expoConfig?.version ?? ''}
          </AppText>
        </FadeIn>

        <FadeIn delay={90}>
          <Glass style={{ padding: spacing.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
              <AppText variant="heading" style={{ fontSize: 17 }}>
                Official NUSA account
              </AppText>
              <VerifiedBadge size={18} />
            </View>
            <AppText muted>
              Accounts with the blue check are run by the NUSA team. If someone claims to be NUSA but has no blue check, do not trust them.
            </AppText>
          </Glass>
        </FadeIn>

        <FadeIn delay={160}>
          <Glass style={{ marginTop: spacing.lg }}>
            <LinkRow icon="shield-checkmark-outline" title="Privacy Policy" onPress={() => router.push('/legal/privacy')} />
            <Divider />
            <LinkRow icon="document-text-outline" title="Terms of Service" onPress={() => router.push('/legal/terms')} />
            <Divider />
            <LinkRow icon="mail-outline" title={`Contact support · ${SUPPORT_EMAIL}`} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=NUSA%20support`)} />
          </Glass>
        </FadeIn>

        <FadeIn delay={230}>
          <AppText variant="caption" muted style={{ textAlign: 'center', marginTop: spacing.xl, color: colors.textMuted }}>
            One-to-one text messages are end-to-end encrypted. Groups, channels, photos and files are encrypted in transit (HTTPS/TLS) only.
          </AppText>
        </FadeIn>
      </ScrollView>
    </Screen>
  );
}
