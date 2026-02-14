'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { generateRoomCode, generatePlayerId } from '@/lib/party/client';
import PartySocket from 'partysocket';

const PARTYKIT_HOST = process.env.NEXT_PUBLIC_PARTYKIT_HOST || 'masterland.ukitke.partykit.dev';

export default function Home() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [error, setError] = useState('');

  // Single player options
  const [showBotOptions, setShowBotOptions] = useState(false);
  const [botCount, setBotCount] = useState(1);
  const [botDifficulty, setBotDifficulty] = useState<'easy' | 'medium' | 'hard'>('hard');

  // Track visit on page load
  useEffect(() => {
    try {
      const ws = new PartySocket({
        host: PARTYKIT_HOST,
        room: 'admin-registry',
      });

      ws.onopen = () => {
        ws.send(JSON.stringify({
          type: 'track_visit',
          page: 'home',
          timestamp: Date.now(),
        }));
        // Close after sending
        setTimeout(() => ws.close(), 1000);
      };
    } catch (e) {
      // Silently fail - analytics are not critical
      console.log('[Analytics] Failed to track visit');
    }
  }, []);

  const handleCreateGame = () => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }
    const code = generateRoomCode();
    const playerId = generatePlayerId();

    // Store player info
    sessionStorage.setItem('playerName', playerName);
    sessionStorage.setItem('playerId', playerId);
    sessionStorage.setItem('isHost', 'true');

    // Clear any previous single player settings
    sessionStorage.removeItem('isSinglePlayer');
    sessionStorage.removeItem('botCount');
    sessionStorage.removeItem('botDifficulty');

    router.push(`/lobby/${code}`);
  };

  const handleJoinGame = () => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }
    if (!joinCode.trim()) {
      setError('Please enter room code');
      return;
    }
    const playerId = generatePlayerId();

    sessionStorage.setItem('playerName', playerName);
    sessionStorage.setItem('playerId', playerId);
    sessionStorage.setItem('isHost', 'false');

    // Clear any previous single player settings
    sessionStorage.removeItem('isSinglePlayer');
    sessionStorage.removeItem('botCount');
    sessionStorage.removeItem('botDifficulty');

    router.push(`/lobby/${joinCode.toUpperCase()}`);
  };

  const handleSinglePlayer = () => {
    if (!playerName.trim()) {
      setError('Please enter your name');
      return;
    }

    const code = generateRoomCode();
    const playerId = generatePlayerId();

    // Store player info + bot settings
    sessionStorage.setItem('playerName', playerName);
    sessionStorage.setItem('playerId', playerId);
    sessionStorage.setItem('isHost', 'true');
    sessionStorage.setItem('isSinglePlayer', 'true');
    sessionStorage.setItem('botCount', botCount.toString());
    sessionStorage.setItem('botDifficulty', botDifficulty);

    router.push(`/lobby/${code}`);
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
      <div className="bg-black/40 backdrop-blur-xl rounded-2xl p-8 w-full max-w-md border border-purple-500/30 shadow-2xl">
        {/* Title */}
        <h1 className="text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 via-red-500 to-purple-600 mb-4 animate-pulse">
          Masterlando
        </h1>
        <p className="text-center text-purple-300 mb-8">The Card Game</p>

        {/* Player Name */}
        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Your Name</label>
          <input
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Enter your name..."
            className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition"
          />
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500/50 rounded-lg text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* Create Multiplayer Game */}
        <button
          onClick={handleCreateGame}
          className="w-full py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold rounded-lg transition transform hover:scale-[1.02] active:scale-[0.98] mb-4"
        >
          🎮 Create Multiplayer Game
        </button>

        {/* Single Player Mode */}
        <button
          onClick={() => setShowBotOptions(!showBotOptions)}
          className="w-full py-4 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white font-bold rounded-lg transition transform hover:scale-[1.02] active:scale-[0.98] mb-4"
        >
          🤖 Practice vs AI {showBotOptions ? '▲' : '▼'}
        </button>

        {/* Admin Access */}
        <button
          onClick={() => router.push('/admin')}
          className="w-full py-3 bg-gradient-to-r from-gray-700 to-gray-800 hover:from-gray-600 hover:to-gray-700 text-gray-300 font-bold rounded-lg transition transform hover:scale-[1.02] active:scale-[0.98] mb-4 border border-gray-600"
        >
          🔒 Admin Access
        </button>

        {/* Bot Options Panel */}
        {showBotOptions && (
          <div className="mb-4 p-4 bg-white/5 border border-orange-500/30 rounded-lg">
            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-2">Number of Bots</label>
              <div className="flex gap-2">
                {[1, 2, 3].map(n => (
                  <button
                    key={n}
                    onClick={() => setBotCount(n)}
                    className={`flex-1 py-2 rounded-lg font-bold transition ${botCount === n
                      ? 'bg-orange-600 text-white'
                      : 'bg-white/10 text-gray-400 hover:bg-white/20'
                      }`}
                  >
                    {n} Bot{n > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-2">Difficulty</label>
              <div className="flex gap-2">
                {(['easy', 'medium', 'hard'] as const).map(diff => (
                  <button
                    key={diff}
                    onClick={() => setBotDifficulty(diff)}
                    className={`flex-1 py-2 rounded-lg font-bold transition capitalize ${botDifficulty === diff
                      ? diff === 'easy' ? 'bg-green-600 text-white' :
                        diff === 'medium' ? 'bg-yellow-600 text-white' :
                          'bg-red-600 text-white'
                      : 'bg-white/10 text-gray-400 hover:bg-white/20'
                      }`}
                  >
                    {diff === 'easy' ? '🌱' : diff === 'medium' ? '⚔️' : '💀'} {diff}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleSinglePlayer}
              className="w-full py-3 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-bold rounded-lg transition"
            >
              Start Practice Game
            </button>
          </div>
        )}

        {/* Divider */}
        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 h-px bg-white/20" />
          <span className="text-gray-500 text-sm">OR JOIN</span>
          <div className="flex-1 h-px bg-white/20" />
        </div>

        {/* Join Game */}
        <div className="flex gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Room Code"
            maxLength={6}
            className="flex-1 px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition uppercase tracking-widest text-center font-mono"
          />
          <button
            onClick={handleJoinGame}
            className="px-6 py-3 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-bold rounded-lg transition"
          >
            Join
          </button>
        </div>
      </div>
    </main>
  );
}

