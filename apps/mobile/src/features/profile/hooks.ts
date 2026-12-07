import { useMutation, useQuery } from '@tanstack/react-query';
import type { ActivityType, FindCodeDTO, MeDTO, ProfileDTO, UserDTO } from '@nusa/shared';
import { api } from '../../services/api';

export function useProfile(id: string) {
  return useQuery({ queryKey: ['profile', id], queryFn: () => api<ProfileDTO>(`/users/${id}/profile`), enabled: !!id, refetchInterval: 30_000 });
}

export function useFindCode() {
  return useQuery({ queryKey: ['find-code'], queryFn: () => api<FindCodeDTO | null>('/users/me/find-code') });
}

export function useCreateFindCode() {
  return useMutation({ mutationFn: () => api<FindCodeDTO>('/users/me/find-code', { method: 'POST' }) });
}

export function useRedeemFindCode() {
  return useMutation({ mutationFn: (code: string) => api<UserDTO>('/users/find-code/redeem', { method: 'POST', body: { code } }) });
}

export function useSetActivity() {
  return useMutation({ mutationFn: (v: { type: ActivityType; text: string }) => api<MeDTO>('/users/me/activity', { method: 'PUT', body: v }) });
}

export function useClearActivity() {
  return useMutation({ mutationFn: () => api<MeDTO>('/users/me/activity', { method: 'DELETE' }) });
}

/** Human label and icon for an activity type, shared by the profile and the editor. */
export const ACTIVITY_META: Record<ActivityType, { label: string; verb: string; icon: string }> = {
  PLAYING: { label: 'Playing', verb: 'Playing', icon: 'game-controller' },
  LISTENING: { label: 'Listening', verb: 'Listening to', icon: 'headset' },
  WATCHING: { label: 'Watching', verb: 'Watching', icon: 'tv' },
  WORKING: { label: 'Working', verb: 'Working on', icon: 'briefcase' },
  STUDYING: { label: 'Studying', verb: 'Studying', icon: 'book' },
  CUSTOM: { label: 'Custom', verb: '', icon: 'chatbubble-ellipses' },
};
