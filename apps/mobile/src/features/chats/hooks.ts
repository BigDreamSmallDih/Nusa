import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { AttachmentDTO, ConversationDTO, MessageDTO, Page, ReplyPreviewDTO, UserDTO } from '@nusa/shared';
import { PAGE_SIZE_DEFAULT } from '@nusa/shared';
import { useAuth } from '../auth/AuthContext';
import { api } from '../../services/api';
import { getSocket, markReadViaSocket, sendMessageViaSocket } from '../../services/socket';
import { makeClientId } from '../../utils/format';
import { decryptMessage, encryptForPeer } from '../e2ee/keys';
import { markFailed, markSending, upsertMessage, type LocalMessage, type MessagesData } from './cache';

export const keys = {
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversation', id] as const,
  messages: (id: string) => ['messages', id] as const,
  search: (q: string) => ['search', q] as const,
};

/** The chat list with the last message of every encrypted chat already decrypted. */
export async function fetchConversations(): Promise<ConversationDTO[]> {
  const list = await api<ConversationDTO[]>('/conversations');
  return list.map((c) => (c.lastMessage ? { ...c, lastMessage: decryptMessage(c.lastMessage) } : c));
}

export function useConversations(enabled = true) {
  return useQuery({ queryKey: keys.conversations, queryFn: fetchConversations, enabled });
}

export function useConversation(id: string) {
  return useQuery({ queryKey: keys.conversation(id), queryFn: () => api<ConversationDTO>(`/conversations/${id}`), enabled: !!id });
}

export function useMessages(id: string) {
  return useInfiniteQuery<Page<LocalMessage>, Error, MessagesData, readonly string[], string | undefined>({
    queryKey: keys.messages(id),
    initialPageParam: undefined,
    queryFn: async ({ pageParam }) => {
      const page = await api<Page<MessageDTO>>(`/conversations/${id}/messages`, { query: { cursor: pageParam, limit: PAGE_SIZE_DEFAULT } });
      return { ...page, items: page.items.map(decryptMessage) };
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!id,
  });
}

export function useUserSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: keys.search(q),
    queryFn: () => api<UserDTO[]>('/users/search', { query: { q } }),
    enabled: q.replace(/^@/, '').length >= 2,
    staleTime: 30_000,
  });
}

export function useStartDirectChat() {
  return useMutation({ mutationFn: (userId: string) => api<ConversationDTO>('/conversations/direct', { method: 'POST', body: { userId } }) });
}

/** Sends over the socket when connected, otherwise falls back to the REST endpoint. */
async function deliver(payload: { conversationId: string; body: string | null; clientId: string; attachmentIds: string[]; replyToId: string | null }): Promise<MessageDTO> {
  if (getSocket()?.connected) return sendMessageViaSocket(payload);
  const { conversationId, ...rest } = payload;
  return api<MessageDTO>(`/conversations/${conversationId}/messages`, { method: 'POST', body: rest });
}

export function useSendMessage(conversationId: string) {
  const qc = useQueryClient();
  const { user } = useAuth();

  const run = useCallback(
    async (local: LocalMessage) => {
      try {
        // In a direct chat the text is encrypted on this phone first; the server only ever sees ciphertext.
        const conv =
          qc.getQueryData<ConversationDTO>(keys.conversation(conversationId)) ??
          qc.getQueryData<ConversationDTO[]>(keys.conversations)?.find((c) => c.id === conversationId);
        const peerId = conv?.type === 'DIRECT' ? conv.members.find((m) => m.user.id !== user?.id)?.user.id : undefined;
        let wireBody = local.body;
        if (peerId && wireBody) wireBody = (await encryptForPeer(peerId, wireBody)) ?? wireBody;
        const confirmed = await deliver({
          conversationId,
          body: wireBody,
          clientId: local.clientId!,
          attachmentIds: local.attachments.map((a) => a.id),
          replyToId: local.replyTo?.id ?? null,
        });
        qc.setQueryData<MessagesData>(keys.messages(conversationId), (d) => upsertMessage(d, decryptMessage(confirmed)));
        qc.invalidateQueries({ queryKey: keys.conversations });
      } catch {
        qc.setQueryData<MessagesData>(keys.messages(conversationId), (d) => markFailed(d, local.clientId!));
      }
    },
    [conversationId, qc, user?.id],
  );

  const send = useCallback(
    async (body: string, attachments: AttachmentDTO[] = [], replyTo: ReplyPreviewDTO | null = null) => {
      if (!user) return;
      const clientId = makeClientId();
      const local: LocalMessage = {
        id: `local-${clientId}`,
        conversationId,
        senderId: user.id,
        body: body.trim() || null,
        clientId,
        createdAt: new Date().toISOString(),
        attachments,
        replyTo,
        status: 'sending',
      };
      qc.setQueryData<MessagesData>(keys.messages(conversationId), (d) => upsertMessage(d, local));
      await run(local);
    },
    [conversationId, qc, run, user],
  );

  // Retrying reuses the clientId, so the server never creates a duplicate.
  const retry = useCallback(
    async (message: LocalMessage) => {
      qc.setQueryData<MessagesData>(keys.messages(conversationId), (d) => markSending(d, message.clientId!));
      await run({ ...message, status: 'sending' });
    },
    [conversationId, qc, run],
  );

  return { send, retry };
}

export async function markConversationRead(conversationId: string): Promise<void> {
  try {
    if (getSocket()?.connected) await markReadViaSocket(conversationId);
    else await api(`/conversations/${conversationId}/read`, { method: 'POST' });
  } catch {
    // The next focus/message will try again.
  }
}
