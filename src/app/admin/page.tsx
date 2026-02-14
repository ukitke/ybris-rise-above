'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import PartySocket from 'partysocket';

// Types from server
interface RegistryRoomInfo {
    roomCode: string;
    playerCount: number;
    playerNames: string[];
    status: 'waiting' | 'playing' | 'finished';
    hostName?: string;
    lastUpdate: number;
}

interface AdminLog {
    timestamp: number;
    type: string;
    playerId: string;
    playerName?: string;
    details?: any;
    ip?: string;
}

interface ReplaySummary {
    id: string;
    roomCode: string;
    timestamp: number;
    players: { id: string; name: string }[];
    winner?: string;
}

interface Analytics {
    visitCount: number;
    visitLog: { timestamp: number; page: string }[];
    totalReplays: number;
}

const PARTYKIT_HOST = process.env.NEXT_PUBLIC_PARTYKIT_HOST || 'masterland.ukitke.partykit.dev';

export default function AdminPage() {
    const router = useRouter();
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState<'rooms' | 'replays' | 'analytics' | 'logs'>('rooms');

    // Data states
    const [rooms, setRooms] = useState<RegistryRoomInfo[]>([]);
    const [replays, setReplays] = useState<ReplaySummary[]>([]);
    const [analytics, setAnalytics] = useState<Analytics | null>(null);
    const [selectedRoomLogs, setSelectedRoomLogs] = useState<AdminLog[]>([]);
    const [selectedRoomCode, setSelectedRoomCode] = useState('');

    const [socket, setSocket] = useState<PartySocket | null>(null);

    // Connect to admin-registry room
    const connectRegistry = useCallback((pw: string) => {
        const ws = new PartySocket({
            host: PARTYKIT_HOST,
            room: 'admin-registry',
        });

        ws.onopen = () => {
            console.log('[Admin] Connected to registry');
            // Request initial data
            ws.send(JSON.stringify({
                type: 'admin_request',
                password: pw,
                action: 'get_rooms',
            }));
            ws.send(JSON.stringify({
                type: 'admin_request',
                password: pw,
                action: 'get_analytics',
            }));
            ws.send(JSON.stringify({
                type: 'admin_request',
                password: pw,
                action: 'get_replays',
            }));
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.type === 'admin_error') {
                    setError(data.message);
                    setIsAuthenticated(false);
                    return;
                }

                if (data.type === 'admin_rooms') {
                    setRooms(data.rooms || []);
                }
                if (data.type === 'admin_analytics') {
                    setAnalytics(data);
                }
                if (data.type === 'admin_replays') {
                    setReplays(data.replays || []);
                }
                if (data.type === 'admin_room_logs') {
                    setSelectedRoomLogs(data.logs || []);
                }
            } catch (e) {
                console.error('[Admin] Parse error:', e);
            }
        };

        setSocket(ws);
    }, []);

    // Handle login
    const handleLogin = () => {
        if (password === 'ciruzzovampir') {
            setIsAuthenticated(true);
            setError('');
            connectRegistry(password);
        } else {
            setError('Password errata');
        }
    };

    // Fetch room logs
    const fetchRoomLogs = (roomCode: string) => {
        setSelectedRoomCode(roomCode);
        // Connect to specific room to get logs
        const ws = new PartySocket({
            host: PARTYKIT_HOST,
            room: roomCode,
        });

        ws.onopen = () => {
            ws.send(JSON.stringify({
                type: 'admin_request',
                password: password,
                action: 'get_room_logs',
            }));
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'admin_room_logs') {
                    setSelectedRoomLogs(data.logs || []);
                }
            } catch (e) {
                console.error('[Admin] Parse error:', e);
            }
        };
    };

    // Format timestamp
    const formatTime = (ts: number) => {
        return new Date(ts).toLocaleString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            day: '2-digit',
            month: '2-digit',
        });
    };

    // Login screen
    if (!isAuthenticated) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-lg p-8 max-w-md w-full border border-red-500/50 shadow-lg shadow-red-500/20">
                    <h1 className="text-2xl font-bold text-red-500 mb-6 text-center">
                        🔒 Admin Access
                    </h1>
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                        placeholder="Password..."
                        className="w-full bg-gray-700 text-white rounded px-4 py-3 mb-4 border border-gray-600 focus:border-red-500 focus:outline-none"
                    />
                    {error && <p className="text-red-400 text-sm mb-4">{error}</p>}
                    <button
                        onClick={handleLogin}
                        className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded transition-colors"
                    >
                        Accedi
                    </button>
                    <button
                        onClick={() => router.push('/')}
                        className="w-full mt-4 text-gray-400 hover:text-white text-sm"
                    >
                        ← Torna alla Home
                    </button>
                </div>
            </div>
        );
    }

    // Admin Dashboard
    return (
        <div className="min-h-screen bg-gray-900 text-white">
            {/* Header */}
            <header className="bg-gray-800 border-b border-red-500/30 p-4">
                <div className="max-w-7xl mx-auto flex justify-between items-center">
                    <h1 className="text-xl font-bold text-red-500">⚡ Masterland Admin</h1>
                    <button
                        onClick={() => router.push('/')}
                        className="text-gray-400 hover:text-white text-sm"
                    >
                        ← Esci
                    </button>
                </div>
            </header>

            {/* Tabs */}
            <div className="border-b border-gray-700">
                <div className="max-w-7xl mx-auto flex">
                    {(['rooms', 'replays', 'analytics', 'logs'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`px-6 py-3 font-medium transition-colors ${activeTab === tab
                                ? 'text-red-500 border-b-2 border-red-500'
                                : 'text-gray-400 hover:text-white'
                                }`}
                        >
                            {tab === 'rooms' && '🎮 Stanze Live'}
                            {tab === 'replays' && '📼 Replay'}
                            {tab === 'analytics' && '📊 Analytics'}
                            {tab === 'logs' && '📋 Logs'}
                        </button>
                    ))}
                </div>
            </div>

            {/* Content */}
            <div className="max-w-7xl mx-auto p-6">
                {/* ROOMS TAB */}
                {activeTab === 'rooms' && (
                    <div>
                        <h2 className="text-lg font-bold mb-4">Stanze Attive ({rooms.length})</h2>
                        {rooms.length === 0 ? (
                            <p className="text-gray-500">Nessuna stanza attiva al momento.</p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {rooms.map((room) => (
                                    <div
                                        key={room.roomCode}
                                        className="bg-gray-800 rounded-lg p-4 border border-gray-700 hover:border-red-500/50 transition-colors cursor-pointer"
                                        onClick={() => fetchRoomLogs(room.roomCode)}
                                    >
                                        <div className="flex justify-between items-start mb-2">
                                            <span className="font-mono text-lg">{room.roomCode}</span>
                                            <span className={`text-xs px-2 py-1 rounded ${room.status === 'playing' ? 'bg-green-600' :
                                                room.status === 'waiting' ? 'bg-yellow-600' : 'bg-gray-600'
                                                }`}>
                                                {room.status}
                                            </span>
                                        </div>
                                        <p className="text-sm text-gray-400">
                                            👥 {room.playerCount} giocatori
                                        </p>
                                        <p className="text-xs text-gray-500 mt-1">
                                            {room.playerNames.join(', ')}
                                        </p>
                                        {room.hostName && (
                                            <p className="text-xs text-gray-500">Host: {room.hostName}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* REPLAYS TAB */}
                {activeTab === 'replays' && (
                    <div>
                        <h2 className="text-lg font-bold mb-4">Partite Archiviate ({replays.length})</h2>
                        {replays.length === 0 ? (
                            <p className="text-gray-500">Nessun replay disponibile.</p>
                        ) : (
                            <div className="space-y-2">
                                {replays.map((replay) => (
                                    <div
                                        key={replay.id}
                                        onClick={() => router.push(`/admin/replay/${replay.id}`)}
                                        className="bg-gray-800 rounded-lg p-4 flex justify-between items-center hover:bg-gray-700 cursor-pointer transition-colors"
                                    >
                                        <div>
                                            <span className="font-mono">{replay.roomCode}</span>
                                            <span className="text-gray-400 text-sm ml-4">
                                                {formatTime(replay.timestamp)}
                                            </span>
                                        </div>
                                        <div className="text-sm text-gray-400">
                                            {replay.players.map(p => p.name).join(' vs ')}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {replay.winner && (
                                                <span className="text-green-400 text-sm">
                                                    🏆 {replay.winner}
                                                </span>
                                            )}
                                            <span className="text-gray-500">▶️</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* ANALYTICS TAB */}
                {activeTab === 'analytics' && (
                    <div>
                        <h2 className="text-lg font-bold mb-4">Statistiche</h2>
                        {analytics ? (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="bg-gray-800 rounded-lg p-6 text-center">
                                    <p className="text-4xl font-bold text-red-500">{analytics.visitCount}</p>
                                    <p className="text-gray-400 mt-2">Visite Totali</p>
                                </div>
                                <div className="bg-gray-800 rounded-lg p-6 text-center">
                                    <p className="text-4xl font-bold text-green-500">{rooms.length}</p>
                                    <p className="text-gray-400 mt-2">Stanze Attive</p>
                                </div>
                                <div className="bg-gray-800 rounded-lg p-6 text-center">
                                    <p className="text-4xl font-bold text-blue-500">{analytics.totalReplays}</p>
                                    <p className="text-gray-400 mt-2">Partite Archiviate</p>
                                </div>
                            </div>
                        ) : (
                            <p className="text-gray-500">Caricamento...</p>
                        )}

                        {/* Recent visits */}
                        {analytics && analytics.visitLog.length > 0 && (
                            <div className="mt-8">
                                <h3 className="text-md font-bold mb-2">Ultime Visite</h3>
                                <div className="bg-gray-800 rounded-lg p-4 max-h-60 overflow-y-auto">
                                    {analytics.visitLog.slice(-20).reverse().map((v, i) => (
                                        <div key={i} className="text-sm text-gray-400 py-1 border-b border-gray-700">
                                            <span className="text-gray-500">{formatTime(v.timestamp)}</span>
                                            <span className="ml-4">{v.page}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* LOGS TAB */}
                {activeTab === 'logs' && (
                    <div>
                        <h2 className="text-lg font-bold mb-4">
                            Logs {selectedRoomCode && `- Stanza: ${selectedRoomCode}`}
                        </h2>
                        {selectedRoomLogs.length === 0 ? (
                            <p className="text-gray-500">
                                Seleziona una stanza dalla tab &quot;Stanze Live&quot; per vedere i logs.
                            </p>
                        ) : (
                            <div className="bg-gray-800 rounded-lg p-4 max-h-[600px] overflow-y-auto font-mono text-sm">
                                {selectedRoomLogs.map((log, i) => (
                                    <div key={i} className="py-1 border-b border-gray-700">
                                        <span className="text-gray-500">{formatTime(log.timestamp)}</span>
                                        <span className={`ml-2 px-1 rounded text-xs ${log.type === 'join' ? 'bg-green-800 text-green-300' :
                                            log.type === 'leave' ? 'bg-red-800 text-red-300' :
                                                log.type === 'action' ? 'bg-blue-800 text-blue-300' :
                                                    log.type === 'chat' ? 'bg-purple-800 text-purple-300' :
                                                        'bg-gray-700 text-gray-300'
                                            }`}>
                                            {log.type}
                                        </span>
                                        <span className="ml-2 text-yellow-400">{log.playerName || log.playerId}</span>
                                        {log.details && (
                                            <span className="ml-2 text-gray-400">
                                                {JSON.stringify(log.details)}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
