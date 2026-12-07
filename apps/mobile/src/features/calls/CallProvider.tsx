import { Ionicons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, PermissionsAndroid, Platform, Pressable, StyleSheet, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  SocketEvents,
  type CallEndReason,
  type CallEndedPayload,
  type CallIncomingPayload,
  type CallSignalPayload,
  type IceServerDTO,
  type SocketAck,
  type UserDTO,
} from '@nusa/shared';
import { Avatar } from '../../components/Avatar';
import { FadeIn } from '../../components/motion';
import { AppText } from '../../components/ui';
import { VerifiedName } from '../../components/VerifiedBadge';
import { api } from '../../services/api';
import { connectSocket, getSocket } from '../../services/socket';
import { radius, spacing, useTheme } from '../../theme';
import { impact, success, warning } from '../../utils/haptics';
import { useAuth } from '../auth/AuthContext';

// ---- the slice of react-native-webrtc we use ---------------------------------------------
// Loaded lazily so a build without the native module shows "calls unavailable" instead of crashing at startup.

interface RtcTrack {
  enabled: boolean;
  stop(): void;
}
interface RtcStream {
  getTracks(): RtcTrack[];
  getAudioTracks(): RtcTrack[];
}
interface RtcPeer {
  connectionState: string;
  addTrack(track: RtcTrack, stream: RtcStream): unknown;
  createOffer(options?: object): Promise<{ type: string; sdp?: string }>;
  createAnswer(options?: object): Promise<{ type: string; sdp?: string }>;
  setLocalDescription(description: unknown): Promise<void>;
  setRemoteDescription(description: unknown): Promise<void>;
  addIceCandidate(candidate: unknown): Promise<void>;
  addEventListener(type: string, listener: (event: { candidate?: unknown }) => void): void;
  close(): void;
}
interface WebRTC {
  RTCPeerConnection: new (config: object) => RtcPeer;
  RTCSessionDescription: new (description: object) => unknown;
  RTCIceCandidate: new (candidate: object) => unknown;
  mediaDevices: { getUserMedia(constraints: object): Promise<RtcStream> };
}

function loadWebRTC(): WebRTC | null {
  try {
    return require('react-native-webrtc') as WebRTC;
  } catch {
    return null;
  }
}

// ---- state ---------------------------------------------------------------------------------

export type CallPhase = 'idle' | 'calling' | 'ringing' | 'connecting' | 'active' | 'ended';

interface CallState {
  phase: CallPhase;
  callId: string | null;
  peer: UserDTO | null;
  muted: boolean;
  seconds: number;
  endedText: string;
}

const IDLE: CallState = { phase: 'idle', callId: null, peer: null, muted: false, seconds: 0, endedText: '' };

const ENDED_TEXT: Record<CallEndReason, string> = {
  hangup: 'Call ended',
  rejected: 'Call declined',
  missed: 'No answer',
  busy: 'Line busy',
  unavailable: 'Not available',
  failed: 'Connection lost',
};

interface CallValue {
  phase: CallPhase;
  startCall: (peer: UserDTO) => void;
}

const CallContext = createContext<CallValue>({ phase: 'idle', startCall: () => undefined });
export const useCall = () => useContext(CallContext);

async function ensureMicrophone(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: 'Microphone',
    message: 'NUSA needs the microphone so the other person can hear you.',
    buttonPositive: 'Allow',
    buttonNegative: 'Not now',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/** Voice calls: signaling over the app's socket, audio directly between the two phones over WebRTC. */
export function CallProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [state, setState] = useState<CallState>(IDLE);
  const stateRef = useRef(state);
  stateRef.current = state;

  const pc = useRef<RtcPeer | null>(null);
  const stream = useRef<RtcStream | null>(null);
  const pendingCandidates = useRef<unknown[]>([]);
  const haveRemote = useRef(false);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iceServers = useRef<IceServerDTO[]>([]);

  const emit = useCallback((event: string, payload: unknown) => {
    const socket = getSocket();
    if (!socket?.connected) return Promise.reject(new Error('offline'));
    return new Promise<unknown>((resolve, reject) => {
      socket.timeout(8000).emit(event, payload, (timeout: Error | null, res: SocketAck<unknown>) => {
        if (timeout) reject(timeout);
        else if (res?.ok) resolve(res.data);
        else reject(Object.assign(new Error(res?.error?.message ?? 'Request failed'), { code: res?.error?.code }));
      });
    });
  }, []);

  const releaseMedia = useCallback(() => {
    Vibration.cancel();
    if (ticker.current) clearInterval(ticker.current);
    ticker.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    pc.current?.close();
    pc.current = null;
    pendingCandidates.current = [];
    haveRemote.current = false;
  }, []);

  /** Shows the outcome for a moment, then returns to idle. */
  const finish = useCallback(
    (reason: CallEndReason | string) => {
      if (stateRef.current.phase === 'idle' || stateRef.current.phase === 'ended') return;
      releaseMedia();
      const text = ENDED_TEXT[reason as CallEndReason] ?? String(reason);
      setState((s) => ({ ...s, phase: 'ended', endedText: text }));
      if (endTimer.current) clearTimeout(endTimer.current);
      endTimer.current = setTimeout(() => setState(IDLE), 1600);
    },
    [releaseMedia],
  );

  const sendSignal = useCallback(
    (callId: string, data: unknown) => {
      void emit(SocketEvents.CallSignal, { callId, data }).catch(() => undefined);
    },
    [emit],
  );

  /** Creates the peer connection with the microphone attached. Throws a readable error when that is impossible. */
  const createPeer = useCallback(
    async (callId: string) => {
      const rtc = loadWebRTC();
      if (!rtc) throw new Error('Calls are not available in this version of NUSA.');
      if (!(await ensureMicrophone())) throw new Error('Microphone permission is needed to make calls.');
      const local = await rtc.mediaDevices.getUserMedia({ audio: true, video: false });
      stream.current = local;
      const peer = new rtc.RTCPeerConnection({ iceServers: iceServers.current });
      pc.current = peer;
      local.getTracks().forEach((t) => peer.addTrack(t, local));
      peer.addEventListener('icecandidate', (e) => {
        if (e.candidate) sendSignal(callId, { candidate: e.candidate });
      });
      peer.addEventListener('connectionstatechange', () => {
        const s = peer.connectionState;
        if (s === 'connected') {
          success();
          setState((cur) => {
            if (cur.callId !== callId || cur.phase === 'active') return cur;
            if (ticker.current) clearInterval(ticker.current);
            ticker.current = setInterval(() => setState((c) => (c.phase === 'active' ? { ...c, seconds: c.seconds + 1 } : c)), 1000);
            return { ...cur, phase: 'active', seconds: 0 };
          });
        } else if (s === 'failed') {
          void emit(SocketEvents.CallEnd, { callId }).catch(() => undefined);
          finish('failed');
        }
      });
      return { rtc, peer };
    },
    [emit, finish, sendSignal],
  );

  const flushCandidates = useCallback(async (rtc: WebRTC) => {
    const queued = pendingCandidates.current;
    pendingCandidates.current = [];
    for (const c of queued) await pc.current?.addIceCandidate(new rtc.RTCIceCandidate(c as object)).catch(() => undefined);
  }, []);

  // ---- outgoing ------------------------------------------------------------------------------
  const startCall = useCallback(
    (peerUser: UserDTO) => {
      if (stateRef.current.phase !== 'idle') return;
      if (!loadWebRTC()) {
        Alert.alert('Calls unavailable', 'This version of NUSA does not include voice calls. Please update the app.');
        return;
      }
      setState({ ...IDLE, phase: 'calling', peer: peerUser });
      void (async () => {
        try {
          if (!(await ensureMicrophone())) throw new Error('Microphone permission is needed to make calls.');
          const ice = await api<{ iceServers: IceServerDTO[] }>('/calls/ice');
          iceServers.current = ice.iceServers;
          const res = (await emit(SocketEvents.CallInvite, { userId: peerUser.id })) as { callId: string };
          setState((s) => ({ ...s, callId: res.callId }));
          Vibration.vibrate(60);
        } catch (err) {
          const code = (err as { code?: string }).code;
          releaseMedia();
          setState(IDLE);
          Alert.alert(code === 'busy' ? 'Line busy' : 'Could not start the call', err instanceof Error ? err.message : 'Please try again.');
        }
      })();
    },
    [emit, releaseMedia],
  );

  // ---- incoming ------------------------------------------------------------------------------
  const accept = useCallback(async () => {
    const { callId } = stateRef.current;
    if (!callId) return;
    Vibration.cancel();
    setState((s) => ({ ...s, phase: 'connecting' }));
    try {
      const ice = await api<{ iceServers: IceServerDTO[] }>('/calls/ice');
      iceServers.current = ice.iceServers;
      await createPeer(callId);
      await emit(SocketEvents.CallAccept, { callId });
    } catch (err) {
      void emit(SocketEvents.CallReject, { callId }).catch(() => undefined);
      releaseMedia();
      setState(IDLE);
      Alert.alert('Could not answer', err instanceof Error ? err.message : 'Please try again.');
    }
  }, [createPeer, emit, releaseMedia]);

  const decline = useCallback(() => {
    const { callId } = stateRef.current;
    if (callId) void emit(SocketEvents.CallReject, { callId }).catch(() => undefined);
    releaseMedia();
    setState(IDLE);
  }, [emit, releaseMedia]);

  const hangup = useCallback(() => {
    const { callId } = stateRef.current;
    if (callId) void emit(SocketEvents.CallEnd, { callId }).catch(() => undefined);
    finish('hangup');
  }, [emit, finish]);

  const toggleMute = useCallback(() => {
    impact();
    setState((s) => {
      const muted = !s.muted;
      stream.current?.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
      return { ...s, muted };
    });
  }, []);

  // ---- server events -------------------------------------------------------------------------
  useEffect(() => {
    if (status !== 'ready') return;
    const socket = connectSocket();

    const onIncoming = (p: CallIncomingPayload) => {
      const cur = stateRef.current;
      if (cur.callId === p.callId) return;
      if (cur.phase !== 'idle') {
        // Already busy: the server also refuses new invites, this covers a race.
        void emit(SocketEvents.CallReject, { callId: p.callId }).catch(() => undefined);
        return;
      }
      setState({ ...IDLE, phase: 'ringing', callId: p.callId, peer: p.caller });
      Vibration.vibrate([0, 700, 1000], true);
    };

    const onAccepted = async ({ callId }: { callId: string }) => {
      if (stateRef.current.callId !== callId) return;
      setState((s) => ({ ...s, phase: 'connecting' }));
      try {
        const { rtc, peer } = await createPeer(callId);
        const offer = await peer.createOffer({ offerToReceiveAudio: true });
        await peer.setLocalDescription(new rtc.RTCSessionDescription(offer));
        sendSignal(callId, { description: offer });
      } catch (err) {
        void emit(SocketEvents.CallEnd, { callId }).catch(() => undefined);
        releaseMedia();
        setState(IDLE);
        Alert.alert('Call failed', err instanceof Error ? err.message : 'Please try again.');
      }
    };

    const onSignal = async ({ callId, data }: CallSignalPayload) => {
      if (stateRef.current.callId !== callId) return;
      const rtc = loadWebRTC();
      const peer = pc.current;
      if (!rtc || !peer) return;
      const msg = data as { description?: { type: string; sdp?: string }; candidate?: object };
      try {
        if (msg.description) {
          await peer.setRemoteDescription(new rtc.RTCSessionDescription(msg.description));
          haveRemote.current = true;
          if (msg.description.type === 'offer') {
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(new rtc.RTCSessionDescription(answer));
            sendSignal(callId, { description: answer });
          }
          await flushCandidates(rtc);
        } else if (msg.candidate) {
          if (haveRemote.current) await peer.addIceCandidate(new rtc.RTCIceCandidate(msg.candidate));
          else pendingCandidates.current.push(msg.candidate);
        }
      } catch {
        // A single bad signal should not kill the call; connection state decides that.
      }
    };

    const onEnded = ({ callId, reason }: CallEndedPayload) => {
      if (stateRef.current.callId !== callId) return;
      if (reason !== 'hangup') warning();
      // A ringing call that ends was never answered, so there is no media to show as "ended".
      if (stateRef.current.phase === 'ringing') {
        releaseMedia();
        setState(IDLE);
        return;
      }
      finish(reason);
    };

    socket.on(SocketEvents.CallIncoming, onIncoming);
    socket.on(SocketEvents.CallAccepted, onAccepted);
    socket.on(SocketEvents.CallSignal, onSignal);
    socket.on(SocketEvents.CallEnded, onEnded);
    return () => {
      socket.off(SocketEvents.CallIncoming, onIncoming);
      socket.off(SocketEvents.CallAccepted, onAccepted);
      socket.off(SocketEvents.CallSignal, onSignal);
      socket.off(SocketEvents.CallEnded, onEnded);
      releaseMedia();
      setState(IDLE);
    };
  }, [status, emit, createPeer, finish, flushCandidates, releaseMedia, sendSignal]);

  useEffect(
    () => () => {
      if (endTimer.current) clearTimeout(endTimer.current);
    },
    [],
  );

  const value = useMemo<CallValue>(() => ({ phase: state.phase, startCall }), [state.phase, startCall]);

  return (
    <CallContext.Provider value={value}>
      {children}
      {state.phase !== 'idle' ? <CallScreen state={state} onAccept={() => void accept()} onDecline={decline} onHangup={hangup} onMute={toggleMute} /> : null}
    </CallContext.Provider>
  );
}

// ---- screen ----------------------------------------------------------------------------------

function formatDuration(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function RoundButton({ icon, label, color, iconColor, onPress, active }: { icon: keyof typeof Ionicons.glyphMap; label: string; color: string; iconColor: string; onPress: () => void; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.round, { backgroundColor: color, opacity: pressed ? 0.8 : 1, borderWidth: active ? 2 : 0, borderColor: colors.text }]}
      >
        <Ionicons name={icon} size={30} color={iconColor} />
      </Pressable>
      <AppText variant="caption" muted style={{ marginTop: spacing.sm }}>
        {label}
      </AppText>
    </View>
  );
}

function CallScreen({ state, onAccept, onDecline, onHangup, onMute }: { state: CallState; onAccept: () => void; onDecline: () => void; onHangup: () => void; onMute: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { peer, phase } = state;
  const subtitle =
    phase === 'calling' ? 'Calling…' : phase === 'ringing' ? 'NUSA voice call' : phase === 'connecting' ? 'Connecting…' : phase === 'active' ? formatDuration(state.seconds) : state.endedText;

  return (
    <View style={[StyleSheet.absoluteFill, styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]} accessibilityViewIsModal>
      <FadeIn style={{ alignItems: 'center' }}>
        {peer ? <Avatar name={peer.displayName} url={peer.avatarUrl} size={132} /> : null}
        <View style={{ marginTop: spacing.lg }}>
          {peer ? <VerifiedName name={peer.displayName} verified={peer.verified} variant="heading" size={22} style={{ fontSize: 26, fontWeight: '700' }} /> : null}
        </View>
        <AppText muted style={{ marginTop: spacing.sm, fontSize: 17 }}>
          {subtitle}
        </AppText>
      </FadeIn>

      <View style={styles.controls}>
        {phase === 'ringing' ? (
          <>
            <RoundButton icon="close" label="Decline" color={colors.danger} iconColor="#FFFFFF" onPress={onDecline} />
            <RoundButton icon="call" label="Answer" color={colors.success} iconColor="#0B0B0D" onPress={onAccept} />
          </>
        ) : phase === 'ended' ? null : (
          <>
            <RoundButton icon={state.muted ? 'mic-off' : 'mic'} label={state.muted ? 'Unmute' : 'Mute'} color={colors.surfaceStrong} iconColor={colors.text} onPress={onMute} active={state.muted} />
            <RoundButton icon="call" label="End" color={colors.danger} iconColor="#FFFFFF" onPress={onHangup} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'space-between' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 56, minHeight: 100 },
  round: { width: 72, height: 72, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
