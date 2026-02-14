export type Resources = {
  gold: number;
  wood: number;
  blood: number;
  life: number; // Formerly crystals/life
};

export type CardType = 'unit' | 'building' | 'tempo';
export type CardFamily = 'Vampiri' | 'Draghi' | 'Sirene' | 'Assassini' | 'Paladini' | 'Demoni' | 'Imperiali' | 'Monaci' | 'Unicorni' | 'Barbari' | 'Angeli' | 'Dei' | 'Veggenti' | 'Alci' | 'Costruzione';

export type CardStats = {
  attack?: number;
  defense?: number;
};

export type Card = {
  id: string; // Unique instance ID
  templateId: number; // Matches CSV ID
  name: string;
  type: CardType;
  family?: CardFamily;
  cost: Partial<Resources>;
  stats?: CardStats;
  effect?: string;
  artwork?: string;
  description?: string;
  ownerId: string;
};

export type Player = {
  id: string;
  name: string;
  resources: Resources;
  hand: Card[];
  deck: Card[]; // IDs or full objects? Objects for state simplicity
  graveyard: Card[];
  board: {
    units: Card[];
    buildings: Card[];
  };
  isConnected: boolean;
};

export type GamePhase = 'start' | 'main' | 'battle' | 'end';

export type GameState = {
  roomId: string;
  players: Record<string, Player>;
  playerOrder: string[];
  currentPlayerIndex: number;
  phase: GamePhase;
  turn: number;
  winner: string | null;
  // Battlefield global state if any (e.g. type like Tundra)
  battlefieldType: 'Tundra' | 'Prateria' | 'Inferi' | 'Altopiano';
};
