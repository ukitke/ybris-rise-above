// Card database - all 58 cards from Masterland
import { CardTemplate } from './types';

export const CARD_TEMPLATES: CardTemplate[] = [
    // Buildings
    { id: 1, name: 'Torre', type: 'building', family: null, cost: { wood: 1 }, defense: 1, effect: null, count: 3 },
    { id: 4, name: 'Palizzata', type: 'building', family: null, cost: { wood: 2 }, defense: 1, effect: 'se sacrificata raccogli 2 legni', count: 2 },
    { id: 5, name: 'Catapulta', type: 'building', family: null, cost: { gold: 1, wood: 1 }, effect: 'se sacrificata distruggi 1 costruzione', count: 4 },
    { id: 6, name: 'Bastione Imperiale', type: 'building', family: null, cost: { gold: 2, wood: 2 }, defense: 2, effect: 'i tuoi imperiali hanno +2 attacco', count: 1 },
    { id: 10, name: 'Università', type: 'building', family: null, cost: { gold: 1, wood: 2, life: 1 }, effect: 'una volta per turno raccogli 1 risorsa', count: 1 },
    { id: 13, name: 'Chiesa', type: 'building', family: null, cost: { wood: 1, life: 2 }, defense: 1, effect: 'I tuoi monaci hanno +1 difesa', count: 1 },
    { id: 14, name: 'Reggia dei paladini', type: 'building', family: null, cost: { gold: 1, wood: 1 }, defense: 1, effect: 'I tuoi paladini costano -1 oro', count: 1 },
    { id: 20, name: 'Scuola di magia', type: 'building', family: null, cost: { gold: 6 }, defense: 5, effect: 'questa carta è indistruttibile', count: 1 },
    { id: 22, name: 'Biblioteca', type: 'building', family: null, cost: { gold: 2, wood: 1 }, effect: 'una volta per turno pesca 1 carta', count: 1 },
    { id: 25, name: 'Arena dei draghi', type: 'building', family: null, cost: { gold: 2, wood: 2, blood: 2 }, defense: 2, effect: 'puoi giocare i draghi gratuitamente', count: 1 },
    { id: 26, name: 'Gilda degli assassini', type: 'building', family: null, cost: { gold: 1, wood: 1 }, defense: 1, effect: 'I tuoi assassini costano -1 oro', count: 1 },
    { id: 27, name: 'Città demoniaca', type: 'building', family: null, cost: { gold: 1, wood: 1, life: 3 }, defense: 1, effect: 'I tuoi demoni hanno +1 attacco', count: 1 },
    { id: 29, name: 'Campo imperiale', type: 'building', family: null, cost: { gold: 1, wood: 1 }, effect: 'I tuoi imperiali hanno +1 attacco', count: 1 },
    { id: 32, name: 'Acropoli Imperiale', type: 'building', family: null, cost: { gold: 3, wood: 3 }, defense: 4, effect: 'i tuoi imperiali hanno +2 attacco', count: 1 },
    { id: 33, name: 'Cattedrale', type: 'building', family: null, cost: { gold: 1, wood: 1, life: 2 }, defense: 1, effect: 'I tuoi monaci hanno +2 difesa', count: 1 },
    { id: 34, name: 'Castello regale', type: 'building', family: null, cost: { gold: 1, wood: 3 }, defense: 3, effect: null, count: 1 },
    { id: 36, name: 'Palazzo dei paladini', type: 'building', family: null, cost: { gold: 3, wood: 1 }, defense: 2, effect: 'I tuoi paladini hanno +2 attacco', count: 1 },
    { id: 40, name: 'Castello dei sogni', type: 'building', family: null, cost: { gold: 2, wood: 2, life: 2 }, defense: 4, effect: null, count: 1 },
    { id: 41, name: 'Vecchio manero', type: 'building', family: null, cost: { gold: 1, wood: 1 }, defense: 2, effect: null, count: 1 },
    { id: 42, name: 'Mercato', type: 'building', family: null, cost: { wood: 1 }, effect: 'una volta per turno converti 1 risorsa nella risorsa che vuoi', count: 1 },
    { id: 44, name: 'Battistero Angelico', type: 'building', family: null, cost: { gold: 2, wood: 1, life: 1 }, defense: 1, effect: 'I demoni non possono attaccarti', count: 1 },
    { id: 45, name: 'Campo barbaro', type: 'building', family: null, cost: { wood: 2 }, defense: 1, effect: 'I tuoi barbari hanno +1 attacco', count: 1 },
    { id: 47, name: 'Castello del mare', type: 'building', family: null, cost: { gold: 1, wood: 2, life: 2 }, defense: 3, effect: null, count: 1 },
    { id: 50, name: 'Magione Oscura', type: 'building', family: null, cost: { gold: 1, wood: 1, life: 2 }, effect: 'I tuoi vampiri hanno +1 attacco', count: 1 },
    { id: 51, name: 'Palazzo di cristallo', type: 'building', family: null, cost: { life: 3 }, defense: 1, effect: 'il gioco procede in senso antiorario', count: 1 },
    { id: 52, name: 'Miniera', type: 'building', family: null, cost: { wood: 1 }, effect: 'accumula 1 oro per 3 turni poi sacrifica e raccogli tutti e 3 oro', count: 6 },
    { id: 53, name: 'Fattoria', type: 'building', family: null, cost: { wood: 1 }, effect: 'accumula 1 sangue per 3 turni poi sacrifica e raccogli tutti e 3 sangue', count: 6 },
    { id: 54, name: 'Falegnameria', type: 'building', family: null, cost: { wood: 1 }, effect: 'accumula 1 legno per 3 turni poi sacrifica e raccogli tutti e 3 legno', count: 6 },
    { id: 55, name: 'Fontana della vita', type: 'building', family: null, cost: { wood: 1 }, effect: 'accumula 1 vita per 3 turni poi sacrifica e raccogli tutti e 3 vita', count: 2 },
    { id: 57, name: 'Bosco', type: 'building', family: null, cost: {}, effect: 'quando sacrificata raccogli 1 legno', count: 1 },
    { id: 58, name: 'Fiume D\'oro', type: 'building', family: null, cost: {}, effect: 'quando sacrificata raccogli 1 oro', count: 1 },

    // Units
    { id: 2, name: 'Ciruzz o\'vampir', type: 'unit', family: 'Vampiri', cost: { blood: 4 }, attack: 2, effect: 'dopo aver inflitto danno ruba 1 sangue', count: 1 },
    { id: 3, name: 'Drago Nero', type: 'unit', family: 'Draghi', cost: { blood: 6 }, attack: 4, effect: null, count: 1 },
    { id: 7, name: 'Sirena', type: 'unit', family: 'Sirene', cost: { gold: 1, blood: 3 }, effect: 'quando giocata prendi il controllo di 1 unità avversaria fino a quando questa carta rimane in gioco', count: 1 },
    { id: 8, name: 'Assassino', type: 'unit', family: 'Assassini', cost: { gold: 2, blood: 1 }, attack: 1, effect: 'quando giocato distruggi 1 unità', count: 4 },
    { id: 9, name: 'Paladino', type: 'unit', family: 'Paladini', cost: { gold: 2, blood: 1 }, attack: 2, effect: null, count: 4 },
    { id: 12, name: 'Demone', type: 'unit', family: 'Demoni', cost: { gold: 1, blood: 1, life: 4 }, attack: 2, effect: null, count: 4 },
    { id: 15, name: 'Barbaro Leggenda', type: 'unit', family: 'Barbari', cost: { blood: 4 }, attack: 3, effect: 'quando sacrificata raccogli 3 sangue', count: 1 },
    { id: 16, name: 'Ladro', type: 'unit', family: 'Ladri', cost: { gold: 2, blood: 1, life: 1 }, attack: 1, effect: 'dopo aver inflitto danno ruba 1 oro', count: 1 },
    { id: 17, name: 'Drago Distruttore', type: 'unit', family: 'Draghi', cost: { gold: 2, blood: 4 }, attack: 3, effect: 'quando giocato distruggi 2 costruzioni', count: 1 },
    { id: 18, name: 'Imperiale', type: 'unit', family: 'Imperiali', cost: { gold: 1, blood: 1 }, attack: 1, effect: null, count: 4 },
    { id: 19, name: 'Monaco', type: 'unit', family: 'Monaci', cost: { gold: 1, life: 2 }, effect: 'una volta per turno un\'altra tua unità ottiene +1 attacco', count: 2 },
    { id: 21, name: 'Angelo Oscuro', type: 'unit', family: 'Angeli', cost: {}, attack: 4, effect: 'per poterla mettere devi distruggere 3 tue unità, questa carta ignora ogni difesa', count: 1 },
    { id: 23, name: 'Unicorno', type: 'unit', family: 'Unicorni', cost: { life: 6 }, effect: 'quando sacrificata raccogli 1 sangue, 1 oro, 1 legno', count: 1 },
    { id: 24, name: 'Barbaro', type: 'unit', family: 'Barbari', cost: { blood: 2 }, attack: 1, effect: 'quando sacrificata raccogli 1 sangue', count: 3 },
    { id: 28, name: 'Dio della guerra', type: 'unit', family: 'Dei', cost: {}, attack: 4, effect: 'per poterla mettere devi distruggere 3 tue unità', count: 1 },
    { id: 30, name: 'Demone scelto', type: 'unit', family: 'Demoni', cost: { gold: 1, blood: 2, life: 4 }, attack: 3, effect: null, count: 1 },
    { id: 31, name: 'Veggente', type: 'unit', family: 'Veggenti', cost: { gold: 2, life: 1 }, effect: 'quando sacrificata pesca la prima carta sul mazzo e giocala gratuitamente', count: 1 },
    { id: 35, name: 'Barbaro Capo', type: 'unit', family: 'Barbari', cost: { blood: 3 }, attack: 2, effect: 'quando sacrificata raccogli 2 sangue', count: 1 },
    { id: 37, name: 'Monaco Leggenda', type: 'unit', family: 'Monaci', cost: { gold: 2, life: 4 }, effect: 'una volta per turno un\'altra tua unità ottiene +2 attacco', count: 1 },
    { id: 38, name: 'Imperiale Scelto', type: 'unit', family: 'Imperiali', cost: { gold: 1, blood: 2 }, attack: 2, effect: null, count: 1 },
    { id: 39, name: 'Imperiale Capo', type: 'unit', family: 'Imperiali', cost: { gold: 2, blood: 2 }, attack: 3, effect: null, count: 1 },
    { id: 43, name: 'Drago Assassino', type: 'unit', family: 'Draghi', cost: { gold: 2, blood: 3, life: 1 }, attack: 2, effect: 'quando giocato distruggi 2 unità', count: 1 },
    { id: 46, name: 'Paladino Scelto', type: 'unit', family: 'Paladini', cost: { gold: 3, blood: 1 }, attack: 3, effect: null, count: 1 },
    { id: 48, name: 'Demone Assassino', type: 'unit', family: 'Demoni', cost: { gold: 2, blood: 1, life: 4 }, attack: 2, effect: 'quando giocato distruggi 1 unità', count: 1 },
    { id: 49, name: 'Drago Supremo', type: 'unit', family: 'Draghi', cost: { gold: 1, blood: 4, life: 1 }, attack: 4, defense: 2, effect: null, count: 1 },
    { id: 56, name: 'Alce', type: 'unit', family: 'Alci', cost: {}, effect: 'quando sacrificata raccogli 1 sangue', count: 1 },

    // Tempo
    { id: 11, name: 'Tempo', type: 'tempo', family: null, cost: {}, effect: 'quando giocato manda subito fuori gioco o quando scartato pesca una carta e poi tutti i giocatori perdono 1 vita', count: 6 },
];

// Helper to get card template by ID
export function getCardTemplate(id: number): CardTemplate | undefined {
    return CARD_TEMPLATES.find(c => c.id === id);
}

// Create a shuffled deck from all templates
export function createDeck(): { templateId: number }[] {
    const deck: { templateId: number }[] = [];

    for (const template of CARD_TEMPLATES) {
        for (let i = 0; i < template.count; i++) {
            deck.push({ templateId: template.id });
        }
    }

    // Shuffle using Fisher-Yates
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    return deck;
}
