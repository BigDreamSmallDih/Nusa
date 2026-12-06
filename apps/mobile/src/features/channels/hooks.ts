import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChannelDTO, ChannelPostDTO } from '@nusa/shared';
import { api } from '../../services/api';

export const channelKeys = {
  list: ['channels'] as const,
  discover: ['channels', 'discover'] as const,
  one: (id: string) => ['channel', id] as const,
  posts: (id: string) => ['channel-posts', id] as const,
};

export function useChannels(enabled = true) {
  return useQuery({ queryKey: channelKeys.list, queryFn: () => api<ChannelDTO[]>('/channels'), enabled });
}

export function useDiscoverChannels() {
  return useQuery({ queryKey: channelKeys.discover, queryFn: () => api<ChannelDTO[]>('/channels/discover'), staleTime: 30_000 });
}

export function useChannel(id: string) {
  return useQuery({ queryKey: channelKeys.one(id), queryFn: () => api<ChannelDTO>(`/channels/${id}`), enabled: !!id });
}

export function useChannelPosts(id: string) {
  return useQuery({ queryKey: channelKeys.posts(id), queryFn: () => api<ChannelPostDTO[]>(`/channels/${id}/posts`, { query: { limit: 50 } }), enabled: !!id });
}

function useRefreshChannels() {
  const qc = useQueryClient();
  return (id?: string) => {
    void qc.invalidateQueries({ queryKey: channelKeys.list });
    void qc.invalidateQueries({ queryKey: channelKeys.discover });
    if (id) {
      void qc.invalidateQueries({ queryKey: channelKeys.one(id) });
      void qc.invalidateQueries({ queryKey: channelKeys.posts(id) });
    }
  };
}

export function useFollowChannel(id: string) {
  const refresh = useRefreshChannels();
  return useMutation({
    mutationFn: (follow: boolean) => api<ChannelDTO>(`/channels/${id}/follow`, { method: follow ? 'PUT' : 'DELETE' }),
    onSuccess: () => refresh(id),
  });
}

export function usePostToChannel(id: string) {
  const refresh = useRefreshChannels();
  return useMutation({
    mutationFn: (body: string) => api<ChannelPostDTO>(`/channels/${id}/posts`, { method: 'POST', body: { body } }),
    onSuccess: () => refresh(id),
  });
}

export function useCreateChannel() {
  const refresh = useRefreshChannels();
  return useMutation({
    mutationFn: (input: { handle: string; name: string; description: string }) => api<ChannelDTO>('/channels', { method: 'POST', body: input }),
    onSuccess: () => refresh(),
  });
}

export async function markChannelRead(id: string): Promise<void> {
  await api(`/channels/${id}/read`, { method: 'POST' }).catch(() => undefined);
}
