'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import PartySocket from 'partysocket';

interface ReplayAction {
    timestamp: number;
    type: string;
    playerId: string;
    playerName?: string;
    details?: any;
}

interface ReplayData {
    id: string;
    roomCode: string;
    timestamp: number;
    players: { id: string; name: string }[];
    winner?: string;
    initialState: any;
    actions: ReplayAction[];
}

const PARTYKIT_HOST = process.env.NEXT_PUBLIC_PARTYKIT_HOST || 'masterland.ukitke.partykit.dev';
const ADMIN_PASSWORD = 'ciruzzovampir';

export default function ReplayViewer() {
    const router = useRouter();
    const params = useParams();
    const replayId = params.id as string;

    const [replay, setReplay] = useState<ReplayData | null>(null);
    const [currentStep, setCurrentStep] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    // Load replay data
    useEffect(() => {
        const ws = new PartySocket({
            host: PARTYKIT_HOST,
            room: 'admin-registry',
        });

        ws.onopen = () => {
            ws.send(JSON.stringify({
                type: 'admin_request',
                password: ADMIN_PASSWORD,
                action: 'get_replay',
                replayId: replayId,
            }));
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'admin_replay') {
                    setReplay(data.replay);
                    setLoading(false);
                } else if (data.type === 'admin_error') {
                    setError(data.message);
                    setLoading(false);
                }
            } catch (e) {
                setError('Failed to parse replay data');
                setLoading(false);
            }
        };

        return () => ws.close();
    }, [replayId]);

    // Auto-play functionality
    useEffect(() => {
        if (!isPlaying || !replay) return;

        const interval = setInterval(() => {
            setCurrentStep((prev) => {
                if (prev >= replay.actions.length - 1) {
                    setIsPlaying(false);
                    return prev;
                }
                return prev + 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [isPlaying, replay]);

    const formatTime = (ts: number) => {
        return new Date(ts).toLocaleString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    };

    const getActionIcon = (type: string) => {
        switch (type) {
            case 'join': return '🟢';
            case 'leave': return '🔴';
            case 'action': return '⚡';
            case 'chat': return '💬';
            case 'start': return '🎮';
            case 'end': return '🏆';
            default: return '•';
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center">
                <div className="text-white text-xl">Caricamento replay...</div>
            </div>
        );
    }

    if (error || !replay) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center">
                <div className="text-center">
                    <p className="text-red-400 text-xl mb-4">{error || 'Replay non trovato'}</p>
                    <button
                        onClick={() => router.push('/admin')}
                        className="text-gray-400 hover:text-white"
                    >
                        ← Torna alla Dashboard
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-900 text-white">
            {/* Header */}
            <header className="bg-gray-800 border-b border-red-500/30 p-4">
                <div className="max-w-7xl mx-auto flex justify-between items-center">
                    <div>
                        <h1 className="text-xl font-bold text-red-500">📼 Replay Viewer</h1>
                        <p className="text-gray-400 text-sm">
                            Stanza: {replay.roomCode} | {new Date(replay.timestamp).toLocaleDateString('it-IT')}
                        </p>
                    </div>
                    <button
                        onClick={() => router.push('/admin')}
                        className="text-gray-400 hover:text-white text-sm"
                    >
                        ← Dashboard
                    </button>
                </div>
            </header>

            <div className="max-w-7xl mx-auto p-6">
                {/* Players */}
                <div className="mb-6 flex gap-4">
                    {replay.players.map((player) => (
                        <div
                            key={player.id}
                            className={`px-4 py-2 rounded-lg ${replay.winner === player.id
                                    ? 'bg-yellow-600/30 border border-yellow-500'
                                    : 'bg-gray-800'
                                }`}
                        >
                            {replay.winner === player.id && '🏆 '}
                            {player.name}
                        </div>
                    ))}
                </div>

                {/* Timeline Controls */}
                <div className="bg-gray-800 rounded-lg p-4 mb-6">
                    <div className="flex items-center gap-4 mb-4">
                        <button
                            onClick={() => setCurrentStep(0)}
                            className="px-3 py-2 bg-gray-700 rounded hover:bg-gray-600"
                        >
                            ⏮️
                        </button>
                        <button
                            onClick={() => setCurrentStep(Math.max(0, currentStep - 1))}
                            className="px-3 py-2 bg-gray-700 rounded hover:bg-gray-600"
                        >
                            ◀️
                        </button>
                        <button
                            onClick={() => setIsPlaying(!isPlaying)}
                            className={`px-4 py-2 rounded font-bold ${isPlaying
                                    ? 'bg-red-600 hover:bg-red-700'
                                    : 'bg-green-600 hover:bg-green-700'
                                }`}
                        >
                            {isPlaying ? '⏸️ Pausa' : '▶️ Play'}
                        </button>
                        <button
                            onClick={() => setCurrentStep(Math.min(replay.actions.length - 1, currentStep + 1))}
                            className="px-3 py-2 bg-gray-700 rounded hover:bg-gray-600"
                        >
                            ▶️
                        </button>
                        <button
                            onClick={() => setCurrentStep(replay.actions.length - 1)}
                            className="px-3 py-2 bg-gray-700 rounded hover:bg-gray-600"
                        >
                            ⏭️
                        </button>
                        <span className="text-gray-400 ml-4">
                            Mossa {currentStep + 1} / {replay.actions.length}
                        </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="relative h-2 bg-gray-700 rounded-full">
                        <div
                            className="absolute h-full bg-red-500 rounded-full transition-all"
                            style={{ width: `${((currentStep + 1) / replay.actions.length) * 100}%` }}
                        />
                        <input
                            type="range"
                            min={0}
                            max={replay.actions.length - 1}
                            value={currentStep}
                            onChange={(e) => setCurrentStep(parseInt(e.target.value))}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                    </div>
                </div>

                {/* Action Log */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Current Action */}
                    <div className="bg-gray-800 rounded-lg p-6">
                        <h3 className="text-lg font-bold mb-4">Azione Corrente</h3>
                        {replay.actions[currentStep] && (
                            <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-2xl">{getActionIcon(replay.actions[currentStep].type)}</span>
                                    <span className="text-lg font-bold capitalize">
                                        {replay.actions[currentStep].type}
                                    </span>
                                </div>
                                <p className="text-gray-400">
                                    Giocatore: {replay.actions[currentStep].playerName || replay.actions[currentStep].playerId}
                                </p>
                                <p className="text-gray-500 text-sm">
                                    {formatTime(replay.actions[currentStep].timestamp)}
                                </p>
                                {replay.actions[currentStep].details && (
                                    <pre className="bg-gray-900 p-3 rounded text-xs overflow-x-auto">
                                        {JSON.stringify(replay.actions[currentStep].details, null, 2)}
                                    </pre>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Full Log */}
                    <div className="bg-gray-800 rounded-lg p-6 max-h-[500px] overflow-y-auto">
                        <h3 className="text-lg font-bold mb-4">Log Completo</h3>
                        <div className="space-y-1 font-mono text-sm">
                            {replay.actions.map((action, i) => (
                                <div
                                    key={i}
                                    onClick={() => setCurrentStep(i)}
                                    className={`p-2 rounded cursor-pointer ${i === currentStep
                                            ? 'bg-red-600/30 border border-red-500'
                                            : i < currentStep
                                                ? 'bg-gray-700/50 text-gray-400'
                                                : 'hover:bg-gray-700'
                                        }`}
                                >
                                    <span>{getActionIcon(action.type)}</span>
                                    <span className="ml-2 text-gray-500">{formatTime(action.timestamp)}</span>
                                    <span className="ml-2">{action.playerName || action.playerId}</span>
                                    <span className="ml-2 text-gray-400">{action.type}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
