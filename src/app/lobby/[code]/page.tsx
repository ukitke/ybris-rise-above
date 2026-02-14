'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { usePartyRoom } from '@/lib/party/client';
import { usePartyRoomHTTP } from '@/lib/party/httpClient';
import { createBotPlayer } from '@/lib/game/bot';

// Detect if running in Discord
function isInDiscord(): boolean {
    if (typeof window === 'undefined') return false;
    return (
        window.location.ancestorOrigins?.length > 0 ||
        document.referrer.includes('discord') ||
        window.location.host.includes('discordsays.com')
    );
}

export default function LobbyPage() {
    const router = useRouter();
    const params = useParams();
    const roomCode = params.code as string;

    const [localPlayerId, setLocalPlayerId] = useState('');
    const [localPlayerName, setLocalPlayerName] = useState('');
    const [localIsHost, setLocalIsHost] = useState(false);
    const [hasJoined, setHasJoined] = useState(false);

    // Single player mode
    const [isSinglePlayer, setIsSinglePlayer] = useState(false);
    const [botCount, setBotCount] = useState(1);
    const [botDifficulty, setBotDifficulty] = useState<'easy' | 'medium' | 'hard'>('hard');
    const [singlePlayerStarted, setSinglePlayerStarted] = useState(false);

    // Detect Discord once on mount
    const [inDiscord, setInDiscord] = useState(false);
    useEffect(() => {
        setInDiscord(isInDiscord());
    }, []);

    // Skip WebSocket for single-player mode
    const [skipNetworking, setSkipNetworking] = useState(false);

    // Use HTTP polling for Discord, WebSocket for Chrome - but null for single player
    const wsRoom = usePartyRoom(inDiscord || skipNetworking ? null : roomCode);
    const httpRoom = usePartyRoomHTTP(inDiscord && !skipNetworking ? roomCode : null);

    // Dummy room for single player (never used but prevents errors)
    const dummyRoom = {
        isConnected: true,
        players: [] as any[],
        hostId: '',
        status: 'waiting' as const,
        join: () => { },
        leave: () => { },
        startGame: () => { },
        connError: '',
        partyUrl: '',
        debugInfo: ''
    };

    // Select the active transport
    const activeRoom = skipNetworking ? dummyRoom : (inDiscord ? httpRoom : wsRoom);
    const { isConnected, players, hostId, status, join, leave, startGame, connError, partyUrl, debugInfo } = activeRoom;

    // On mount, get player info and check for single player mode
    useEffect(() => {
        const name = sessionStorage.getItem('playerName') || 'Player';
        const id = sessionStorage.getItem('playerId') || '';
        const isHost = sessionStorage.getItem('isHost') === 'true';

        // Check for single player settings
        const singlePlayerMode = sessionStorage.getItem('isSinglePlayer') === 'true';
        const storedBotCount = sessionStorage.getItem('botCount');
        const storedDifficulty = sessionStorage.getItem('botDifficulty') as 'easy' | 'medium' | 'hard';

        if (!id) {
            router.push('/');
            return;
        }

        setLocalPlayerName(name);
        setLocalPlayerId(id);
        setLocalIsHost(isHost);

        if (singlePlayerMode) {
            setIsSinglePlayer(true);
            setSkipNetworking(true); // Don't try to connect to PartyKit
            setBotCount(storedBotCount ? parseInt(storedBotCount) : 1);
            setBotDifficulty(storedDifficulty || 'hard');
        }
    }, [router]);

    // For single-player: Create bots and go directly to game
    useEffect(() => {
        if (!isSinglePlayer || !localPlayerId || !localPlayerName || singlePlayerStarted) return;

        setSinglePlayerStarted(true);

        // Create the human player with random avatar
        const avatars = ['🦁', '🐯', '🐻', '🐼', '🐨', '🦊', '🐷', '🐮', '🐵', '🐔', '🐧', '🦅', '🦉', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋'];
        const humanAvatar = avatars[Math.floor(Math.random() * avatars.length)];

        const humanPlayer = {
            id: localPlayerId,
            name: localPlayerName,
            isHost: true,
            isConnected: true,
            isBot: false,
            avatar: humanAvatar
        };

        // Create bot players
        const bots = [];
        for (let i = 0; i < botCount; i++) {
            const botPlayer = createBotPlayer(i, botDifficulty);
            bots.push({
                id: botPlayer.id,
                name: botPlayer.name,
                isHost: false,
                isConnected: true,
                isBot: true,
                botDifficulty: botDifficulty,
                avatar: botPlayer.avatar
            });
        }

        // Store all players for game initialization
        const allPlayers = [humanPlayer, ...bots];
        sessionStorage.setItem('gamePlayers', JSON.stringify(allPlayers));
        sessionStorage.setItem('botPlayers', JSON.stringify(bots));
        sessionStorage.setItem('localPlayerId', localPlayerId);

        // Go directly to game after a short delay for UI feedback
        setTimeout(() => {
            router.push(`/game/${roomCode}`);
        }, 500);

    }, [isSinglePlayer, localPlayerId, localPlayerName, singlePlayerStarted, botCount, botDifficulty, roomCode, router]);

    // For multiplayer: Join room when connected
    useEffect(() => {
        if (isSinglePlayer) return; // Skip for single player
        if (isConnected && localPlayerId && localPlayerName && !hasJoined) {
            join(localPlayerId, localPlayerName);
            setHasJoined(true);
        }
    }, [isSinglePlayer, isConnected, localPlayerId, localPlayerName, hasJoined, join]);

    // When multiplayer game starts, redirect to game page
    useEffect(() => {
        if (isSinglePlayer) return; // Skip for single player
        if (status === 'playing') {
            sessionStorage.setItem('gamePlayers', JSON.stringify(players));
            sessionStorage.setItem('localPlayerId', localPlayerId);
            router.push(`/game/${roomCode}`);
        }
    }, [isSinglePlayer, status, players, localPlayerId, roomCode, router]);

    const handleStartGame = () => {
        if (players.length < 2) {
            alert('Need at least 2 players to start');
            return;
        }
        startGame();
    };

    const handleLeave = () => {
        leave();
        // Clear single player settings
        sessionStorage.removeItem('isSinglePlayer');
        sessionStorage.removeItem('botCount');
        sessionStorage.removeItem('botDifficulty');
        sessionStorage.removeItem('botPlayers');
        router.push('/');
    };

    const isLocalHost = hostId === localPlayerId;

    // In single player mode, show loading UI
    if (isSinglePlayer) {
        return (
            <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
                <div className="bg-black/40 backdrop-blur-xl rounded-2xl p-8 w-full max-w-lg border border-orange-500/30 shadow-2xl text-center">
                    <h1 className="text-3xl font-bold text-orange-400 mb-4">🤖 Practice Mode</h1>
                    <p className="text-gray-400 mb-6">Starting game vs {botCount} AI opponent{botCount > 1 ? 's' : ''}</p>

                    <div className="mb-6 p-4 bg-white/5 rounded-lg">
                        <div className="text-sm text-gray-500 mb-2">Difficulty</div>
                        <div className={`text-lg font-bold ${botDifficulty === 'easy' ? 'text-green-400' :
                            botDifficulty === 'medium' ? 'text-yellow-400' : 'text-red-400'
                            }`}>
                            {botDifficulty === 'easy' ? '🌱 Easy' :
                                botDifficulty === 'medium' ? '⚔️ Medium' : '💀 Hard'}
                        </div>
                    </div>

                    <div className="animate-pulse text-purple-400">
                        Starting game...
                    </div>

                    <button
                        onClick={handleLeave}
                        className="mt-6 px-6 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition"
                    >
                        Cancel
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
            <div className="bg-black/40 backdrop-blur-xl rounded-2xl p-8 w-full max-w-lg border border-purple-500/30 shadow-2xl">
                {/* Connection Status */}
                <div className="flex flex-col items-center justify-center gap-1 mb-4">
                    <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
                        <span className="text-xs text-gray-400">
                            {isConnected ? 'Connected' : 'Connecting...'}
                        </span>
                    </div>
                    {/* DEBUG: Full Connection Debug Display */}
                    {!isConnected && (
                        <div className="text-[8px] text-red-400 font-mono text-left max-w-full break-all bg-black/50 p-2 rounded mt-2 whitespace-pre-wrap">
                            {debugInfo || `Host: ${partyUrl || 'Unknown'}`}
                            {connError && `\nError: ${connError}`}
                        </div>
                    )}
                </div>

                {/* Room Code */}
                <div className="text-center mb-6">
                    <p className="text-gray-400 text-sm mb-1">Room Code</p>
                    <div className="text-4xl font-mono font-bold text-white tracking-[0.3em] bg-white/10 rounded-lg py-3 px-6 inline-block">
                        {roomCode}
                    </div>
                    <p className="text-gray-500 text-xs mt-2">Share this code with friends</p>
                </div>

                {/* Players List */}
                <div className="mb-6">
                    <h2 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                        <span>Players</span>
                        <span className="text-sm text-gray-400">({players.length}/6)</span>
                    </h2>
                    <div className="space-y-2">
                        {players.map((player, index) => (
                            <div
                                key={player.id}
                                className={`flex items-center justify-between rounded-lg px-4 py-3 ${player.isConnected ? 'bg-white/10' : 'bg-white/5 opacity-50'
                                    }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-500 flex items-center justify-center text-white font-bold">
                                        {index + 1}
                                    </div>
                                    <span className="text-white">{player.name}</span>
                                    {player.stats?.wins !== undefined && player.stats.wins > 0 && (
                                        <span className="text-xs text-yellow-500 ml-1 font-bold" title="Victories">
                                            🏆 {player.stats.wins}
                                        </span>
                                    )}
                                    {player.id === localPlayerId && (
                                        <span className="text-xs text-purple-400">(You)</span>
                                    )}
                                    {!player.isConnected && (
                                        <span className="text-xs text-red-400">(Disconnected)</span>
                                    )}
                                </div>
                                {player.isHost && (
                                    <span className="text-xs bg-amber-500/20 text-amber-400 px-2 py-1 rounded">
                                        HOST
                                    </span>
                                )}
                            </div>
                        ))}

                        {/* Empty slots */}
                        {Array.from({ length: Math.max(0, 6 - players.length) }).map((_, i) => (
                            <div
                                key={`empty-${i}`}
                                className="flex items-center gap-3 bg-white/5 rounded-lg px-4 py-3 border border-dashed border-white/10"
                            >
                                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-gray-500">
                                    {players.length + i + 1}
                                </div>
                                <span className="text-gray-500">Waiting...</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3">
                    <button
                        onClick={handleLeave}
                        className="flex-1 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-lg transition"
                    >
                        Leave
                    </button>
                    {isLocalHost && (
                        <button
                            onClick={handleStartGame}
                            disabled={players.length < 2}
                            className="flex-1 py-3 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition"
                        >
                            Start Game
                        </button>
                    )}
                </div>

                {!isLocalHost && (
                    <p className="text-center text-gray-400 text-sm mt-4">
                        Waiting for host to start the game...
                    </p>
                )}
            </div>
        </main>
    );
}
