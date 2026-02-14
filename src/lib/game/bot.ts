// BOT AI Module - Strategic AI for single-player mode
// Implements intelligent decision-making for card games

import { GameState, Player, CardInstance, ResourceType, CardTemplate } from './types';
import { getCardTemplate } from './cards';
import { getOnPlayEffect, getOnSacrificeEffect, getOncePerTurnAbility, canMeetPrerequisite } from './effects';
import { calculateAttack, calculateDefense } from './engine';

export interface BotDecision {
    action: 'pick_resource' | 'play_card' | 'activate_ability' | 'sacrifice' | 'end_phase' | 'discard' | 'select_target' | 'confirm_target' | 'confirm_activation' | 'pick_battlefield_bonus';
    payload?: {
        resource?: ResourceType;
        cardInstanceId?: string;
        targetId?: string;
        targets?: string[];
        choice?: string;
        from?: ResourceType;
        to?: ResourceType;
    };
}

interface CardEvaluation {
    card: CardInstance;
    template: CardTemplate;
    score: number;
    canPlay: boolean;
}

// Check if player can afford to play a card
// Check if player can afford to play a card
function canAffordCard(player: Player, template: CardTemplate): boolean {
    const cost = template.cost;
    if (cost.gold && player.resources.gold < cost.gold) return false;
    if (cost.wood && player.resources.wood < cost.wood) return false;
    if (cost.blood && player.resources.blood < cost.blood) return false;
    if (cost.life && player.life <= cost.life) return false;

    // Check prerequisites (e.g. Angelo Oscuro requires destroying 3 units)
    if (!canMeetPrerequisite(player, template.id)) return false;

    return true;
}

// Strategic BOT AI that makes intelligent decisions
export class BotAI {
    private playerId: string;
    private difficulty: 'easy' | 'medium' | 'hard';

    constructor(playerId: string, difficulty: 'easy' | 'medium' | 'hard' = 'hard') {
        this.playerId = playerId;
        this.difficulty = difficulty;
    }

    // Main decision function - returns the best action for current game state
    public decide(state: GameState): BotDecision {
        const player = state.players[this.playerId];
        if (!player || player.isEliminated) {
            return { action: 'end_phase' };
        }

        // Priority 0: Handle Pending Interactions (Fix for bots getting stuck)
        if (state.pendingActivation && state.pendingActivation.playerId === this.playerId) {
            return this.decideActivationChoice(state, state.pendingActivation);
        }
        if (state.pendingTargetSelection && state.pendingTargetSelection.playerId === this.playerId) {
            return this.decideTargetSelection(state, state.pendingTargetSelection);
        }
        if (state.pendingBattlefieldChoice && state.pendingBattlefieldChoice.playerId === this.playerId) {
            return this.decideBattlefieldChoice(state, state.pendingBattlefieldChoice);
        }

        // Add randomness for lower difficulties
        const shouldMakeOptimalChoice = this.difficulty === 'hard' ||
            (this.difficulty === 'medium' && Math.random() > 0.3) ||
            (this.difficulty === 'easy' && Math.random() > 0.6);

        switch (state.phase) {
            case 'start':
                return this.decideResource(state, player, shouldMakeOptimalChoice);
            case 'main':
                return this.decideMainPhase(state, player, shouldMakeOptimalChoice);
            case 'battle':
                return { action: 'end_phase' }; // Battle is automatic
            case 'end':
                return this.decideEndPhase(state, player);
            default:
                return { action: 'end_phase' };
        }
    }

    // Decide which resource to pick at start of turn
    private decideResource(state: GameState, player: Player, optimal: boolean): BotDecision {
        if (!optimal) {
            // Random choice for non-optimal play
            const resources: ResourceType[] = ['gold', 'wood', 'blood'];
            return {
                action: 'pick_resource',
                payload: { resource: resources[Math.floor(Math.random() * 3)] }
            };
        }

        // Analyze hand to determine what resources we need
        const handCards = player.hand.map(c => ({
            card: c,
            template: getCardTemplate(c.templateId)!
        })).filter(c => c.template);

        // Calculate resource needs based on cards in hand
        const resourceNeeds = { gold: 0, wood: 0, blood: 0 };

        for (const { template } of handCards) {
            if (template.cost.gold) resourceNeeds.gold += template.cost.gold;
            if (template.cost.wood) resourceNeeds.wood += template.cost.wood;
            if (template.cost.blood) resourceNeeds.blood += template.cost.blood;
        }

        // Subtract what we already have
        resourceNeeds.gold -= player.resources.gold;
        resourceNeeds.wood -= player.resources.wood;
        resourceNeeds.blood -= player.resources.blood;

        // Pick the resource we need most
        let bestResource: ResourceType = 'gold';
        let maxNeed = resourceNeeds.gold;

        if (resourceNeeds.wood > maxNeed) {
            bestResource = 'wood';
            maxNeed = resourceNeeds.wood;
        }
        if (resourceNeeds.blood > maxNeed) {
            bestResource = 'blood';
        }

        // If no specific need, balance resources (pick what we have least of)
        if (maxNeed <= 0) {
            const current = player.resources;
            if (current.wood <= current.gold && current.wood <= current.blood) bestResource = 'wood';
            else if (current.blood <= current.gold) bestResource = 'blood';
            else bestResource = 'gold';
        }

        return { action: 'pick_resource', payload: { resource: bestResource } };
    }

    // Main phase decision - play cards, activate abilities, sacrifice
    private decideMainPhase(state: GameState, player: Player, optimal: boolean): BotDecision {
        // Priority 1: Play high-value cards
        const playableCards = this.evaluatePlayableCards(state, player);

        if (playableCards.length > 0) {
            // Sort by score (highest first)
            playableCards.sort((a, b) => b.score - a.score);

            const bestCard = optimal ? playableCards[0] :
                playableCards[Math.floor(Math.random() * Math.min(3, playableCards.length))];

            if (bestCard.score > 0) {
                return {
                    action: 'play_card',
                    payload: { cardInstanceId: bestCard.card.instanceId }
                };
            }
        }

        // Priority 2: Activate abilities on table cards
        const activatableCards = this.findActivatableCards(player);
        if (activatableCards.length > 0) {
            const bestActivation = optimal ? activatableCards[0] :
                activatableCards[Math.floor(Math.random() * activatableCards.length)];
            return {
                action: 'activate_ability',
                payload: { cardInstanceId: bestActivation.instanceId }
            };
        }

        // Priority 3: Consider sacrificing if beneficial
        const sacrificeTarget = this.findBestSacrifice(player);
        if (sacrificeTarget && optimal) {
            return {
                action: 'sacrifice',
                payload: { cardInstanceId: sacrificeTarget.instanceId }
            };
        }

        // No more actions - end phase
        return { action: 'end_phase' };
    }

    // Evaluate playable cards and score them
    private evaluatePlayableCards(state: GameState, player: Player): CardEvaluation[] {
        const evaluations: CardEvaluation[] = [];

        for (const card of player.hand) {
            const template = getCardTemplate(card.templateId);
            if (!template) continue;

            const canPlay = canAffordCard(player, template);
            if (!canPlay) continue;

            let score = 0;

            // Base score from stats
            if (template.attack) score += template.attack * 3; // Boosted attack weight
            if (template.defense) score += template.defense * 2; // Boosted defense weight

            // Bonus for effects
            const effect = getOnPlayEffect(template.id);
            if (effect) {
                score += 4; // On-play effects are valuable
            }

            // Bonus for once-per-turn abilities
            if (getOncePerTurnAbility(template.id)) {
                score += 2;
            }

            // Bonus for sacrifice effects (delayed value)
            if (getOnSacrificeEffect(template.id)) {
                score += 1;
            }

            // Dynamic Cost Penalty: If we are rich, costs matter less
            const totalCost = (template.cost.gold || 0) + (template.cost.wood || 0) + (template.cost.blood || 0);
            const wealth = player.resources.gold + player.resources.wood + player.resources.blood;
            // Lower penalty as wealth increases
            const penaltyFactor = 0.5 / (1 + (wealth * 0.2));
            score -= totalCost * penaltyFactor;

            // Bonus for units when we have low attack power
            const currentAttack = calculateAttack(state, this.playerId);
            if (template.type === 'unit' && currentAttack < 3) {
                score += 3;
            }

            // Bonus for buildings when we have low defense
            const currentDefense = calculateDefense(state, this.playerId);
            if (template.type === 'building' && currentDefense < 2) {
                score += 2;
            }

            evaluations.push({ card, template, score, canPlay: true });
        }

        return evaluations;
    }

    // Find cards that can be activated
    private findActivatableCards(player: Player): CardInstance[] {
        const activatable: CardInstance[] = [];

        const allCards = [...player.units, ...player.buildings];
        for (const card of allCards) {
            if (card.usedThisTurn) continue;

            const template = getCardTemplate(card.templateId);
            if (!template) continue;

            const ability = getOncePerTurnAbility(template.id);
            if (ability) {
                activatable.push(card);
            }
        }

        return activatable;
    }

    // Find best card to sacrifice (if any worth sacrificing)
    private findBestSacrifice(player: Player): CardInstance | null {
        let bestCard: CardInstance | null = null;
        let bestScore = 0;

        const allCards = [...player.units, ...player.buildings];
        for (const card of allCards) {
            const template = getCardTemplate(card.templateId);
            if (!template) continue;

            const sacrificeEffect = getOnSacrificeEffect(template.id);
            if (!sacrificeEffect) continue;

            let score = 2; // Base score for having any sacrifice effect

            // Score based on resources gained
            if (sacrificeEffect.resources) {
                Object.values(sacrificeEffect.resources).forEach(v => {
                    if (v) score += v * 1.5;
                });
            }

            // Penalty for sacrificing good units
            if (template.attack) score -= template.attack;
            if (template.defense) score -= template.defense * 0.5;

            // Only sacrifice if net positive
            if (score > bestScore) {
                bestScore = score;
                bestCard = card;
            }
        }

        // Minimum threshold for sacrificing
        return bestScore >= 2 ? bestCard : null;
    }

    // End phase decision - discard cards if needed
    private decideEndPhase(state: GameState, player: Player): BotDecision {
        // Check if we need to discard
        const maxHandSize = 3;

        // Critical Fix: If hand is full, check if we have "Dead Cards" (unplayable prerequisites)
        // If so, force a discard to cycle, even if we are not strictly over limit (wait, rule says Draw up to 3).
        // Actually, you can only discard if over limit at End Phase.
        // But if we are stuck at 3 cards and none can be played, we will draw 0 next turn.
        // We MUST discard to make space.
        // Rule check: "Discard if over". Does game allow voluntary discard?
        // Usually NO. But if we are "stuck", it's a soft lock.
        // Let's assume we can trigger discard if we want? 
        // Engine `discardCard` checks: `if (player.hand.length <= MAX_HAND_SIZE && !force)`.
        // We can't force logic change in Bot without Engine support.
        // Wait, Engine `discardCard` allows discard ANY time? 
        // Rules: "End: Draw up to 3. (Max hand size: 3. Discard if over)."
        // So we can ONLY discard if > 3. 
        // If we have 3 unplayable cards. Next turn we draw 0.
        // We are permanently stuck.
        // Logic Gap: We need to allow Voluntary Discard or "Sacrifice from Hand"? No.
        // We need `canMeetPrerequisite` to be smarter or Deck to be kinder.
        // OR: The Game Rules imply you can discard to cycle? No.
        // Only "Tempo" discards.
        // Strategy: We can't fix Game Rules here. But we can ensure we prioritize playing cards that "Unjam" us.
        // Or: If we have 3 cards, and one is `Tempo` (triggers on discard), maybe we can discard it?
        // No.

        if (player.hand.length <= maxHandSize) {
            return { action: 'end_phase' };
        }

        // Find worst card to discard
        const cardScores = player.hand.map(card => {
            const template = getCardTemplate(card.templateId);
            if (!template) return { card, score: 0 };

            let score = 0;
            if (template.attack) score += template.attack * 2;
            if (template.defense) score += template.defense * 1.5;
            if (getOnPlayEffect(template.id)) score += 3;
            if (getOncePerTurnAbility(template.id)) score += 2;

            // Penalty for expensive cards we can't afford soon
            const totalCost = (template.cost.gold || 0) + (template.cost.wood || 0) + (template.cost.blood || 0);
            const totalResources = player.resources.gold + player.resources.wood + player.resources.blood;
            if (totalCost > totalResources + 3) {
                score -= 2; // Probably can't play this soon
            }

            return { card, score };
        });

        // Sort by score (lowest first - these are candidates for discard)
        cardScores.sort((a, b) => a.score - b.score);

        // Discard the worst card
        return {
            action: 'discard',
            payload: { cardInstanceId: cardScores[0].card.instanceId }
        };
    }

    // Respond to pending choices (battlefield bonus, activation choices, etc.)
    public respondToChoice(state: GameState, choiceType: string): BotDecision {
        const player = state.players[this.playerId];

        if (choiceType === 'battlefield_choice') {
            // Altopiano bonus - prefer blood for aggressive play, gold otherwise
            const attack = calculateAttack(state, this.playerId);
            const resource: ResourceType = attack < 3 ? 'blood' : 'gold';
            return { action: 'pick_resource', payload: { resource, choice: resource } };
        }

        if (choiceType === 'resource_choice') {
            // Generic resource choice - analyze needs
            const needs = { gold: 0, wood: 0, blood: 0 };
            for (const card of player.hand) {
                const template = getCardTemplate(card.templateId);
                if (template) {
                    if (template.cost.gold) needs.gold += template.cost.gold;
                    if (template.cost.wood) needs.wood += template.cost.wood;
                    if (template.cost.blood) needs.blood += template.cost.blood;
                }
            }

            const best = needs.blood >= needs.gold && needs.blood >= needs.wood ? 'blood' :
                needs.wood >= needs.gold ? 'wood' : 'gold';
            return { action: 'pick_resource', payload: { resource: best as ResourceType, choice: best } };
        }

        if (choiceType === 'target_selection') {
            return { action: 'end_phase' };
        }

        return { action: 'end_phase' };
    }

    // --- NEW: Handle Activation Choices (University, Market, etc.) ---
    private decideActivationChoice(state: GameState, pending: { effectType: string }): BotDecision {
        const player = state.players[this.playerId];

        if (pending.effectType === 'gain_resource_choice') {
            // Re-use resource decision logic mock
            const needs = { gold: 0, wood: 0, blood: 0 };
            // Simple heuristic
            if (player.resources.gold < 2) needs.gold = 5;
            if (player.resources.wood < 2) needs.wood = 5;

            const best = needs.wood > needs.gold ? 'wood' : 'gold'; // Default to gold/wood
            return { action: 'confirm_activation', payload: { resource: best as ResourceType } };
        }

        if (pending.effectType === 'convert_resource') {
            // Market: Try to convert surplus to need
            // E.g. if > 3 gold, convert to blood/wood
            if (player.resources.gold >= 3) return { action: 'confirm_activation', payload: { from: 'gold', to: 'wood' } };
            if (player.resources.wood >= 3) return { action: 'confirm_activation', payload: { from: 'wood', to: 'gold' } };
            if (player.resources.blood >= 3) return { action: 'confirm_activation', payload: { from: 'blood', to: 'gold' } };

            // Fallback: don't know what to do, just convert gold to wood to progress
            if (player.resources.gold > 0) return { action: 'confirm_activation', payload: { from: 'gold', to: 'wood' } };

            // If completely broke, we shouldn't have activated it. But to unstick:
            // Note: Engine checks cost before activation? 
            // Just try valid one.
        }

        return { action: 'end_phase' }; // Should not happen if logic matches
    }

    // --- NEW: Handle Target Selection ---
    private decideTargetSelection(state: GameState, pending: { validTargets: string[]; selectedTargets: string[]; count: number; effectType: string }): BotDecision {
        // If we have selected enough, confirm
        if (pending.selectedTargets.length >= pending.count) {
            return { action: 'confirm_target' };
        }

        // We need to select more
        const valid = pending.validTargets.filter(id => !pending.selectedTargets.includes(id));
        if (valid.length === 0) {
            // No valid targets? Should ideally skip or confirm partial.
            return { action: 'confirm_target' };
        }

        // Simple Logic: Pick First Valid. 
        // TODO: Smarter logic (pick enemy units for destroy, own units for buff/sacrifice)
        // For now, random existing valid is better than STUCK.

        let bestTarget = valid[0];

        // Improve: Check ownership
        // If destroy -> pick Enemy
        // If sacrifice -> pick Self
        const isHarmful = ['destroy_unit', 'destroy_building', 'control_unit'].includes(pending.effectType);

        if (isHarmful) {
            // Find an enemy target
            const enemyTarget = valid.find(id => {
                // Find owner
                for (const pid of state.playerOrder) {
                    if (pid === this.playerId) continue;
                    const p = state.players[pid];
                    if (p.units.some(u => u.instanceId === id) || p.buildings.some(b => b.instanceId === id)) return true;
                }
                return false;
            });
            if (enemyTarget) bestTarget = enemyTarget;
        } else {
            // Find self target
            const selfTarget = valid.find(id => {
                const p = state.players[this.playerId];
                if (p.units.some(u => u.instanceId === id) || p.buildings.some(b => b.instanceId === id)) return true;
                return false;
            });
            if (selfTarget) bestTarget = selfTarget;
        }

        return { action: 'select_target', payload: { targetId: bestTarget } };
    }

    // --- NEW: Handle Battlefield Choice ---
    private decideBattlefieldChoice(state: GameState, pending: { options: ('gold' | 'blood')[] }): BotDecision {
        const option = pending.options[0] || 'gold';
        return { action: 'pick_battlefield_bonus', payload: { resource: option } };
    }
}

// Create a BOT player instance for single-player mode
export function createBotPlayer(index: number, difficulty: 'easy' | 'medium' | 'hard' = 'hard'): {
    id: string;
    name: string;
    avatar: string;
    bot: BotAI;
} {
    const botNames = [
        'Magnus 🤖', 'Aria 🤖', 'Zephyr 🤖', 'Luna 🤖', 'Rex 🤖',
        'Nova 🤖', 'Orion 🤖', 'Vega 🤖', 'Atlas 🤖', 'Echo 🤖'
    ];

    const id = `bot_${index}_${Date.now()}`;
    const name = botNames[index % botNames.length];

    // Pick random avatar for bot
    const avatars = ['🦁', '🐯', '🐻', '🐼', '🐨', '🦊', '🐷', '🐮', '🐵', '🐔', '🐧', '🦅', '🦉', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋'];
    const avatar = avatars[Math.floor(Math.random() * avatars.length)];

    return {
        id,
        name,
        avatar,
        bot: new BotAI(id, difficulty)
    };
}
