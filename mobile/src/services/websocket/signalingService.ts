/**
 * WebRTC Signaling Service — WebSocket-based peer negotiation.
 *
 * Connects to the FastAPI WebSocket endpoint:
 *   ws://<host>/api/v1/consultations/ws/<room_id>?token=<jwt>
 *
 * Message flow:
 *  1. Caller sends { type: "offer", sdp }
 *  2. Callee receives offer, sends { type: "answer", sdp }
 *  3. Both exchange { type: "ice-candidate", candidate }
 */

import { API_BASE_URL } from '../api/client';

export type SignalingMessage =
  | { type: 'offer'; sdp: string }
  | { type: 'answer'; sdp: string }
  | { type: 'ice-candidate'; candidate: RTCIceCandidateInit }
  | { type: 'peer-joined' }
  | { type: 'peer-left' }
  | { type: 'chat'; text: string }
  | { type: 'error'; message: string };

type MessageHandler = (msg: SignalingMessage) => void;
type StateHandler = (connected: boolean) => void;

export class SignalingService {
  private ws: WebSocket | null = null;
  private roomId: string;
  private token: string;
  private onMessage: MessageHandler;
  private onStateChange: StateHandler;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldReconnect = true;
  private reconnectAttempts = 0;
  private readonly MAX_RECONNECT_ATTEMPTS = 5;

  constructor(
    roomId: string,
    token: string,
    onMessage: MessageHandler,
    onStateChange: StateHandler,
  ) {
    this.roomId = roomId;
    this.token = token;
    this.onMessage = onMessage;
    this.onStateChange = onStateChange;
  }

  connect(): void {
    const wsUrl = API_BASE_URL.replace(/^http/, 'ws');
    const url = `${wsUrl}/api/v1/consultations/ws/${this.roomId}?token=${encodeURIComponent(this.token)}`;

    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.onStateChange(true);
    };

    this.ws.onmessage = (event: MessageEvent) => {
      try {
        const msg: SignalingMessage = JSON.parse(event.data as string);
        this.onMessage(msg);
      } catch {
        // ignore malformed messages
      }
    };

    this.ws.onerror = () => {
      // onclose will fire after onerror
    };

    this.ws.onclose = () => {
      this.onStateChange(false);
      if (this.shouldReconnect && this.reconnectAttempts < this.MAX_RECONNECT_ATTEMPTS) {
        const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 30000);
        this.reconnectTimer = setTimeout(() => {
          this.reconnectAttempts++;
          this.connect();
        }, delay);
      }
    };
  }

  send(msg: SignalingMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  sendOffer(sdp: string): void {
    this.send({ type: 'offer', sdp });
  }

  sendAnswer(sdp: string): void {
    this.send({ type: 'answer', sdp });
  }

  sendIceCandidate(candidate: RTCIceCandidateInit): void {
    this.send({ type: 'ice-candidate', candidate });
  }

  sendChatMessage(text: string): void {
    this.send({ type: 'chat', text });
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
