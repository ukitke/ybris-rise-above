// PartyKit server for Masterland multiplayer
// Handles room creation, player sync, and game state broadcasting

import type * as Party from "partykit/server";
import { createGameState } from "../src/lib/game/engine";

// Message types
interface JoinMessage {
    type: 'join';
    playerId: string;
    playerName: string;
    stats?: { wins: number };
}

interface LeaveMessage {
    type: 'leave';
    playerId: string;
}

interface StartGameMessage {
    type: 'start_game';
    playerId: string;
}

interface AbandonGameMessage {
    type: 'abandon_game';
    playerId: string;
}

interface GameActionMessage {
    type: 'action';
    playerId: string;
    action: string;
    payload?: any;
}

interface SyncStateMessage {
    type: 'sync_state';
    gameState: any;
}

interface ChatMessage {
    type: 'chat';
    sender: string;
    text: string;
    timestamp: number;
}

// === ADMIN & ANALYTICS TYPES ===
interface AdminLog {
    timestamp: number;
    type: 'join' | 'leave' | 'action' | 'chat' | 'start' | 'end';
    playerId: string;
    playerName?: string;
    details?: any;
    ip?: string;
}

interface GameReplay {
    id: string;
    roomCode: string;
    timestamp: number;
    players: { id: string; name: string }[];
    winner?: string;
    initialState: any;
    actions: AdminLog[];
}

interface RegistryRoomInfo {
    roomCode: string;
    playerCount: number;
    playerNames: string[];
    status: 'waiting' | 'playing' | 'finished';
    hostName?: string;
    lastUpdate: number;
}

interface AdminRequestMessage {
    type: 'admin_request';
    password: string;
    action: 'get_rooms' | 'get_analytics' | 'get_replays' | 'get_room_logs' | 'get_replay';
    roomCode?: string;
    replayId?: string;
}

interface RegisterRoomMessage {
    type: 'register_room';
    roomInfo: RegistryRoomInfo;
}

interface TrackVisitMessage {
    type: 'track_visit';
    page: string;
    timestamp: number;
}

interface ArchiveGameMessage {
    type: 'archive_game';
    replay: GameReplay;
}

type ClientMessage = JoinMessage | LeaveMessage | StartGameMessage | GameActionMessage | SyncStateMessage | AbandonGameMessage | ChatMessage | AdminRequestMessage | RegisterRoomMessage | TrackVisitMessage | ArchiveGameMessage;

// Room player info
interface RoomPlayer {
    id: string;
    name: string;
    isHost: boolean;
    isConnected: boolean;
    stats?: { wins: number };
    ip?: string;
    userAgent?: string;
}

// Room state stored on server
interface RoomState {
    hostId: string | null;
    players: Map<string, RoomPlayer>;
    gameState: any | null;
    status: 'waiting' | 'playing' | 'finished';
    chatHistory: ChatMessage[];
    // Enhanced Logging
    actionLogs: AdminLog[];
    initialGameState?: any;
}

// Registry state (for admin-registry room)
interface RegistryState {
    activeRooms: Map<string, RegistryRoomInfo>;
    visitCount: number;
    visitLog: { timestamp: number; page: string }[];
    archivedReplays: GameReplay[];
}

const ADMIN_PASSWORD = 'ciruzzovampir';

export default class MasterlandParty implements Party.Server {
    readonly room: Party.Room;
    state: RoomState;

    // Registry state (only used if room.id === 'admin-registry')
    registryState: RegistryState;

    constructor(room: Party.Room) {
        this.room = room;
        this.state = {
            hostId: null,
            players: new Map(),
            gameState: null,
            status: 'waiting',
            chatHistory: [],
            actionLogs: [],
        };
        this.registryState = {
            activeRooms: new Map(),
            visitCount: 0,
            visitLog: [],
            archivedReplays: [],
        };
    }

    // Load persisted state
    async onStart() {
        // Load room state
        const stored = await this.room.storage.get<RoomState>('state');
        if (stored) {
            this.state = {
                ...stored,
                players: new Map(Object.entries(stored.players || {})),
            };
        }

        // Load registry state if this is admin-registry room
        if (this.room.id === 'admin-registry') {
            const registryStored = await this.room.storage.get<any>('registryState');
            if (registryStored) {
                this.registryState = {
                    activeRooms: new Map(Object.entries(registryStored.activeRooms || {})),
                    visitCount: registryStored.visitCount || 0,
                    visitLog: registryStored.visitLog || [],
                    archivedReplays: registryStored.archivedReplays || [],
                };
            }
        }
    }

    // Save state
    async saveState() {
        await this.room.storage.put('state', {
            ...this.state,
            players: Object.fromEntries(this.state.players),
        });
    }

    // Save registry state (for admin-registry room)
    async saveRegistryState() {
        if (this.room.id !== 'admin-registry') return;
        await this.room.storage.put('registryState', {
            activeRooms: Object.fromEntries(this.registryState.activeRooms),
            visitCount: this.registryState.visitCount,
            visitLog: this.registryState.visitLog,
            archivedReplays: this.registryState.archivedReplays,
        });
    }

    // Report this room to admin-registry (called by game rooms)
    async reportToRegistry() {
        if (this.room.id === 'admin-registry') return; // Don't report itself

        try {
            const hostPlayer = this.state.hostId ? this.state.players.get(this.state.hostId) : null;
            const roomInfo: RegistryRoomInfo = {
                roomCode: this.room.id,
                playerCount: this.state.players.size,
                playerNames: Array.from(this.state.players.values()).map(p => p.name),
                status: this.state.status,
                hostName: hostPlayer?.name,
                lastUpdate: Date.now(),
            };

            // Use HTTP to send to admin-registry (PartyKit internal fetch)
            const registryUrl = `https://masterland.ukitke.partykit.dev/party/admin-registry`;
            await fetch(registryUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'register_room',
                    roomInfo,
                }),
            });
        } catch (e) {
            console.error('[Server] Failed to report to registry:', e);
        }
    }

    // Archive completed game to registry
    async archiveToRegistry(winner: string) {
        if (this.room.id === 'admin-registry') return;

        try {
            const replay: GameReplay = {
                id: `${this.room.id}-${Date.now()}`,
                roomCode: this.room.id,
                timestamp: Date.now(),
                players: Array.from(this.state.players.values()).map(p => ({ id: p.id, name: p.name })),
                winner,
                initialState: this.state.initialGameState || null,
                actions: this.state.actionLogs,
            };

            const registryUrl = `https://masterland.ukitke.partykit.dev/party/admin-registry`;
            await fetch(registryUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type: 'archive_game',
                    replay,
                }),
            });
        } catch (e) {
            console.error('[Server] Failed to archive game:', e);
        }
    }

    // New connection
    async onConnect(conn: Party.Connection, ctx: Party.ConnectionContext) {
        try {
            // Cancel auto-delete alarm if new player joins
            await this.room.storage.deleteAlarm();

            // Capture IP for admin logging (from request headers)
            const clientIp = ctx.request.headers.get('cf-connecting-ip') ||
                ctx.request.headers.get('x-forwarded-for')?.split(',')[0] ||
                ctx.request.headers.get('x-real-ip') ||
                'unknown';

            // Store connection info for this session
            (conn as any).__clientIp = clientIp;

            // Send current state to new connection
            conn.send(JSON.stringify({
                type: 'room_state',
                players: Array.from(this.state.players.values()),
                hostId: this.state.hostId,
                status: this.state.status,
                gameState: this.state.gameState,
                chatHistory: this.state.chatHistory || [],
            }));
        } catch (e) {
            console.error('Error in onConnect:', e);
        }
    }

    // Handle messages
    async onMessage(message: string, sender: Party.Connection) {
        try {
            const data = JSON.parse(message) as ClientMessage;

            switch (data.type) {
                case 'join':
                    await this.handleJoin(data, sender);
                    break;
                case 'leave':
                    await this.handleLeave(data);
                    break;
                case 'start_game':
                    await this.handleStartGame(data);
                    break;
                case 'action':
                    await this.handleAction(data);
                    break;
                case 'sync_state':
                    await this.handleSyncState(data);
                    break;
                case 'abandon_game':
                    await this.handleAbandonGame(data);
                    break;
                case 'chat':
                    // Store in history and broadcast
                    const chatMsg = data as ChatMessage;
                    this.state.chatHistory.push(chatMsg);
                    // Log chat
                    this.state.actionLogs.push({
                        timestamp: Date.now(),
                        type: 'chat',
                        playerId: chatMsg.sender,
                        details: { text: chatMsg.text },
                    });
                    // Keep only last 50 messages
                    if (this.state.chatHistory.length > 50) {
                        this.state.chatHistory = this.state.chatHistory.slice(-50);
                    }
                    this.room.broadcast(message);
                    break;

                // === ADMIN HANDLERS (Registry Room) ===
                case 'admin_request':
                    await this.handleAdminRequest(data as AdminRequestMessage, sender);
                    break;
                case 'register_room':
                    this.handleRegisterRoom(data as RegisterRoomMessage);
                    break;
                case 'track_visit':
                    this.handleTrackVisit(data as TrackVisitMessage);
                    break;
                case 'archive_game':
                    this.handleArchiveGame(data as ArchiveGameMessage);
                    break;
            }
        } catch (e) {
            console.error('Error handling message:', e);
        }
    }

    // Player joins room
    async handleJoin(data: JoinMessage, conn: Party.Connection) {
        // Check if player name exists and is disconnected (Rejoin logic)
        const existingPlayer = Array.from(this.state.players.values()).find(p => p.name === data.playerName && !p.isConnected);

        if (existingPlayer) {
            // REBIND logic: Migrate old player data to new session ID
            const oldId = existingPlayer.id;
            const newId = data.playerId;

            console.log(`Rebinding player ${data.playerName} from ${oldId} to ${newId}`);

            // 1. Update RoomPlayer object
            existingPlayer.id = newId;
            existingPlayer.isConnected = true;
            this.state.players.delete(oldId);
            this.state.players.set(newId, existingPlayer);

            // 2. Update Host ID if needed
            if (this.state.hostId === oldId) {
                this.state.hostId = newId;
            }

            // 3. Update GameState if active
            if (this.state.gameState) {
                // Update players map
                if (this.state.gameState.players[oldId]) {
                    this.state.gameState.players[newId] = this.state.gameState.players[oldId];
                    this.state.gameState.players[newId].id = newId; // Ensure internal ID matches
                    delete this.state.gameState.players[oldId];
                }

                // Update playerOrder
                this.state.gameState.playerOrder = this.state.gameState.playerOrder.map((id: string) => id === oldId ? newId : id);

                // Update current turn ID if needed is implicit via playerOrder index, but check turnOwner?
                // No, turn is tracked by index, so index remains valid. ID at index changed.
            }

            await this.saveState();
            this.broadcastPlayers();

            // Sync full state to the rejoined player immediately
            if (this.state.status === 'playing') {
                conn.send(JSON.stringify({
                    type: 'room_state',
                    players: Array.from(this.state.players.values()),
                    hostId: this.state.hostId,
                    status: this.state.status,
                    gameState: this.state.gameState,
                    chatHistory: this.state.chatHistory || [],
                }));
            }
            return;
        }

        // Standard Join Logic (New Player)
        // Lobby Protection: Block joins if game is in progress
        if (this.state.status !== 'waiting' && !this.state.players.has(data.playerId)) {
            // Send error to client
            conn.send(JSON.stringify({
                type: 'error',
                message: 'Cannot join: Game has already started',
            }));
            return;
        }

        const isHost = this.state.players.size === 0;

        const player: RoomPlayer = {
            id: data.playerId,
            name: data.playerName,
            isHost,
            isConnected: true,
            stats: data.stats,
        };

        this.state.players.set(data.playerId, player);

        // Log join action
        this.state.actionLogs.push({
            timestamp: Date.now(),
            type: 'join',
            playerId: data.playerId,
            playerName: data.playerName,
        });

        if (isHost) {
            this.state.hostId = data.playerId;
        }

        await this.saveState();
        this.broadcastPlayers();

        // Report to admin-registry
        this.reportToRegistry();
    }

    // Player leaves
    async handleLeave(data: LeaveMessage) {
        const player = this.state.players.get(data.playerId);
        if (player) {
            player.isConnected = false;
            await this.saveState();
            this.broadcastPlayers();
        }
    }

    // Host starts game
    async handleStartGame(data: StartGameMessage) {
        if (data.playerId !== this.state.hostId) return;
        if (this.state.players.size < 2) return;

        this.state.status = 'playing';

        // Initialize Game State on Server (Reliable)
        const playerList = Array.from(this.state.players.values()).map(p => ({
            id: p.id,
            name: p.name
        }));

        console.log('[Server] Creating GameState for', playerList.length, 'players');
        this.state.gameState = createGameState(this.room.id, this.state.hostId, playerList);

        await this.saveState();

        // Broadcast Started + State
        this.room.broadcast(JSON.stringify({
            type: 'game_started',
            players: Array.from(this.state.players.values()),
        }));

        // Immediately broadcast the fresh state so clients don't wait
        this.room.broadcast(JSON.stringify({
            type: 'state_update',
            gameState: this.state.gameState,
        }));

        // Save initial state for replay and report to registry
        this.state.initialGameState = JSON.parse(JSON.stringify(this.state.gameState));
        this.reportToRegistry();
    }

    // Game action from player - forward to all
    async handleAction(data: GameActionMessage) {
        // Log the action
        this.state.actionLogs.push({
            timestamp: Date.now(),
            type: 'action',
            playerId: data.playerId,
            details: { action: data.action, payload: data.payload },
        });

        this.room.broadcast(JSON.stringify({
            type: 'action',
            playerId: data.playerId,
            action: data.action,
            payload: data.payload,
        }));
    }

    // Full state sync from host
    async handleSyncState(data: SyncStateMessage) {
        const previousWinner = this.state.gameState?.winner;
        this.state.gameState = data.gameState;
        await this.saveState();

        this.room.broadcast(JSON.stringify({
            type: 'state_update',
            gameState: data.gameState,
        }));

        // Check if game just ended (winner detected for first time)
        if (data.gameState?.winner && !previousWinner) {
            const winnerPlayer = this.state.players.get(data.gameState.winner);
            const winnerName = winnerPlayer?.name || data.gameState.winner;

            this.state.status = 'finished';
            await this.saveState();

            // Archive the completed game
            this.archiveToRegistry(winnerName);
            this.reportToRegistry(); // Update registry with finished status
        }
    }

    // Broadcast player list
    broadcastPlayers() {
        this.room.broadcast(JSON.stringify({
            type: 'players_update',
            players: Array.from(this.state.players.values()),
            hostId: this.state.hostId,
        }));
    }

    // === ADMIN METHODS ===

    // Handle Admin data requests (only valid in admin-registry room)
    async handleAdminRequest(data: AdminRequestMessage, sender: Party.Connection) {
        // Password verification
        if (data.password !== ADMIN_PASSWORD) {
            sender.send(JSON.stringify({ type: 'admin_error', message: 'Invalid password' }));
            return;
        }

        switch (data.action) {
            case 'get_rooms':
                sender.send(JSON.stringify({
                    type: 'admin_rooms',
                    rooms: Array.from(this.registryState.activeRooms.values()),
                }));
                break;

            case 'get_analytics':
                sender.send(JSON.stringify({
                    type: 'admin_analytics',
                    visitCount: this.registryState.visitCount,
                    visitLog: this.registryState.visitLog.slice(-100), // Last 100 visits
                    totalReplays: this.registryState.archivedReplays.length,
                }));
                break;

            case 'get_replays':
                // Return summary list, not full replay data
                sender.send(JSON.stringify({
                    type: 'admin_replays',
                    replays: this.registryState.archivedReplays.map(r => ({
                        id: r.id,
                        roomCode: r.roomCode,
                        timestamp: r.timestamp,
                        players: r.players,
                        winner: r.winner,
                    })),
                }));
                break;

            case 'get_room_logs':
                // For a specific room (this is called on the game room, not registry)
                sender.send(JSON.stringify({
                    type: 'admin_room_logs',
                    roomCode: this.room.id,
                    logs: this.state.actionLogs,
                    chatHistory: this.state.chatHistory,
                    players: Array.from(this.state.players.values()),
                }));
                break;

            case 'get_replay':
                // Get full replay data for viewer
                const targetReplay = this.registryState.archivedReplays.find(r => r.id === data.replayId);
                if (targetReplay) {
                    sender.send(JSON.stringify({
                        type: 'admin_replay',
                        replay: targetReplay,
                    }));
                } else {
                    sender.send(JSON.stringify({ type: 'admin_error', message: 'Replay non trovato' }));
                }
                break;
        }
    }

    // Game rooms register themselves to the admin-registry
    handleRegisterRoom(data: RegisterRoomMessage) {
        // Only the admin-registry room should process this
        if (this.room.id !== 'admin-registry') return;

        this.registryState.activeRooms.set(data.roomInfo.roomCode, data.roomInfo);

        // Auto-cleanup stale rooms (not updated in 5 min)
        const now = Date.now();
        for (const [code, info] of this.registryState.activeRooms) {
            if (now - info.lastUpdate > 5 * 60 * 1000) {
                this.registryState.activeRooms.delete(code);
            }
        }
    }

    // Track page visits for analytics
    handleTrackVisit(data: TrackVisitMessage) {
        // Only the admin-registry room should process this
        if (this.room.id !== 'admin-registry') return;

        this.registryState.visitCount++;
        this.registryState.visitLog.push({
            timestamp: data.timestamp,
            page: data.page,
        });

        // Keep only last 1000 visits
        if (this.registryState.visitLog.length > 1000) {
            this.registryState.visitLog = this.registryState.visitLog.slice(-1000);
        }
    }

    // Archive completed games for replay
    handleArchiveGame(data: ArchiveGameMessage) {
        // Only the admin-registry room should process this
        if (this.room.id !== 'admin-registry') return;

        this.registryState.archivedReplays.push(data.replay);

        // Keep only last 100 replays
        if (this.registryState.archivedReplays.length > 100) {
            this.registryState.archivedReplays = this.registryState.archivedReplays.slice(-100);
        }
    }

    // Connection closed
    async onClose(conn: Party.Connection) {
        try {
            // Mark player as disconnected (but don't remove - they might reconnect)
            for (const [id, player] of this.state.players) {
                if (conn.id === id) {
                    player.isConnected = false;
                    await this.saveState();
                    this.broadcastPlayers();
                    break;
                }
            }

            // Schedule cleanup if room is empty
            const connections = Array.from(this.room.getConnections());
            if (connections.length === 0) {
                // Delete room after 30 minutes of inactivity
                await this.room.storage.setAlarm(Date.now() + 1000 * 60 * 30);
            }
        } catch (e) {
            console.error('Error in onClose:', e);
        }
    }

    // Auto-delete room when alarm fires
    async onAlarm() {
        // Double check no one connected
        const connections = Array.from(this.room.getConnections());
        if (connections.length === 0) {
            await this.room.storage.deleteAll();
            this.state = {
                hostId: null,
                players: new Map(),
                gameState: null,
                status: 'waiting',
                chatHistory: [],
                actionLogs: [],
            };
        }
    }

    // ========================================
    // HTTP API for Discord (polling fallback)
    // ========================================

    async onRequest(req: Party.Request): Promise<Response> {
        const url = new URL(req.url);
        const action = url.searchParams.get('action') || '';

        // CORS headers for Discord
        const corsHeaders = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        };

        // Handle preflight
        if (req.method === 'OPTIONS') {
            return new Response(null, { headers: corsHeaders });
        }

        try {
            // ========================================
            // ADMIN-REGISTRY: Handle room registrations, archive, visits
            // ========================================
            if (this.room.id === 'admin-registry' && req.method === 'POST' && !action) {
                const data = await req.json() as any;

                if (data.type === 'register_room') {
                    const roomInfo = data.roomInfo as RegistryRoomInfo;
                    this.registryState.activeRooms.set(roomInfo.roomCode, roomInfo);

                    // Clean stale rooms (no update in 5 min)
                    const now = Date.now();
                    for (const [code, info] of this.registryState.activeRooms) {
                        if (now - info.lastUpdate > 5 * 60 * 1000) {
                            this.registryState.activeRooms.delete(code);
                        }
                    }

                    await this.saveRegistryState();
                    return new Response('OK', { status: 200, headers: corsHeaders });
                }

                if (data.type === 'archive_game') {
                    const replay = data.replay as GameReplay;
                    this.registryState.archivedReplays.push(replay);

                    if (this.registryState.archivedReplays.length > 100) {
                        this.registryState.archivedReplays = this.registryState.archivedReplays.slice(-100);
                    }

                    this.registryState.activeRooms.delete(replay.roomCode);
                    await this.saveRegistryState();
                    return new Response('OK', { status: 200, headers: corsHeaders });
                }

                if (data.type === 'track_visit') {
                    this.registryState.visitCount++;
                    this.registryState.visitLog.push({
                        timestamp: data.timestamp || Date.now(),
                        page: data.page || 'unknown',
                    });

                    if (this.registryState.visitLog.length > 1000) {
                        this.registryState.visitLog = this.registryState.visitLog.slice(-1000);
                    }

                    await this.saveRegistryState();
                    return new Response('OK', { status: 200, headers: corsHeaders });
                }

                return new Response('Unknown admin type', { status: 400, headers: corsHeaders });
            }

            // ========================================
            // DISCORD: GET ?action=poll - Returns current room state
            // ========================================
            if (req.method === 'GET' && action === 'poll') {
                return new Response(JSON.stringify({
                    type: 'room_state',
                    players: Array.from(this.state.players.values()),
                    hostId: this.state.hostId,
                    status: this.state.status,
                    gameState: this.state.gameState,
                    chatHistory: this.state.chatHistory || [],
                }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }

            // POST ?action=send - Handle player actions
            if (req.method === 'POST' && action === 'send') {
                const data = await req.json() as ClientMessage;

                // Process the action (reuse existing handlers)
                switch (data.type) {
                    case 'join':
                        // For HTTP, we don't have a connection, so use a dummy
                        const joinData = data as JoinMessage;
                        const isHost = this.state.players.size === 0;
                        const player: RoomPlayer = {
                            id: joinData.playerId,
                            name: joinData.playerName,
                            isHost,
                            isConnected: true,
                        };
                        this.state.players.set(joinData.playerId, player);
                        if (isHost) {
                            this.state.hostId = joinData.playerId;
                        }
                        await this.saveState();
                        this.broadcastPlayers();
                        break;

                    case 'leave':
                        const leaveData = data as LeaveMessage;
                        const leavingPlayer = this.state.players.get(leaveData.playerId);
                        if (leavingPlayer) {
                            leavingPlayer.isConnected = false;
                            await this.saveState();
                            this.broadcastPlayers();
                        }
                        break;

                    case 'start_game':
                        const startData = data as StartGameMessage;
                        if (startData.playerId === this.state.hostId && this.state.players.size >= 2) {
                            this.state.status = 'playing';
                            await this.saveState();
                            this.room.broadcast(JSON.stringify({
                                type: 'game_started',
                                players: Array.from(this.state.players.values()),
                            }));
                        }
                        break;

                        break;

                    case 'abandon_game':
                        const abandonData = data as AbandonGameMessage;
                        const abandoningPlayer = this.state.players.get(abandonData.playerId);
                        if (abandoningPlayer) {
                            abandoningPlayer.isConnected = false;
                            await this.saveState();
                            this.room.broadcast(JSON.stringify({
                                type: 'action',
                                playerId: abandonData.playerId,
                                action: 'abandon_game',
                            }));
                            this.broadcastPlayers();
                        }
                        break;

                    case 'action':
                        const actionData = data as GameActionMessage;
                        this.room.broadcast(JSON.stringify({
                            type: 'action',
                            playerId: actionData.playerId,
                            action: actionData.action,
                            payload: actionData.payload,
                        }));
                        break;

                    case 'sync_state':
                        const syncData = data as SyncStateMessage;
                        this.state.gameState = syncData.gameState;
                        await this.saveState();
                        this.room.broadcast(JSON.stringify({
                            type: 'state_update',
                            gameState: syncData.gameState,
                        }));
                        break;
                }

                // Return current state after action
                return new Response(JSON.stringify({
                    type: 'room_state',
                    players: Array.from(this.state.players.values()),
                    hostId: this.state.hostId,
                    status: this.state.status,
                    gameState: this.state.gameState,
                    chatHistory: this.state.chatHistory || [],
                }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }

            return new Response('Not found', { status: 404, headers: corsHeaders });
        } catch (e) {
            console.error('HTTP request error:', e);
            return new Response('Internal error', { status: 500, headers: corsHeaders });
        }
    }

    // Player abandons game
    async handleAbandonGame(data: AbandonGameMessage) {
        const player = this.state.players.get(data.playerId);
        if (player) {
            player.isConnected = false;
            await this.saveState();

            // Broadcast to other players so they update their game state
            this.room.broadcast(JSON.stringify({
                type: 'action',
                playerId: data.playerId,
                action: 'abandon_game',
            }));

            // Also broadcast player list update
            this.broadcastPlayers();
        }
    }
}

MasterlandParty satisfies Party.Worker;
