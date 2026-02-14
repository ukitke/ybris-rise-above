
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
    claimBattlefieldBonus,
    addLog
} from '../src/lib/game/engine';
import { BotAI } from '../src/lib/game/bot';
import { GameState } from '../src/lib/game/types';

// Run 1 game
function runDebugGame() {
    const playerConfig = [
        { id: 'p1', name: 'Bot 1' },
        { id: 'p2', name: 'Bot 2' },
        { id: 'p3', name: 'Bot 3' },
        { id: 'p4', name: 'Bot 4' }
    ];

    // Create bots
    const bots: Record<string, BotAI> = {};
    playerConfig.forEach(p => bots[p.id] = new BotAI(p.id, 'hard'));

    const state = createGameState('debug_room', 'p1', playerConfig);

    console.log('--- Game Start ---');

    let moves = 0;
    while (!state.winner && moves < 200) { // Limit to 200 moves for readable log
        moves++;

        const currentPlayerId = state.playerOrder[state.currentPlayerIndex];
        let actingPlayerId = currentPlayerId;

        if (state.pendingActivation) actingPlayerId = state.pendingActivation.playerId;
        else if (state.pendingTargetSelection) actingPlayerId = state.pendingTargetSelection.playerId;
        else if (state.pendingBattlefieldChoice) actingPlayerId = state.pendingBattlefieldChoice.playerId;

        const bot = bots[actingPlayerId];
        const decision = bot.decide(state);

        console.log(`[Move ${moves}] ${state.players[actingPlayerId].name} (${state.phase}): ${decision.action} ${JSON.stringify(decision.payload || {})}`);
        if (state.players[actingPlayerId].resources) {
            const r = state.players[actingPlayerId].resources;
            console.log(`Resources: G${r.gold} W${r.wood} B${r.blood} L${state.players[actingPlayerId].life}`);
        }

        // Execute Decision
        switch (decision.action) {
            case 'pick_resource':
                // Simulate start phase pick
                if (state.phase === 'start') {
                    const r = decision.payload?.resource || 'gold';
                    state.players[actingPlayerId].resources[r]++;
                    console.log(` -> Picked ${r}`);
                    advancePhase(state);
                }
                break;

            case 'play_card':
                if (decision.payload?.cardInstanceId) {
                    const result = playCard(state, actingPlayerId, decision.payload.cardInstanceId);
                    console.log(' -> Play Result:', result);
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

        // Log latest game log
        if (state.logs && state.logs.length > 0) {
            console.log(`LOG: ${state.logs[0]}`);
        }
    }
}

runDebugGame();
