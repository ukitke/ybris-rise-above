// Simulation script - runs 1000 games and tracks card usage
import { createGameState, advancePhase, pickResource, playCard, resolveCombat, drawCard } from '../lib/game/engine';
import { CARD_TEMPLATES, getCardTemplate } from '../lib/game/cards';
import { canAffordCard } from '../lib/game/engine';
import { ResourceType } from '../lib/game/types';

const SIMULATIONS = 1000;
const MAX_TURNS_PER_GAME = 100; // Prevent infinite games

// Track which cards were played
const cardPlayCounts: Map<number, number> = new Map();
const cardDrawCounts: Map<number, number> = new Map();

// Initialize tracking
CARD_TEMPLATES.forEach(t => {
    cardPlayCounts.set(t.id, 0);
    cardDrawCounts.set(t.id, 0);
});

console.log(`Running ${SIMULATIONS} simulations...\n`);

let totalGames = 0;
let completedGames = 0;
let errorGames = 0;

for (let sim = 0; sim < SIMULATIONS; sim++) {
    try {
        // Random 2-6 players
        const numPlayers = Math.floor(Math.random() * 5) + 2;
        const players = Array.from({ length: numPlayers }, (_, i) => ({
            id: `p${i}`,
            name: `Player ${i + 1}`,
        }));

        const state = createGameState(`SIM${sim}`, 'p0', players);
        totalGames++;

        // Track initial hands
        for (const playerId of state.playerOrder) {
            for (const card of state.players[playerId].hand) {
                cardDrawCounts.set(card.templateId, (cardDrawCounts.get(card.templateId) || 0) + 1);
            }
        }

        let turns = 0;
        while (!state.winner && turns < MAX_TURNS_PER_GAME) {
            const currentId = state.playerOrder[state.currentPlayerIndex];
            const player = state.players[currentId];

            if (player.isEliminated) {
                // Skip eliminated players
                state.phase = 'end';
                advancePhase(state);
                turns++;
                continue;
            }

            // Start phase - pick random resource
            if (state.phase === 'start') {
                const resources: ResourceType[] = ['gold', 'wood', 'blood'];
                const resource = resources[Math.floor(Math.random() * 3)];
                pickResource(state, currentId, resource);
                advancePhase(state);
            }

            // Main phase - try to play cards
            if (state.phase === 'main') {
                // Try to play affordable cards
                for (const card of [...player.hand]) {
                    const template = getCardTemplate(card.templateId);
                    if (!template) continue;

                    // Check if can afford (simplified)
                    const cost = template.cost;
                    const canAfford =
                        (cost.gold ?? 0) <= player.resources.gold &&
                        (cost.wood ?? 0) <= player.resources.wood &&
                        (cost.blood ?? 0) <= player.resources.blood &&
                        (cost.life ?? 0) < player.life;

                    // Check building limit
                    if (template.type === 'building' && player.buildings.length >= 5) continue;

                    if (canAfford) {
                        const result = playCard(state, currentId, card.instanceId);
                        if (result.success) {
                            cardPlayCounts.set(template.id, (cardPlayCounts.get(template.id) || 0) + 1);
                        }
                    }
                }
                advancePhase(state);
            }

            // Battle phase
            if (state.phase === 'battle') {
                resolveCombat(state);
                advancePhase(state);
            }

            // End phase
            if (state.phase === 'end') {
                advancePhase(state);
            }

            turns++;
        }

        if (state.winner) {
            completedGames++;
        }
    } catch (e) {
        errorGames++;
        console.error(`Error in simulation ${sim}:`, e);
    }
}

console.log('=== SIMULATION RESULTS ===\n');
console.log(`Total games: ${totalGames}`);
console.log(`Completed (with winner): ${completedGames}`);
console.log(`Errors: ${errorGames}`);
console.log(`Timed out (100+ turns): ${totalGames - completedGames - errorGames}\n`);

// Check card usage
console.log('=== CARD DRAW COUNTS ===\n');
let missingDraws: number[] = [];
CARD_TEMPLATES.forEach(t => {
    const drawCount = cardDrawCounts.get(t.id) || 0;
    if (drawCount === 0) {
        missingDraws.push(t.id);
    }
});

if (missingDraws.length === 0) {
    console.log('✅ All cards were drawn at least once!\n');
} else {
    console.log('❌ Cards never drawn:');
    missingDraws.forEach(id => {
        const t = getCardTemplate(id);
        console.log(`  - ID ${id}: ${t?.name}`);
    });
    console.log('');
}

console.log('=== CARD PLAY COUNTS ===\n');
let neverPlayed: number[] = [];
let rarePlays: { id: number; count: number }[] = [];

CARD_TEMPLATES.forEach(t => {
    const playCount = cardPlayCounts.get(t.id) || 0;
    if (playCount === 0) {
        neverPlayed.push(t.id);
    } else if (playCount < 10) {
        rarePlays.push({ id: t.id, count: playCount });
    }
});

if (neverPlayed.length === 0) {
    console.log('✅ All cards were played at least once!\n');
} else {
    console.log('⚠️ Cards never played (may be expensive or rare):');
    neverPlayed.forEach(id => {
        const t = getCardTemplate(id);
        console.log(`  - ID ${id}: ${t?.name} (type: ${t?.type}, cost: ${JSON.stringify(t?.cost)})`);
    });
    console.log('');
}

if (rarePlays.length > 0) {
    console.log('📊 Rarely played cards (<10 times):');
    rarePlays.sort((a, b) => a.count - b.count);
    rarePlays.forEach(({ id, count }) => {
        const t = getCardTemplate(id);
        console.log(`  - ${t?.name}: ${count} times`);
    });
    console.log('');
}

// Most played cards
console.log('=== TOP 10 MOST PLAYED ===\n');
const sorted = [...cardPlayCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

sorted.forEach(([id, count], i) => {
    const t = getCardTemplate(id);
    console.log(`${i + 1}. ${t?.name}: ${count} plays`);
});

console.log('\n=== SIMULATION COMPLETE ===');
