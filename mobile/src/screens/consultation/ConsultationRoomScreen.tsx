import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  StatusBar,
  Platform,
} from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
  RTCView,
  MediaStream,
} from 'react-native-webrtc';
import { useDispatch } from 'react-redux';
import { ConsultationStackParamList } from '../../types/navigation.types';
import { SignalingService, SignalingMessage } from '../../services/websocket/signalingService';
import { endCall, startCall, updateCallState } from '../../store/slices/consultationSlice';
import { Colors } from '../../theme/colors';

type Props = {
  navigation: StackNavigationProp<ConsultationStackParamList, 'ConsultationRoom'>;
  route: RouteProp<ConsultationStackParamList, 'ConsultationRoom'>;
};

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export const ConsultationRoomScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { consultationId, roomId, token } = route.params;

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [peerConnected, setPeerConnected] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const signalingRef = useRef<SignalingService | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isCaller = useRef(false);

  const handleSignalingMessage = useCallback(async (msg: SignalingMessage) => {
    const pc = pcRef.current;
    if (!pc) return;

    switch (msg.type) {
      case 'peer-joined': {
        // We are the caller — create offer
        setPeerConnected(true);
        isCaller.current = true;
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
        await pc.setLocalDescription(offer);
        signalingRef.current?.sendOffer(offer.sdp!);
        break;
      }

      case 'offer': {
        // We are the callee — create answer
        setPeerConnected(true);
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: msg.sdp }));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        signalingRef.current?.sendAnswer(answer.sdp!);
        break;
      }

      case 'answer': {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: msg.sdp }));
        break;
      }

      case 'ice-candidate': {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
        } catch {
          // ICE errors are non-fatal
        }
        break;
      }

      case 'peer-left': {
        setPeerConnected(false);
        Alert.alert(t('consultation.peerLeft'), t('consultation.peerLeftMessage'), [
          { text: t('common.ok'), onPress: handleEndCall },
        ]);
        break;
      }
    }
  }, []);

  const initCall = useCallback(async () => {
    try {
      // Get user media
      const stream = await mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: 'user',
          width: 640,
          height: 480,
          frameRate: 30,
        },
      }) as MediaStream;
      setLocalStream(stream);

      // Create peer connection
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;

      // Add local tracks
      stream.getTracks().forEach(track => pc.addTrack(track, stream));

      // Handle remote stream
      pc.ontrack = (event: { streams: MediaStream[] }) => {
        if (event.streams[0]) {
          setRemoteStream(event.streams[0]);
          dispatch(updateCallState({ remoteStreamReady: true }));
        }
      };

      // ICE candidate handling
      pc.onicecandidate = (event: { candidate: RTCIceCandidate | null }) => {
        if (event.candidate) {
          signalingRef.current?.sendIceCandidate(event.candidate.toJSON());
        }
      };

      // Connection state
      pc.oniceconnectionstatechange = () => {
        if (['connected', 'completed'].includes(pc.iceConnectionState)) {
          dispatch(updateCallState({ localStreamReady: true }));
        }
      };

      // Connect signaling
      const signaling = new SignalingService(
        roomId,
        token,
        handleSignalingMessage,
        (connected) => setIsConnected(connected),
      );
      signalingRef.current = signaling;
      signaling.connect();

      // Dispatch start call
      dispatch(startCall({ consultationId, roomId }));

      // Start timer
      timerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);

    } catch (err) {
      Alert.alert(t('common.error'), t('consultation.mediaError'));
      navigation.goBack();
    }
  }, [roomId, token, consultationId]);

  useEffect(() => {
    StatusBar.setHidden(true);
    initCall();

    return () => {
      cleanup();
      StatusBar.setHidden(false);
    };
  }, []);

  const cleanup = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    signalingRef.current?.disconnect();
    localStream?.getTracks().forEach(t => t.stop());
    pcRef.current?.close();
    dispatch(endCall());
  };

  const handleEndCall = () => {
    cleanup();
    navigation.navigate('ConsultationList');
  };

  const handleToggleMute = () => {
    localStream?.getAudioTracks().forEach(track => {
      track.enabled = isMuted;
    });
    setIsMuted(!isMuted);
    dispatch(updateCallState({ isMuted: !isMuted }));
  };

  const handleToggleCamera = () => {
    localStream?.getVideoTracks().forEach(track => {
      track.enabled = isCameraOff;
    });
    setIsCameraOff(!isCameraOff);
    dispatch(updateCallState({ isCameraOff: !isCameraOff }));
  };

  const formatDuration = (seconds: number): string => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <View style={styles.container}>
      {/* Remote video (full screen) */}
      {remoteStream ? (
        <RTCView
          streamURL={remoteStream.toURL()}
          style={styles.remoteVideo}
          objectFit="cover"
          mirror={false}
        />
      ) : (
        <View style={styles.waitingContainer}>
          <Text style={styles.waitingText}>
            {peerConnected ? t('consultation.connecting') : t('consultation.waitingForPeer')}
          </Text>
        </View>
      )}

      {/* Local video (picture-in-picture) */}
      {localStream && !isCameraOff && (
        <View style={styles.localVideoContainer}>
          <RTCView
            streamURL={localStream.toURL()}
            style={styles.localVideo}
            objectFit="cover"
            mirror={true}
          />
        </View>
      )}

      {/* Top bar */}
      <View style={styles.topBar}>
        <View style={[styles.signalingDot, { backgroundColor: isConnected ? Colors.accent[500] : Colors.warning }]} />
        <Text style={styles.durationText}>{formatDuration(callDuration)}</Text>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.controlButton, isMuted && styles.controlButtonActive]}
          onPress={handleToggleMute}
        >
          <Text style={styles.controlIcon}>{isMuted ? '🔇' : '🎤'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.endCallButton} onPress={handleEndCall}>
          <Text style={styles.endCallIcon}>📵</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, isCameraOff && styles.controlButtonActive]}
          onPress={handleToggleCamera}
        >
          <Text style={styles.controlIcon}>{isCameraOff ? '📷' : '📸'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  remoteVideo: {
    flex: 1,
  },
  waitingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
  },
  waitingText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '500',
  },
  localVideoContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 60 : 40,
    right: 16,
    width: 100,
    height: 140,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: Colors.primary[400],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 6,
  },
  localVideo: {
    flex: 1,
  },
  topBar: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 16,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  signalingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  durationText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  controls: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 48 : 32,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 24,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlButtonActive: {
    backgroundColor: 'rgba(244, 67, 54, 0.6)',
  },
  controlIcon: {
    fontSize: 24,
  },
  endCallButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.error,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.error,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  endCallIcon: {
    fontSize: 28,
  },
});

export default ConsultationRoomScreen;
