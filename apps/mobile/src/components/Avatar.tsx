import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { mediaUri } from '../config';
import { authHeaders } from '../services/api';
import { useTheme } from '../theme';
import { initials } from '../utils/format';

export function Avatar({ name, url, size = 48 }: { name: string; url?: string | null; size?: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const base = { width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: colors.rim };

  if (url && !failed) {
    return (
      <Image
        // Avatars are served behind authentication, so the access token goes in the request headers.
        source={{ uri: mediaUri(url), headers: authHeaders() }}
        onError={() => setFailed(true)}
        style={[base, { backgroundColor: colors.surface }]}
        accessibilityLabel={`${name} profile picture`}
      />
    );
  }
  return (
    <View style={[base, { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: colors.onPrimary, fontWeight: '600', fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}
