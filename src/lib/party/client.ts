// PartyKit client hook for React
// Connects to party server and provides real-time state

import { useEffect, useState, useCallback, useRef } from 'react';
import PartySocket from 'partysocket';

// Types for server messages
interface RoomPlayer {
    id: string;
    name: string;
    isHost: boolean;
    isConnected: boolean;
    stats?: { wins: number };
}

interface RoomStateMessage {
    type: 'room_state';
    players: RoomPlayer[];
    hostId: string | null;
    status: 'waiting' | 'playing' | 'finished';
    gameState: any | null;
    chatHistory?: ChatMessage[];
}

interface PlayersUpdateMessage {
    type: 'players_update';
    players: RoomPlayer[];
    hostId: string | null;
}

interface GameStartedMessage {
    type: 'game_started';
    players: RoomPlayer[];
}

interface StateUpdateMessage {
    type: 'state_update';
    gameState: any;
}

interface ActionMessage {
    type: 'action';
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

type ServerMessage = RoomStateMessage | PlayersUpdateMessage | GameStartedMessage | StateUpdateMessage | ActionMessage | ChatMessage;

// Get PartyKit host - local dev or production
export function getPartyHost(): string {
    // If env var is set, use it (allows overriding)
    if (process.env.NEXT_PUBLIC_PARTYKIT_HOST) {
        let host = process.env.NEXT_PUBLIC_PARTYKIT_HOST;
        host = host.replace(/(^\w+:|^)\/\//, '');
        host = host.replace(/\/$/, '');
        return host;
    }

    // In development, default to local
    if (process.env.NODE_ENV === 'development') {
        return 'localhost:1999';
    }

    // In Discord iframe, use window.location.host so patchUrlMappings can intercept
    // patchUrlMappings intercepts wss://discordsays.com/parties/* and proxies to PartyKit
    if (typeof window !== 'undefined') {
        const inDiscord = window.location.ancestorOrigins?.length > 0 ||
            document.referrer.includes('discord') ||
            window.location.host.includes('discordsays.com');
        if (inDiscord) {
            console.log('Discord detected, using proxy host:', window.location.host);
            return window.location.host;
        }
    }

    // Production (not in Discord): Connect directly to PartyKit
    return 'masterland.ukitke.partykit.dev';
}

// Hook to connect to a party room
export function usePartyRoom(roomCode: string | null) {
    const [socket, setSocket] = useState<PartySocket | WebSocket | null>(null);
    const [players, setPlayers] = useState<RoomPlayer[]>([]);
    const [hostId, setHostId] = useState<string | null>(null);
    const [status, setStatus] = useState<'waiting' | 'playing' | 'finished'>('waiting');
    const [gameState, setGameState] = useState<any | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [lastAction, setLastAction] = useState<ActionMessage | null>(null);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [wsError, setWsError] = useState<string | null>(null);
    const [debugInfo, setDebugInfo] = useState<string>('');
    const [hasSynced, setHasSynced] = useState(false);

    const playerId = useRef<string>('');

    useEffect(() => {
        if (!roomCode) return;
        setHasSynced(false); // Reset on room change

        // Check for single-player mode - don't connect to WebSocket
        if (typeof window !== 'undefined' && sessionStorage.getItem('isSinglePlayer') === 'true') {
            return;
        }

        const host = getPartyHost();

        // Check if we're in Discord
        const inDiscord = typeof window !== 'undefined' && (
            window.location.ancestorOrigins?.length > 0 ||
            document.referrer.includes('discord') ||
            window.location.host.includes('discordsays.com')
        );

        // Discord URL Mapping handles proxying automatically when path matches prefix
        // Colyseus example shows: new Client('/colyseus') - relative path without /.proxy
        // For WebSocket, we use wss:// with the current host + /parties path
        // Discord's proxy intercepts /parties and forwards to the configured target
        let wsUrl: string;
        let ws: WebSocket | PartySocket;

        if (inDiscord) {
            // Use WebSocket with RELATIVE path - no /.proxy needed!
            // Discord's URL Mapping proxies /parties/* to masterland.ukitke.partykit.dev
            const discordHost = window.location.host;
            wsUrl = `wss://${discordHost}/parties/main/${roomCode}`;
            console.log('Creating Discord WebSocket with URL:', wsUrl);
            ws = new WebSocket(wsUrl);
        } else {
            // Use PartySocket for non-Discord (has reconnection logic)
            wsUrl = `wss://${host}/parties/main/${roomCode}`;
            console.log('Creating PartySocket with host:', host);
            ws = new PartySocket({
                host: host,
                room: roomCode,
            });
        }

        // Comprehensive debug info
        let debug = `URL: ${wsUrl}\n`;
        debug += `Host: ${host}\n`;
        debug += `Room: ${roomCode}\n`;
        debug += `InDiscord: ${inDiscord}\n`;
        debug += `WebSocketType: ${inDiscord ? 'Raw WebSocket' : 'PartySocket'}\n`;
        debug += `Location: ${typeof window !== 'undefined' ? window.location.href : 'N/A'}\n`;
        debug += `Ancestors: ${typeof window !== 'undefined' ? window.location.ancestorOrigins?.length : 'N/A'}\n`;
        setDebugInfo(debug);

        console.log('=== WebSocket Debug ===');
        console.log('Final URL:', wsUrl);
        console.log('In Discord:', inDiscord);

        ws.addEventListener('open', () => {
            console.log('WebSocket OPEN');
            setIsConnected(true);
            setWsError(null);
            setDebugInfo(prev => prev + 'Status: CONNECTED\n');
        });

        ws.addEventListener('close', (event) => {
            // Cast to CloseEvent to access close-specific properties
            const closeEvent = event as CloseEvent;
            const code = closeEvent.code ?? 'undefined';
            const reason = closeEvent.reason ?? 'none';
            const wasClean = closeEvent.wasClean ?? 'undefined';
            const closeInfo = `code=${code} reason="${reason}" clean=${wasClean}`;
            console.log('WebSocket CLOSE:', closeEvent);
            console.log('Close event properties:', { code, reason, wasClean, type: closeEvent.type });
            setIsConnected(false);
            setHasSynced(false); // Reset sync on close
            setWsError(`Closed: ${closeInfo}`);
            setDebugInfo(prev => prev + `CLOSE: ${closeInfo}\n`);
        });

        ws.addEventListener('error', (event: Event) => {
            // Log everything we can about the error
            console.error('WebSocket ERROR event:', event);
            console.error('Error event type:', event.type);
            console.error('Error target:', (event.target as WebSocket)?.url);
            const targetUrl = (event.target as WebSocket)?.url ?? 'unknown';
            const readyState = (event.target as WebSocket)?.readyState ?? 'unknown';
            setWsError(`ERROR: type=${event.type} url=${targetUrl} readyState=${readyState}`);
            setDebugInfo(prev => prev + `ERROR: readyState=${readyState}\n`);
        });

        ws.addEventListener('message', (event) => {
            try {
                // Cast to MessageEvent to access data property
                const msgEvent = event as MessageEvent;
                const data = JSON.parse(msgEvent.data) as ServerMessage;

                switch (data.type) {
                    case 'room_state':
                        setPlayers(data.players);
                        setHostId(data.hostId);
                        setStatus(data.status);
                        if (data.gameState) setGameState(data.gameState);
                        // Sync chat history from server
                        if (data.chatHistory && data.chatHistory.length > 0) {
                            setChatMessages(data.chatHistory);
                        }
                        setHasSynced(true); // Mark as synced
                        break;

                    case 'players_update':
                        setPlayers(data.players);
                        setHostId(data.hostId);
                        break;

                    case 'game_started':
                        setStatus('playing');
                        setPlayers(data.players);
                        break;

                    case 'state_update':
                        setGameState(data.gameState);
                        break;

                    case 'action':
                        setLastAction(data);
                        break;

                    case 'chat':
                        console.log('[Client] Chat received:', data);
                        setChatMessages(prev => [...prev, data]);
                        break;
                }
            } catch (e) {
                console.error('Error parsing message:', e);
            }
        });

        setSocket(ws);

        return () => {
            ws.close();
        };
    }, [roomCode]);

    // Join the room
    const join = useCallback((id: string, name: string) => {
        if (!socket) return;
        playerId.current = id;
        const wins = parseInt(localStorage.getItem('masterland_wins') || '0', 10);
        socket.send(JSON.stringify({
            type: 'join',
            playerId: id,
            playerName: name,
            stats: { wins },
        }));
    }, [socket]);

    // Leave the room
    const leave = useCallback(() => {
        if (!socket || !playerId.current) return;
        socket.send(JSON.stringify({
            type: 'leave',
            playerId: playerId.current,
        }));
    }, [socket]);

    // Start the game (host only)
    const startGame = useCallback(() => {
        if (!socket || !playerId.current) return;
        socket.send(JSON.stringify({
            type: 'start_game',
            playerId: playerId.current,
        }));
    }, [socket]);

    // Send a game action
    const sendAction = useCallback((action: string, payload?: any) => {
        if (!socket || !playerId.current) return;
        socket.send(JSON.stringify({
            type: 'action',
            playerId: playerId.current,
            action,
            payload,
        }));
    }, [socket]);

    // Sync full game state (host periodically syncs)
    const syncState = useCallback((state: any) => {
        if (!socket) return;
        socket.send(JSON.stringify({
            type: 'sync_state',
            gameState: state,
        }));
    }, [socket]);

    // Abandon game
    const abandonGame = useCallback(() => {
        if (!socket || !playerId.current) return;
        socket.send(JSON.stringify({
            type: 'abandon_game',
            playerId: playerId.current,
        }));
    }, [socket]);

    // Send chat message
    const sendChat = useCallback((text: string, senderName: string) => {
        if (!socket) return;

        const chatMsg = {
            type: 'chat',
            sender: senderName,
            text,
            timestamp: Date.now()
        };
        console.log('[Client] Sending chat:', chatMsg);
        socket.send(JSON.stringify(chatMsg));
    }, [socket]);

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
        sendAction,
        syncState,
        sendChat,
        chatMessages,
        connError: wsError,
        partyUrl: getPartyHost(),
        debugInfo,
    };
}

// Generate a random room code
export function generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
}

// Generate a player ID
export function generatePlayerId(): string {
    return 'p_' + Math.random().toString(36).substring(2, 10);
}
