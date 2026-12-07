import { useQuery } from '@tanstack/react-query';
import { getPeerPublicKey, hasKeys } from './keys';

/**
 * Whether messages to this person are end-to-end encrypted: this phone has its keys and the other person has published one.
 * `undefined` while we are still finding out; `false` for groups (no peer).
 */
export function usePeerEncryption(peerId: string | undefined): boolean | undefined {
  const query = useQuery({
    queryKey: ['peer-key', peerId],
    queryFn: async () => (await getPeerPublicKey(peerId!)) !== null,
    enabled: !!peerId,
    staleTime: 60_000,
  });
  if (!peerId) return false;
  if (!hasKeys()) return false;
  return query.data;
}
