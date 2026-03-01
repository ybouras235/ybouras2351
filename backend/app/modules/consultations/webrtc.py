"""WebRTC signaling via WebSocket for peer-to-peer video consultations."""
import json
from typing import Dict, Set
from fastapi import WebSocket, WebSocketDisconnect

# Room state: room_id -> set of WebSocket connections
_rooms: Dict[str, Set[WebSocket]] = {}


class SignalingRoom:
    """Manages WebSocket connections for a single consultation room."""

    def __init__(self, room_id: str):
        self.room_id = room_id
        self.connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.connections.add(websocket)
        # Notify others that a participant joined
        await self.broadcast(
            {"type": "peer_joined", "count": len(self.connections)},
            exclude=websocket,
        )

    async def disconnect(self, websocket: WebSocket) -> None:
        self.connections.discard(websocket)
        # Notify remaining participants
        await self.broadcast(
            {"type": "peer_left", "count": len(self.connections)},
        )
        # Clean up empty rooms
        if not self.connections and self.room_id in _rooms:
            del _rooms[self.room_id]

    async def relay(self, sender: WebSocket, message: dict) -> None:
        """Relay SDP offer/answer or ICE candidate to all other participants."""
        await self.broadcast(message, exclude=sender)

    async def broadcast(self, message: dict, exclude: WebSocket | None = None) -> None:
        disconnected = set()
        for ws in self.connections:
            if ws == exclude:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                disconnected.add(ws)
        for ws in disconnected:
            self.connections.discard(ws)


def get_or_create_room(room_id: str) -> SignalingRoom:
    if room_id not in _rooms:
        _rooms[room_id] = set()
    # Return a SignalingRoom wrapper backed by the shared set
    room = SignalingRoom(room_id)
    room.connections = _rooms.setdefault(room_id, set())
    return room


async def handle_signaling(websocket: WebSocket, room_id: str, user_id: str) -> None:
    """Main WebSocket handler for WebRTC signaling."""
    room = get_or_create_room(room_id)

    # Limit to 2 participants (patient + doctor)
    if len(room.connections) >= 2:
        await websocket.close(code=4000, reason="Room is full")
        return

    await room.connect(websocket)

    try:
        while True:
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
                msg_type = message.get("type", "")

                # Only relay valid signaling messages
                if msg_type in ("offer", "answer", "ice-candidate", "chat"):
                    message["from"] = user_id
                    await room.relay(websocket, message)

            except json.JSONDecodeError:
                await websocket.send_json({"type": "error", "detail": "Invalid JSON"})

    except WebSocketDisconnect:
        await room.disconnect(websocket)
