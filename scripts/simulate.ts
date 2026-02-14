import { createGameState, pickResource, playCard, advancePhase, claimBattlefieldBonus, selectTarget, confirmTargetSelection, skipTargetSelection, sacrificeCard, resolveCombat } from '../src/lib/game/engine';
import { GameState, ResourceType } from '../src/lib/game/types';
import { getCardTemplate } from '../src/lib/game/cards';

// Smart AI agent
class SmartAgent {
    constructor(public id: string) { }

    act(state: GameState) {
        if (state.winner) return;

        const player = state.players[this.id];
        const isMyTurn = state.playerOrder[state.currentPlayerIndex] === this.id;

        // Pending choices
        if (state.pendingBattlefieldChoice && state.pendingBattlefieldChoice.playerId === this.id) {
            const choices = state.pendingBattlefieldChoice.options;
            // Prefer blood for attack units usually, but random is fine for variety
            const choice = choices[0] as 'gold' | 'blood';
            claimBattlefieldBonus(state, this.id, choice);
            return;
        }

        if (state.pendingTargetSelection && state.pendingTargetSelection.playerId === this.id) {
            const pending = state.pendingTargetSelection;
            const available = pending.validTargets.filter(t => !pending.selectedTargets.includes(t));
            // Just pick first available keys to be fast
            for (let i = 0; i < pending.count && i < available.length; i++) {
                selectTarget(state, this.id, available[i]);
            }
            confirmTargetSelection(state, this.id);
            return;
        }

        if (!isMyTurn) return;

        // Start Phase: Pick resource we need for our hand
        if (state.phase === 'start') {
            // Check hand for first affordable or near-affordable card
            const resources: ResourceType[] = ['gold', 'wood', 'blood'];
            let pick = resources[Math.floor(Math.random() * resources.length)];

            // Simple heuristic: Count needed resources for hand
            let GoldNeeded = 0, WoodNeeded = 0, BloodNeeded = 0;
            for (const c of player.hand) {
                const t = getCardTemplate(c.templateId);
                if (t) {
                    if (t.cost.gold && t.cost.gold > player.resources.gold) GoldNeeded++;
                    if (t.cost.wood && t.cost.wood > player.resources.wood) WoodNeeded++;
                    if (t.cost.blood && t.cost.blood > player.resources.blood) BloodNeeded++;
                }
            }

            if (GoldNeeded > WoodNeeded && GoldNeeded > BloodNeeded) pick = 'gold';
            else if (WoodNeeded > GoldNeeded && WoodNeeded > BloodNeeded) pick = 'wood';
            else if (BloodNeeded > GoldNeeded && BloodNeeded > WoodNeeded) pick = 'blood';

            pickResource(state, this.id, pick);
            advancePhase(state);
        } else if (state.phase === 'main') {
            // Play aggressive: Units first
            // Get affordable cards
            const affordableCards = player.hand
                .map(c => ({ card: c, template: getCardTemplate(c.templateId) }))
                .filter(item => {
                    // Check logic (simplified, assuming we don't have discount function access here easily without importing logic)
                    // We will just try to play, if invalid error will be returned
                    return true;
                });

            // Prioritize Units
            const units = affordableCards.filter(i => i.template?.type === 'unit');
            const buildings = affordableCards.filter(i => i.template?.type === 'building');

            let played = false;

            // Try to play all affordable units
            for (const item of units) {
                const res = playCard(state, this.id, item.card.instanceId);
                if (res.success) {
                    played = true;
                    break; // Play one per action tick to behave like UI
                }
            }

            if (!played) {
                // Try buildings
                for (const item of buildings) {
                    const res = playCard(state, this.id, item.card.instanceId);
                    if (res.success) {
                        played = true;
                        break;
                    }
                }
            }

            // If nothing played, maybe sacrifice? 
            // Only if we have something valuable to sac?
            // For sim, let's skip sacrifice to keep it simple, unless board is full?
            // Just advance if nothing played
            if (!played) {
                advancePhase(state);
            }
        } else if (state.phase === 'battle') {
            // CRITICAL FIX: Simulate combat trigger manually as engine.advancePhase doesn't do sides effects
            resolveCombat(state);
            advancePhase(state);
        } else {
            // Battle / End
            advancePhase(state);
        }
    }
}

async function runBatch(playersCount: number, batchSize: number) {
    // console.log(`Starting batch of ${batchSize} games for ${playersCount} players...`);
    const stats = {
        winsByBattlefield: {} as Record<string, number>,
        winsByTurnOrder: {} as Record<number, number>,
        totalTurns: 0,
        gamesPlayed: 0,
        stalemates: 0,
        averageTurns: 0
    };

    for (let i = 0; i < batchSize; i++) {
        if (i % 100 === 0) console.log(`  Game ${i}/${batchSize}`);

        // Init game
        const players = Array.from({ length: playersCount }, (_, j) => ({ id: `p${j}`, name: `Player ${j}` }));
        const state = createGameState('sim', 'p0', players);

        const agents = players.map(p => new SmartAgent(p.id));

        let turns = 0;
        const MAX_TURNS = 1000; // Full run
        let loopGuard = 0;

        while (!state.winner && turns < MAX_TURNS) {
            loopGuard++;
            if (loopGuard > 200000) { // Safety break
                break;
            }
            const currentAgent = agents.find(a => a.id === state.playerOrder[state.currentPlayerIndex]);

            if (currentAgent) currentAgent.act(state);

            // Act for others (interrupts)
            agents.forEach(a => a.id !== state.playerOrder[state.currentPlayerIndex] && a.act(state));

            if (state.turnNumber > turns) turns = state.turnNumber;
        }


        // Determine winner
        let winnerId = state.winner;
        if (!winnerId) {
            // Check if stalemate
            stats.stalemates++;

            // Still determine a "technical" winner for balance stats based on life
            let maxLife = -999;
            let candidates: string[] = [];

            Object.values(state.players).forEach(p => {
                if (p.isEliminated) return;
                if (p.life > maxLife) {
                    maxLife = p.life;
                    candidates = [p.id];
                } else if (p.life === maxLife) {
                    candidates.push(p.id);
                }
            });

            if (candidates.length > 0) {
                winnerId = candidates[Math.floor(Math.random() * candidates.length)];
            }
        }

        if (winnerId) {
            stats.gamesPlayed++;
            stats.totalTurns += turns;

            const winner = state.players[winnerId];
            stats.winsByBattlefield[winner.battlefield] = (stats.winsByBattlefield[winner.battlefield] || 0) + 1;

            const winnerIdx = state.playerOrder.indexOf(winnerId);
            stats.winsByTurnOrder[winnerIdx] = (stats.winsByTurnOrder[winnerIdx] || 0) + 1;
        }
    }

    stats.averageTurns = stats.gamesPlayed > 0 ? Math.floor(stats.totalTurns / stats.gamesPlayed) : 0;
    return stats;
}

// Main execution
(async () => {
    // User requested 1000 simulations for 4 players
    const results: any = {};
    const count = 4;
    console.log(`Simulating ${count} players (1000 games REAL)...`);
    results[count] = await runBatch(count, 1000);

    console.log(JSON.stringify(results, null, 2));
})();
