import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import {
  SocketEvents,
  type ConversationDTO,
  type ConversationEventPayload,
  type MessageDTO,
  type TypingUpdatePayload,
} from '@nusa/shared';
import { api } from '../../services/api';
import { connectSocket, disconnectSocket } from '../../services/socket';
import { useAuth } from '../auth/AuthContext';
import { channelKeys } from '../channels/hooks';
import { upsertMessage, type MessagesData } from './cache';
import { keys } from './hooks';

interface RealtimeValue {
  /** User ids currently typing in a conversation. */
  typingIn: (conversationId: string) => string[];
}

const RealtimeContext = createContext<RealtimeValue>({ typingIn: () => [] });

const TYPING_TTL_MS = 4000;

/** Keeps the React Query cache in sync with server events and routes push-notification taps. */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const [version, bump] = useState(0);
  const typing = useRef(new Map<string, Map<string, ReturnType<typeof setTimeout>>>());

  useEffect(() => {
    if (status !== 'ready') return;
    // Start loading the chat list right away so it is usually ready before the first screen paints.
    void qc.prefetchQuery({ queryKey: keys.conversations, queryFn: () => api<ConversationDTO[]>('/conversations') });
    const socket = connectSocket();

    const onMessage = (m: MessageDTO) => {
      // Only extend histories that are already loaded; others fetch fresh when opened.
      qc.setQueryData<MessagesData | undefined>(keys.messages(m.conversationId), (d) => (d ? upsertMessage(d, m) : d));
      void qc.invalidateQueries({ queryKey: keys.conversations });
    };
    const onReceipt = (p: { conversationId: string }) => {
      void qc.invalidateQueries({ queryKey: keys.messages(p.conversationId) });
      void qc.invalidateQueries({ queryKey: keys.conversations });
    };
    const onConversationUpdated = (p: ConversationEventPayload) => {
      void qc.invalidateQueries({ queryKey: keys.conversations });
      void qc.invalidateQueries({ queryKey: keys.conversation(p.conversationId) });
    };
    const onConversationRemoved = (p: ConversationEventPayload) => {
      qc.removeQueries({ queryKey: keys.conversation(p.conversationId) });
      qc.removeQueries({ queryKey: keys.messages(p.conversationId) });
      void qc.invalidateQueries({ queryKey: keys.conversations });
    };
    const onTyping = (p: TypingUpdatePayload) => {
      const perConv = typing.current.get(p.conversationId) ?? new Map();
      clearTimeout(perConv.get(p.userId));
      perConv.set(
        p.userId,
        setTimeout(() => {
          perConv.delete(p.userId);
          bump((n) => n + 1);
        }, TYPING_TTL_MS),
      );
      typing.current.set(p.conversationId, perConv);
      bump((n) => n + 1);
    };
    const onChannelPost = (p: { channelId: string }) => {
      void qc.invalidateQueries({ queryKey: channelKeys.list });
      void qc.invalidateQueries({ queryKey: channelKeys.posts(p.channelId) });
      void qc.invalidateQueries({ queryKey: channelKeys.one(p.channelId) });
    };
    // After a reconnect, anything may have changed while we were away.
    const onConnect = () => void qc.invalidateQueries();

    socket.on(SocketEvents.NewMessage, onMessage);
    socket.on(SocketEvents.ReceiptUpdate, onReceipt);
    socket.on(SocketEvents.ConversationUpdated, onConversationUpdated);
    socket.on(SocketEvents.ConversationRemoved, onConversationRemoved);
    socket.on(SocketEvents.TypingUpdate, onTyping);
    socket.on(SocketEvents.ChannelPost, onChannelPost);
    socket.on('connect', onConnect);

    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') connectSocket();
    });
    const timers = typing.current;

    return () => {
      appState.remove();
      timers.forEach((perConv) => perConv.forEach((t) => clearTimeout(t)));
      timers.clear();
      disconnectSocket();
    };
  }, [status, qc]);

  // Tapping a push notification opens that conversation.
  useEffect(() => {
    if (status !== 'ready') return;
    const open = (data: unknown) => {
      const payload = data as { conversationId?: unknown; channelId?: unknown } | null;
      if (typeof payload?.conversationId === 'string') router.push(`/chat/${payload.conversationId}`);
      else if (typeof payload?.channelId === 'string') router.push(`/channel/${payload.channelId}`);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    return () => sub.remove();
  }, [status, router]);

  const typingIn = useCallback((conversationId: string) => [...(typing.current.get(conversationId)?.keys() ?? [])], []);
  // `version` changes whenever typing state changes so consumers re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(() => ({ typingIn }), [typingIn, version]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime(): RealtimeValue {
  return useContext(RealtimeContext);
}
