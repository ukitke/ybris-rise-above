'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useGameStore, useLocalPlayer, useIsMyTurn } from '@/store/gameStore';
import { getCardTemplate } from '@/lib/game/cards';
import { ResourceType, CardInstance, BattlefieldType, Player, GameState } from '@/lib/game/types';
import { getBattlefieldInfo } from '@/lib/game/battlefield';
import { usePartyRoom } from '@/lib/party/client';
import { usePartyRoomHTTP } from '@/lib/party/httpClient';
import { getOnSacrificeEffect, getOncePerTurnAbility } from '@/lib/game/effects';
import { audioManager } from '@/lib/game/audio';
import { calculateAttack, calculateDefense, getAttackTarget } from '@/lib/game/engine';
import { BotAI } from '@/lib/game/bot';


// Detect if running in Discord
function isInDiscord(): boolean {
    if (typeof window === 'undefined') return false;
    return (
        window.location.ancestorOrigins?.length > 0 ||
        document.referrer.includes('discord') ||
        window.location.host.includes('discordsays.com')
    );
}

// Battlefield Info Helper (Background logic moved to PlayerZone)
// Battlefield Info Helper (Background logic moved to PlayerZone)
const getBattlefieldColor = (type: BattlefieldType) => {
    switch (type) {
        case 'tundra': return 'bg-gradient-to-b from-blue-900/40 to-black'; // Blue
        case 'prateria': return 'bg-gradient-to-b from-yellow-900/40 to-black'; // Yellow
        case 'inferi': return 'bg-gradient-to-b from-red-900/40 to-black'; // Red
        case 'altopiano': return 'bg-gradient-to-b from-green-900/40 to-black'; // Green
        default: return '';
    }
};

const getBattlefieldIcon = (type: BattlefieldType) => {
    switch (type) {
        case 'tundra': return '🏔️';
        case 'prateria': return '🌾';
        case 'inferi': return '🔥';
        case 'altopiano': return '⛰️';
        default: return '';
    }
};

// Card component with quick action buttons
// Helper to get image filename handling special chars
const getCardImageName = (name: string) => {
    const lower = name.toLowerCase();
    // Special cases where filename doesn't match name exactly (e.g. underscores vs spaces)
    if (lower.includes('ciruzz')) return "ciruzz_o'vampir.png";
    if (lower.includes('fiume')) return "fiume_d'oro.png";
    return `${lower}.png`;
};

function Card({
    card,
    onClick,
    onDoubleClick,
    selected,
    // Quick action callbacks
    onPlay,
    onActivate,
    onSacrifice,
    showActions = false,
    source = 'hand'
}: {
    card: CardInstance;
    onClick?: () => void;
    onDoubleClick?: () => void;
    selected?: boolean;
    onPlay?: () => void;
    onActivate?: () => void;
    onSacrifice?: () => void;
    showActions?: boolean;
    source?: 'hand' | 'table';
}) {
    const template = getCardTemplate(card.templateId);
    if (!template) return null;

    // Check if card has activatable ability
    const hasAbility = getOncePerTurnAbility(template.id) !== null;
    const canActivate = hasAbility && !card.usedThisTurn;

    // Check if card has sacrifice effect
    const hasSacrifice = getOnSacrificeEffect(template.id) !== null;

    // 1. HEADER COLOR (Block A) - Solid Pixel Colors
    const headerColor = (() => {
        const eff = (template.effect || '').toLowerCase();
        if (eff.includes('giocata') || eff.includes('giocato')) return '#0044CC'; // Blue Pixel
        if (eff.includes('sacrificata') || eff.includes('sacrificato')) return '#CC2200'; // Red Pixel
        if (eff.includes('danno')) return '#660099'; // Purple Pixel
        if (eff.includes('volta per turno')) return '#008800'; // Green Pixel
        // Fallbacks
        if (template.type === 'unit') return '#AA5500'; // Brown
        if (template.type === 'building') return '#444444'; // Gray
        return '#222222'; // Dark
    })();

    // 2. ARTWORK IMAGE (Block B) - 16-bit Pixel Assets
    // 2. ARTWORK IMAGE (Block B) - 16-bit Pixel Assets
    const bgImage = `/images/cards/${getCardImageName(template.name)}`;

    return (
        <div
            onClick={onClick}
            onDoubleClick={onDoubleClick}
            style={{
                width: '220px',
                height: '340px',
                borderRadius: '12px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: selected ? '0 0 0 4px #FFD700, 0 4px 15px rgba(0,0,0,0.5)' : '0 4px 15px rgba(0,0,0,0.5)',
                background: '#000',
                fontFamily: "'Courier New', monospace",
                position: 'relative',
                margin: '2px',
                transform: selected ? 'scale(1.05)' : 'scale(1)',
                transition: 'transform 0.1s',
                cursor: 'pointer'
            }}
            className="group select-none"
        >
            {/* Header */}
            < div style={{
                height: '15%',
                backgroundColor: headerColor,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                fontWeight: 'bold',
                fontSize: '14px',
                color: '#FFFFFF',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                textShadow: '1px 1px 2px #000'
            }}>
                {template.name}
            </div >

            {/* Artwork */}
            < div style={{
                height: '35%',
                position: 'relative',
                overflow: 'hidden',
                backgroundColor: '#222',
            }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={bgImage}
                    alt={template.name}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        imageRendering: 'pixelated',
                    }}
                    loading="lazy"
                    onError={(e) => {
                        // On error, hide the broken image by setting it to transparent
                        (e.target as HTMLImageElement).style.opacity = '0';
                    }}
                />
            </div >

            {/* Cost Row - Moved to top of effect box (approx 52%) */}
            < div style={{
                position: 'absolute',
                top: '52%', // Moved down from 42% to be in the "upper part of the white effect box"
                left: '10px',
                display: 'flex',
                gap: '4px',
                zIndex: 5, // Ensure on top of white box
            }}>
                {
                    Object.entries(template.cost || {}).filter(([, v]) => v && v > 0).map(([res, val]) => {
                        const icon =
                            res === 'gold' ? '🪙' :
                                res === 'wood' ? '🪵' :
                                    res === 'blood' ? '🩸' :
                                        res === 'life' ? '❤️' : '';
                        return (
                            <div key={res} style={{
                                background: 'rgba(0,0,0,0.85)',
                                borderRadius: '4px',
                                padding: '3px 5px',
                                color: '#FFF',
                                fontWeight: 'bold',
                                fontSize: '12px',
                                boxShadow: '0 2px 5px rgba(0,0,0,0.5)',
                                gap: '2px'
                            }} title={res}>
                                <span style={{ fontSize: '10px' }}>{icon}</span>{val}
                            </div>
                        );
                    })
                }
            </div >

            {/* Effect Text */}
            < div style={{
                flexGrow: 1,
                backgroundColor: '#FFFFFF',
                color: '#000000',
                padding: '25px 15px 10px 15px',
                textAlign: 'center',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1.4
            }}>
                {
                    template.effect ? (
                        <span>
                            <span className="font-bold">
                                {template.type === 'unit' ? 'Unità: ' : template.type === 'building' ? 'Costruzione: ' : ''}
                            </span>
                            {template.effect}
                        </span>
                    ) : <span style={{ color: '#999', fontStyle: 'italic' }}>No Effect</span>
                }
            </div >

            {/* Footer */}
            < div style={{
                height: '10%',
                backgroundColor: '#E0E0E0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0 15px',
                fontWeight: 'bold',
                fontSize: '14px',
                color: '#333'
            }}>
                <span>
                    {template.attack !== undefined && `⚔️ ${template.attack}`}
                </span>
                <span>
                    {template.defense !== undefined && `${template.defense} 🛡️`}
                </span>
            </div >

            {/* Accumulator Badge (Absolute overlay) */}
            {
                card.accumulaProgress !== undefined && (
                    <div style={{
                        position: 'absolute',
                        top: '4px',
                        right: '4px',
                        width: '20px',
                        height: '20px',
                        background: '#2563EB',
                        border: '2px solid white',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10px',
                        fontWeight: 'bold',
                        color: 'white',
                        zIndex: 20
                    }}>
                        {card.accumulaProgress}
                    </div>
                )
            }



            {/* Quick Action Buttons - shown on hover when actions available */}
            {showActions && (
                <div
                    className={`absolute inset-0 bg-black/60 transition-opacity flex flex-col items-center justify-center gap-2 z-30 ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                    onClick={(e) => e.stopPropagation()}
                >
                    {source === 'hand' && onPlay && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onPlay(); }}
                            className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg shadow-lg transition transform hover:scale-105"
                        >
                            ▶ Play
                        </button>
                    )}
                    {source === 'table' && canActivate && onActivate && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onActivate(); }}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-lg transition transform hover:scale-105"
                        >
                            ⚡ Activate
                        </button>
                    )}
                    {source === 'table' && hasSacrifice && onSacrifice && (
                        <button
                            onClick={(e) => { e.stopPropagation(); onSacrifice(); }}
                            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg shadow-lg transition transform hover:scale-105"
                        >
                            💀 Sacrifice
                        </button>
                    )}
                    {card.usedThisTurn && hasAbility && (
                        <span className="text-gray-400 text-xs">Used this turn</span>
                    )}
                </div>
            )}
        </div >
    );
}

// --- ZONAL PLAYER COMPONENT ---
// Renders a player's avatar, stats, and battlefield within a specific grid zone
const PlayerZone = ({ player, isLocal, isCurrentTurn, onZoom, onAction, gameState, scale = 0.65, selectedCard, selectedCardSource, onShowBattlefield }: {
    player: Player;
    isLocal: boolean;
    isCurrentTurn: boolean;
    onZoom?: (card: CardInstance) => void;
    onAction: (action: string, id?: string) => void;
    gameState: GameState;
    scale?: number;
    selectedCard?: string | null;
    selectedCardSource?: 'hand' | 'table' | null;
    onShowBattlefield?: (player: Player) => void;
}) => {
    const attackTarget = getAttackTarget(gameState);
    const isTarget = attackTarget?.id === player.id;

    const battlefieldInfo = getBattlefieldInfo(player.battlefield);

    return (
        <div className={`relative w-full h-full flex flex-col p-2 overflow-hidden ${isTarget ? 'bg-red-900/10' : ''} ${getBattlefieldColor(player.battlefield)}`}>
            {/* Battlefield Background Label (Watermark) */}
            <div className="absolute inset-0 flex flex-col items-center justify-center opacity-20 pointer-events-none select-none z-0">
                <span className="text-4xl font-bold uppercase tracking-widest">{player.battlefield}</span>
                <span className="text-xs text-center max-w-[80%] mt-1 italic">{battlefieldInfo.description}</span>
            </div>
            {/* Battlefield Info Icon (Top Right absolute) */}
            <div className="absolute top-2 right-2 z-0 opacity-50 hover:opacity-100 transition-opacity" title={`${player.battlefield.toUpperCase()}: ${battlefieldInfo.description}`}>
                <span className="text-xs text-white/30 cursor-help" title={battlefieldInfo.description}>{getBattlefieldIcon(player.battlefield)} {player.battlefield.charAt(0).toUpperCase() + player.battlefield.slice(1)}</span>
            </div>

            {/* Zone Header / Stats */}
            <div className={`flex items-center justify-between mb-2 shrink-0 ${isLocal ? 'bg-black/40' : 'bg-black/20'} rounded-lg p-2 backdrop-blur-sm border border-white/5`}>
                <div className="flex items-center gap-2">
                    <button onClick={() => onShowBattlefield && onShowBattlefield(player)} className="text-3xl filter drop-shadow-md hover:scale-110 transition-transform cursor-pointer focus:outline-none" title="View Battlefield Info">
                        {player.avatar || '👤'}
                    </button>
                    <div className="flex flex-col leading-tight">
                        <span className={`font-bold ${isLocal ? 'text-white' : 'text-gray-200'} text-sm`}>
                            {player.name} {isLocal && '(You)'}
                        </span>
                        <div className="flex gap-2 text-xs font-mono mt-0.5">
                            <span className="text-orange-400">⚔️ {calculateAttack(gameState, player.id)}</span>
                            <span className="text-blue-400">🛡️ {calculateDefense(gameState, player.id)}</span>
                            <span className="text-red-400">❤️ {player.life}</span>
                            <span className="text-yellow-400 ml-1">🪙 {player.resources.gold}</span>
                            <span className="text-green-400">🪵 {player.resources.wood}</span>
                            <span className="text-red-500">🩸 {player.resources.blood}</span>
                        </div>
                    </div>
                </div>

                {/* Status Badges */}
                <div className="flex items-center gap-2">
                    {isCurrentTurn && <span className="text-[10px] bg-yellow-500/20 text-yellow-200 px-1.5 py-0.5 rounded border border-yellow-500/30 animate-pulse">TURN</span>}
                    {isTarget && <span className="text-[10px] bg-red-500/20 text-red-200 px-1.5 py-0.5 rounded border border-red-500/30 animate-pulse">TARGET</span>}
                    {/* Badge removed, moved to background */}
                    <div className="text-[10px] text-gray-400 bg-black/30 px-1.5 py-0.5 rounded">
                        🃏 {player.hand.length}
                    </div>
                </div>
            </div>

            {/* Battlefield Grid (Cards) */}
            <div className="flex-1 overflow-y-auto min-h-0 flex flex-wrap content-start items-start justify-center gap-2 p-2 relative">
                {(player.units.length === 0 && player.buildings.length === 0) ? (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="text-white/5 text-4xl font-black uppercase tracking-widest rotate-12 select-none">Empty Zone</span>
                    </div>
                ) : (
                    <>
                        {player.units.map(card => (
                            <div key={card.instanceId} className="relative z-10 transition-transform duration-200"
                                style={{
                                    width: 220 * scale,
                                    height: 340 * scale,
                                    margin: '4px'
                                }}>
                                <div style={{
                                    transform: `scale(${scale})`,
                                    transformOrigin: 'top left',
                                    width: '220px',
                                    height: '340px'
                                }} className="hover:scale-75 transition-transform duration-200">
                                    <Card
                                        card={card}
                                        selected={selectedCard === card.instanceId && selectedCardSource === 'table'}
                                        source="table"
                                        showActions={isLocal && isCurrentTurn && gameState.phase === 'main'}
                                        onActivate={() => isLocal && onAction('activate', card.instanceId)}
                                        onSacrifice={() => isLocal && onAction('sacrifice', card.instanceId)}
                                        onDoubleClick={() => onZoom && onZoom(card)}
                                        onClick={() => {
                                            if (isLocal && gameState.phase === 'main') {
                                                onAction('select_table_card', card.instanceId);
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                        {player.buildings.map(card => (
                            <div key={card.instanceId} className="relative z-10 transition-transform duration-200"
                                style={{
                                    width: 220 * scale,
                                    height: 340 * scale,
                                    margin: '4px'
                                }}>
                                <div style={{
                                    transform: `scale(${scale})`,
                                    transformOrigin: 'top left',
                                    width: '220px',
                                    height: '340px'
                                }} className="hover:scale-75 transition-transform duration-200">
                                    <Card
                                        card={card}
                                        selected={selectedCard === card.instanceId && selectedCardSource === 'table'}
                                        source="table"
                                        showActions={isLocal && isCurrentTurn && gameState.phase === 'main'}
                                        onActivate={() => isLocal && onAction('activate', card.instanceId)}
                                        onSacrifice={() => isLocal && onAction('sacrifice', card.instanceId)}
                                        onDoubleClick={() => onZoom && onZoom(card)}
                                        onClick={() => {
                                            if (isLocal && gameState.phase === 'main') {
                                                onAction('select_table_card', card.instanceId);
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        ))}
                    </>
                )}
            </div>
        </div >
    );
};

export default function GamePage() {
    const router = useRouter();
    const params = useParams();
    const roomCode = params.code as string;

    const { gameState, initGame, setLocalPlayer, setGameState, getState, pickResource, playCard, discardCard, sacrificeCard, advancePhase, claimBattlefieldBonus, selectTarget, confirmTargetSelection, skipTargetSelection, activateCard, confirmActivation, hostSkipTurn, error, clearError, botPickResource, botPlayCard, botDiscardCard, botSacrificeCard, botActivateCard, botAdvancePhase, botSelectTarget, botConfirmTargetSelection, botConfirmActivation, botClaimBattlefieldBonus } = useGameStore();
    const localPlayer = useLocalPlayer();
    const isMyTurn = useIsMyTurn();

    const [selectedCard, setSelectedCard] = useState<string | null>(null);
    const [selectedCards, setSelectedCards] = useState<Set<string>>(new Set());
    const [selectedCardSource, setSelectedCardSource] = useState<'hand' | 'table' | null>(null);
    const [isHost, setIsHost] = useState(false);
    const [visibleBattlefieldInfo, setVisibleBattlefieldInfo] = useState<Player | null>(null);
    const [zoomedCard, setZoomedCard] = useState<CardInstance | null>(null);
    const [showLog, setShowLog] = useState(false);
    const lastSyncRef = useRef<string>('');

    // Audio Mute State
    const [isMuted, setIsMuted] = useState(false);
    useEffect(() => {
        setIsMuted(audioManager.isMuted());
    }, []);

    const toggleMute = () => {
        const muted = audioManager.toggleMute();
        setIsMuted(muted);
    };

    // Rules Modal State
    const [showRules, setShowRules] = useState(false);

    // Graveyard Modal State
    const [showGraveyard, setShowGraveyard] = useState(false);

    // Chat State
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [chatInput, setChatInput] = useState('');

    // Disclaimer Modal State
    const [showDisclaimer, setShowDisclaimer] = useState(true);

    // Log Search State
    const [logSearch, setLogSearch] = useState('');

    // Hand Drawer State
    const [isHandOpen, setIsHandOpen] = useState(false);

    // Detect Discord once on mount
    const [inDiscord, setInDiscord] = useState(false);
    useEffect(() => {
        setInDiscord(isInDiscord());
    }, []);

    // Detect single-player mode - initialize synchronously to prevent WebSocket race condition
    const [isSinglePlayer] = useState(() => {
        if (typeof window === 'undefined') return false;
        return sessionStorage.getItem('isSinglePlayer') === 'true';
    });

    // Connect to PartyKit (WebSocket or HTTP Polling) - but skip for single player
    const wsRoom = usePartyRoom(inDiscord || isSinglePlayer ? null : roomCode);
    const httpRoom = usePartyRoomHTTP(inDiscord && !isSinglePlayer ? roomCode : null);

    // Dummy room for single-player mode (no network needed)
    const dummyRoom = {
        isConnected: true,
        gameState: null as any,
        syncState: () => { },
        abandonGame: () => { },
        status: 'playing' as const,
        sendChat: () => { },
        chatMessages: [] as any[],
        hasSynced: true // Always synced in local
    };

    // Select the active transport
    const activeRoom = isSinglePlayer ? dummyRoom : (inDiscord ? httpRoom : wsRoom);
    const { isConnected, gameState: remoteGameState, syncState, abandonGame, status, sendChat, chatMessages, hasSynced } = activeRoom as any;

    // Track if we've already initialized to prevent re-initialization on refresh
    const hasInitializedRef = useRef(false);
    const waitingForServerRef = useRef(true);

    // Fail-safe: If sync takes too long, proceed anyway (avoids infinite loading)
    const [syncTimeout, setSyncTimeout] = useState(false);
    useEffect(() => {
        const timer = setTimeout(() => {
            setSyncTimeout(true);
        }, 2500); // 2.5s timeout
        return () => clearTimeout(timer);
    }, []);

    // Initialize game - different logic for single-player vs multiplayer
    useEffect(() => {
        const playersJson = sessionStorage.getItem('gamePlayers');
        const localId = sessionStorage.getItem('localPlayerId');
        const hostFlag = sessionStorage.getItem('isHost') === 'true';

        if (!playersJson || !localId) {
            router.push('/');
            return;
        }

        // Set local player ID immediately
        setIsHost(hostFlag);
        setLocalPlayer(localId);

        // If we already have game state, don't reinitialize
        if (hasInitializedRef.current) return;

        // Trace initialization logic
        console.log('[GameInit] Checking init conditions:', {
            isSinglePlayer,
            isConnected,
            status,
            hostFlag,
            hasRemoteState: !!remoteGameState,
            hasInitialized: hasInitializedRef.current,
            waitingForServer: waitingForServerRef.current,
            hasSynced,
            syncTimeout
        });

        // SINGLE PLAYER MODE: Initialize immediately without waiting for server
        if (isSinglePlayer) {
            const players = JSON.parse(playersJson);
            const hostId = players.find((p: any) => p.isHost)?.id || players[0].id;
            console.log('Initializing single-player game');
            initGame(roomCode, hostId, players);
            hasInitializedRef.current = true;
            waitingForServerRef.current = false;
            return;
        }

        // MULTIPLAYER MODE: Wait for server state
        // If not connected yet, wait for connection
        if (!isConnected) {
            console.log('[GameInit] Waiting for connection...');
            return;
        }

        // --- CRITICAL FIX: Wait for Initial Sync ---
        // We must not do anything until we have received the room_state from server
        // Otherwise we might overwrite the running game with a new one
        // FAIL-SAFE: If timeout reached, proceed anyway
        if (!hasSynced && !syncTimeout) {
            console.log('[GameInit] Waiting for server sync...');
            return;
        }

        // If server has game state, use it instead of creating fresh
        if (remoteGameState) {
            console.log('Using server game state (reconnect)');
            hasInitializedRef.current = true;
            waitingForServerRef.current = false;
            setGameState(remoteGameState);
            return;
        }

        // If we're connected and status is 'waiting' (lobby), we need to init
        // Or if status is 'playing' but no gameState yet, wait a bit more
        if (status === 'playing' && !remoteGameState) {
            console.log('[GameInit] Status is playing but no remote state. Waiting or initializing...');
            // If we are here and hasSynced is true, it means server REALLY has no state
            // But status is playing? That implies server thinks we are playing but lost data?
            // OR we are the host who just started the game
        }

        // Only initialize fresh game if:
        // 1. We're connected and synced (or timed out)
        // 2. Server has no game state (status is 'waiting' or 'playing' with null state)
        // 3. We haven't initialized yet
        if (status === 'waiting' || (status === 'playing' && !remoteGameState)) {
            // SINGLE PLAYER: Init locally immediately
            if (isSinglePlayer) {
                const players = [{ id: 'local', name: 'Player' }]; // Single player mock
                console.log('[GameInit] Initializing Single Player');
                initGame(roomCode, 'local', players);
                hasInitializedRef.current = true;
                waitingForServerRef.current = false;
                return;
            }

            // MULTIPLAYER:
            // We do NOT init locally anymore. We let the Server create the state in 'handleStartGame'.
            // This prevents race conditions and large payload uploads from Host.
            // Everyone waits for 'state_update' from Server.
            console.log('[GameInit] Multiplayer: Waiting for Server State...');
        }
    }, [isSinglePlayer, isConnected, remoteGameState, status, initGame, roomCode, router, setLocalPlayer, setGameState, hasSynced, syncTimeout]);

    // Track if change came from local action
    const localChangeRef = useRef(false);
    const prevGameStateRef = useRef<string>('');

    // Broadcast state when we make local changes
    useEffect(() => {
        if (!gameState || !isConnected) return;

        const stateJson = JSON.stringify(gameState);

        // If this is different from what we last broadcast or received
        if (stateJson !== lastSyncRef.current) {
            // Check if this was a local change (not from remote)
            if (stateJson !== prevGameStateRef.current) {
                // This is a local change, broadcast it
                lastSyncRef.current = stateJson;
                syncState(gameState);
            }
        }
        prevGameStateRef.current = stateJson;
    }, [gameState, isConnected, syncState]);

    // Receive state updates from other players
    useEffect(() => {
        if (!remoteGameState) return;
        const remoteJson = JSON.stringify(remoteGameState);

        // Only apply if actually different
        const currentJson = gameState ? JSON.stringify(gameState) : '';
        if (remoteJson !== currentJson) {
            lastSyncRef.current = remoteJson;
            prevGameStateRef.current = remoteJson;
            setGameState(remoteGameState);
            hasInitializedRef.current = true;
            waitingForServerRef.current = false;
        }
    }, [remoteGameState, setGameState, gameState]);

    // Audio Hooks
    // Victory Sound
    useEffect(() => {
        if (gameState?.winner === localPlayer?.id) {
            audioManager.playVictory();
        }
    }, [gameState?.winner, localPlayer?.id]);

    // Error Sound
    useEffect(() => {
        if (error) {
            audioManager.playError();
        }
    }, [error]);

    // Draw Sound (monitor hand size increase)
    const prevHandSize = useRef(0);
    useEffect(() => {
        if (localPlayer) {
            if (localPlayer.hand.length > prevHandSize.current) {
                audioManager.playDraw();
            }
            prevHandSize.current = localPlayer.hand.length;
        }
    }, [localPlayer?.hand.length]);

    // Phase Audio (Start/Combat)
    const prevPhaseRef = useRef<string>('');
    useEffect(() => {
        if (!gameState) return;

        // Game Start Fanfare (Turn 1 Start)
        if (gameState.turnNumber === 1 && gameState.phase === 'start' && prevPhaseRef.current !== 'start') {
            audioManager.playStart();
        }

        // Combat Sound
        if (gameState.phase === 'battle' && prevPhaseRef.current !== 'battle') {
            audioManager.playCombat();
        }

        prevPhaseRef.current = gameState.phase;
    }, [gameState?.phase, gameState?.turnNumber]);

    // Increment wins on victory
    useEffect(() => {
        if (gameState?.winner && localPlayer?.id && gameState.winner === localPlayer.id) {
            // Check if we already counted this win
            if (sessionStorage.getItem(`win_counted_${roomCode}`) !== 'true') {
                const currentWins = parseInt(localStorage.getItem('masterland_wins') || '0', 10);
                localStorage.setItem('masterland_wins', (currentWins + 1).toString());
                sessionStorage.setItem(`win_counted_${roomCode}`, 'true');
            }
        }
    }, [gameState?.winner, localPlayer?.id, roomCode]);

    // BOT turn execution
    const botInstancesRef = useRef<Map<string, BotAI>>(new Map());
    const [botTurnInProgress, setBotTurnInProgress] = useState(false);

    // Initialize bot instances from session storage
    useEffect(() => {
        const botsJson = sessionStorage.getItem('botPlayers');
        if (botsJson) {
            const bots = JSON.parse(botsJson);
            bots.forEach((bot: { id: string; botDifficulty: 'easy' | 'medium' | 'hard' }) => {
                if (!botInstancesRef.current.has(bot.id)) {
                    botInstancesRef.current.set(bot.id, new BotAI(bot.id, bot.botDifficulty || 'hard'));
                }
            });
        }
    }, []);

    // Execute bot turns
    useEffect(() => {
        if (!gameState || gameState.winner || botTurnInProgress) return;

        const currentPlayerId = gameState.playerOrder[gameState.currentPlayerIndex];
        const botAI = botInstancesRef.current.get(currentPlayerId);

        if (!botAI) return; // Not a bot's turn

        setBotTurnInProgress(true);

        const executeBotAction = async () => {
            try {
                // Add delay for visual feedback
                await new Promise(resolve => setTimeout(resolve, 800));

                const state = getState();
                if (!state || state.winner) {
                    return;
                }

                const decision = botAI.decide(state);
                console.log(`Bot ${currentPlayerId} decided:`, decision.action, decision.payload);

                switch (decision.action) {
                    case 'pick_resource':
                        if (decision.payload?.resource) {
                            botPickResource(currentPlayerId, decision.payload.resource);
                        }
                        break;
                    case 'play_card':
                        if (decision.payload?.cardInstanceId) {
                            botPlayCard(currentPlayerId, decision.payload.cardInstanceId);
                        }
                        break;
                    case 'activate_ability':
                        if (decision.payload?.cardInstanceId) {
                            botActivateCard(currentPlayerId, decision.payload.cardInstanceId);
                        }
                        break;
                    case 'sacrifice':
                        if (decision.payload?.cardInstanceId) {
                            botSacrificeCard(currentPlayerId, decision.payload.cardInstanceId);
                        }
                        break;
                    case 'discard':
                        if (decision.payload?.cardInstanceId) {
                            botDiscardCard(currentPlayerId, decision.payload.cardInstanceId);
                        }
                        break;
                    case 'end_phase':
                        botAdvancePhase(currentPlayerId);
                        break;
                    case 'select_target':
                        if (decision.payload?.targetId) {
                            botSelectTarget(currentPlayerId, decision.payload.targetId);
                        }
                        break;
                    case 'confirm_target':
                        botConfirmTargetSelection(currentPlayerId);
                        break;
                    case 'confirm_activation':
                        botConfirmActivation(currentPlayerId, decision.payload);
                        break;
                    case 'pick_battlefield_bonus':
                        if (decision.payload?.resource) {
                            botClaimBattlefieldBonus(currentPlayerId, decision.payload.resource as 'gold' | 'blood');
                        }
                        break;
                }
            } catch (error) {
                console.error('Error executing bot turn:', error);
            } finally {
                // Allow next action after a short delay
                setTimeout(() => {
                    setBotTurnInProgress(false);
                }, 300);
            }
        };

        executeBotAction();
    }, [gameState, getState, botPickResource, botPlayCard, botActivateCard, botSacrificeCard, botDiscardCard, botAdvancePhase, botSelectTarget, botConfirmTargetSelection, botConfirmActivation, botClaimBattlefieldBonus, botTurnInProgress]);


    // Resource picker for Start phase
    const handlePickResource = (resource: ResourceType) => {
        audioManager.playClick();
        pickResource(resource);
    };

    // Play selected card
    const handlePlayCard = () => {
        if (selectedCard && selectedCardSource === 'hand') {
            audioManager.playPlayCard();
            playCard(selectedCard);
            setSelectedCard(null);
            setSelectedCardSource(null);
        }
    };

    // Sacrifice selected card
    const handleSacrificeCard = () => {
        if (selectedCard && selectedCardSource === 'table') {
            sacrificeCard(selectedCard);
            setSelectedCard(null);
            setSelectedCardSource(null);
        }
    };

    // Activate selected card ability
    const handleActivateCard = () => {
        if (selectedCard && selectedCardSource === 'table') {
            activateCard(selectedCard);
            setSelectedCard(null);
            setSelectedCardSource(null);
        }
    };

    // Discard selected cards (Batch)
    const handleDiscardCard = () => {
        if (!gameState) return;
        if (gameState.phase === 'end' && selectedCards.size > 0) {
            selectedCards.forEach(id => {
                discardCard(id);
            });
            setSelectedCards(new Set());
        }
    };

    if (!gameState) {
        return (
            <main className="min-h-screen bg-slate-900 flex items-center justify-center flex-col gap-4">
                <div className="text-white text-xl animate-pulse">Loading game...</div>
                <div className="text-gray-500 text-xs text-left font-mono bg-black/50 p-4 rounded">
                    <p>Status: {status}</p>
                    <p>Connected: {isConnected ? 'Yes' : 'No'}</p>
                    <p>Synced: {hasSynced ? 'Yes' : 'No'}</p>
                    <p>Timeout: {syncTimeout ? 'Yes' : 'No'}</p>
                    <p>Host: {isHost ? 'Yes' : 'No'}</p>
                    <p>RemoteState: {remoteGameState ? 'Yes' : 'No'}</p>
                </div>
            </main>
        );
    }

    // Spectator / Desync Screen: Game loaded but we are not in it
    if (!localPlayer) {
        const resetGame = () => {
            sessionStorage.clear();
            window.location.href = '/';
        };
        return (
            <main className="min-h-screen bg-slate-900 flex items-center justify-center flex-col gap-6">
                <div className="text-center space-y-4">
                    <h1 className="text-3xl font-bold text-red-400">⚠️ Spectator Mode / Desync</h1>
                    <p className="text-gray-300 max-w-md">
                        The game is running, but your player ID was not found in the game state.
                        This usually happens if the game is full (Max 4 players) or if you desynchronized.
                    </p>
                    <p className="text-gray-400 text-sm">
                        Total Players in Game: {Object.keys(gameState.players).length}
                    </p>
                    <div className="flex gap-4 justify-center">
                        <button
                            onClick={resetGame}
                            className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold"
                        >
                            Back to Menu (Reset Identity)
                        </button>
                    </div>
                </div>
                {/* Debug Info */}
                <div className="text-gray-600 text-xs text-left font-mono bg-black/50 p-4 rounded mt-8">
                    <p>MyID: {sessionStorage.getItem('localPlayerId') || 'null'}</p>
                    <p>GameID: {gameState.roomCode}</p>
                    <p>Players: {Object.keys(gameState.players).join(', ')}</p>
                </div>
            </main>
        );
    }

    // Winner screen
    if (gameState.winner) {
        const winner = gameState.players[gameState.winner];
        return (
            <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-4xl font-bold text-yellow-400 mb-4">🏆 Winner!</h1>
                    <p className="text-2xl text-white">{winner?.name}</p>
                    <button
                        onClick={() => router.push('/')}
                        className="mt-8 px-6 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-lg"
                    >
                        Back to Menu
                    </button>
                </div>
            </main>
        );
    }

    const currentPlayerId = gameState.playerOrder[gameState.currentPlayerIndex];
    const currentPlayer = gameState.players[currentPlayerId];

    // Players mapping (Filter out eliminated players to clear space, but keep local player)
    const players = gameState.playerOrder
        .map(id => id === localPlayer.id ? localPlayer : gameState.players[id])
        .filter(Boolean)
        .filter(p => !p.isEliminated || p.id === localPlayer.id);

    // Recalculate count after filtering
    const playerCount = players.length;

    // Dynamic scale based on player count
    const cardScale = playerCount === 2 ? 0.55 : playerCount === 3 ? 0.5 : 0.45;

    return (
        <main className="h-screen w-screen bg-black overflow-hidden flex flex-col">
            {/* HEADER BAR */}
            <header className="h-12 bg-gray-900 border-b border-white/10 flex items-center justify-between px-4 shrink-0 z-50">
                <div className="flex items-center gap-4">
                    <h1 className="text-emerald-500 font-bold tracking-wider text-sm hidden sm:block">MASTERLAND</h1>
                    <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase border ${gameState.phase === 'start' ? 'bg-blue-500/20 text-blue-300 border-blue-500/50' :
                        gameState.phase === 'main' ? 'bg-green-500/20 text-green-300 border-green-500/50' :
                            gameState.phase === 'battle' ? 'bg-red-500/20 text-red-300 border-red-500/50' :
                                'bg-purple-500/20 text-purple-300 border-purple-500/50'
                        }`}>
                        {gameState.phase} Phase
                    </span>
                    {/* Error display inline */}
                    {error && (
                        <div className="flex items-center gap-2 text-red-400 text-xs animate-pulse">
                            <span>⚠️ {error}</span>
                            <button onClick={clearError} className="hover:text-white">✕</button>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 text-gray-400 bg-white/10 px-2 py-1 rounded" title="Cards in Deck">
                        <span>🃏</span>
                        <span className="font-mono text-sm">{gameState.deck.length}</span>
                    </div>
                    <button onClick={() => setIsChatOpen(!isChatOpen)} className={`p-1.5 hover:bg-white/10 text-gray-400 hover:text-white rounded transition ${isChatOpen ? 'text-blue-400 bg-blue-900/20' : ''}`} title="Chat">
                        💬 <span className={`${(chatMessages?.length || 0) > 0 && !isChatOpen ? 'inline-block w-2 h-2 bg-red-500 rounded-full ml-1' : 'hidden'}`} />
                    </button>
                    <button onClick={() => setShowGraveyard(true)} className="p-1.5 hover:bg-white/10 text-gray-400 hover:text-purple-400 rounded transition" title="Graveyard (Discard Pile)">
                        🪦 <span className="font-mono text-xs ml-1">{gameState.discardPile.length}</span>
                    </button>
                    <button onClick={() => setShowLog(true)} className="p-1.5 hover:bg-white/10 text-gray-400 hover:text-white rounded transition" title="Log">📜</button>
                    <button onClick={toggleMute} className="p-1.5 hover:bg-white/10 text-gray-400 hover:text-white rounded transition" title={isMuted ? "Unmute" : "Mute"}>{isMuted ? '🔇' : '🔊'}</button>
                    <button onClick={() => setShowRules(true)} className="p-1.5 hover:bg-white/10 text-gray-400 hover:text-yellow-400 rounded transition" title="Rules">❓</button>
                </div>
            </header>

            {/* --- GAME TABLE (ZONES) --- */}
            <div className="flex-1 relative w-full bg-emerald-900 overflow-hidden border-b-4 border-amber-900/50 shadow-inner">
                {/* Felt Texture */}
                <div className="absolute inset-0 opacity-30 bg-[url('https://www.transparenttextures.com/patterns/felt.png')] pointer-events-none z-0"></div>

                {/* GRID CONTAINER */}
                <div className={`absolute inset-0 z-10 grid ${playerCount === 2 ? 'grid-cols-2 grid-rows-1 divide-x-2 divide-white/10 divide-dashed' :
                    playerCount === 3 ? 'grid-cols-2 grid-rows-2' :
                        'grid-cols-2 grid-rows-2' // 4+ fallback
                    }`}>
                    {/* Render Zones based on Player Count specific logic */}
                    {playerCount === 2 && (
                        <>
                            {/* Zone 1 (Left) - Opponent? */}
                            <div className="relative h-full">
                                {players.filter(p => p.id !== localPlayer.id).map(p => (
                                    <PlayerZone
                                        key={p.id}
                                        player={p}
                                        isLocal={false}
                                        isCurrentTurn={p.id === currentPlayerId}
                                        gameState={gameState}
                                        onZoom={setZoomedCard}
                                        onAction={() => { }}
                                        scale={cardScale}
                                        onShowBattlefield={setVisibleBattlefieldInfo}
                                    />
                                ))}
                            </div>
                            {/* Zone 2 (Right) - Local Player */}
                            <div className="relative h-full">
                                <PlayerZone
                                    player={localPlayer}
                                    isLocal={true}
                                    isCurrentTurn={localPlayer.id === currentPlayerId}
                                    gameState={gameState}
                                    onZoom={setZoomedCard}
                                    selectedCard={selectedCard}
                                    selectedCardSource={selectedCardSource}
                                    onAction={(action, id) => {
                                        if (action === 'select_table_card' && id) {
                                            setSelectedCard(id);
                                            setSelectedCardSource('table');
                                        }
                                        if (action === 'activate' && id) {
                                            setSelectedCard(id); setSelectedCardSource('table'); handleActivateCard();
                                        }
                                        if (action === 'sacrifice' && id) {
                                            setSelectedCard(id); setSelectedCardSource('table'); handleSacrificeCard();
                                        }
                                    }}
                                    scale={cardScale}
                                    onShowBattlefield={setVisibleBattlefieldInfo}
                                />
                            </div>
                        </>
                    )}

                    {playerCount === 3 && (
                        <>
                            {/* Top Left - Opponent 1 */}
                            <div className="relative border-r-2 border-b-2 border-white/10 border-dashed">
                                {players.filter(p => p.id !== localPlayer.id)[0] && (
                                    <PlayerZone
                                        player={players.filter(p => p.id !== localPlayer.id)[0]}
                                        isLocal={false}
                                        isCurrentTurn={players.filter(p => p.id !== localPlayer.id)[0].id === currentPlayerId}
                                        gameState={gameState}
                                        onZoom={setZoomedCard}
                                        onAction={() => { }}
                                        onShowBattlefield={setVisibleBattlefieldInfo}
                                    />
                                )}
                            </div>
                            {/* Top Right - Opponent 2 */}
                            <div className="relative border-b-2 border-white/10 border-dashed">
                                {players.filter(p => p.id !== localPlayer.id)[1] && (
                                    <PlayerZone
                                        player={players.filter(p => p.id !== localPlayer.id)[1]}
                                        isLocal={false}
                                        isCurrentTurn={players.filter(p => p.id !== localPlayer.id)[1].id === currentPlayerId}
                                        gameState={gameState}
                                        onZoom={setZoomedCard}
                                        onAction={() => { }}
                                        onShowBattlefield={setVisibleBattlefieldInfo}
                                    />
                                )}
                            </div>
                            {/* Bottom Center - Local Player (Spanning 2 cols) */}
                            <div className="relative col-span-2">
                                <PlayerZone
                                    player={localPlayer}
                                    isLocal={true}
                                    isCurrentTurn={localPlayer.id === currentPlayerId}
                                    gameState={gameState}
                                    onZoom={setZoomedCard}
                                    selectedCard={selectedCard}
                                    selectedCardSource={selectedCardSource}
                                    onAction={(action, id) => {
                                        if (action === 'select_table_card' && id) {
                                            setSelectedCard(id);
                                            setSelectedCardSource('table');
                                        }
                                        if (action === 'activate' && id) { setSelectedCard(id); setSelectedCardSource('table'); handleActivateCard(); }
                                        if (action === 'sacrifice' && id) { setSelectedCard(id); setSelectedCardSource('table'); handleSacrificeCard(); }
                                    }}
                                    onShowBattlefield={setVisibleBattlefieldInfo}
                                />
                            </div>
                        </>
                    )}

                    {playerCount >= 4 && (
                        <>
                            {/* Quadrant 1 (Top Left) - Opponent 1 */}
                            <div className="relative border-r-2 border-b-2 border-white/10 border-dashed">
                                {players.filter(p => p.id !== localPlayer.id)[0] && (
                                    <PlayerZone
                                        player={players.filter(p => p.id !== localPlayer.id)[0]}
                                        isLocal={false}
                                        isCurrentTurn={players.filter(p => p.id !== localPlayer.id)[0].id === currentPlayerId}
                                        gameState={gameState}
                                        onZoom={setZoomedCard}
                                        onAction={() => { }}
                                        onShowBattlefield={setVisibleBattlefieldInfo}
                                    />
                                )}
                            </div>
                            {/* Quadrant 2 (Top Right) - Opponent 2 */}
                            <div className="relative border-b-2 border-white/10 border-dashed">
                                {players.filter(p => p.id !== localPlayer.id)[1] && (
                                    <PlayerZone
                                        player={players.filter(p => p.id !== localPlayer.id)[1]}
                                        isLocal={false}
                                        isCurrentTurn={players.filter(p => p.id !== localPlayer.id)[1].id === currentPlayerId}
                                        gameState={gameState}
                                        onZoom={setZoomedCard}
                                        onAction={() => { }}
                                        onShowBattlefield={setVisibleBattlefieldInfo}
                                    />
                                )}
                            </div>
                            {/* Quadrant 3 (Bottom Left) - Opponent 3 */}
                            <div className="relative border-r-2 border-white/10 border-dashed">
                                {players.filter(p => p.id !== localPlayer.id)[2] && (
                                    <PlayerZone
                                        player={players.filter(p => p.id !== localPlayer.id)[2]}
                                        isLocal={false}
                                        isCurrentTurn={players.filter(p => p.id !== localPlayer.id)[2].id === currentPlayerId}
                                        gameState={gameState}
                                        onZoom={setZoomedCard}
                                        onAction={() => { }}
                                        scale={cardScale}
                                        onShowBattlefield={setVisibleBattlefieldInfo}
                                    />
                                )}
                            </div>
                            {/* Quadrant 4 (Bottom Right) - Local Player */}
                            <div className="relative">
                                <PlayerZone
                                    player={localPlayer}
                                    isLocal={true}
                                    isCurrentTurn={localPlayer.id === currentPlayerId}
                                    gameState={gameState}
                                    onZoom={setZoomedCard}
                                    selectedCard={selectedCard}
                                    selectedCardSource={selectedCardSource}
                                    onAction={(action, id) => {
                                        if (action === 'select_table_card' && id) {
                                            setSelectedCard(id);
                                            setSelectedCardSource('table');
                                        }
                                        if (action === 'activate' && id) { setSelectedCard(id); setSelectedCardSource('table'); handleActivateCard(); }
                                        if (action === 'sacrifice' && id) { setSelectedCard(id); setSelectedCardSource('table'); handleSacrificeCard(); }
                                    }}
                                    onShowBattlefield={setVisibleBattlefieldInfo}
                                />
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* --- BOTTOM 25% - HAND AREA --- */}
            <div className="h-[25%] shrink-0 bg-gray-900 border-t-4 border-amber-900 flex flex-col relative z-20 shadow-[0_-10px_50px_rgba(0,0,0,0.5)]">
                <div className="flex justify-between items-center px-4 py-2 bg-black/20 border-b border-white/5">
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-wider flex items-center gap-2">
                        HAND ({localPlayer.hand.length})
                        {isMyTurn && gameState.phase === 'main' && <span className="text-green-400 animate-pulse text-[10px] bg-green-900/30 px-2 py-0.5 rounded">● YOUR TURN</span>}
                    </span>

                    {/* Action Toolbar */}
                    {isMyTurn && (
                        <div className="flex gap-2"> {/* Compact actions */}
                            {gameState.phase === 'start' && (
                                <>
                                    <button onClick={() => handlePickResource('gold')} className="px-3 py-1 bg-yellow-600/80 hover:bg-yellow-500 text-white rounded text-xs font-bold transition-all">🪙 Gold</button>
                                    <button onClick={() => handlePickResource('wood')} className="px-3 py-1 bg-green-600/80 hover:bg-green-500 text-white rounded text-xs font-bold transition-all">🪵 Wood</button>
                                    <button onClick={() => handlePickResource('blood')} className="px-3 py-1 bg-red-600/80 hover:bg-red-500 text-white rounded text-xs font-bold transition-all">🩸 Blood</button>
                                </>
                            )}
                            {gameState.phase === 'main' && (
                                <button onClick={() => advancePhase()} className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-bold uppercase tracking-wide">
                                    Battle Phase ➔
                                </button>
                            )}
                            {gameState.phase === 'battle' && (
                                <button onClick={() => advancePhase()} className="px-4 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-xs font-bold uppercase tracking-wide animate-pulse">
                                    ⚔️ Attack!
                                </button>
                            )}
                            {gameState.phase === 'end' && (
                                <>
                                    <button
                                        onClick={handleDiscardCard}
                                        disabled={selectedCards.size === 0}
                                        className="px-3 py-1 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:text-gray-500 text-white rounded text-xs font-bold uppercase tracking-wide animate-pulse disabled:animate-none transition-colors"
                                    >
                                        Discard Selected ({selectedCards.size})
                                    </button>
                                    <button onClick={() => advancePhase()} disabled={gameState.mustDiscard} className="px-3 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded text-xs font-bold uppercase tracking-wide disabled:opacity-50 disabled:cursor-not-allowed">
                                        {gameState.mustDiscard ? 'Discard First' : 'End Turn'}
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </div>

                {/* Hand Cards Container */}
                <div className="flex-1 flex items-start pt-8 px-4 overflow-x-auto gap-0 mask-linear-fade">
                    {localPlayer.hand.length === 0 ? (
                        <div className="w-full text-center text-white/10 font-bold uppercase tracking-widest text-sm">Empty Hand</div>
                    ) : (
                        localPlayer.hand.map(card => (
                            <div key={card.instanceId} className="transform hover:-translate-y-4 transition-transform duration-200 hover:scale-110 z-10 hover:z-50 -ml-12 md:-ml-4 first:ml-0">
                                <div className="scale-[0.65]">
                                    <Card
                                        card={card}
                                        selected={gameState.phase === 'end' ? selectedCards.has(card.instanceId) : (selectedCard === card.instanceId && selectedCardSource === 'hand')}
                                        source="hand"
                                        showActions={isMyTurn && gameState.phase === 'main'}
                                        onPlay={() => { setSelectedCard(card.instanceId); setSelectedCardSource('hand'); handlePlayCard(); }}
                                        onDoubleClick={() => setZoomedCard(card)}
                                        onClick={() => {
                                            if (gameState.phase === 'end') {
                                                const newSet = new Set(selectedCards);
                                                if (newSet.has(card.instanceId)) newSet.delete(card.instanceId); else newSet.add(card.instanceId);
                                                setSelectedCards(newSet);
                                            } else {
                                                setSelectedCard(card.instanceId); setSelectedCardSource('hand'); if (selectedCards.size > 0) setSelectedCards(new Set());
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>



            {/* Error display */}
            {
                error && (
                    <div className="mb-4 p-3 bg-red-500/20 border border-red-500 rounded-lg text-red-300 flex justify-between">
                        {error}
                        <button onClick={clearError} className="text-red-400 hover:text-red-200">✕</button>
                    </div>
                )
            }

            {/* Rules Modal */}
            {
                showRules && (
                    <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[60]" onClick={() => setShowRules(false)}>
                        <div className="bg-gray-800 rounded-xl p-6 border border-yellow-500 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto text-left" onClick={e => e.stopPropagation()}>
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="text-2xl font-bold text-yellow-400">📜 Game Rules</h2>
                                <button onClick={() => setShowRules(false)} className="text-gray-400 hover:text-white text-xl">✕</button>
                            </div>

                            <div className="space-y-4 text-gray-300 text-sm">
                                <section>
                                    <h3 className="text-lg font-bold text-white mb-1">Objective</h3>
                                    <p>Be the last player alive! If you run out of <b>Life (❤️)</b>, you are eliminated.</p>
                                </section>

                                <section>
                                    <h3 className="text-lg font-bold text-white mb-1">Turn Phases</h3>
                                    <ol className="list-decimal list-inside space-y-1 ml-2">
                                        <li><b>Start:</b> Pick 1 resource (Gold 🪙, Wood 🪵, or Blood 🩸).</li>
                                        <li><b>Main:</b> Play cards from your hand and activate abilities.
                                            <ul className="list-disc list-inside ml-4 text-xs text-gray-400">
                                                <li>Units/Buildings cost resources.</li>
                                                <li>"Tempo" cards have instant effects.</li>
                                                <li>Activated abilities (like Market) can be used once per turn.</li>
                                            </ul>
                                        </li>
                                        <li><b>Battle:</b> Your Units automatically attack the player to your <b>LEFT</b>.
                                            <ul className="list-disc list-inside ml-4 text-xs text-gray-400">
                                                <li>Attack = Total Attack of your Units.</li>
                                                <li>Defense = Total Defense of target's Units + Buildings.</li>
                                                <li>Excess Damage = Lost Life.</li>
                                            </ul>
                                        </li>
                                        <li><b>End:</b> Draw up to 3 cards. (Max hand size: 3. Discard if over).</li>
                                    </ol>
                                </section>

                                <section>
                                    <h3 className="text-lg font-bold text-white mb-1">Key Mechanics</h3>
                                    <ul className="list-disc list-inside space-y-1 ml-2">
                                        <li><b>Sacrifice:</b> Some cards (e.g., Cultist) grant bonuses when you voluntarily sacrifice them (Red button).</li>
                                        <li><b>Lobby:</b> If you leave, you can rejoin. If everyone leaves, the room closes in 30m.</li>
                                    </ul>
                                </section>
                            </div>

                            <div className="mt-6 text-center">
                                <button onClick={() => setShowRules(false)} className="px-6 py-2 bg-yellow-600 hover:bg-yellow-500 text-white rounded-lg">
                                    Got it!
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Graveyard Modal */}
            {
                showGraveyard && (
                    <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[60]" onClick={() => setShowGraveyard(false)}>
                        <div className="bg-gray-800 rounded-xl p-6 border border-purple-500 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="text-2xl font-bold text-purple-400">🪦 Graveyard ({gameState.discardPile.length})</h2>
                                <button onClick={() => setShowGraveyard(false)} className="text-gray-400 hover:text-white text-xl">✕</button>
                            </div>

                            {(!gameState.discardPile || gameState.discardPile.length === 0) ? (
                                <p className="text-gray-400 text-center py-8">The void is empty... for now.</p>
                            ) : (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-2">
                                    {gameState.discardPile.map((card, idx) => (
                                        <div key={card.instanceId + idx + 'gy'} className="transform scale-100">
                                            <Card card={card} onDoubleClick={() => setZoomedCard(card)} />
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )
            }

            {/* Chat Overlay */}
            {
                isChatOpen && (
                    <div className="fixed bottom-4 right-4 w-80 bg-gray-900 border border-blue-500 rounded-lg shadow-2xl z-[80] flex flex-col overflow-hidden animate-slide-up-fade h-96">
                        {/* Header */}
                        <div className="bg-blue-900/50 p-2 flex justify-between items-center border-b border-blue-500/30">
                            <span className="text-blue-300 font-bold text-sm">💬 Global Chat</span>
                            <button onClick={() => setIsChatOpen(false)} className="text-gray-400 hover:text-white">✕</button>
                        </div>

                        {/* Messages */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-black/40">
                            {(!chatMessages || chatMessages.length === 0) ? (
                                <div className="text-gray-500 text-xs text-center italic mt-4">No messages yet...</div>
                            ) : (
                                chatMessages.map((msg: any, i: number) => (
                                    <div key={i} className="text-sm">
                                        <span className={`font-bold ${msg.sender === localPlayer.name ? 'text-purple-400' : 'text-yellow-400'}`}>
                                            {msg.sender}:
                                        </span>
                                        <span className="text-gray-300 ml-1 break-words">{msg.text}</span>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Input */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (chatInput.trim()) {
                                    sendChat(chatInput.trim(), localPlayer.name);
                                    setChatInput('');
                                }
                            }}
                            className="p-2 border-t border-blue-500/30 bg-gray-800"
                        >
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={chatInput}
                                    onChange={e => setChatInput(e.target.value)}
                                    placeholder="Type a message..."
                                    className="flex-1 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-blue-500"
                                />
                                <button
                                    type="submit"
                                    disabled={!chatInput.trim()}
                                    className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1 rounded text-sm font-bold"
                                >
                                    ➤
                                </button>
                            </div>
                        </form>
                    </div>
                )
            }

            {/* Disclaimer Modal (New) */}
            {
                showDisclaimer && (
                    <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-[100]">
                        <div className="bg-gray-900 border-2 border-red-600 rounded-xl p-8 max-w-lg text-center mx-4 shadow-2xl shadow-red-900/50">
                            <h2 className="text-3xl font-bold text-red-500 mb-6">⚠️ ATTENZIONE</h2>
                            <p className="text-gray-300 text-lg mb-8 leading-relaxed">
                                Questo è solo per scopo illustrativo e per essere utilizzato internamente.<br />
                                Vietato diffondere ulteriormente.
                            </p>
                            <p className="text-yellow-500 italic font-serif text-xl mb-8">
                                ~ Firmato: Dionis il campione di masterland
                            </p>
                            <button
                                onClick={() => setShowDisclaimer(false)}
                                className="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-8 rounded-lg text-lg transition transform hover:scale-105"
                            >
                                HO CAPITO
                            </button>
                        </div>
                    </div>
                )
            }



            {/* Game Log Modal */}
            {
                showLog && (
                    <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[70]" onClick={() => setShowLog(false)}>
                        <div className="bg-gray-800 rounded-xl p-6 border border-gray-500 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="text-2xl font-bold text-gray-300">📜 Game Log</h2>
                                <button onClick={() => setShowLog(false)} className="text-gray-400 hover:text-white text-xl">✕</button>
                            </div>
                            <div className="space-y-1 font-mono text-sm bg-black/50 p-4 rounded h-96 overflow-y-auto">
                                <input
                                    type="text"
                                    placeholder="🔍 Search logs..."
                                    value={logSearch}
                                    onChange={(e) => setLogSearch(e.target.value)}
                                    className="w-full mb-2 px-3 py-2 bg-gray-700/50 border border-gray-600 rounded text-sm text-white placeholder-gray-400 focus:outline-none focus:border-purple-500"
                                />
                                {gameState.logs && gameState.logs.length > 0 ? (
                                    gameState.logs
                                        .filter(entry => entry.toLowerCase().includes(logSearch.toLowerCase()))
                                        .map((entry, i) => (
                                            <div key={i} className="text-gray-300 border-b border-gray-700/50 pb-1">
                                                {entry}
                                            </div>
                                        ))
                                ) : (
                                    <div className="text-gray-500 italic">No logs yet...</div>
                                )}
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Zoom Modal */}
            {
                zoomedCard && (
                    <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[200] animate-in fade-in duration-200" onClick={() => setZoomedCard(null)}>
                        <div className="transform scale-100 md:scale-150 transition-transform p-4" onClick={e => e.stopPropagation()}>
                            <Card card={zoomedCard} selected />
                        </div>
                        <button
                            onClick={() => setZoomedCard(null)}
                            className="fixed top-8 right-8 text-white text-4xl hover:text-gray-300"
                        >
                            ✕
                        </button>
                    </div>
                )
            }

            {/* Battlefield Info Modal (New) */}
            {
                visibleBattlefieldInfo && (
                    <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[70]" onClick={() => setVisibleBattlefieldInfo(null)}>
                        <div className="bg-gray-800 rounded-xl p-6 border border-gray-500 max-w-md w-full mx-4 text-center relative overflow-hidden" onClick={e => e.stopPropagation()}>
                            <div className={`absolute inset-0 opacity-20 ${getBattlefieldColor(visibleBattlefieldInfo.battlefield)} pointer-events-none`}></div>
                            <h2 className="text-2xl font-bold text-white mb-2 relative z-10">{visibleBattlefieldInfo.name}'s Battlefield</h2>
                            <div className="text-6xl mb-4 relative z-10">{getBattlefieldIcon(visibleBattlefieldInfo.battlefield)}</div>
                            <h3 className="text-xl font-bold text-yellow-500 uppercase tracking-widest mb-2 relative z-10">{visibleBattlefieldInfo.battlefield}</h3>
                            <p className="text-gray-300 relative z-10">{getBattlefieldInfo(visibleBattlefieldInfo.battlefield).description}</p>
                            <button onClick={() => setVisibleBattlefieldInfo(null)} className="mt-6 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-white relative z-10">Close</button>
                        </div>
                    </div>
                )
            }

            {/* Altopiano bonus choice modal */}
            {
                gameState.pendingBattlefieldChoice && gameState.pendingBattlefieldChoice.playerId === localPlayer.id && (
                    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
                        <div className="bg-gray-800 rounded-xl p-6 border border-purple-500 max-w-sm text-center">
                            <h3 className="text-xl font-bold text-purple-300 mb-2">⛰️ Altopiano Bonus!</h3>
                            <p className="text-gray-300 mb-4">You played an Imperiali card. Choose a resource to gain:</p>
                            <div className="flex gap-4 justify-center">
                                <button
                                    onClick={() => claimBattlefieldBonus('gold')}
                                    className="px-6 py-3 bg-yellow-600 hover:bg-yellow-500 text-white font-bold rounded-lg transition"
                                >
                                    🪙 +1 Gold
                                </button>
                                <button
                                    onClick={() => claimBattlefieldBonus('blood')}
                                    className="px-6 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg transition"
                                >
                                    🩸 +1 Blood
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Hand Limit Modal */}
            {
                gameState.mustDiscard && isMyTurn && (
                    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
                        <div className="bg-gray-800 rounded-xl p-6 border border-red-500 max-w-sm text-center animate-bounce-subtle">
                            <h3 className="text-xl font-bold text-red-400 mb-2">⚠️ Hand Limit Exceeded!</h3>
                            <p className="text-gray-300 mb-4">
                                You have {localPlayer.hand.length} cards (Limit: {3}).<br />
                                Please discard <span className="font-bold text-white">{localPlayer.hand.length - 3}</span> cards to end your turn.
                            </p>
                            <div className="text-sm text-gray-400 mb-4">
                                Click cards in your hand to select them, then click "Discard Selected".
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Activation Modals */}
            {
                gameState.pendingActivation && gameState.pendingActivation.playerId === localPlayer.id && (
                    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
                        <div className="bg-gray-800 rounded-xl p-6 border border-blue-500 max-w-sm text-center">
                            <h3 className="text-xl font-bold text-blue-400 mb-4">Choose Effect</h3>

                            {gameState.pendingActivation.effectType === 'gain_resource_choice' && (
                                <div className="flex flex-col gap-2">
                                    <p className="text-sm text-gray-300 mb-2">Choose a resource to gain:</p>
                                    <button onClick={(e) => { e.stopPropagation(); confirmActivation({ resource: 'gold' }); }} className="px-4 py-2 bg-yellow-600 hover:bg-yellow-500 text-white rounded">🪙 Gold</button>
                                    <button onClick={(e) => { e.stopPropagation(); confirmActivation({ resource: 'wood' }); }} className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded">🪵 Wood</button>
                                    <button onClick={(e) => { e.stopPropagation(); confirmActivation({ resource: 'blood' }); }} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded">🩸 Blood</button>
                                    {/* Life removed per user request */}
                                </div>
                            )}

                            {gameState.pendingActivation.effectType === 'convert_resource' && (
                                <div className="flex flex-col gap-2">
                                    <p className="text-sm text-gray-300 mb-2">Market: Convert 1 Resource</p>
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <button onClick={() => confirmActivation({ from: 'gold', to: 'wood' })} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">🪙 Gold ➡ 🪵 Wood</button>
                                        <button onClick={() => confirmActivation({ from: 'gold', to: 'blood' })} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">🪙 Gold ➡ 🩸 Blood</button>
                                        <button onClick={() => confirmActivation({ from: 'wood', to: 'gold' })} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">🪵 Wood ➡ 🪙 Gold</button>
                                        <button onClick={() => confirmActivation({ from: 'wood', to: 'blood' })} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">🪵 Wood ➡ 🩸 Blood</button>
                                        <button onClick={() => confirmActivation({ from: 'blood', to: 'gold' })} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">🩸 Blood ➡ 🪙 Gold</button>
                                        <button onClick={() => confirmActivation({ from: 'blood', to: 'wood' })} className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded">🩸 Blood ➡ 🪵 Wood</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )
            }

            {/* Target selection modal */}
            {
                gameState.pendingTargetSelection && gameState.pendingTargetSelection.playerId === localPlayer.id && (
                    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
                        <div className="bg-gray-800 rounded-xl p-6 border border-orange-500 max-w-lg text-center">
                            <h3 className="text-xl font-bold text-orange-300 mb-2">
                                {gameState.pendingTargetSelection.effectType === 'destroy_unit' && '⚔️ Destroy Unit'}
                                {gameState.pendingTargetSelection.effectType === 'destroy_building' && '🏚️ Destroy Building'}
                                {gameState.pendingTargetSelection.effectType === 'control_unit' && '🎭 Take Control'}
                            </h3>
                            <p className="text-gray-300 mb-4">
                                Select {gameState.pendingTargetSelection.count} target(s).
                                Selected: {gameState.pendingTargetSelection.selectedTargets.length} / {gameState.pendingTargetSelection.count}
                            </p>

                            {/* Valid targets */}
                            <div className="flex flex-wrap gap-2 justify-center mb-4 max-h-48 overflow-y-auto">
                                {gameState.pendingTargetSelection.validTargets.map(targetId => {
                                    // Find the card and owner
                                    let cardName = 'Unknown';
                                    let ownerName = 'Unknown';
                                    for (const pid of gameState.playerOrder) {
                                        const p = gameState.players[pid];
                                        const unit = p.units.find(u => u.instanceId === targetId);
                                        const building = p.buildings.find(b => b.instanceId === targetId);
                                        const card = unit || building;
                                        if (card) {
                                            const template = getCardTemplate(card.templateId);
                                            cardName = template?.name || 'Unknown';
                                            ownerName = p.name;
                                            break;
                                        }
                                    }
                                    const isSelected = gameState.pendingTargetSelection?.selectedTargets.includes(targetId);

                                    return (
                                        <button
                                            key={targetId}
                                            onClick={() => selectTarget(targetId)}
                                            disabled={isSelected}
                                            className={`px-3 py-2 rounded-lg border text-sm transition ${isSelected
                                                ? 'bg-orange-500 border-orange-400 text-white'
                                                : 'bg-gray-700 border-gray-600 text-gray-200 hover:border-orange-400'
                                                }`}
                                        >
                                            <div className="font-semibold">{cardName}</div>
                                            <div className="text-xs text-gray-400">{ownerName}</div>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="flex gap-3 justify-center">
                                <button
                                    onClick={skipTargetSelection}
                                    className="px-4 py-2 bg-gray-600 hover:bg-gray-500 text-white rounded-lg transition"
                                >
                                    Skip
                                </button>
                                <button
                                    onClick={confirmTargetSelection}
                                    disabled={gameState.pendingTargetSelection.selectedTargets.length < gameState.pendingTargetSelection.count}
                                    className="px-4 py-2 bg-orange-600 hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition"
                                >
                                    Confirm
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Attack Direction Indicator */}
            {
                currentPlayer && !currentPlayer.isEliminated && (
                    <div className="mb-4 p-3 bg-gradient-to-r from-red-900/30 via-red-800/20 to-red-900/30 rounded-lg border border-red-500/30 flex items-center justify-center gap-3">
                        <span className="text-white font-semibold">{currentPlayer.name}</span>
                        <span className="text-red-400 text-xl animate-pulse">⚔️ ➔</span>
                        <span className="text-red-300 font-semibold">
                            {getAttackTarget(gameState)?.name || 'No target'}
                        </span>
                        <span className="text-xs text-gray-400 ml-2">
                            (Attack: {calculateAttack(gameState, currentPlayerId)} vs Defense: {calculateDefense(gameState, getAttackTarget(gameState)?.id || '')})
                        </span>
                    </div>
                )
            }

        </main >
    );
}
