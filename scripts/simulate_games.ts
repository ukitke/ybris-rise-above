
import {
    createGameState,
    advancePhase,
    playCard,
    activateCard,
    sacrificeCard,
    discardCard,
    confirmActivation,
    selectTarget,
    confirmTargetSelection,
    claimBattlefieldBonus
} from '../src/lib/game/engine';
import { BotAI } from '../src/lib/game/bot';
import { GameState, GamePhase } from '../src/lib/game/types';

const SIMULATIONS = 10000;

interface Stats {
    totalGames: number;
    winsByPosition: number[]; // 0 (1st) to 3 (4th)
    winsByBattlefield: Record<string, number>;
    gameLengths: number[];
}

const stats: Stats = {
    totalGames: 0,
    winsByPosition: [0, 0, 0, 0],
    winsByBattlefield: {},
    gameLengths: []
};

function runSimulation(simId: number) {
    // 1. Setup Game
    const playerConfig = [
        { id: 'p1', name: 'Bot 1' },
        { id: 'p2', name: 'Bot 2' },
        { id: 'p3', name: 'Bot 3' },
        { id: 'p4', name: 'Bot 4' }
    ];

    // Create bots
    const bots: Record<string, BotAI> = {};
    playerConfig.forEach(p => bots[p.id] = new BotAI(p.id, 'hard'));

    const state = createGameState('sim_room', 'p1', playerConfig);

    // Track original turn order to determine "Position"
    const originalOrder = [...state.playerOrder];

    // 2. Game Loop
    let outputLog = false; // Set to true to debug single game
    let moves = 0;
    while (!state.winner && moves < 2000) { // Safety limit
        moves++;

        const currentPlayerId = state.playerOrder[state.currentPlayerIndex];
        // Handle pending interaction (priority)
        let actingPlayerId = currentPlayerId;

        if (state.pendingActivation) actingPlayerId = state.pendingActivation.playerId;
        else if (state.pendingTargetSelection) actingPlayerId = state.pendingTargetSelection.playerId;
        else if (state.pendingBattlefieldChoice) actingPlayerId = state.pendingBattlefieldChoice.playerId;

        const bot = bots[actingPlayerId];
        const decision = bot.decide(state);

        // Execute Decision
        switch (decision.action) {
            case 'pick_resource': // Start phase
                confirmActivation(state, actingPlayerId, { resource: decision.payload?.resource });
                // Note: Engine doesn't have "pick_resource" distinct from confirmActivation for start phase?
                // Actually start phase logic: createGameState initiates Turn 1 Start.
                // But Phase "start" requires... wait.
                // Engine doesn't have "pickStartResource".
                // In page.tsx: `handleResourcePick` calls `confirmActivation`? No.
                // Let's check how Start Phase is handled.
                // In `engine.ts` there is NO function for "Start Phase Pick".
                // Wait. `page.tsx` handles it manually? 
                // Line 1265 Rules says "Pick 1 resource".
                // I need to implement "pickStartResource" logic if engine doesn't have it.
                // Let's assume for now I simulate it directly.
                if (state.phase === 'start') {
                    const r = decision.payload?.resource || 'gold';
                    state.players[actingPlayerId].resources[r]++;
                    advancePhase(state);
                }
                break;

            case 'play_card':
                if (decision.payload?.cardInstanceId) {
                    playCard(state, actingPlayerId, decision.payload.cardInstanceId);
                }
                break;
            case 'activate_ability':
                if (decision.payload?.cardInstanceId) {
                    activateCard(state, actingPlayerId, decision.payload.cardInstanceId);
                }
                break;
            case 'sacrifice':
                if (decision.payload?.cardInstanceId) {
                    sacrificeCard(state, actingPlayerId, decision.payload.cardInstanceId);
                }
                break;
            case 'discard':
                if (decision.payload?.cardInstanceId) {
                    discardCard(state, actingPlayerId, decision.payload.cardInstanceId);
                }
                break;
            case 'end_phase':
                advancePhase(state);
                break;
            case 'select_target':
                if (decision.payload?.targetId) {
                    selectTarget(state, actingPlayerId, decision.payload.targetId);
                }
                break;
            case 'confirm_target':
                confirmTargetSelection(state, actingPlayerId);
                break;
            case 'confirm_activation':
                confirmActivation(state, actingPlayerId, decision.payload);
                break;
            case 'pick_battlefield_bonus':
                if (decision.payload?.resource) {
                    claimBattlefieldBonus(state, actingPlayerId, decision.payload.resource as 'gold' | 'blood');
                }
                break;
        }
    }

    // 3. Record Stats
    if (state.winner) {
        stats.totalGames++;
        const winnerId = state.winner;
        const winnerIdx = originalOrder.indexOf(winnerId);
        stats.winsByPosition[winnerIdx]++;

        const bf = state.players[winnerId].battlefield;
        stats.winsByBattlefield[bf] = (stats.winsByBattlefield[bf] || 0) + 1;

        stats.gameLengths.push(state.turnNumber);
    }
}

// Run
console.log(`Starting ${SIMULATIONS} simulations...`);
const start = Date.now();
for (let i = 0; i < SIMULATIONS; i++) {
    runSimulation(i);
    if ((i + 1) % 10000 === 0) {
        console.log(`Completed ${i + 1}/${SIMULATIONS} games...`);
    }
}
const end = Date.now();

// Analysis
console.log('--- Simulation Results ---');
console.log(`Total Games: ${stats.totalGames}`);
console.log(`Time Taken: ${((end - start) / 1000).toFixed(2)}s`);
console.log('\n--- Win Rates by Starting Position ---');
stats.winsByPosition.forEach((wins, idx) => {
    const rate = ((wins / stats.totalGames) * 100).toFixed(2);
    console.log(`Position ${idx + 1}: ${rate}% (${wins} wins)`);
});

console.log('\n--- Win Rates by Battlefield ---');
Object.entries(stats.winsByBattlefield).sort((a, b) => b[1] - a[1]).forEach(([bf, wins]) => {
    const rate = ((wins / stats.totalGames) * 100).toFixed(2);
    console.log(`${bf.padEnd(10)}: ${rate}% (${wins} wins)`);
});

const avgTurns = stats.gameLengths.reduce((a, b) => a + b, 0) / stats.totalGames;
console.log(`\nAverage Turns: ${avgTurns.toFixed(2)}`);
