// Core game types for Masterland

export type ResourceType = 'gold' | 'wood' | 'blood';

export interface Resources {
    gold: number;
    wood: number;
    blood: number;
}

export type CardType = 'unit' | 'building' | 'tempo';

export interface CardTemplate {
    id: number;
    name: string;
    type: CardType;
    family: string | null;
    cost: {
        gold?: number;
        wood?: number;
        blood?: number;
        life?: number;
    };
    attack?: number;
    defense?: number;
    effect: string | null;
    count: number; // How many copies in deck
}

export interface CardInstance {
    instanceId: string; // Unique per card in game
    templateId: number;
    ownerId: string;
    // For "accumula" cards: track turns remaining
    accumulaCounter?: number;
    // For "accumula" cards: how many resources accumulated so far (for UI)
    accumulaProgress?: number;
    // For "once per turn" effects: has it been used this turn?
    usedThisTurn?: boolean;
    // Temporary buffs
    buffs?: {
        attack?: number;
        defense?: number;
        untilTurn?: number; // Turn number when it expires
    }[];
}

export type GamePhase = 'start' | 'main' | 'battle' | 'end';

export type BattlefieldType = 'tundra' | 'prateria' | 'inferi' | 'altopiano';

export interface Player {
    id: string;
    name: string;
    life: number;
    resources: Resources;
    hand: CardInstance[];
    units: CardInstance[];
    buildings: CardInstance[];
    battlefield: BattlefieldType;
    isConnected: boolean;
    isEliminated: boolean;
    avatar: string; // Avatar emoji or Image URL
}

export interface GameState {
    roomCode: string;
    hostId: string;
    players: Record<string, Player>;
    playerOrder: string[]; // Array of player IDs in turn order
    currentPlayerIndex: number;
    phase: GamePhase;
    turnNumber: number;
    isClockwise: boolean; // Can be flipped by "Palazzo di cristallo"
    mustDiscard?: boolean; // If true, current player must discard cards
    deck: CardInstance[];
    discardPile: CardInstance[];
    logs: string[]; // Game event log
    winner: string | null;
    maxBuildings: number;
    hasRefilledAt20?: boolean; // Track if the special 20-card refill event has occurred
    // Pending choice for Altopiano bonus
    pendingBattlefieldChoice?: {
        playerId: string;
        options: ('gold' | 'blood')[];
    };
    // Pending target selection for card effects
    pendingTargetSelection?: {
        playerId: string;
        effectType: 'destroy_unit' | 'destroy_building' | 'control_unit' | 'sacrifice_units' | 'sacrifice_buildings' | 'buff_unit_attack_1' | 'buff_unit_attack_2' | 'play_card_prerequisite';
        count: number; // How many targets needed
        selectedTargets: string[]; // Card instance IDs already selected
        validTargets: string[]; // Card instance IDs that can be selected
        sourceCardId?: number; // The card that triggered this effect
        actorInstanceId?: string; // The specific card instance causing the effect
    };
    // Pending card activation choice (e.g. Market resource/University)
    pendingActivation?: {
        playerId: string;
        cardInstanceId: string;
        effectType: string;
    };
}

export interface GameAction {
    type: 'pick_resource' | 'play_card' | 'activate_effect' | 'sacrifice_card' | 'attack' | 'discard' | 'end_phase';
    playerId: string;
    payload?: any;
}

// Constants
export const STARTING_LIFE = 15;
export const STARTING_HAND_SIZE = 3;
export const MAX_HAND_SIZE = 3;
export const MAX_BUILDINGS = 5;
export const MAX_DISCARD_PER_TURN = 3;
