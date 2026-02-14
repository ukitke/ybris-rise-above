// Zustand store for game state management
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import {
    GameState,
    GamePhase,
    ResourceType,
    GameAction
} from '@/lib/game/types';
import {
    createGameState,
    pickResource,
    playCard,
    discardCard,
    advancePhase,
    resolveCombat,
    getCurrentPlayer,
    claimBattlefieldBonus,
    selectTarget,
    confirmTargetSelection,
    skipTargetSelection,
    sacrificeCard,
    activateCard,
    confirmActivation,
    skipTurn,
} from '@/lib/game/engine';
import { getCardTemplate } from '@/lib/game/cards';

interface GameStore {
    // State
    gameState: GameState | null;
    localPlayerId: string | null;
    error: string | null;

    // Actions
    initGame: (roomCode: string, hostId: string, players: { id: string; name: string }[]) => void;
    setLocalPlayer: (playerId: string) => void;
    setGameState: (state: GameState) => void;
    pickResource: (resource: ResourceType) => void;
    playCard: (cardInstanceId: string) => void;
    discardCard: (cardInstanceId: string) => void;
    sacrificeCard: (cardInstanceId: string) => void;
    advancePhase: () => void;
    claimBattlefieldBonus: (resource: 'gold' | 'blood') => void;
    selectTarget: (targetId: string) => void;
    confirmTargetSelection: () => void;
    skipTargetSelection: () => void;
    activateCard: (cardInstanceId: string) => void;
    confirmActivation: (payload: any) => void;
    clearError: () => void;
    hostSkipTurn: (targetPlayerId: string) => void;
    getState: () => GameState | null;

    // Bot-specific actions (take playerId parameter)
    botPickResource: (playerId: string, resource: ResourceType) => void;
    botPlayCard: (playerId: string, cardInstanceId: string) => void;
    botDiscardCard: (playerId: string, cardInstanceId: string) => void;
    botSacrificeCard: (playerId: string, cardInstanceId: string) => void;
    botActivateCard: (playerId: string, cardInstanceId: string) => void;
    botAdvancePhase: (playerId: string) => void;
    botSelectTarget: (playerId: string, targetId: string) => void;
    botConfirmTargetSelection: (playerId: string) => void;
    botConfirmActivation: (playerId: string, payload: any) => void;
    botClaimBattlefieldBonus: (playerId: string, resource: 'gold' | 'blood') => void;
}

export const useGameStore = create<GameStore>()(
    immer((set, get) => ({
        gameState: null,
        localPlayerId: null,
        error: null,

        initGame: (roomCode, hostId, players) => {
            const state = createGameState(roomCode, hostId, players);
            set({ gameState: state, error: null });
        },

        setLocalPlayer: (playerId) => {
            set({ localPlayerId: playerId });
        },

        setGameState: (state) => {
            set({ gameState: state });
        },

        getState: () => {
            return get().gameState;
        },

        pickResource: (resource) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                const success = pickResource(draft.gameState, localPlayerId, resource);
                if (success) {
                    // Auto-advance to main phase after picking resource
                    advancePhase(draft.gameState);
                } else {
                    draft.error = 'Cannot pick resource';
                }
            });
        },

        playCard: (cardInstanceId) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                const result = playCard(draft.gameState, localPlayerId, cardInstanceId);
                if (!result.success) {
                    draft.error = result.error || 'Cannot play card';
                }
            });
        },

        discardCard: (cardInstanceId) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                const success = discardCard(draft.gameState, localPlayerId, cardInstanceId);
                if (!success) {
                    draft.error = 'Cannot discard card';
                }
            });
        },

        sacrificeCard: (cardInstanceId) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                const success = sacrificeCard(draft.gameState, localPlayerId, cardInstanceId);
                if (!success) {
                    draft.error = 'Cannot sacrifice card';
                }
            });
        },

        advancePhase: () => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;

                // If in battle phase, resolve combat first
                if (draft.gameState.phase === 'battle') {
                    resolveCombat(draft.gameState);
                }

                advancePhase(draft.gameState);
            });
        },

        claimBattlefieldBonus: (resource) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                claimBattlefieldBonus(draft.gameState, localPlayerId, resource);
            });
        },

        selectTarget: (targetId) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                selectTarget(draft.gameState, localPlayerId, targetId);
            });
        },

        confirmTargetSelection: () => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                confirmTargetSelection(draft.gameState, localPlayerId);
            });
        },

        skipTargetSelection: () => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                skipTargetSelection(draft.gameState, localPlayerId);
            });
        },

        activateCard: (cardInstanceId) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                const result = activateCard(draft.gameState, localPlayerId, cardInstanceId);
                if (!result.success) {
                    draft.error = result.error || 'Cannot activate card';
                }
            });
        },

        confirmActivation: (payload) => {
            const { gameState, localPlayerId } = get();
            if (!gameState || !localPlayerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                confirmActivation(draft.gameState, localPlayerId, payload);
            });
        },

        clearError: () => {
            set({ error: null });
        },
        hostSkipTurn: (targetPlayerId) => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;
                const success = skipTurn(draft.gameState, targetPlayerId);
                if (!success) {
                    draft.error = 'Cannot skip turn';
                }
            });
        },

        // Bot-specific actions - use provided playerId instead of localPlayerId
        botPickResource: (playerId, resource) => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;
                const success = pickResource(draft.gameState, playerId, resource);
                if (success) {
                    advancePhase(draft.gameState);
                }
            });
        },

        botPlayCard: (playerId, cardInstanceId) => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;
                playCard(draft.gameState, playerId, cardInstanceId);
            });
        },

        botDiscardCard: (playerId, cardInstanceId) => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;
                discardCard(draft.gameState, playerId, cardInstanceId);
            });
        },

        botSacrificeCard: (playerId, cardInstanceId) => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;
                sacrificeCard(draft.gameState, playerId, cardInstanceId);
            });
        },

        botActivateCard: (playerId, cardInstanceId) => {
            const { gameState } = get();
            if (!gameState) return;

            set((draft) => {
                if (!draft.gameState) return;
                activateCard(draft.gameState, playerId, cardInstanceId);
            });
        },

        botAdvancePhase: (playerId) => {
            const { gameState } = get();
            if (!gameState) return;
            // Verify it's actually this player's turn
            const currentPlayerId = gameState.playerOrder[gameState.currentPlayerIndex];
            if (currentPlayerId !== playerId) return;

            set((draft) => {
                if (!draft.gameState) return;
                if (draft.gameState.phase === 'battle') {
                    resolveCombat(draft.gameState);
                }
                advancePhase(draft.gameState);
            });
        },

        botSelectTarget: (playerId, targetId) => {
            const { gameState } = get();
            if (!gameState) return;
            set((draft) => {
                if (!draft.gameState) return;
                selectTarget(draft.gameState, playerId, targetId);
            });
        },

        botConfirmTargetSelection: (playerId) => {
            const { gameState } = get();
            if (!gameState) return;
            set((draft) => {
                if (!draft.gameState) return;
                confirmTargetSelection(draft.gameState, playerId);
            });
        },

        botConfirmActivation: (playerId, payload) => {
            const { gameState } = get();
            if (!gameState) return;
            set((draft) => {
                if (!draft.gameState) return;
                confirmActivation(draft.gameState, playerId, payload);
            });
        },

        botClaimBattlefieldBonus: (playerId, resource) => {
            const { gameState } = get();
            if (!gameState) return;
            set((draft) => {
                if (!draft.gameState) return;
                claimBattlefieldBonus(draft.gameState, playerId, resource);
            });
        },
    }))
);

// Selector hooks
export const useCurrentPlayer = () => {
    const gameState = useGameStore(s => s.gameState);
    if (!gameState) return null;
    return getCurrentPlayer(gameState);
};

export const useIsMyTurn = () => {
    const gameState = useGameStore(s => s.gameState);
    const localPlayerId = useGameStore(s => s.localPlayerId);
    if (!gameState || !localPlayerId) return false;
    return gameState.playerOrder[gameState.currentPlayerIndex] === localPlayerId;
};

export const useLocalPlayer = () => {
    const gameState = useGameStore(s => s.gameState);
    const localPlayerId = useGameStore(s => s.localPlayerId);
    if (!gameState || !localPlayerId) return null;
    return gameState.players[localPlayerId];
};
