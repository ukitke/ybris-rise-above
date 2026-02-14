// HTTP polling client for Discord (fallback when WebSocket is blocked)
// This provides the same interface as WebSocket-based usePartyRoom but uses HTTP polling

import { useState, useEffect, useRef, useCallback } from 'react';

// Types (matching client.ts)
interface RoomPlayer {
    id: string;
    name: string;
    isHost: boolean;
    isConnected: boolean;
    stats?: { wins: number };
}

interface ActionMessage {
    playerId: string;
    action: string;
    payload?: any;
}

interface ChatMessage {
    type: 'chat';
    sender: string;
    text: string;
    timestamp: number;
}

interface ServerMessage {
    type: string;
    players?: RoomPlayer[];
    hostId?: string;
    status?: 'waiting' | 'playing' | 'finished';
    gameState?: any;
    playerId?: string;
    action?: string;
    payload?: any;
    sender?: string;
    text?: string;
    timestamp?: number;
    chatHistory?: ChatMessage[];
}

// Get the HTTP base URL for PartyKit
function getPartyHttpUrl(roomCode: string): string {
    // In Discord, use the current host with /.proxy prefix
    // Discord's URL Mapping will route to PartyKit
    const host = typeof window !== 'undefined' ? window.location.origin : '';
    return `${host}/parties/main/${roomCode}`;
}

// Hook for HTTP polling-based room connection (Discord only)
export function usePartyRoomHTTP(roomCode: string | null) {
    const [players, setPlayers] = useState<RoomPlayer[]>([]);
    const [hostId, setHostId] = useState<string | null>(null);
    const [status, setStatus] = useState<'waiting' | 'playing' | 'finished'>('waiting');
    const [gameState, setGameState] = useState<any | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [lastAction, setLastAction] = useState<ActionMessage | null>(null);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [connError, setConnError] = useState<string | null>(null);
    const [debugInfo, setDebugInfo] = useState<string>('');
    const [hasSynced, setHasSynced] = useState(false);

    const playerId = useRef<string>('');
    const pollingInterval = useRef<NodeJS.Timeout | null>(null);
    const baseUrl = useRef<string>('');

    // Poll the server for state updates
    const poll = useCallback(async () => {
        if (!baseUrl.current) return;

        try {
            const response = await fetch(`${baseUrl.current}?action=poll`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = await response.json() as ServerMessage;

            if (data.type === 'room_state') {
                setPlayers(data.players || []);
                setHostId(data.hostId || null);
                setStatus(data.status || 'waiting');
                if (data.gameState) setGameState(data.gameState);
                // Sync chat history from server
                if (data.chatHistory && data.chatHistory.length > 0) {
                    setChatMessages(data.chatHistory);
                }
                setHasSynced(true); // Mark as synced
            }

            setIsConnected(true);
            setConnError(null);
        } catch (e) {
            console.error('Polling error:', e);
            setConnError(`Polling failed: ${e}`);
            setIsConnected(false);
        }
    }, []);

    // Send an action to the server
    const sendAction = useCallback(async (action: any) => {
        if (!baseUrl.current) return;

        try {
            const response = await fetch(`${baseUrl.current}?action=send`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(action),
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            // Process updated state from response
            const data = await response.json() as ServerMessage;
            if (data.type === 'room_state') {
                setPlayers(data.players || []);
                setHostId(data.hostId || null);
                setStatus(data.status || 'waiting');
                if (data.gameState) setGameState(data.gameState);
                setHasSynced(true); // Mark as synced
            }
        } catch (e) {
            console.error('Action send error:', e);
            setConnError(`Action failed: ${e}`);
        }
    }, []);

    // Start polling when room code is set
    useEffect(() => {
        if (!roomCode) return;

        baseUrl.current = getPartyHttpUrl(roomCode);
        setHasSynced(false); // Reset on room change

        // Debug info
        const debug = `HTTP Polling Mode\nURL: ${baseUrl.current}\nRoom: ${roomCode}\n`;
        setDebugInfo(debug);
        console.log('=== HTTP Polling Mode ===');
        console.log('Base URL:', baseUrl.current);

        // Initial poll
        poll();

        // Start polling interval (500ms)
        pollingInterval.current = setInterval(poll, 500);

        return () => {
            if (pollingInterval.current) {
                clearInterval(pollingInterval.current);
                pollingInterval.current = null;
            }
        };
    }, [roomCode, poll]);

    // Join room
    const join = useCallback((id: string, name: string) => {
        playerId.current = id;
        const wins = parseInt(localStorage.getItem('masterland_wins') || '0', 10);
        sendAction({
            type: 'join',
            playerId: id,
            playerName: name,
            stats: { wins },
        });
    }, [sendAction]);

    // Leave room
    const leave = useCallback(() => {
        if (!playerId.current) return;
        sendAction({
            type: 'leave',
            playerId: playerId.current,
        });
    }, [sendAction]);

    // Start game (host only)
    const startGame = useCallback(() => {
        if (!playerId.current) return;
        sendAction({
            type: 'start_game',
            playerId: playerId.current,
        });
    }, [sendAction]);

    // Abandon game
    const abandonGame = useCallback(() => {
        if (!playerId.current) return;
        sendAction({
            type: 'abandon_game',
            playerId: playerId.current,
        });
    }, [sendAction]);

    // Send game action
    const sendGameAction = useCallback((action: string, payload?: any) => {
        if (!playerId.current) return;
        sendAction({
            type: 'action',
            playerId: playerId.current,
            action,
            payload,
        });
    }, [sendAction]);

    // Sync full game state (host)
    const syncState = useCallback((state: any) => {
        sendAction({
            type: 'sync_state',
            gameState: state,
        });
    }, [sendAction]);

    // Send chat message
    const sendChat = useCallback((text: string, senderName: string) => {
        if (!playerId.current) return;
        sendAction({
            type: 'chat',
            sender: senderName,
            text,
            timestamp: Date.now(),
        });
        // Optimistic update for polling client
        setChatMessages(prev => [...prev, {
            type: 'chat',
            sender: senderName,
            text,
            timestamp: Date.now(),
        }]);
    }, [sendAction]);

    return {
        isConnected,
        players,
        hostId,
        status,
        gameState,
        lastAction,
        join,
        leave,
        startGame,
        abandonGame,
        sendAction: sendGameAction,
        syncState,
        sendChat,
        chatMessages,
        connError,
        partyUrl: baseUrl.current,
        debugInfo,
        hasSynced // Export hasSynced
    };
}
