import { matchKeywordEmoji } from "./itemEmoji";
import { normalizeItemName } from "./itemText";

/**
 * Emojis of stores and expenses: shops, places to eat, bills, transport…
 * They follow the item emojis (see itemEmoji.ts): an entry is matched on
 * normalized French and English keywords, and the same entries feed the
 * automatic guess and the picker's proposals.
 */
export type PlaceEmojiCategoryId =
  "shops" | "eating" | "home" | "transport" | "leisure" | "health";

export type PlaceEmojiEntry = {
  emoji: string;
  labelFr: string;
  labelEn: string;
  category: PlaceEmojiCategoryId;
  /** Normalized French & English keywords matched against a name or label. */
  keywords: ReadonlyArray<string>;
};

/** A store whose name tells nothing. */
export const DEFAULT_STORE_EMOJI = "🏪";
/** An expense whose label tells nothing. */
export const DEFAULT_EXPENSE_EMOJI = "💸";

/** Categories offered when choosing the emoji of a store. */
export const STORE_EMOJI_CATEGORIES: ReadonlyArray<PlaceEmojiCategoryId> = [
  "shops",
  "eating",
];

/** Categories offered when choosing the emoji of an expense. */
export const EXPENSE_EMOJI_CATEGORIES: ReadonlyArray<PlaceEmojiCategoryId> = [
  "shops",
  "eating",
  "home",
  "transport",
  "leisure",
  "health",
];

export const PLACE_EMOJI_CATALOG: ReadonlyArray<PlaceEmojiEntry> = [
  // Shops
  {
    emoji: DEFAULT_STORE_EMOJI,
    labelFr: "Magasin / Supérette",
    labelEn: "Store / Convenience store",
    category: "shops",
    keywords: [
      "magasin",
      "magasins",
      "superette",
      "24h",
      "24 24",
      "shop",
      "store",
      "convenience store",
    ],
  },
  {
    emoji: "🛒",
    labelFr: "Supermarché / Courses",
    labelEn: "Supermarket / Groceries",
    category: "shops",
    keywords: [
      "supermarche",
      "hypermarche",
      "course",
      "courses",
      "epicerie",
      "grocery",
      "groceries",
      "supermarket",
      "carrefour",
      "leclerc",
      "auchan",
      "lidl",
      "aldi",
      "monoprix",
      "intermarche",
      "franprix",
      "super u",
      "grand frais",
      "colruyt",
      "delhaize",
      "migros",
      "costco",
      "walmart",
    ],
  },
  {
    emoji: "🥖",
    labelFr: "Boulangerie",
    labelEn: "Bakery",
    category: "shops",
    keywords: ["boulangerie", "boulangeries", "boulange", "bakery", "baguette"],
  },
  {
    emoji: "🥐",
    labelFr: "Pâtisserie / Viennoiserie",
    labelEn: "Pastry shop",
    category: "shops",
    keywords: ["patisserie", "viennoiserie", "pastry", "croissant"],
  },
  {
    emoji: "💊",
    labelFr: "Pharmacie",
    labelEn: "Pharmacy",
    category: "shops",
    keywords: [
      "pharmacie",
      "pharmacies",
      "parapharmacie",
      "pharmacy",
      "drugstore",
      "medicament",
      "medicaments",
    ],
  },
  {
    emoji: "🥩",
    labelFr: "Boucherie / Charcuterie",
    labelEn: "Butcher",
    category: "shops",
    keywords: ["boucherie", "boucher", "charcuterie", "butcher", "traiteur"],
  },
  {
    emoji: "🐟",
    labelFr: "Poissonnerie",
    labelEn: "Fishmonger",
    category: "shops",
    keywords: ["poissonnerie", "poissonnier", "fishmonger", "fish market"],
  },
  {
    emoji: "🥬",
    labelFr: "Marché / Primeur",
    labelEn: "Market / Greengrocer",
    category: "shops",
    keywords: [
      "marche",
      "primeur",
      "maraicher",
      "fruits et legumes",
      "greengrocer",
      "market",
      "farmers market",
    ],
  },
  {
    emoji: "🧀",
    labelFr: "Fromagerie / Crémerie",
    labelEn: "Cheese shop",
    category: "shops",
    keywords: ["fromagerie", "cremerie", "cremier", "cheese shop"],
  },
  {
    emoji: "🍷",
    labelFr: "Cave à vin",
    labelEn: "Wine shop",
    category: "shops",
    keywords: ["cave", "caviste", "wine shop", "liquor store"],
  },
  {
    emoji: "🌿",
    labelFr: "Magasin bio",
    labelEn: "Organic store",
    category: "shops",
    keywords: ["bio", "biocoop", "naturalia", "organic", "vrac"],
  },
  {
    emoji: "🧊",
    labelFr: "Surgelés",
    labelEn: "Frozen food",
    category: "shops",
    keywords: ["picard", "surgele", "surgeles", "frozen"],
  },
  {
    emoji: "🔧",
    labelFr: "Bricolage / Quincaillerie",
    labelEn: "Hardware store",
    category: "shops",
    keywords: [
      "bricolage",
      "brico",
      "bricorama",
      "quincaillerie",
      "leroy merlin",
      "castorama",
      "hardware",
      "diy",
    ],
  },
  {
    emoji: "🌱",
    labelFr: "Jardinerie",
    labelEn: "Garden center",
    category: "shops",
    keywords: ["jardinerie", "jardin", "garden", "garden center"],
  },
  {
    emoji: "💐",
    labelFr: "Fleuriste",
    labelEn: "Florist",
    category: "shops",
    keywords: ["fleuriste", "fleur", "fleurs", "florist", "flowers"],
  },
  {
    emoji: "📚",
    labelFr: "Librairie",
    labelEn: "Bookstore",
    category: "shops",
    keywords: ["librairie", "livre", "livres", "bookstore", "bookshop", "book"],
  },
  {
    emoji: "✏️",
    labelFr: "Papeterie",
    labelEn: "Stationery",
    category: "shops",
    keywords: ["papeterie", "stationery", "fournitures de bureau"],
  },
  {
    emoji: "👕",
    labelFr: "Vêtements",
    labelEn: "Clothes",
    category: "shops",
    keywords: [
      "vetement",
      "vetements",
      "habit",
      "habits",
      "mode",
      "clothes",
      "clothing",
      "zara",
      "kiabi",
    ],
  },
  {
    emoji: "👟",
    labelFr: "Chaussures",
    labelEn: "Shoes",
    category: "shops",
    keywords: ["chaussure", "chaussures", "shoe", "shoes", "basket", "baskets"],
  },
  {
    emoji: "💄",
    labelFr: "Parfumerie / Beauté",
    labelEn: "Beauty",
    category: "shops",
    keywords: [
      "parfumerie",
      "parfum",
      "beaute",
      "cosmetique",
      "cosmetiques",
      "sephora",
      "beauty",
      "perfume",
    ],
  },
  {
    emoji: "💇",
    labelFr: "Coiffeur",
    labelEn: "Hairdresser",
    category: "shops",
    keywords: [
      "coiffeur",
      "coiffeuse",
      "coiffure",
      "barbier",
      "hairdresser",
      "barber",
    ],
  },
  {
    emoji: "🐶",
    labelFr: "Animalerie",
    labelEn: "Pet shop",
    category: "shops",
    keywords: [
      "animalerie",
      "croquettes",
      "pet shop",
      "petshop",
      "veterinaire",
      "veto",
      "vet",
    ],
  },
  {
    emoji: "💻",
    labelFr: "Informatique / Électronique",
    labelEn: "Electronics",
    category: "shops",
    keywords: [
      "informatique",
      "electronique",
      "ordinateur",
      "fnac",
      "darty",
      "electronics",
      "computer",
    ],
  },
  {
    emoji: "🧸",
    labelFr: "Jouets",
    labelEn: "Toys",
    category: "shops",
    keywords: ["jouet", "jouets", "toy", "toys"],
  },
  {
    emoji: "🎁",
    labelFr: "Cadeau",
    labelEn: "Gift",
    category: "shops",
    keywords: ["cadeau", "cadeaux", "gift", "gifts", "present"],
  },
  {
    emoji: "🛋️",
    labelFr: "Meubles / Déco",
    labelEn: "Furniture / Decor",
    category: "shops",
    keywords: [
      "meuble",
      "meubles",
      "deco",
      "decoration",
      "ikea",
      "furniture",
      "decor",
    ],
  },
  {
    emoji: "🧺",
    labelFr: "Laverie / Pressing",
    labelEn: "Laundromat / Dry cleaner",
    category: "shops",
    keywords: ["laverie", "pressing", "laundromat", "laundry", "dry cleaning"],
  },

  // Eating and drinking out
  {
    emoji: "🍽️",
    labelFr: "Restaurant",
    labelEn: "Restaurant",
    category: "eating",
    keywords: [
      "restaurant",
      "restaurants",
      "resto",
      "restos",
      "brasserie",
      "bistro",
      "bistrot",
      "dejeuner",
      "diner",
      "repas",
      "lunch",
      "dinner",
      "meal",
    ],
  },
  {
    emoji: "☕",
    labelFr: "Café / Salon de thé",
    labelEn: "Coffee shop",
    category: "eating",
    keywords: [
      "cafe",
      "cafes",
      "cafeteria",
      "salon de the",
      "coffee",
      "coffee shop",
      "starbucks",
    ],
  },
  {
    emoji: "🍺",
    labelFr: "Bar / Apéro",
    labelEn: "Bar / Drinks",
    category: "eating",
    keywords: [
      "bar",
      "bars",
      "pub",
      "apero",
      "aperitif",
      "verre",
      "verres",
      "cocktail",
      "cocktails",
      "drinks",
      "biere",
    ],
  },
  {
    emoji: "🍕",
    labelFr: "Pizzeria",
    labelEn: "Pizzeria",
    category: "eating",
    keywords: ["pizzeria", "pizza", "pizzas"],
  },
  {
    emoji: "🍔",
    labelFr: "Fast-food",
    labelEn: "Fast food",
    category: "eating",
    keywords: [
      "fast food",
      "fastfood",
      "burger",
      "burgers",
      "mcdo",
      "mcdonald",
      "mcdonalds",
      "kfc",
      "quick",
    ],
  },
  {
    emoji: "🍣",
    labelFr: "Sushi / Japonais",
    labelEn: "Sushi",
    category: "eating",
    keywords: ["sushi", "sushis", "japonais", "japanese"],
  },
  {
    emoji: "🥙",
    labelFr: "Kebab / Snack",
    labelEn: "Kebab / Snack",
    category: "eating",
    keywords: ["kebab", "kebabs", "snack", "sandwich", "sandwichs", "tacos"],
  },
  {
    emoji: "🍦",
    labelFr: "Glacier",
    labelEn: "Ice cream",
    category: "eating",
    keywords: ["glacier", "glace", "glaces", "ice cream"],
  },
  {
    emoji: "🥡",
    labelFr: "Plats à emporter / Livraison",
    labelEn: "Takeaway / Delivery",
    category: "eating",
    keywords: [
      "emporter",
      "a emporter",
      "livraison repas",
      "deliveroo",
      "uber eats",
      "takeaway",
      "take away",
      "delivery",
    ],
  },

  // Home and bills
  {
    emoji: "🏠",
    labelFr: "Loyer / Logement",
    labelEn: "Rent / Housing",
    category: "home",
    keywords: [
      "loyer",
      "loyers",
      "logement",
      "charges",
      "copropriete",
      "rent",
      "housing",
      "mortgage",
    ],
  },
  {
    emoji: "💡",
    labelFr: "Électricité",
    labelEn: "Electricity",
    category: "home",
    keywords: ["electricite", "edf", "engie", "electricity", "power bill"],
  },
  {
    emoji: "🔥",
    labelFr: "Gaz / Chauffage",
    labelEn: "Gas / Heating",
    category: "home",
    keywords: ["gaz", "chauffage", "fioul", "heating", "heating oil"],
  },
  {
    emoji: "💧",
    labelFr: "Eau",
    labelEn: "Water",
    category: "home",
    keywords: ["eau", "water", "veolia"],
  },
  {
    emoji: "🌐",
    labelFr: "Internet",
    labelEn: "Internet",
    category: "home",
    keywords: ["internet", "wifi", "fibre", "freebox", "livebox", "box"],
  },
  {
    emoji: "📱",
    labelFr: "Téléphone",
    labelEn: "Phone",
    category: "home",
    keywords: ["telephone", "mobile", "forfait", "phone"],
  },
  {
    emoji: "🛡️",
    labelFr: "Assurance",
    labelEn: "Insurance",
    category: "home",
    keywords: ["assurance", "assurances", "mutuelle", "insurance"],
  },
  {
    emoji: "🏛️",
    labelFr: "Impôts / Taxes",
    labelEn: "Taxes",
    category: "home",
    keywords: ["impot", "impots", "taxe", "taxes", "tax"],
  },
  {
    emoji: "🛠️",
    labelFr: "Travaux / Réparation",
    labelEn: "Repairs",
    category: "home",
    keywords: [
      "travaux",
      "reparation",
      "reparations",
      "renovation",
      "plombier",
      "electricien",
      "repair",
      "repairs",
    ],
  },
  {
    emoji: "🧹",
    labelFr: "Ménage",
    labelEn: "Cleaning",
    category: "home",
    keywords: ["menage", "femme de menage", "cleaning"],
  },
  {
    emoji: DEFAULT_EXPENSE_EMOJI,
    labelFr: "Divers / Autre",
    labelEn: "Other",
    category: "home",
    keywords: ["divers", "autre", "autres", "other", "misc", "miscellaneous"],
  },

  // Transport
  {
    emoji: "⛽",
    labelFr: "Essence / Carburant",
    labelEn: "Fuel",
    category: "transport",
    keywords: [
      "essence",
      "carburant",
      "gasoil",
      "diesel",
      "station service",
      "fuel",
      "petrol",
      "gas station",
    ],
  },
  {
    emoji: "🔌",
    labelFr: "Recharge électrique",
    labelEn: "EV charging",
    category: "transport",
    keywords: ["recharge", "borne", "charging", "ev charging"],
  },
  {
    emoji: "🚗",
    labelFr: "Voiture / Garage",
    labelEn: "Car / Garage",
    category: "transport",
    keywords: [
      "voiture",
      "auto",
      "garage",
      "vidange",
      "controle technique",
      "car",
      "location voiture",
    ],
  },
  {
    emoji: "🅿️",
    labelFr: "Parking",
    labelEn: "Parking",
    category: "transport",
    keywords: ["parking", "parkings", "stationnement"],
  },
  {
    emoji: "🛣️",
    labelFr: "Péage",
    labelEn: "Toll",
    category: "transport",
    keywords: ["peage", "peages", "autoroute", "toll"],
  },
  {
    emoji: "🚆",
    labelFr: "Train",
    labelEn: "Train",
    category: "transport",
    keywords: ["train", "trains", "sncf", "tgv", "ter", "ouigo", "rail"],
  },
  {
    emoji: "🚌",
    labelFr: "Transports en commun",
    labelEn: "Public transport",
    category: "transport",
    keywords: [
      "bus",
      "metro",
      "tram",
      "tramway",
      "transport",
      "transports",
      "navigo",
      "ratp",
    ],
  },
  {
    emoji: "🚕",
    labelFr: "Taxi / VTC",
    labelEn: "Taxi",
    category: "transport",
    keywords: ["taxi", "taxis", "uber", "vtc", "bolt", "heetch"],
  },
  {
    emoji: "🚲",
    labelFr: "Vélo",
    labelEn: "Bike",
    category: "transport",
    keywords: ["velo", "velos", "bike", "bicycle"],
  },
  {
    emoji: "✈️",
    labelFr: "Avion",
    labelEn: "Flight",
    category: "transport",
    keywords: ["avion", "vol", "flight", "flights", "airline"],
  },
  {
    emoji: "🏨",
    labelFr: "Hôtel / Hébergement",
    labelEn: "Hotel",
    category: "transport",
    keywords: [
      "hotel",
      "hotels",
      "hebergement",
      "airbnb",
      "auberge",
      "gite",
      "booking",
    ],
  },
  {
    emoji: "🧳",
    labelFr: "Voyage / Vacances",
    labelEn: "Trip / Holidays",
    category: "transport",
    keywords: ["voyage", "voyages", "vacances", "trip", "travel", "holidays"],
  },

  // Leisure
  {
    emoji: "🎬",
    labelFr: "Cinéma",
    labelEn: "Cinema",
    category: "leisure",
    keywords: ["cinema", "film", "films", "movie", "movies"],
  },
  {
    emoji: "📺",
    labelFr: "Streaming / Abonnement",
    labelEn: "Streaming / Subscription",
    category: "leisure",
    keywords: [
      "streaming",
      "abonnement",
      "abonnements",
      "netflix",
      "disney",
      "spotify",
      "subscription",
    ],
  },
  {
    emoji: "🎮",
    labelFr: "Jeux vidéo",
    labelEn: "Video games",
    category: "leisure",
    keywords: [
      "jeu",
      "jeux",
      "jeux video",
      "game",
      "games",
      "steam",
      "playstation",
      "xbox",
      "nintendo",
    ],
  },
  {
    emoji: "🎟️",
    labelFr: "Concert / Spectacle",
    labelEn: "Concert / Show",
    category: "leisure",
    keywords: [
      "concert",
      "concerts",
      "spectacle",
      "theatre",
      "musee",
      "museum",
      "billetterie",
      "ticket",
      "tickets",
      "show",
    ],
  },
  {
    emoji: "🏋️",
    labelFr: "Sport",
    labelEn: "Sport",
    category: "leisure",
    keywords: [
      "sport",
      "sports",
      "salle de sport",
      "gym",
      "fitness",
      "piscine",
      "decathlon",
    ],
  },
  {
    emoji: "📷",
    labelFr: "Photo",
    labelEn: "Photo",
    category: "leisure",
    keywords: ["photo", "photos", "photographie", "camera"],
  },
  {
    emoji: "🎉",
    labelFr: "Soirée / Fête",
    labelEn: "Party",
    category: "leisure",
    keywords: [
      "soiree",
      "fete",
      "anniversaire",
      "party",
      "birthday",
      "celebration",
    ],
  },

  // Health and family
  {
    emoji: "🩺",
    labelFr: "Médecin",
    labelEn: "Doctor",
    category: "health",
    keywords: [
      "medecin",
      "docteur",
      "doctor",
      "consultation",
      "generaliste",
      "kine",
      "kinesitherapeute",
    ],
  },
  {
    emoji: "🦷",
    labelFr: "Dentiste",
    labelEn: "Dentist",
    category: "health",
    keywords: ["dentiste", "dentist", "orthodontiste"],
  },
  {
    emoji: "👓",
    labelFr: "Opticien",
    labelEn: "Optician",
    category: "health",
    keywords: ["opticien", "optique", "lunettes", "optician", "glasses"],
  },
  {
    emoji: "🏥",
    labelFr: "Hôpital / Clinique",
    labelEn: "Hospital",
    category: "health",
    keywords: ["hopital", "clinique", "urgences", "hospital"],
  },
  {
    emoji: "🎒",
    labelFr: "École / Garderie",
    labelEn: "School / Daycare",
    category: "health",
    keywords: [
      "ecole",
      "scolaire",
      "cantine",
      "garderie",
      "creche",
      "school",
      "daycare",
    ],
  },
  {
    emoji: "🍼",
    labelFr: "Bébé",
    labelEn: "Baby",
    category: "health",
    keywords: ["bebe", "bebes", "couches", "baby", "diapers"],
  },
];

/**
 * The emoji of the store or expense label the catalog knows best (French or
 * English, case- and accent-insensitive), or `null` when no keyword matches.
 */
export function matchPlaceEmoji(text: string): string | null {
  return matchKeywordEmoji(text, PLACE_EMOJI_CATALOG);
}

/** The emoji a store gets from its name, 🏪 when the name tells nothing. */
export function guessStoreEmoji(name: string): string {
  return matchPlaceEmoji(name) ?? DEFAULT_STORE_EMOJI;
}

/**
 * The emoji an expense gets from its label, 💸 when the label tells nothing.
 * A label that is the name of one of the group's stores takes the emoji that
 * store shows instead.
 */
export function resolveExpenseEmoji(
  label: string,
  stores: ReadonlyArray<{ name: string; emoji?: string }>,
  /** The emoji of the labels already used, by normalized label. */
  usedLabels?: ReadonlyMap<string, string>,
): string {
  const key = normalizeItemName(label);
  const store = stores.find((s) => normalizeItemName(s.name) === key);
  if (store) {
    return store.emoji ?? guessStoreEmoji(store.name);
  }
  return (
    usedLabels?.get(key) ?? matchPlaceEmoji(label) ?? DEFAULT_EXPENSE_EMOJI
  );
}

/** Catalog entries of the given categories that match a search query. */
export function filterPlaceEmojis(
  query: string,
  categories: ReadonlyArray<PlaceEmojiCategoryId>,
): Array<PlaceEmojiEntry> {
  const normalized = normalizeItemName(query);
  return PLACE_EMOJI_CATALOG.filter((entry) => {
    if (!categories.includes(entry.category)) {
      return false;
    }
    if (!normalized) {
      return true;
    }
    return (
      entry.emoji === query.trim() ||
      normalizeItemName(entry.labelFr).includes(normalized) ||
      normalizeItemName(entry.labelEn).includes(normalized) ||
      entry.keywords.some((keyword) => keyword.includes(normalized))
    );
  });
}
