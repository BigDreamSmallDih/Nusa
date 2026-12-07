import { Image } from 'react-native';
import { useTheme } from '../theme';
import { Avatar } from './Avatar';

const NUSA_ICON = require('../../assets/icon.png');

/** The NUSA channel shows the NUSA artwork; other channels show their initials. */
export function ChannelAvatar({ name, official, size = 52 }: { name: string; official: boolean; size?: number }) {
  const { colors } = useTheme();
  if (!official) return <Avatar name={name} size={size} />;
  return (
    <Image
      source={NUSA_ICON}
      accessibilityLabel="NUSA"
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: colors.rim, backgroundColor: colors.background }}
    />
  );
}
