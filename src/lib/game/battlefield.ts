// Battlefield system - 4 unique dashboard types with special abilities
import { ResourceType, Resources, BattlefieldType } from './types';

export interface BattlefieldEffect {
    type: BattlefieldType;
    description: string;
    family: string;
    // Cost reduction
    discount?: {
        resource: ResourceType | 'life';
        amount: number;
    };
    // Resource gain on play (Altopiano)
    onPlayGain?: {
        choices: ResourceType[];
        amount: number;
    };
}

// Battlefield definitions
export const BATTLEFIELDS: Record<BattlefieldType, BattlefieldEffect> = {
    tundra: {
        type: 'tundra',
        description: 'Barbari cards cost 1 less Blood',
        family: 'Barbari',
        discount: { resource: 'blood', amount: 1 },
    },
    prateria: {
        type: 'prateria',
        description: 'Paladini cards cost 1 less Gold',
        family: 'Paladini',
        discount: { resource: 'gold', amount: 1 },
    },
    inferi: {
        type: 'inferi',
        description: 'Demoni cards cost 2 less Life',
        family: 'Demoni',
        discount: { resource: 'life', amount: 2 },
    },
    altopiano: {
        type: 'altopiano',
        description: 'Gain 1 Blood or 1 Gold when playing Imperiali cards',
        family: 'Imperiali',
        onPlayGain: { choices: ['blood', 'gold'], amount: 1 },
    },
};

// Assign battlefields to players
// Logic: blocks of 4 unique battlefields, then repeat
export function assignBattlefields(playerCount: number): BattlefieldType[] {
    const types: BattlefieldType[] = ['tundra', 'prateria', 'inferi', 'altopiano'];
    const assignments: BattlefieldType[] = [];

    // Shuffle function
    const shuffle = <T>(arr: T[]): T[] => {
        const result = [...arr];
        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
        }
        return result;
    };

    // Assign in blocks of 4
    let remaining = playerCount;
    while (remaining > 0) {
        const block = shuffle(types);
        const toAssign = Math.min(remaining, 4);
        for (let i = 0; i < toAssign; i++) {
            assignments.push(block[i]);
        }
        remaining -= toAssign;
    }

    return assignments;
}

// Get battlefield info for a player
export function getBattlefieldInfo(type: BattlefieldType): BattlefieldEffect {
    return BATTLEFIELDS[type];
}

// Calculate cost reduction for a card based on battlefield
export function applyBattlefieldDiscount(
    originalCost: { gold?: number; wood?: number; blood?: number; life?: number },
    cardFamily: string | null,
    battlefield: BattlefieldType
): { gold?: number; wood?: number; blood?: number; life?: number } {
    const effect = BATTLEFIELDS[battlefield];

    // Check if card family matches battlefield bonus
    if (!cardFamily || cardFamily !== effect.family || !effect.discount) {
        return originalCost;
    }

    const adjustedCost = { ...originalCost };
    const { resource, amount } = effect.discount;

    if (resource === 'gold' && adjustedCost.gold) {
        adjustedCost.gold = Math.max(0, adjustedCost.gold - amount);
    } else if (resource === 'wood' && adjustedCost.wood) {
        adjustedCost.wood = Math.max(0, adjustedCost.wood - amount);
    } else if (resource === 'blood' && adjustedCost.blood) {
        adjustedCost.blood = Math.max(0, adjustedCost.blood - amount);
    } else if (resource === 'life' && adjustedCost.life) {
        adjustedCost.life = Math.max(0, adjustedCost.life - amount);
    }

    return adjustedCost;
}

// Check if playing a card should trigger battlefield bonus (Altopiano)
export function shouldTriggerBattlefieldBonus(
    cardFamily: string | null,
    battlefield: BattlefieldType
): boolean {
    const effect = BATTLEFIELDS[battlefield];
    return cardFamily === effect.family && !!effect.onPlayGain;
}

// Get battlefield bonus options
export function getBattlefieldBonusOptions(battlefield: BattlefieldType): ResourceType[] | null {
    const effect = BATTLEFIELDS[battlefield];
    return effect.onPlayGain?.choices || null;
}
