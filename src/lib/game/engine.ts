// Game engine - handles game logic, turn phases, and combat
import {
    GameState,
    Player,
    CardInstance,
    GamePhase,
    ResourceType,
    BattlefieldType,
    STARTING_LIFE,
    STARTING_HAND_SIZE,
    MAX_HAND_SIZE,
    MAX_BUILDINGS,
    MAX_DISCARD_PER_TURN
} from './types';
import { CARD_TEMPLATES, getCardTemplate, createDeck } from './cards';
import { assignBattlefields, applyBattlefieldDiscount, shouldTriggerBattlefieldBonus } from './battlefield';
import { getOnPlayEffect, getOnSacrificeEffect, getOncePerTurnAbility, getCostReduction, getOnDamageEffect, canMeetPrerequisite, getPlayPrerequisite, getPassiveBuff } from './effects';

// Generate unique ID
function generateId(): string {
    return Math.random().toString(36).substring(2, 15);
}

// Add log entry
export function addLog(state: GameState, message: string): void {
    if (!state.logs) state.logs = [];
    const time = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    state.logs.unshift(`[${time}] ${message}`);
    // Keep log size manageable
    if (state.logs.length > 50) state.logs.pop();
}

// Create initial game state
export function createGameState(roomCode: string, hostId: string, playerNames: { id: string; name: string }[]): GameState {
    const deckCards = createDeck();
    const deck: CardInstance[] = deckCards.map(c => ({
        instanceId: generateId(),
        templateId: c.templateId,
        ownerId: '', // Will be assigned when drawn
    }));

    // Create players
    const players: Record<string, Player> = {};
    const playerOrder: string[] = [];

    // Assign battlefields
    const battlefieldAssignments = assignBattlefields(playerNames.length);

    for (let i = 0; i < playerNames.length; i++) {
        const { id, name } = playerNames[i];
        players[id] = {
            id,
            name,
            life: STARTING_LIFE,
            resources: { gold: 0, wood: 0, blood: 0 },
            hand: [],
            units: [],
            buildings: [],
            battlefield: battlefieldAssignments[i],
            isConnected: true,
            isEliminated: false,
            // Assign random avatar from a curated list of 20 animals
            avatar: [
                '🦁', '🐯', '🐻', '🐺', '🦊', '🐶', '🐱', '🐼', '🐨', '🐵',
                '🐸', '🐔', '🐧', '🫏', '🦆', '🦅', '🦉', '🦇', '🦄', '🐲'
            ][Math.floor(Math.random() * 20)],
        };
        playerOrder.push(id);
    }

    // Shuffle player order so first player is random (not always host)
    for (let i = playerOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [playerOrder[i], playerOrder[j]] = [playerOrder[j], playerOrder[i]];
    }

    const state: GameState = {
        roomCode,
        hostId,
        players,
        playerOrder,
        currentPlayerIndex: 0,
        phase: 'start',
        turnNumber: 1,
        isClockwise: true,
        deck,
        discardPile: [],
        logs: [],
        winner: null,
        maxBuildings: MAX_BUILDINGS,
    };

    // Deal starting hands
    for (const playerId of playerOrder) {
        for (let i = 0; i < STARTING_HAND_SIZE; i++) {
            drawCard(state, playerId);
        }
    }

    return state;
}

// Draw a card from deck to player's hand
export function drawCard(state: GameState, playerId: string): CardInstance | null {
    const player = state.players[playerId];
    if (!player) return null;

    // Reshuffle if deck is empty (Standard check)
    // Note: User requested "Immediate reshuffle when 0".
    // We handle that by checking AFTER pop usually, but if it is already 0 here, we reshuffle.
    if (state.deck.length === 0) {
        if (state.discardPile.length === 0) {
            return null; // Truly out of cards
        }
        // Reshuffle logic
        state.deck = [...state.discardPile];
        state.discardPile = [];
        for (let i = state.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [state.deck[i], state.deck[j]] = [state.deck[j], state.deck[i]];
        }
        addLog(state, "Deck empty. Reshuffled discard pile.");
    }

    const card = state.deck.pop()!;
    card.ownerId = playerId;
    player.hand.push(card);

    // --- NEW: User Item 7 - Immediate Reshuffle if deck hits 0 AFTER draw ---
    if (state.deck.length === 0 && state.discardPile.length > 0) {
        state.deck = [...state.discardPile];
        state.discardPile = [];
        for (let i = state.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [state.deck[i], state.deck[j]] = [state.deck[j], state.deck[i]];
        }
        addLog(state, "Deck reached 0. Immediate auto-reshuffle!");
    }

    // --- NEW: User Item 8 - Special Event at 20 cards remaining (ONCE Only) ---
    if (state.deck.length === 20 && !state.hasRefilledAt20) {
        state.hasRefilledAt20 = true;
        // Add Alce (56), Fiume D'oro (58), Bosco (57)
        const specialIds = [56, 58, 57];
        for (const id of specialIds) {
            state.deck.push({
                instanceId: generateId(),
                templateId: id,
                ownerId: '',
            });
        }
        // Shuffle again
        for (let i = state.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [state.deck[i], state.deck[j]] = [state.deck[j], state.deck[i]];
        }
        addLog(state, "Deck reached 20! Special cards added (Alce, Fiume, Bosco) and shuffled.");
    }

    return card;
}

// Get current player
export function getCurrentPlayer(state: GameState): Player {
    const playerId = state.playerOrder[state.currentPlayerIndex];
    return state.players[playerId];
}

// Get target player for attack (player to the left, respecting direction)
export function getAttackTarget(state: GameState): Player | null {
    const currentIdx = state.currentPlayerIndex;
    const direction = state.isClockwise ? 1 : -1;

    // Find next non-eliminated player
    for (let i = 1; i < state.playerOrder.length; i++) {
        const idx = (currentIdx + (i * direction) + state.playerOrder.length) % state.playerOrder.length;
        const player = state.players[state.playerOrder[idx]];
        if (!player.isEliminated) {
            return player;
        }
    }
    return null;
}

// Pick a resource during start phase
export function pickResource(state: GameState, playerId: string, resource: ResourceType): boolean {
    if (state.phase !== 'start') return false;
    if (state.playerOrder[state.currentPlayerIndex] !== playerId) return false;

    const player = state.players[playerId];
    player.resources[resource] += 1;
    return true;
}

// Apply cost reduction from buildings (e.g., Gilda degli assassini, Arena dei draghi)

function applyBuildingDiscount(
    originalCost: { gold?: number; wood?: number; blood?: number; life?: number },
    cardFamily: string | null,
    player: Player
): { gold?: number; wood?: number; blood?: number; life?: number } {
    if (!cardFamily) return originalCost;

    // Special case: Arena dei draghi makes Dragons completely free
    const hasArenaDeiDraghi = player.buildings.some(b => b.templateId === 25);
    if (hasArenaDeiDraghi && cardFamily === 'Draghi') {
        return { gold: 0, wood: 0, blood: 0, life: 0 };
    }

    const adjustedCost = { ...originalCost };

    for (const building of player.buildings) {
        const reduction = getCostReduction(building.templateId);
        if (reduction && reduction.family === cardFamily) {
            const { resource, reduction: amount } = reduction;
            if (resource === 'gold' && adjustedCost.gold) {
                adjustedCost.gold = Math.max(0, adjustedCost.gold - amount);
            } else if (resource === 'wood' && adjustedCost.wood) {
                adjustedCost.wood = Math.max(0, adjustedCost.wood - amount);
            } else if (resource === 'blood' && adjustedCost.blood) {
                adjustedCost.blood = Math.max(0, adjustedCost.blood - amount);
            }
        }
    }

    return adjustedCost;
}

// Check if player can afford a card (with battlefield AND building discounts)
export function canAffordCard(player: Player, templateId: number): boolean {
    const template = getCardTemplate(templateId);
    if (!template) return false;

    // Apply battlefield discount first
    let cost = applyBattlefieldDiscount(template.cost, template.family, player.battlefield);

    // Apply building-based cost reductions (e.g., Gilda degli assassini)
    cost = applyBuildingDiscount(cost, template.family, player);

    if (cost.gold && player.resources.gold < cost.gold) return false;
    if (cost.wood && player.resources.wood < cost.wood) return false;
    if (cost.blood && player.resources.blood < cost.blood) return false;
    if (cost.life && player.life <= cost.life) return false; // Can't pay if would die

    return true;
}

// Pay cost for a card (with battlefield AND building discounts)
function payCost(player: Player, templateId: number): boolean {
    const template = getCardTemplate(templateId);
    if (!template) return false;

    // Apply battlefield discount first
    let cost = applyBattlefieldDiscount(template.cost, template.family, player.battlefield);

    // Apply building-based cost reductions (e.g., Gilda degli assassini)
    cost = applyBuildingDiscount(cost, template.family, player);

    if (cost.gold) player.resources.gold -= cost.gold;
    if (cost.wood) player.resources.wood -= cost.wood;
    if (cost.blood) player.resources.blood -= cost.blood;
    if (cost.life) player.life -= cost.life;

    return true;
}

// Finalize playing a card (after prerequisites met)
function finalizePlayCard(state: GameState, playerId: string, cardInstanceId: string): { success: boolean; error?: string } {
    const player = state.players[playerId];
    const cardIndex = player.hand.findIndex(c => c.instanceId === cardInstanceId);
    if (cardIndex === -1) return { success: false, error: 'Card not in hand' };

    const card = player.hand[cardIndex];
    const template = getCardTemplate(card.templateId);
    if (!template) return { success: false, error: 'Invalid card' };

    // Pay cost
    payCost(player, card.templateId);

    // Remove from hand
    player.hand.splice(cardIndex, 1);

    // Handle Tempo cards - trigger effect when played
    if (template.type === 'tempo') {
        // Draw a card first
        drawCard(state, playerId);
        // All players lose 1 life
        for (const pid of state.playerOrder) {
            const p = state.players[pid];
            if (!p.isEliminated) {
                p.life -= 1;
                if (p.life <= 0) {
                    eliminatePlayer(state, p.id);
                }
            }
        }
        checkWinCondition(state);
        // Then discard the tempo card
        state.discardPile.push(card);
        addLog(state, `${player.name} played Tempo: ${template.name}`);
        return { success: true };
    }

    // Add to battlefield
    if (template.type === 'unit') {
        player.units.push(card);
    } else if (template.type === 'building') {
        // Initialize accumula counter for farm-type buildings
        if (template.effect?.includes('accumula')) {
            card.accumulaCounter = 2; // 2 more ticks needed
            card.accumulaProgress = 1; // 1 already accumulated (immediate)
        }
        player.buildings.push(card);

        // Check for Palazzo di cristallo (reverses turn order)
        if (template.id === 51) {
            state.isClockwise = !state.isClockwise;
        }
    }

    // Check for Altopiano bonus (gain resource when playing Imperiali)
    if (shouldTriggerBattlefieldBonus(template.family, player.battlefield)) {
        state.pendingBattlefieldChoice = {
            playerId,
            options: ['gold', 'blood'],
        };
    }

    // Check for on-play effects that need targeting
    const onPlayEffect = getOnPlayEffect(template.id);
    if (onPlayEffect) {
        let validTargets: string[] = [];
        let effectType: 'destroy_unit' | 'destroy_building' | 'control_unit' = 'destroy_unit';

        if (onPlayEffect.type === 'destroy_unit') {
            effectType = 'destroy_unit';
            // Can target any unit (yours or enemy's)
            for (const pid of state.playerOrder) {
                for (const unit of state.players[pid].units) {
                    validTargets.push(unit.instanceId);
                }
            }
        } else if (onPlayEffect.type === 'destroy_building') {
            effectType = 'destroy_building';
            // Can target any building
            for (const pid of state.playerOrder) {
                for (const building of state.players[pid].buildings) {
                    // Skip indestructible buildings (Scuola di magia)
                    if (building.templateId !== 20) {
                        validTargets.push(building.instanceId);
                    }
                }
            }
        } else if (onPlayEffect.type === 'control_unit') {
            effectType = 'control_unit';
            // Can only target enemy units
            for (const pid of state.playerOrder) {
                if (pid !== playerId) {
                    for (const unit of state.players[pid].units) {
                        validTargets.push(unit.instanceId);
                    }
                }
            }
        }

        if (validTargets.length > 0 && onPlayEffect.count) {
            state.pendingTargetSelection = {
                playerId,
                effectType,
                count: onPlayEffect.count,
                selectedTargets: [],
                validTargets,
                sourceCardId: template.id,
            };
        }
    }

    addLog(state, `${player.name} played ${template.name}`);
    return { success: true };
}

// Play a card from hand
export function playCard(state: GameState, playerId: string, cardInstanceId: string): { success: boolean; error?: string } {
    if (state.phase !== 'main') {
        return { success: false, error: 'Can only play cards in Main phase' };
    }
    if (state.playerOrder[state.currentPlayerIndex] !== playerId) {
        return { success: false, error: 'Not your turn' };
    }

    const player = state.players[playerId];
    const cardIndex = player.hand.findIndex(c => c.instanceId === cardInstanceId);
    if (cardIndex === -1) {
        return { success: false, error: 'Card not in hand' };
    }

    const card = player.hand[cardIndex];
    const template = getCardTemplate(card.templateId);
    if (!template) {
        return { success: false, error: 'Invalid card' };
    }

    // Check building limit
    if (template.type === 'building' && player.buildings.length >= state.maxBuildings) {
        return { success: false, error: 'Building limit reached' };
    }

    // Check if can afford
    if (!canAffordCard(player, card.templateId)) {
        return { success: false, error: 'Cannot afford card' };
    }

    // Check prerequisites (e.g. Angelo Oscuro requires destroying 3 units)
    if (!canMeetPrerequisite(player, card.templateId)) {
        return { success: false, error: 'Prerequisites not met' };
    }

    const playPrereq = getPlayPrerequisite(card.templateId);
    if (playPrereq) {
        let validTargets: string[] = [];
        // Currently only destroy_units is implemented for prerequisites
        if (playPrereq.type === 'destroy_units') {
            validTargets = player.units.map(u => u.instanceId);
        } else if (playPrereq.type === 'destroy_buildings') {
            validTargets = player.buildings.map(b => b.instanceId);
        }

        state.pendingTargetSelection = {
            playerId,
            effectType: 'play_card_prerequisite',
            count: playPrereq.count,
            selectedTargets: [],
            validTargets,
            sourceCardId: template.id,
            actorInstanceId: cardInstanceId // The card waiting to be played
        };
        return { success: true };
    }

    return finalizePlayCard(state, playerId, cardInstanceId);
}

// Calculate total attack for a player
export function calculateAttack(state: GameState, playerId: string): number {
    const player = state.players[playerId];
    let total = 0;

    for (const card of player.units) {
        const template = getCardTemplate(card.templateId);
        if (template?.attack !== undefined) {
            total += template.attack;
            // Add bonuses from buildings
            total += getAttackBonus(state, playerId, template.family);
        }

        // Add temporary buffs (even if base attack is 0)
        if (card.buffs) {
            for (const buff of card.buffs) {
                if (buff.attack) total += buff.attack;
            }
        }
    }

    return total;
}

// Calculate total defense for a player
export function calculateDefense(state: GameState, playerId: string): number {
    const player = state.players[playerId];
    let total = 0;

    // Defense from units
    for (const card of player.units) {
        const template = getCardTemplate(card.templateId);
        if (template) {
            let unitDefense = template.defense || 0;

            // Add passive buffs from buildings (even if base defense is 0)
            for (const building of player.buildings) {
                const buff = getPassiveBuff(building.templateId);
                if (buff && buff.family === template.family && buff.stat === 'defense') {
                    unitDefense += buff.bonus;
                }
            }

            total += unitDefense;
        }

        // Add temporary buffs
        if (card.buffs) {
            for (const buff of card.buffs) {
                if (buff.defense) total += buff.defense;
            }
        }
    }

    // Defense from buildings
    for (const card of player.buildings) {
        const template = getCardTemplate(card.templateId);
        if (template?.defense) {
            total += template.defense;
        }
    }

    return total;
}

// Get attack bonus from buildings for a unit family
function getAttackBonus(state: GameState, playerId: string, family: string | null): number {
    if (!family) return 0;

    const player = state.players[playerId];
    let bonus = 0;

    for (const building of player.buildings) {
        const template = getCardTemplate(building.templateId);
        if (!template?.effect) continue;

        const effect = template.effect.toLowerCase();
        const familyLower = family.toLowerCase();

        // Check for family-specific attack bonuses
        if (effect.includes(familyLower) && effect.includes('attacco')) {
            if (effect.includes('+2')) bonus += 2;
            else if (effect.includes('+1')) bonus += 1;
        }
    }

    return bonus;
}

// Resolve combat
export function resolveCombat(state: GameState): { damage: number; targetId: string } | null {
    if (state.phase !== 'battle') return null;

    const attacker = getCurrentPlayer(state);
    const target = getAttackTarget(state);
    if (!target) return null;

    const attack = calculateAttack(state, attacker.id);
    const defense = calculateDefense(state, target.id);

    // Dark Angel (Angelo Oscuro) Logic: ignores defense
    // Calculate how much damage comes from Dark Angels (ID 21)
    let pierceDamage = 0;
    for (const unit of attacker.units) {
        if (unit.templateId === 21) {
            // Base attack + buffs (simplified: recalculate just for this unit?)
            // Since calculateAttack sums everything, let's try to isolate.
            // Safe approach: Assume Dark Angel attack is 4 + buffs. 
            // Better: Iterate buffs and see. 
            // Or simpler: Just calculate Pierce = (Dark Angel Count) * (Base 4 + Buffs).
            const template = getCardTemplate(21);
            let unitDmg = template?.attack || 0;
            // Add buffs
            if (unit.buffs) {
                for (const b of unit.buffs) if (b.attack) unitDmg += b.attack;
            }
            // Add passive buildings? (e.g. Campo imperiale usually for Imperiali. Dark Angel is Angel)
            // No Angel buildings yet?
            pierceDamage += unitDmg;
        }
    }

    // Normal damage is Total Attack - Pierce Damage
    // Note: If multiple units, we assume buffs are correctly attributed.
    // If calculating pierce separately, we should make sure we don't double count or miss bonuses.
    // Given the complexity, let's assume Pierce Damage is ADDED to the result of (OtherUnits - Defense).
    // Total Damage = Max(0, (TotalAttack - PierceDamage) - Defense) + PierceDamage.

    const normalAttack = Math.max(0, attack - pierceDamage);
    const damage = Math.max(0, normalAttack - defense) + pierceDamage;

    if (damage > 0) {
        // Vampiric Combat: Attacker steals life from target
        // Cap damage at target's current life (can't steal what they don't have)
        const actualDamage = Math.min(target.life, damage);

        target.life -= damage;
        attacker.life += actualDamage;

        // Vampiro steals blood, Ladro steals gold when dealing damage
        for (const unit of attacker.units) {
            const stealEffect = getOnDamageEffect(unit.templateId);
            if (stealEffect) {
                const resourceType = stealEffect.steal;
                const stolen = Math.min(1, target.resources[resourceType]);
                if (stolen > 0) {
                    target.resources[resourceType] -= stolen;
                    attacker.resources[resourceType] += stolen;
                    const unitTemplate = getCardTemplate(unit.templateId);
                    addLog(state, `${attacker.name}'s ${unitTemplate?.name} stole 1 ${resourceType} from ${target.name}!`);
                }
            }
        }

        // Check for elimination
        if (target.life <= 0) {
            eliminatePlayer(state, target.id);
            checkWinCondition(state);
        }

        addLog(state, `Combat: ${attacker.name} attacked ${target.name} for ${damage} damage (${pierceDamage} ignored defense)`);
        return { damage, targetId: target.id };
    }

    addLog(state, `Combat: ${attacker.name} attacked ${target.name} but was blocked (0 dmg)`);
    return { damage, targetId: target.id };
}

// Check win condition
function checkWinCondition(state: GameState): void {
    const alivePlayers = state.playerOrder.filter(id => !state.players[id].isEliminated);
    if (alivePlayers.length === 1) {
        state.winner = alivePlayers[0];
    }
}

// Helper to eliminate a player and move all cards to discard
function eliminatePlayer(state: GameState, playerId: string): void {
    const player = state.players[playerId];
    if (player.isEliminated) return;

    player.isEliminated = true;
    player.life = 0;

    // Check for Crystal Palace before moving
    for (const b of player.buildings) {
        if (b.templateId === 51) {
            state.isClockwise = !state.isClockwise;
            addLog(state, "Crystal Palace lost (elimination)! Turn order reverted.");
        }
    }

    // Move all cards to discard
    state.discardPile.push(...player.hand);
    state.discardPile.push(...player.units);
    state.discardPile.push(...player.buildings);

    player.hand = [];
    player.units = [];
    player.buildings = [];

    addLog(state, `${player.name} was eliminated! All cards moved to discard.`);
}

// Abandon game (surrender)
export function abandonGame(state: GameState, playerId: string): void {
    const player = state.players[playerId];
    if (!player || player.isEliminated) return;

    eliminatePlayer(state, playerId);
    player.isConnected = false;

    // If it was their turn, force advance to next player
    if (state.playerOrder[state.currentPlayerIndex] === playerId) {
        // Move to next player
        const direction = state.isClockwise ? 1 : -1;
        let nextIdx = state.currentPlayerIndex;
        do {
            nextIdx = (nextIdx + direction + state.playerOrder.length) % state.playerOrder.length;
        } while (state.players[state.playerOrder[nextIdx]].isEliminated && nextIdx !== state.currentPlayerIndex);

        state.currentPlayerIndex = nextIdx;
        state.phase = 'start';
        state.turnNumber++;
    }

    checkWinCondition(state);
}

// Discard a card
export function discardCard(state: GameState, playerId: string, cardInstanceId: string): boolean {
    if (state.phase !== 'end') return false;
    if (state.playerOrder[state.currentPlayerIndex] !== playerId) return false;

    const player = state.players[playerId];
    const cardIndex = player.hand.findIndex(c => c.instanceId === cardInstanceId);
    if (cardIndex === -1) return false;

    const card = player.hand.splice(cardIndex, 1)[0];
    const template = getCardTemplate(card.templateId);

    // Handle Tempo card discard effect
    if (template?.type === 'tempo') {
        // Draw a card
        drawCard(state, playerId);
        // All players lose 1 life
        for (const pid of state.playerOrder) {
            const p = state.players[pid];
            if (!p.isEliminated) {
                p.life -= 1;
                if (p.life <= 0) {
                    if (p.life <= 0) {
                        eliminatePlayer(state, p.id);
                    }
                }
            }
        }
        checkWinCondition(state);
    }

    state.discardPile.push(card);
    addLog(state, `${player.name} discarded ${template?.name}`);

    // If we were in forced discard mode, check if we've satisfied the limit
    if (state.mustDiscard && player.hand.length <= MAX_HAND_SIZE) {
        state.mustDiscard = false;
    }

    return true;
}

// Sacrifice a card from battlefield
export function sacrificeCard(state: GameState, playerId: string, cardInstanceId: string): boolean {
    if (state.phase !== 'main') return false;
    if (state.playerOrder[state.currentPlayerIndex] !== playerId) return false;

    const player = state.players[playerId];

    // Find card in units or buildings
    let cardIndex = player.units.findIndex(c => c.instanceId === cardInstanceId);
    let isUnit = true;

    if (cardIndex === -1) {
        cardIndex = player.buildings.findIndex(c => c.instanceId === cardInstanceId);
        isUnit = false;
    }

    if (cardIndex === -1) return false;

    const card = isUnit ? player.units[cardIndex] : player.buildings[cardIndex];
    const template = getCardTemplate(card.templateId);
    if (!template) return false;

    // Check if card has sacrifice effect
    const effect = getOnSacrificeEffect(card.templateId);
    if (!effect) return false;

    // Handle resource gain
    if (effect.resources) {
        if (effect.resources.gold) player.resources.gold += effect.resources.gold;
        if (effect.resources.wood) player.resources.wood += effect.resources.wood;
        if (effect.resources.blood) player.resources.blood += effect.resources.blood;
        if (effect.resources.life) player.life += effect.resources.life;
    }

    // Handle special effects
    if (effect.special) {
        if (effect.special === 'destroy_building') {
            // Need targeting
            let validTargets: string[] = [];
            for (const pid of state.playerOrder) {
                for (const building of state.players[pid].buildings) {
                    if (building.templateId !== 20) { // Not Scuola di magia
                        validTargets.push(building.instanceId);
                    }
                }
            }
            if (validTargets.length > 0) {
                state.pendingTargetSelection = {
                    playerId,
                    effectType: 'destroy_building',
                    count: 1,
                    selectedTargets: [],
                    validTargets,
                    sourceCardId: template.id
                };
            }
        } else if (effect.special === 'draw_and_play_free') {
            // Veggente: Draw top card from deck and play it directly (for free)
            const drawnCard = drawCard(state, playerId);
            if (drawnCard) {
                const drawnTemplate = getCardTemplate(drawnCard.templateId);
                if (drawnTemplate) {
                    // Remove from hand and play directly to battlefield
                    const handIdx = player.hand.indexOf(drawnCard);
                    if (handIdx !== -1) {
                        player.hand.splice(handIdx, 1);
                    }

                    // Place on battlefield based on type
                    if (drawnTemplate.type === 'unit') {
                        player.units.push(drawnCard);
                        addLog(state, `${player.name}'s Veggente played ${drawnTemplate.name} for free!`);
                    } else if (drawnTemplate.type === 'building') {
                        // Initialize accumula counter for farm-type buildings
                        if (drawnTemplate.effect?.includes('accumula')) {
                            drawnCard.accumulaCounter = 2; // 2 more ticks needed
                            drawnCard.accumulaProgress = 1; // 1 already accumulated (immediate)
                        }
                        player.buildings.push(drawnCard);
                        addLog(state, `${player.name}'s Veggente played ${drawnTemplate.name} for free!`);

                        // Check for Palazzo di cristallo (reverses turn order)
                        if (drawnTemplate.id === 51) {
                            state.isClockwise = !state.isClockwise;
                        }
                    } else if (drawnTemplate.type === 'tempo') {
                        // Veggente plays Tempo: draw card + all players lose 1 life
                        drawCard(state, playerId);
                        for (const pid of state.playerOrder) {
                            const p = state.players[pid];
                            if (!p.isEliminated) {
                                p.life -= 1;
                                if (p.life <= 0) {
                                    eliminatePlayer(state, p.id);
                                }
                            }
                        }
                        checkWinCondition(state);
                        state.discardPile.push(drawnCard);
                        addLog(state, `${player.name}'s Veggente played Tempo! All players lose 1 life.`);
                    } else {
                        // Other card types - just discard
                        state.discardPile.push(drawnCard);
                        addLog(state, `${player.name}'s Veggente drew ${drawnTemplate.name} (discarded)`);
                    }

                    // --- NEW: Trigger On-Play Effects (Assassin, Siren, etc.) ---
                    // This logic mimics finalizePlayCard to ensure summoned cards act as if played
                    const onPlayEffect = getOnPlayEffect(drawnTemplate.id);
                    if (onPlayEffect && (drawnTemplate.type === 'unit' || drawnTemplate.type === 'building')) {
                        let validTargets: string[] = [];
                        let effectType: 'destroy_unit' | 'destroy_building' | 'control_unit' = 'destroy_unit';

                        if (onPlayEffect.type === 'destroy_unit') {
                            effectType = 'destroy_unit';
                            for (const pid of state.playerOrder) {
                                for (const unit of state.players[pid].units) {
                                    if (unit.instanceId !== drawnCard.instanceId) { // Can't destroy self usually
                                        validTargets.push(unit.instanceId);
                                    }
                                }
                            }
                        } else if (onPlayEffect.type === 'destroy_building') {
                            effectType = 'destroy_building';
                            for (const pid of state.playerOrder) {
                                for (const building of state.players[pid].buildings) {
                                    if (building.templateId !== 20 && building.instanceId !== drawnCard.instanceId) {
                                        validTargets.push(building.instanceId);
                                    }
                                }
                            }
                        } else if (onPlayEffect.type === 'control_unit') {
                            effectType = 'control_unit';
                            for (const pid of state.playerOrder) {
                                if (pid !== playerId) {
                                    for (const unit of state.players[pid].units) {
                                        validTargets.push(unit.instanceId);
                                    }
                                }
                            }
                        }

                        if (validTargets.length > 0 && onPlayEffect.count) {
                            // Automatically enter target selection mode for the player
                            state.pendingTargetSelection = {
                                playerId,
                                effectType,
                                count: onPlayEffect.count,
                                selectedTargets: [],
                                validTargets,
                                sourceCardId: drawnTemplate.id,
                                // Important: Set actorInstanceId so we know who caused it
                                actorInstanceId: drawnCard.instanceId
                            };
                            addLog(state, `${player.name} needs to select targets for ${drawnTemplate.name}`);
                        }
                    }

                    // Check for Altopiano bonus (gain resource when playing Imperiali)
                    if (shouldTriggerBattlefieldBonus(drawnTemplate.family, player.battlefield)) {
                        state.pendingBattlefieldChoice = {
                            playerId,
                            options: ['gold', 'blood'],
                        };
                    }
                }
            }
        }
    }

    // Remove from battlefield
    if (isUnit) {
        player.units.splice(cardIndex, 1);
    } else {
        player.buildings.splice(cardIndex, 1);
    }

    state.discardPile.push(card);
    addLog(state, `${player.name} sacrificed ${template.name}`);
    return true;
}

// Advance to next phase
export function advancePhase(state: GameState): GamePhase {
    const phases: GamePhase[] = ['start', 'main', 'battle', 'end'];
    const currentIdx = phases.indexOf(state.phase);

    if (currentIdx === phases.length - 1) {
        // End of turn - draw to 3 cards and move to next player
        endTurn(state);
        return 'start';
    }

    state.phase = phases[currentIdx + 1];
    return state.phase;
}

// End the current player's turn
function endTurn(state: GameState): void {
    const player = getCurrentPlayer(state);

    // Check hand limit (must discard if > MAX_HAND_SIZE)
    if (player.hand.length > MAX_HAND_SIZE) {
        state.mustDiscard = true;
        return;
    }

    // Clear flag if valid
    state.mustDiscard = false;

    // Draw to hand size
    while (player.hand.length < MAX_HAND_SIZE && state.deck.length > 0) {
        drawCard(state, player.id);
    }

    // Move to next player
    const direction = state.isClockwise ? 1 : -1;
    let nextIdx = state.currentPlayerIndex;
    do {
        nextIdx = (nextIdx + direction + state.playerOrder.length) % state.playerOrder.length;
    } while (state.players[state.playerOrder[nextIdx]].isEliminated && nextIdx !== state.currentPlayerIndex);

    state.currentPlayerIndex = nextIdx;
    state.phase = 'start';
    state.turnNumber++;

    // Process Start of Turn Logic for the NEW player
    const nextPlayer = state.players[state.playerOrder[nextIdx]];

    // Reset usedThisTurn for all cards (Once per Turn abilities)
    for (const unit of nextPlayer.units) {
        unit.usedThisTurn = false;
    }
    for (const building of nextPlayer.buildings) {
        building.usedThisTurn = false;
    }

    // Clear expired buffs from all units
    for (const unit of nextPlayer.units) {
        if (unit.buffs) {
            unit.buffs = unit.buffs.filter(b => b.untilTurn === undefined || b.untilTurn >= state.turnNumber);
        }
    }

    // Process accumula buildings (Moved from End of Turn to Start of Next Turn)
    // "Accumula deve avvenire... all'inizio del prossimo turno"
    // Create snapshot to avoid array mutation issues when splicing during iteration
    const buildingsSnapshot = [...nextPlayer.buildings];
    for (const building of buildingsSnapshot) {
        if (building.accumulaCounter !== undefined && building.accumulaCounter > 0) {
            building.accumulaCounter--;
            building.accumulaProgress = (building.accumulaProgress || 1) + 1;

            if (building.accumulaCounter === 0) {
                // Auto-sacrifice and grant resources (all 3 at once)
                const template = getCardTemplate(building.templateId);
                let gain = '';
                if (template?.effect?.includes('oro')) {
                    nextPlayer.resources.gold += 3;
                    gain = '3 Gold';
                } else if (template?.effect?.includes('sangue')) {
                    nextPlayer.resources.blood += 3;
                    gain = '3 Blood';
                } else if (template?.effect?.includes('legno')) {
                    nextPlayer.resources.wood += 3;
                    gain = '3 Wood';
                } else if (template?.effect?.includes('vita')) {
                    nextPlayer.life += 3;
                    gain = '3 Life';
                }

                addLog(state, `${nextPlayer.name}'s ${template?.name} finished: +${gain}`);

                // Remove building from the actual array (not the snapshot)
                const idx = nextPlayer.buildings.indexOf(building);
                if (idx !== -1) {
                    nextPlayer.buildings.splice(idx, 1);
                    state.discardPile.push(building);
                }
            }
        }
    }
}

// Host Skip Turn
export function skipTurn(state: GameState, playerId: string): boolean {
    if (state.playerOrder[state.currentPlayerIndex] !== playerId) return false;

    // Just end the turn forcefully
    addLog(state, `Host skipped ${state.players[playerId].name}'s turn`);
    endTurn(state);
    return true;
}

// Claim battlefield bonus (for Altopiano - choose gold or blood)
export function claimBattlefieldBonus(state: GameState, playerId: string, resource: 'gold' | 'blood'): boolean {
    if (!state.pendingBattlefieldChoice) return false;
    if (state.pendingBattlefieldChoice.playerId !== playerId) return false;
    if (!state.pendingBattlefieldChoice.options.includes(resource)) return false;

    const player = state.players[playerId];
    player.resources[resource] += 1;

    // Clear pending choice
    state.pendingBattlefieldChoice = undefined;
    return true;
}

// Select a target for an effect
export function selectTarget(state: GameState, playerId: string, targetInstanceId: string): boolean {
    const pending = state.pendingTargetSelection;
    if (!pending) return false;
    if (pending.playerId !== playerId) return false;
    if (!pending.validTargets.includes(targetInstanceId)) return false;
    if (pending.selectedTargets.includes(targetInstanceId)) return false;

    // Prevent selecting more than required count
    // Fixes bug where Demone Assassino (count 1) allowed 2 targets
    if (pending.selectedTargets.length >= pending.count) return false;

    pending.selectedTargets.push(targetInstanceId);
    return true;
}

// Confirm and execute the targeting effect
export function confirmTargetSelection(state: GameState, playerId: string): boolean {
    const pending = state.pendingTargetSelection;
    if (!pending) return false;
    if (pending.playerId !== playerId) return false;
    if (pending.selectedTargets.length < pending.count) return false;

    // Handle play card prerequisite special case
    if (pending.effectType === 'play_card_prerequisite') {
        // Destroy the selected targets (sacrifice as cost)
        for (const targetId of pending.selectedTargets) {
            // We use destroy_unit logic but log it as sacrifice/cost
            executeTargetEffect(state, 'destroy_unit', targetId, playerId);
        }

        // Now finalize playing the card
        if (pending.actorInstanceId) {
            finalizePlayCard(state, playerId, pending.actorInstanceId);
        }
    } else {
        // Execute the effect for each target (standard behavior)
        for (const targetId of pending.selectedTargets) {
            executeTargetEffect(state, pending.effectType, targetId, playerId);
        }
    }

    // Mark actor as used if applicable (for activation effects)
    if (pending.actorInstanceId && pending.effectType !== 'play_card_prerequisite') {
        const player = state.players[playerId];
        const actor = [...player.units, ...player.buildings].find(c => c.instanceId === pending.actorInstanceId);
        if (actor) {
            actor.usedThisTurn = true;
        }
    }

    // Clear pending selection
    state.pendingTargetSelection = undefined;
    return true;
}

// Skip target selection (if no valid targets or player chooses not to)
export function skipTargetSelection(state: GameState, playerId: string): boolean {
    const pending = state.pendingTargetSelection;
    if (!pending) return false;
    if (pending.playerId !== playerId) return false;

    // Clear without executing
    state.pendingTargetSelection = undefined;
    return true;
}

// Activate a card's ability (once per turn)
export function activateCard(state: GameState, playerId: string, cardInstanceId: string): { success: boolean; error?: string } {
    if (state.phase !== 'main') return { success: false, error: 'Must be in Main Phase' };
    if (state.playerOrder[state.currentPlayerIndex] !== playerId) return { success: false, error: 'Not your turn' };

    const player = state.players[playerId];
    const card = [...player.units, ...player.buildings].find(c => c.instanceId === cardInstanceId);

    if (!card) return { success: false, error: 'Card not found' };
    if (card.usedThisTurn) return { success: false, error: 'Already used this turn' };

    const ability = getOncePerTurnAbility(card.templateId);
    if (!ability) return { success: false, error: 'No ability' };

    // Mark as used (unless choice is cancelled?)
    // For now mark used only on success

    if (ability === 'draw_card') {
        // Library
        drawCard(state, playerId);
        card.usedThisTurn = true;
        return { success: true };
    }
    else if (ability === 'buff_unit_attack_1' || ability === 'buff_unit_attack_2') {
        // Monaco / Monaco Leggenda
        const count = 1;
        const valid = player.units.filter(u => u.instanceId !== cardInstanceId).map(u => u.instanceId);

        if (valid.length === 0) return { success: false, error: 'No valid targets' };

        state.pendingTargetSelection = {
            playerId,
            count,
            validTargets: valid,
            selectedTargets: [],
            effectType: ability,
            actorInstanceId: cardInstanceId
        };
        // Don't mark used yet
        return { success: true };
    }
    else if (ability === 'gain_resource_choice' || ability === 'convert_resource') {
        // University / Market
        state.pendingActivation = {
            playerId,
            cardInstanceId,
            effectType: ability
        };
        return { success: true };
    }

    return { success: false, error: 'Unknown ability' };
}

// Confirm pending activation choice
export function confirmActivation(state: GameState, playerId: string, payload: any): boolean {
    const pending = state.pendingActivation;
    if (!pending || pending.playerId !== playerId) return false;

    const player = state.players[playerId];
    const card = [...player.units, ...player.buildings].find(c => c.instanceId === pending.cardInstanceId);
    if (!card) return false;

    if (pending.effectType === 'gain_resource_choice') {
        const resource = payload.resource as ResourceType | 'life';
        addLog(state, `${player.name} selected resource: ${resource}`);
        if (resource === 'gold') player.resources.gold++;
        else if (resource === 'wood') player.resources.wood++;
        else if (resource === 'blood') player.resources.blood++;
        // User Item 3: "University can choose only 1 of 3 resources, life is not a resource"
        // else if (resource === 'life') player.life++; 
        else return false;
    }
    else if (pending.effectType === 'convert_resource') {
        const from = payload.from as ResourceType;
        const to = payload.to as ResourceType;

        // Check cost
        if (from === 'gold' && player.resources.gold < 1) return false;
        if (from === 'wood' && player.resources.wood < 1) return false;
        if (from === 'blood' && player.resources.blood < 1) return false;

        // Pay cost
        if (from === 'gold') player.resources.gold--;
        else if (from === 'wood') player.resources.wood--;
        else if (from === 'blood') player.resources.blood--;

        // Gain
        if (to === 'gold') player.resources.gold++;
        else if (to === 'wood') player.resources.wood++;
        else if (to === 'blood') player.resources.blood++;
        else return false;
    }

    card.usedThisTurn = true;
    state.pendingActivation = undefined;
    return true;
}

// Execute the effect on a single target
function executeTargetEffect(state: GameState, effectType: string, targetId: string, actorId: string): void {
    if (effectType === 'destroy_unit') {
        // Find and destroy the unit
        for (const pid of state.playerOrder) {
            const player = state.players[pid];
            const unitIdx = player.units.findIndex(u => u.instanceId === targetId);
            if (unitIdx !== -1) {
                const [removed] = player.units.splice(unitIdx, 1);
                state.discardPile.push(removed);
                addLog(state, `${player.name}'s unit destroyed caused by ${state.players[actorId]?.name}`);

                // Siren (7) destroyed -> Return stolen units
                if (removed.templateId === 7) {
                    // Find any units in this player's board that belong to others
                    const stolenUnits = player.units.filter(u => u.ownerId !== player.id);
                    for (const sUnit of stolenUnits) {
                        // Remove from current
                        const sIdx = player.units.indexOf(sUnit);
                        if (sIdx !== -1) player.units.splice(sIdx, 1);

                        // Return to owner
                        const owner = state.players[sUnit.ownerId];
                        if (owner && !owner.isEliminated) {
                            owner.units.push(sUnit);
                            addLog(state, `${sUnit.templateId} returned to ${owner.name} after Siren death`);
                        } else {
                            state.discardPile.push(sUnit);
                        }
                    }
                }
                break;
            }
        }
    } else if (effectType === 'destroy_building') {
        // Find and destroy the building
        for (const pid of state.playerOrder) {
            const player = state.players[pid];
            const buildingIdx = player.buildings.findIndex(b => b.instanceId === targetId);
            if (buildingIdx !== -1) {
                const [removed] = player.buildings.splice(buildingIdx, 1);
                state.discardPile.push(removed);
                // User Item 10: Crystal Palace (51) destroyed -> Revert turn order
                if (removed.templateId === 51) {
                    state.isClockwise = !state.isClockwise;
                    addLog(state, "Crystal Palace destroyed! Turn order reverted.");
                }
                addLog(state, `${player.name}'s building destroyed caused by ${state.players[actorId]?.name}`);
                break;
            }
        }
    } else if (effectType === 'control_unit') {
        // Transfer unit ownership (Sirena effect)
        for (const pid of state.playerOrder) {
            if (pid !== actorId) {
                const player = state.players[pid];
                const unitIdx = player.units.findIndex(u => u.instanceId === targetId);
                if (unitIdx !== -1) {
                    const [unit] = player.units.splice(unitIdx, 1);
                    // Do NOT overwrite ownerId, so we can return it later
                    // unit.ownerId = actorId; 
                    state.players[actorId].units.push(unit);
                    break;
                }
            }
        }
    } else if (effectType === 'buff_unit_attack_1' || effectType === 'buff_unit_attack_2') {
        // Apply temporary attack buff (Monaco)
        const player = state.players[actorId];
        const unit = player.units.find(u => u.instanceId === targetId);
        if (unit) {
            if (!unit.buffs) unit.buffs = [];
            unit.buffs.push({
                attack: effectType === 'buff_unit_attack_2' ? 2 : 1,
                untilTurn: state.turnNumber // Expires at END of this turn
            });
        }
    }
}
