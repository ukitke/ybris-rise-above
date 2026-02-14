// Card effect system - handles all special card abilities
import { GameState, Player, CardInstance, ResourceType } from './types';
import { getCardTemplate } from './cards';

// Effect types
export type EffectTrigger = 'on_play' | 'on_sacrifice' | 'on_damage' | 'once_per_turn' | 'passive' | 'accumula';

export interface EffectResult {
    success: boolean;
    message?: string;
    requiresChoice?: {
        type: 'select_unit' | 'select_building' | 'select_resource' | 'select_player';
        count: number;
        validTargets: string[]; // Instance IDs or player IDs
    };
}

// Check if a card has a prerequisite to play (like Angelo Oscuro)
export function getPlayPrerequisite(templateId: number): { type: 'destroy_units' | 'destroy_buildings'; count: number } | null {
    switch (templateId) {
        case 21: // Angelo Oscuro - destroy 3 own units
            return { type: 'destroy_units', count: 3 };
        case 28: // Dio della guerra - destroy 3 own units
            return { type: 'destroy_units', count: 3 };
        default:
            return null;
    }
}

// Check if player can meet prerequisite
export function canMeetPrerequisite(player: Player, templateId: number): boolean {
    const prereq = getPlayPrerequisite(templateId);
    if (!prereq) return true;

    if (prereq.type === 'destroy_units') {
        return player.units.length >= prereq.count;
    } else {
        return player.buildings.length >= prereq.count;
    }
}

// Get on-play effect for a card
export function getOnPlayEffect(templateId: number): { type: string; count?: number } | null {
    switch (templateId) {
        case 8: // Assassino
        case 48: // Demone Assassino
            return { type: 'destroy_unit', count: 1 };
        case 17: // Drago Distruttore
            return { type: 'destroy_building', count: 2 };
        case 43: // Drago Assassino
            return { type: 'destroy_unit', count: 2 };
        case 7: // Sirena
            return { type: 'control_unit', count: 1 };
        case 11: // Tempo
            return { type: 'discard_self' };
        default:
            return null;
    }
}

// Get on-sacrifice effect for a card
export function getOnSacrificeEffect(templateId: number): { resources?: Partial<Record<ResourceType | 'life', number>>; special?: string } | null {
    switch (templateId) {
        case 4: // Palizzata
            return { resources: { wood: 2 } };
        case 5: // Catapulta
            return { special: 'destroy_building' };
        case 24: // Barbaro
        case 56: // Alce
            return { resources: { blood: 1 } };
        case 35: // Barbaro Capo
            return { resources: { blood: 2 } };
        case 15: // Barbaro Leggenda
            return { resources: { blood: 3 } };
        case 23: // Unicorno
            return { resources: { gold: 1, wood: 1, blood: 1 } };
        case 57: // Bosco
            return { resources: { wood: 1 } };
        case 58: // Fiume D'oro
            return { resources: { gold: 1 } };
        case 31: // Veggente
            return { special: 'draw_and_play_free' };
        default:
            return null;
    }
}

// Get passive buff from a card
export function getPassiveBuff(templateId: number): { family: string; stat: 'attack' | 'defense'; bonus: number } | null {
    switch (templateId) {
        case 6: // Bastione Imperiale
        case 32: // Acropoli Imperiale
            return { family: 'Imperiali', stat: 'attack', bonus: 2 };
        case 29: // Campo imperiale
            return { family: 'Imperiali', stat: 'attack', bonus: 1 };
        case 13: // Chiesa
            return { family: 'Monaci', stat: 'defense', bonus: 1 };
        case 33: // Cattedrale
            return { family: 'Monaci', stat: 'defense', bonus: 2 };
        case 45: // Campo barbaro
            return { family: 'Barbari', stat: 'attack', bonus: 1 };
        case 27: // Città demoniaca
            return { family: 'Demoni', stat: 'attack', bonus: 1 };
        case 50: // Magione Oscura
            return { family: 'Vampiri', stat: 'attack', bonus: 1 };
        case 36: // Palazzo dei paladini
            return { family: 'Paladini', stat: 'attack', bonus: 2 };
        default:
            return null;
    }
}

// Get cost reduction from a card
export function getCostReduction(templateId: number): { family: string; resource: ResourceType; reduction: number } | null {
    switch (templateId) {
        case 14: // Reggia dei paladini
            return { family: 'Paladini', resource: 'gold', reduction: 1 };
        case 26: // Gilda degli assassini
            return { family: 'Assassini', resource: 'gold', reduction: 1 };
        case 25: // Arena dei draghi - special: free dragons
            return { family: 'Draghi', resource: 'gold', reduction: 999 }; // Effectively free
        default:
            return null;
    }
}

// Check if card has once-per-turn ability
export function hasOncePerTurnAbility(templateId: number): boolean {
    return [10, 22, 19, 37, 42].includes(templateId);
    // 10: Università, 22: Biblioteca, 19: Monaco, 37: Monaco Leggenda, 42: Mercato
}

// Get once-per-turn ability description
export function getOncePerTurnAbility(templateId: number): string | null {
    switch (templateId) {
        case 10: // Università
            return 'gain_resource_choice';
        case 22: // Biblioteca
            return 'draw_card';
        case 19: // Monaco
            return 'buff_unit_attack_1';
        case 37: // Monaco Leggenda
            return 'buff_unit_attack_2';
        case 42: // Mercato
            return 'convert_resource';
        default:
            return null;
    }
}

// Check if card is indestructible
export function isIndestructible(templateId: number): boolean {
    return templateId === 20; // Scuola di magia
}

// Check if card blocks demon attacks
export function blocksDemonAttacks(templateId: number): boolean {
    return templateId === 44; // Battistero Angelico
}

// Check if card ignores defense
export function ignoresDefense(templateId: number): boolean {
    return templateId === 21; // Angelo Oscuro
}

// Get on-damage effect
export function getOnDamageEffect(templateId: number): { steal: ResourceType } | null {
    switch (templateId) {
        case 2: // Vampiro
            return { steal: 'blood' };
        case 16: // Ladro
            return { steal: 'gold' };
        default:
            return null;
    }
}

// Calculate total attack with all buffs
export function calculateTotalAttack(state: GameState, playerId: string): number {
    const player = state.players[playerId];
    let total = 0;

    for (const unit of player.units) {
        const template = getCardTemplate(unit.templateId);
        if (!template?.attack) continue;

        let unitAttack = template.attack;

        // Add passive buffs from buildings
        for (const building of player.buildings) {
            const buff = getPassiveBuff(building.templateId);
            if (buff && buff.family === template.family && buff.stat === 'attack') {
                unitAttack += buff.bonus;
            }
        }

        total += unitAttack;
    }

    return total;
}

// Calculate total defense with all buffs
export function calculateTotalDefense(state: GameState, playerId: string): number {
    const player = state.players[playerId];
    let total = 0;

    // Unit defense
    for (const unit of player.units) {
        const template = getCardTemplate(unit.templateId);
        if (!template?.defense) continue;

        let unitDefense = template.defense;

        // Add passive buffs from buildings
        for (const building of player.buildings) {
            const buff = getPassiveBuff(building.templateId);
            if (buff && buff.family === template.family && buff.stat === 'defense') {
                unitDefense += buff.bonus;
            }
        }

        total += unitDefense;
    }

    // Building defense
    for (const building of player.buildings) {
        const template = getCardTemplate(building.templateId);
        if (template?.defense) {
            total += template.defense;
        }
    }

    return total;
}

// Check if attacker has any demons and defender has Battistero Angelico
export function canAttack(state: GameState, attackerId: string, defenderId: string): boolean {
    const attacker = state.players[attackerId];
    const defender = state.players[defenderId];

    // Check if defender has Battistero Angelico
    const hasBattistero = defender.buildings.some(b => b.templateId === 44);
    if (!hasBattistero) return true;

    // Check if attacker only has demons
    const hasDemon = attacker.units.some(u => {
        const t = getCardTemplate(u.templateId);
        return t?.family === 'Demoni';
    });
    const hasNonDemon = attacker.units.some(u => {
        const t = getCardTemplate(u.templateId);
        return t?.family !== 'Demoni';
    });

    // Can attack if has non-demon units
    return hasNonDemon;
}
