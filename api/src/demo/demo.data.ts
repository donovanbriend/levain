/**
 * Boulangerie fictive de la démo. Les noms, adresses et numéros sont inventés ;
 * les numéros utilisent la plage 06 39 98 réservée par l'ARCEP à la fiction.
 */
export const DEMO_SLUG = 'fournil-augustine';
export const DEMO_EMAIL = 'demo@levain.invalid';

export const DEMO_BAKERY = {
  name: "Le Fournil d'Augustine",
  city: 'Bordeaux',
  address: '12 rue des Fictions',
  phone: '06 39 98 00 00',
  slotMinutes: 30,
  slotCapacity: 8,
  leadHours: 24,
  bookingDays: 45,
};

/** Mardi → samedi en journée continue, dimanche matin, fermé le lundi. */
export const DEMO_HOURS: [number, string, string][] = [
  [2, '07:00', '19:30'], [3, '07:00', '19:30'], [4, '07:00', '19:30'],
  [5, '07:00', '19:30'], [6, '07:00', '19:30'], [7, '07:00', '13:00'],
];

export type Season = 'noel' | 'epiphanie' | 'courant';

export interface DemoProduct {
  name: string;
  category: string;
  description: string;
  season: Season[];
  variants: [string, number][];
  inscriptions?: boolean;
}

export const DEMO_PRODUCTS: DemoProduct[] = [
  { name: 'Bûche framboise-pistache', category: 'Bûches de Noël', season: ['noel'],
    description: 'Mousse pistache, insert framboise, biscuit amande.',
    variants: [['4 parts', 2600], ['6 parts', 3600], ['8 parts', 4600]] },
  { name: 'Bûche chocolat praliné', category: 'Bûches de Noël', season: ['noel'],
    description: 'Mousse chocolat noir 66 %, croustillant praliné noisette.',
    variants: [['4 parts', 2400], ['6 parts', 3400], ['8 parts', 4400]] },
  { name: 'Bûche marron-cassis', category: 'Bûches de Noël', season: ['noel'],
    description: 'Crème de marron, compotée de cassis, meringue.',
    variants: [['6 parts', 3600], ['8 parts', 4600]] },
  { name: 'Bûche traditionnelle café', category: 'Bûches de Noël', season: ['noel'],
    description: 'Biscuit roulé, crème au beurre café.',
    variants: [['6 parts', 3000], ['8 parts', 4000]] },
  { name: 'Galette frangipane', category: 'Épiphanie', season: ['noel', 'epiphanie'],
    description: 'Feuilletage pur beurre, crème d’amande. Fève et couronne.',
    variants: [['4 parts', 1800], ['6 parts', 2600], ['8 parts', 3400]] },
  { name: 'Galette pomme-frangipane', category: 'Épiphanie', season: ['epiphanie'],
    description: 'Frangipane et compotée de pommes caramélisées.',
    variants: [['6 parts', 2700]] },
  { name: 'Brioche des rois', category: 'Épiphanie', season: ['epiphanie'],
    description: 'Brioche à la fleur d’oranger, fruits confits.',
    variants: [['6 parts', 2200]] },
  { name: 'Saint-Honoré', category: 'Gâteaux sur commande', season: ['courant', 'noel', 'epiphanie'], inscriptions: true,
    description: 'Pâte feuilletée, choux caramélisés, chiboust vanille.',
    variants: [['6 parts', 3300], ['8 parts', 4400]] },
  { name: 'Royal chocolat', category: 'Gâteaux sur commande', season: ['courant', 'noel', 'epiphanie'], inscriptions: true,
    description: 'Mousse chocolat, feuillantine praliné, dacquoise.',
    variants: [['6 parts', 3000], ['8 parts', 4000], ['12 parts', 5800]] },
  { name: 'Pièce montée en choux', category: 'Gâteaux sur commande', season: ['courant'], inscriptions: true,
    description: 'Choux crème vanille, nougatine. Compter 3 choux par personne.',
    variants: [['30 choux', 7500], ['50 choux', 12000], ['80 choux', 19000]] },
  { name: 'Pain surprise', category: 'Pour vos réceptions', season: ['courant', 'noel', 'epiphanie'],
    description: 'Pain de seigle garni : jambon, saumon, rillettes.',
    variants: [['48 toasts', 4500], ['72 toasts', 6500]] },
  { name: 'Plateau de mini-viennoiseries', category: 'Pour vos réceptions', season: ['courant', 'noel', 'epiphanie'],
    description: 'Croissants, pains au chocolat et pains aux raisins.',
    variants: [['30 pièces', 2700], ['60 pièces', 5200]] },
  { name: 'Baguette tradition', category: 'Pour vos réceptions', season: ['courant', 'noel', 'epiphanie'],
    description: 'Pour les grosses quantités, commandez la veille.',
    variants: [['à l’unité', 130]] },
];

export const DEMO_CUSTOMERS = [
  'Mme Garnier', 'M. Lefèvre', 'Claire Dubois', 'Famille Moreau', 'Hugo Martin', 'Mme Roussel', 'Sophie Bernard',
  'M. et Mme Petit', 'Julien Fabre', 'Anaïs Laurent', 'Comité des fêtes', 'M. Girard', 'Léa Fontaine', 'Mme Chevalier',
  'Karim Benali', 'Nathalie Perrin', 'Thomas Lemoine', 'Mme Faure', 'École Jean-Moulin', 'Lucie Marchand',
  'M. Da Silva', 'Pauline Gauthier', 'Antoine Robin', 'Mme Nguyen', 'Cabinet Lambert', 'Inès Mercier',
];

export const DEMO_INSCRIPTIONS = [
  'Joyeux anniversaire Léa', 'Bon anniversaire Papi', 'Félicitations Inès & Tom', 'Joyeux Noël',
  '18 ans Hugo', 'Bonne retraite Martine',
];

export const DEMO_NOTES = [
  '', '', '', '', 'Sans fruits à coque si possible', 'Passera vers midi', 'Prévoir une boîte pour la voiture',
  'Bougies 1 et 8', '', 'Facture au nom du comité',
];
