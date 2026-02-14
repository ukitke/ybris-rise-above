// Game engine tests - verify core game logic
import { describe, it, expect, beforeEach } from 'vitest';
import {
    createGameState,
    pickResource,
    playCard,
    advancePhase,
    resolveCombat,
    getCurrentPlayer,
    getAttackTarget,
    calculateAttack,
    calculateDefense,
    drawCard,
} from '../lib/game/engine';
import { getCardTemplate, CARD_TEMPLATES } from '../lib/game/cards';
import { GameState, STARTING_LIFE, MAX_BUILDINGS } from '../lib/game/types';
import {
    getPlayPrerequisite,
    canMeetPrerequisite,
    getOnPlayEffect,
    getOnSacrificeEffect,
    getPassiveBuff,
    calculateTotalAttack,
    calculateTotalDefense,
    isIndestructible,
    ignoresDefense,
} from '../lib/game/effects';

describe('Game Initialization', () => {
    it('should create game with correct initial state', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
        ]);

        expect(state.roomCode).toBe('TEST01');
        expect(state.hostId).toBe('p1');
        expect(state.playerOrder).toHaveLength(2);
        expect(state.phase).toBe('start');
        expect(state.turnNumber).toBe(1);
        expect(state.isClockwise).toBe(true);
        expect(state.winner).toBeNull();
    });

    it('should give each player starting hand of 3 cards', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
        ]);

        expect(state.players['p1'].hand).toHaveLength(3);
        expect(state.players['p2'].hand).toHaveLength(3);
    });

    it('should give each player 15 life and 0 resources', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
        ]);

        const p1 = state.players['p1'];
        expect(p1.life).toBe(STARTING_LIFE);
        expect(p1.resources.gold).toBe(0);
        expect(p1.resources.wood).toBe(0);
        expect(p1.resources.blood).toBe(0);
    });
});

describe('Turn Phases', () => {
    let state: GameState;

    beforeEach(() => {
        state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
        ]);
    });

    it('should start in start phase', () => {
        expect(state.phase).toBe('start');
    });

    it('should pick resource correctly', () => {
        const result = pickResource(state, 'p1', 'gold');
        expect(result).toBe(true);
        expect(state.players['p1'].resources.gold).toBe(1);
    });

    it('should not allow picking resource when not your turn', () => {
        const result = pickResource(state, 'p2', 'gold');
        expect(result).toBe(false);
        expect(state.players['p2'].resources.gold).toBe(0);
    });

    it('should advance phases correctly', () => {
        advancePhase(state);
        expect(state.phase).toBe('main');

        advancePhase(state);
        expect(state.phase).toBe('battle');

        advancePhase(state);
        expect(state.phase).toBe('end');
    });

    it('should cycle to next player after end phase', () => {
        state.phase = 'end';
        advancePhase(state);

        expect(state.phase).toBe('start');
        expect(state.currentPlayerIndex).toBe(1);
    });

    it('should increment turn number each player turn', () => {
        // p1's turn ends
        state.phase = 'end';
        advancePhase(state);

        // turnNumber increments after each player ends
        expect(state.turnNumber).toBe(2);
        expect(state.currentPlayerIndex).toBe(1);

        // p2's turn ends
        state.phase = 'end';
        advancePhase(state);

        expect(state.turnNumber).toBe(3);
        expect(state.currentPlayerIndex).toBe(0);
    });
});

describe('Attack Targeting', () => {
    it('should target player to the left (clockwise)', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
            { id: 'p3', name: 'Player 3' },
        ]);

        state.currentPlayerIndex = 0;
        const target = getAttackTarget(state);
        expect(target?.id).toBe('p2');
    });

    it('should wrap around to first player', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
            { id: 'p3', name: 'Player 3' },
        ]);

        state.currentPlayerIndex = 2; // p3's turn
        const target = getAttackTarget(state);
        expect(target?.id).toBe('p1');
    });

    it('should respect reversed turn order (counter-clockwise)', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
            { id: 'p3', name: 'Player 3' },
        ]);

        state.isClockwise = false;
        state.currentPlayerIndex = 0; // p1's turn
        const target = getAttackTarget(state);
        expect(target?.id).toBe('p3');
    });

    it('should skip eliminated players', () => {
        const state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
            { id: 'p3', name: 'Player 3' },
        ]);

        state.players['p2'].isEliminated = true;
        state.currentPlayerIndex = 0;
        const target = getAttackTarget(state);
        expect(target?.id).toBe('p3');
    });
});

describe('Combat', () => {
    let state: GameState;

    beforeEach(() => {
        state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
        ]);
        state.phase = 'battle';
    });

    it('should calculate attack from units', () => {
        // Add a unit with attack 2
        state.players['p1'].units.push({
            instanceId: 'test-unit',
            templateId: 2, // Vampiro (attack: 2)
            ownerId: 'p1',
        });

        const attack = calculateAttack(state, 'p1');
        expect(attack).toBeGreaterThanOrEqual(2);
    });

    it('should calculate defense from units and buildings', () => {
        // Add a building with defense 1
        state.players['p2'].buildings.push({
            instanceId: 'test-building',
            templateId: 1, // Torre (defense: 1)
            ownerId: 'p2',
        });

        const defense = calculateDefense(state, 'p2');
        expect(defense).toBe(1);
    });

    it('should resolve combat correctly', () => {
        // Give p1 a unit with attack 3
        state.players['p1'].units.push({
            instanceId: 'test-unit',
            templateId: 3, // Drago Nero (attack: 4)
            ownerId: 'p1',
        });

        // p2 has no defense
        const initialLife = state.players['p2'].life;
        const result = resolveCombat(state);

        expect(result).not.toBeNull();
        expect(result?.targetId).toBe('p2');
        expect(state.players['p2'].life).toBeLessThan(initialLife);
    });

    it('should eliminate player when life reaches 0', () => {
        state.players['p2'].life = 1;

        state.players['p1'].units.push({
            instanceId: 'test-unit',
            templateId: 3, // Drago Nero (attack: 4)
            ownerId: 'p1',
        });

        resolveCombat(state);
        expect(state.players['p2'].isEliminated).toBe(true);
    });

    it('should declare winner when only one player remains', () => {
        state.players['p2'].life = 1;

        state.players['p1'].units.push({
            instanceId: 'test-unit',
            templateId: 3, // Drago Nero (attack: 4)
            ownerId: 'p1',
        });

        resolveCombat(state);
        expect(state.winner).toBe('p1');
    });
});

describe('Card Effects', () => {
    it('should identify Angelo Oscuro prerequisite correctly', () => {
        const prereq = getPlayPrerequisite(21);
        expect(prereq).toEqual({ type: 'destroy_units', count: 3 });
    });

    it('should identify Dio della guerra prerequisite correctly', () => {
        const prereq = getPlayPrerequisite(28);
        expect(prereq).toEqual({ type: 'destroy_units', count: 3 });
    });

    it('should check prerequisite correctly', () => {
        const player = {
            id: 'p1',
            name: 'Test',
            life: 15,
            resources: { gold: 0, wood: 0, blood: 0 },
            hand: [],
            units: [
                { instanceId: 'u1', templateId: 18, ownerId: 'p1' },
                { instanceId: 'u2', templateId: 18, ownerId: 'p1' },
            ],
            buildings: [],
            battlefield: 'tundra' as const,
            isConnected: true,
            isEliminated: false,
        };

        // Only 2 units, need 3 for Angelo Oscuro
        expect(canMeetPrerequisite(player, 21)).toBe(false);

        // Add third unit
        player.units.push({ instanceId: 'u3', templateId: 18, ownerId: 'p1' });
        expect(canMeetPrerequisite(player, 21)).toBe(true);
    });

    it('should identify on-play effects', () => {
        expect(getOnPlayEffect(8)).toEqual({ type: 'destroy_unit', count: 1 }); // Assassino
        expect(getOnPlayEffect(17)).toEqual({ type: 'destroy_building', count: 2 }); // Drago Distruttore
        expect(getOnPlayEffect(7)).toEqual({ type: 'control_unit', count: 1 }); // Sirena
    });

    it('should identify on-sacrifice effects', () => {
        expect(getOnSacrificeEffect(4)).toEqual({ resources: { wood: 2 } }); // Palizzata
        expect(getOnSacrificeEffect(24)).toEqual({ resources: { blood: 1 } }); // Barbaro
        expect(getOnSacrificeEffect(23)).toEqual({ resources: { gold: 1, wood: 1, blood: 1 } }); // Unicorno
    });

    it('should identify passive buffs', () => {
        expect(getPassiveBuff(6)).toEqual({ family: 'Imperiali', stat: 'attack', bonus: 2 }); // Bastione Imperiale
        expect(getPassiveBuff(45)).toEqual({ family: 'Barbari', stat: 'attack', bonus: 1 }); // Campo barbaro
    });

    it('should identify indestructible cards', () => {
        expect(isIndestructible(20)).toBe(true); // Scuola di magia
        expect(isIndestructible(1)).toBe(false); // Torre
    });

    it('should identify defense-ignoring cards', () => {
        expect(ignoresDefense(21)).toBe(true); // Angelo Oscuro
        expect(ignoresDefense(3)).toBe(false); // Drago Nero
    });
});

describe('Passive Buff Calculations', () => {
    let state: GameState;

    beforeEach(() => {
        state = createGameState('TEST01', 'p1', [
            { id: 'p1', name: 'Player 1' },
            { id: 'p2', name: 'Player 2' },
        ]);
    });

    it('should add attack bonus from buildings', () => {
        // Add Imperiale unit (attack: 1)
        state.players['p1'].units.push({
            instanceId: 'u1',
            templateId: 18, // Imperiale
            ownerId: 'p1',
        });

        let attack = calculateTotalAttack(state, 'p1');
        expect(attack).toBe(1);

        // Add Campo imperiale (+1 attack to Imperiali)
        state.players['p1'].buildings.push({
            instanceId: 'b1',
            templateId: 29, // Campo imperiale
            ownerId: 'p1',
        });

        attack = calculateTotalAttack(state, 'p1');
        expect(attack).toBe(2); // 1 base + 1 bonus
    });

    it('should add defense bonus from buildings', () => {
        // Add Monaco unit (no base defense)
        state.players['p1'].units.push({
            instanceId: 'u1',
            templateId: 19, // Monaco
            ownerId: 'p1',
        });

        // Add Chiesa (+1 defense to Monaci)
        state.players['p1'].buildings.push({
            instanceId: 'b1',
            templateId: 13, // Chiesa
            ownerId: 'p1',
        });

        const defense = calculateTotalDefense(state, 'p1');
        // Chiesa itself has defense 1
        expect(defense).toBe(1);
    });
});

describe('Card Database', () => {
    it('should have all 58 cards', () => {
        expect(CARD_TEMPLATES.length).toBe(58);
    });

    it('should have correct card types', () => {
        const units = CARD_TEMPLATES.filter(c => c.type === 'unit');
        const buildings = CARD_TEMPLATES.filter(c => c.type === 'building');
        const tempo = CARD_TEMPLATES.filter(c => c.type === 'tempo');

        expect(units.length).toBeGreaterThan(0);
        expect(buildings.length).toBeGreaterThan(0);
        expect(tempo.length).toBe(1); // Only Tempo card
        expect(tempo[0].count).toBe(6); // 6 copies of Tempo
    });

    it('should find card by ID', () => {
        const vampiro = getCardTemplate(2);
        expect(vampiro).toBeDefined();
        expect(vampiro?.name).toBe('Vampiro');
        expect(vampiro?.family).toBe('Vampiri');
    });
});

describe('Simulation: Full Game Turn', () => {
    it('should simulate a complete turn without errors', () => {
        const state = createGameState('SIM01', 'p1', [
            { id: 'p1', name: 'Alice' },
            { id: 'p2', name: 'Bob' },
        ]);

        // Start phase - pick resource
        expect(state.phase).toBe('start');
        pickResource(state, 'p1', 'wood');
        expect(state.players['p1'].resources.wood).toBe(1);

        // Advance to main
        advancePhase(state);
        expect(state.phase).toBe('main');

        // Try to play a card (may fail due to cost, but shouldn't crash)
        if (state.players['p1'].hand.length > 0) {
            const card = state.players['p1'].hand[0];
            playCard(state, 'p1', card.instanceId); // May succeed or fail
        }

        // Advance to battle
        advancePhase(state);
        expect(state.phase).toBe('battle');

        // Resolve combat
        resolveCombat(state);

        // Advance to end
        advancePhase(state);
        expect(state.phase).toBe('end');

        // End turn - should cycle to next player
        advancePhase(state);
        expect(state.phase).toBe('start');
        expect(state.currentPlayerIndex).toBe(1);
    });

    it('should handle 6-player game without infinite loops', () => {
        const state = createGameState('SIM02', 'p1', [
            { id: 'p1', name: 'P1' },
            { id: 'p2', name: 'P2' },
            { id: 'p3', name: 'P3' },
            { id: 'p4', name: 'P4' },
            { id: 'p5', name: 'P5' },
            { id: 'p6', name: 'P6' },
        ]);

        // Simulate 10 full rounds
        for (let round = 0; round < 10; round++) {
            for (let p = 0; p < 6; p++) {
                const currentId = state.playerOrder[state.currentPlayerIndex];

                // Start
                if (state.phase === 'start') {
                    pickResource(state, currentId, 'gold');
                    advancePhase(state);
                }

                // Main
                advancePhase(state);

                // Battle
                resolveCombat(state);
                advancePhase(state);

                // End
                advancePhase(state);
            }
        }

        // Should have completed 10 rounds
        expect(state.turnNumber).toBeGreaterThan(10);
    });
});
