import { ScrollView, View } from 'react-native';
import type { LegalDocument } from '../content/legal';
import { spacing, useTheme } from '../theme';
import { Glass } from './glass';
import { FadeIn, staggerDelay } from './motion';
import { AppText, Screen } from './ui';

export function LegalScreen({ doc }: { doc: LegalDocument }) {
  const { colors } = useTheme();
  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
        <FadeIn>
          <AppText variant="title">{doc.title}</AppText>
          <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
            Last updated {doc.updated}
          </AppText>
          <AppText muted style={{ marginTop: spacing.md }}>
            {doc.intro}
          </AppText>
        </FadeIn>
        {doc.sections.map((s, i) => (
          <FadeIn key={s.title} delay={staggerDelay(i + 1)}>
            <Glass style={{ marginTop: spacing.lg, padding: spacing.lg }}>
              <AppText variant="heading" style={{ fontSize: 17, marginBottom: spacing.sm, color: colors.accent }}>
                {s.title}
              </AppText>
              <View style={{ gap: spacing.sm }}>
                {s.body.map((p) => (
                  <AppText key={p}>{p}</AppText>
                ))}
              </View>
            </Glass>
          </FadeIn>
        ))}
      </ScrollView>
    </Screen>
  );
}
