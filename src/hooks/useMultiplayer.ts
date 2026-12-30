import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClientMessage,
  FighterId,
  LobbyRoomSummary,
  NetFightEvent,
  NetRoomSnapshot,
  PunchType,
  ServerMessage,
} from '../shared/fighters';

export interface MultiplayerState {
  connected: boolean;
  playerId: string | null;
  onlineCount: number;
  rooms: LobbyRoomSummary[];
  activeRoom: NetRoomSnapshot | null;
  mySlot: 0 | 1 | null;
  error: string | null;
}

export function useMultiplayer(
  onSnapshot: (snap: NetRoomSnapshot) => void,
  onFightEvent: (ev: NetFightEvent) => void,
) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const onSnapshotRef = useRef(onSnapshot);
  const onEventRef = useRef(onFightEvent);
  onSnapshotRef.current = onSnapshot;
  onEventRef.current = onFightEvent;

  const [state, setState] = useState<MultiplayerState>({
    connected: false,
    playerId: null,
    onlineCount: 0,
    rooms: [],
    activeRoom: null,
    mySlot: null,
    error: null,
  });

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setState((prev) => ({ ...prev, connected: true, error: null }));
        ws.send(JSON.stringify({ type: 'list_rooms' }));
      };

      ws.onmessage = (evt) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(String(evt.data)) as ServerMessage;
          if (msg.type === 'welcome') {
            setState((prev) => ({ ...prev, playerId: msg.playerId, onlineCount: msg.onlineCount }));
          } else if (msg.type === 'lobby_update') {
            setState((prev) => ({ ...prev, onlineCount: msg.onlineCount, rooms: msg.rooms }));
          } else if (msg.type === 'room_joined') {
            setState((prev) => ({
              ...prev,
              activeRoom: msg.snapshot,
              mySlot: msg.slot,
              error: null,
            }));
            onSnapshotRef.current(msg.snapshot);
          } else if (msg.type === 'room_state') {
            setState((prev) => ({ ...prev, activeRoom: msg.snapshot }));
            onSnapshotRef.current(msg.snapshot);
          } else if (msg.type === 'fight_event') {
            onEventRef.current(msg.event);
          } else if (msg.type === 'error') {
            setState((prev) => ({ ...prev, error: msg.message }));
          }
        } catch {
          // Ignore invalid packet
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setState((prev) => ({ ...prev, connected: false }));
        reconnectTimerRef.current = window.setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, []);

  const quickMatch = useCallback(
    (name: string, fighterId: FighterId) => {
      setState((prev) => ({ ...prev, error: null }));
      send({ type: 'quick_match', name, fighterId });
    },
    [send],
  );

  const createRoom = useCallback(
    (name: string, fighterId: FighterId) => {
      setState((prev) => ({ ...prev, error: null }));
      send({ type: 'create_room', name, fighterId });
    },
    [send],
  );

  const joinRoom = useCallback(
    (code: string, name: string, fighterId: FighterId) => {
      setState((prev) => ({ ...prev, error: null }));
      send({ type: 'join_room', code, name, fighterId });
    },
    [send],
  );

  const leaveRoom = useCallback(() => {
    send({ type: 'leave_room' });
    setState((prev) => ({ ...prev, activeRoom: null, mySlot: null }));
  }, [send]);

  const sendMove = useCallback(
    (x: number, z: number, yaw: number, guarding: boolean, slip: -1 | 0 | 1 | 2) => {
      send({ type: 'input_move', x, z, yaw, guarding, slip });
    },
    [send],
  );

  const sendPunch = useCallback(
    (punch: PunchType) => send({ type: 'input_punch', punch }),
    [send],
  );

  const sendSpecial = useCallback(() => send({ type: 'input_special' }), [send]);
  const sendRecover = useCallback(() => send({ type: 'input_recover' }), [send]);

  return {
    ...state,
    quickMatch,
    createRoom,
    joinRoom,
    leaveRoom,
    sendMove,
    sendPunch,
    sendSpecial,
    sendRecover,
  };
}
