import * as Haptics from 'expo-haptics';

let enabled = true;

export const setHapticsEnabled = (on: boolean) => {
  enabled = on;
};

const safe = (run: () => Promise<void>) => {
  if (!enabled) return;
  run().catch(() => undefined);
};

/** Light tap for selections and toggles. */
export const tap = () => safe(() => Haptics.selectionAsync());
/** Slightly firmer feedback for long-press and send. */
export const impact = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
export const success = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const warning = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
