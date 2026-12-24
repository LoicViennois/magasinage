import { normalizeItemName } from "./itemText";

export type EmojiCategoryId =
  | "produce"
  | "dairy"
  | "bakery"
  | "protein"
  | "pantry"
  | "drinks"
  | "household";

export type EmojiEntry = {
  emoji: string;
  labelFr: string;
  labelEn: string;
  category: EmojiCategoryId;
  /** Normalized French & English keywords matched against item text. */
  keywords: ReadonlyArray<string>;
};

export const DEFAULT_ITEM_EMOJI = "🛒";

export const EMOJI_CATALOG: ReadonlyArray<EmojiEntry> = [
  // Produce
  {
    emoji: "🍎",
    labelFr: "Pomme",
    labelEn: "Apple",
    category: "produce",
    keywords: ["pomme", "pommes", "apple", "apples"],
  },
  {
    emoji: "🍐",
    labelFr: "Poire",
    labelEn: "Pear",
    category: "produce",
    keywords: ["poire", "poires", "pear", "pears"],
  },
  {
    emoji: "🍊",
    labelFr: "Orange / Clémentine",
    labelEn: "Orange / Clementine",
    category: "produce",
    keywords: [
      "orange",
      "oranges",
      "clementine",
      "clementines",
      "mandarine",
      "mandarines",
      "tangerine",
      "pamplemousse",
      "grapefruit",
    ],
  },
  {
    emoji: "🍋",
    labelFr: "Citron",
    labelEn: "Lemon / Lime",
    category: "produce",
    keywords: ["citron", "citrons", "citron vert", "lemon", "lemons", "lime"],
  },
  {
    emoji: "🍌",
    labelFr: "Banane",
    labelEn: "Banana",
    category: "produce",
    keywords: ["banane", "bananes", "banana", "bananas"],
  },
  {
    emoji: "🍉",
    labelFr: "Pastèque",
    labelEn: "Watermelon",
    category: "produce",
    keywords: ["pasteque", "watermelon"],
  },
  {
    emoji: "🍇",
    labelFr: "Raisin",
    labelEn: "Grapes",
    category: "produce",
    keywords: ["raisin", "raisins", "grape", "grapes"],
  },
  {
    emoji: "🍓",
    labelFr: "Fraise / Framboise",
    labelEn: "Strawberry / Berry",
    category: "produce",
    keywords: [
      "fraise",
      "fraises",
      "framboise",
      "framboises",
      "fruits rouges",
      "strawberry",
      "strawberries",
      "raspberry",
      "berries",
    ],
  },
  {
    emoji: "🫐",
    labelFr: "Myrtille",
    labelEn: "Blueberry",
    category: "produce",
    keywords: [
      "myrtille",
      "myrtilles",
      "bleuet",
      "bleuets",
      "mure",
      "mures",
      "cassis",
      "blueberry",
      "blueberries",
      "blackberry",
    ],
  },
  {
    emoji: "🍈",
    labelFr: "Melon",
    labelEn: "Melon",
    category: "produce",
    keywords: ["melon", "melons"],
  },
  {
    emoji: "🍒",
    labelFr: "Cerise",
    labelEn: "Cherry",
    category: "produce",
    keywords: ["cerise", "cerises", "cherry", "cherries"],
  },
  {
    emoji: "🍑",
    labelFr: "Pêche / Abricot",
    labelEn: "Peach / Apricot",
    category: "produce",
    keywords: [
      "peche",
      "peches",
      "nectarine",
      "nectarines",
      "abricot",
      "abricots",
      "prune",
      "prunes",
      "peach",
      "apricot",
      "plum",
    ],
  },
  {
    emoji: "🥭",
    labelFr: "Mangue",
    labelEn: "Mango",
    category: "produce",
    keywords: ["mangue", "mangues", "mango", "mangoes"],
  },
  {
    emoji: "🍍",
    labelFr: "Ananas",
    labelEn: "Pineapple",
    category: "produce",
    keywords: ["ananas", "pineapple"],
  },
  {
    emoji: "🥥",
    labelFr: "Noix de coco",
    labelEn: "Coconut",
    category: "produce",
    keywords: ["noix de coco", "coco", "coconut", "lait de coco"],
  },
  {
    emoji: "🥝",
    labelFr: "Kiwi",
    labelEn: "Kiwi",
    category: "produce",
    keywords: ["kiwi", "kiwis"],
  },
  {
    emoji: "🍅",
    labelFr: "Tomate",
    labelEn: "Tomato",
    category: "produce",
    keywords: [
      "tomate",
      "tomates",
      "tomates cerises",
      "tomato",
      "tomatoes",
      "cherry tomatoes",
    ],
  },
  {
    emoji: "🍆",
    labelFr: "Aubergine",
    labelEn: "Eggplant",
    category: "produce",
    keywords: ["aubergine", "aubergines", "eggplant", "eggplants"],
  },
  {
    emoji: "🥑",
    labelFr: "Avocat",
    labelEn: "Avocado",
    category: "produce",
    keywords: ["avocat", "avocats", "avocado", "avocados", "guacamole"],
  },
  {
    emoji: "🥦",
    labelFr: "Brocoli / Chou-fleur",
    labelEn: "Broccoli / Cauliflower",
    category: "produce",
    keywords: [
      "brocoli",
      "brocolis",
      "chou fleur",
      "chou-fleur",
      "broccoli",
      "cauliflower",
    ],
  },
  {
    emoji: "🥬",
    labelFr: "Salade / Légumes verts",
    labelEn: "Salad / Greens",
    category: "produce",
    keywords: [
      "salade",
      "laitue",
      "epinard",
      "epinards",
      "chou",
      "poireau",
      "poireaux",
      "roquette",
      "mache",
      "endive",
      "endives",
      "blette",
      "celeri",
      "fenouil",
      "artichaut",
      "asperge",
      "asperges",
      "radis",
      "navet",
      "betterave",
      "legume",
      "legumes",
      "lettuce",
      "salad",
      "spinach",
      "kale",
      "cabbage",
      "leek",
      "celery",
      "asparagus",
      "vegetables",
    ],
  },
  {
    emoji: "🥒",
    labelFr: "Concombre / Courgette",
    labelEn: "Cucumber / Zucchini",
    category: "produce",
    keywords: [
      "concombre",
      "concombres",
      "courgette",
      "courgettes",
      "cornichon",
      "cornichons",
      "cucumber",
      "zucchini",
      "pickle",
      "pickles",
    ],
  },
  {
    emoji: "🌶️",
    labelFr: "Piment",
    labelEn: "Chili pepper",
    category: "produce",
    keywords: ["piment", "piments", "chili", "jalapeno", "harissa"],
  },
  {
    emoji: "🫑",
    labelFr: "Poivron",
    labelEn: "Bell pepper",
    category: "produce",
    keywords: ["poivron", "poivrons", "bell pepper", "pepper", "peppers"],
  },
  {
    emoji: "🌽",
    labelFr: "Maïs",
    labelEn: "Corn",
    category: "produce",
    keywords: ["mais", "corn"],
  },
  {
    emoji: "🥕",
    labelFr: "Carotte",
    labelEn: "Carrot",
    category: "produce",
    keywords: ["carotte", "carottes", "carrot", "carrots"],
  },
  {
    emoji: "🫒",
    labelFr: "Olive / Huile d’olive",
    labelEn: "Olive / Olive oil",
    category: "produce",
    keywords: [
      "olive",
      "olives",
      "huile d olive",
      "huile d'olive",
      "huile",
      "olive oil",
      "oil",
      "tapenade",
    ],
  },
  {
    emoji: "🧄",
    labelFr: "Ail",
    labelEn: "Garlic",
    category: "produce",
    keywords: ["ail", "garlic"],
  },
  {
    emoji: "🧅",
    labelFr: "Oignon / Échalote",
    labelEn: "Onion / Shallot",
    category: "produce",
    keywords: [
      "oignon",
      "oignons",
      "echalote",
      "echalotes",
      "ciboulette",
      "onion",
      "onions",
      "shallot",
    ],
  },
  {
    emoji: "🥔",
    labelFr: "Pomme de terre",
    labelEn: "Potato",
    category: "produce",
    keywords: [
      "pomme de terre",
      "pommes de terre",
      "patate",
      "patates",
      "pdt",
      "potato",
      "potatoes",
      "frites",
      "puree",
    ],
  },
  {
    emoji: "🍠",
    labelFr: "Patate douce / Courge",
    labelEn: "Sweet potato / Squash",
    category: "produce",
    keywords: [
      "patate douce",
      "patates douces",
      "potimarron",
      "potiron",
      "butternut",
      "courge",
      "citrouille",
      "sweet potato",
      "squash",
      "pumpkin",
    ],
  },
  {
    emoji: "🍄",
    labelFr: "Champignon",
    labelEn: "Mushroom",
    category: "produce",
    keywords: ["champignon", "champignons", "mushroom", "mushrooms"],
  },
  {
    emoji: "🫛",
    labelFr: "Haricots / Petits pois / Lentilles",
    labelEn: "Beans / Peas / Lentils",
    category: "produce",
    keywords: [
      "petit pois",
      "petits pois",
      "haricot",
      "haricots",
      "haricots verts",
      "lentille",
      "lentilles",
      "pois chiche",
      "pois chiches",
      "feve",
      "feves",
      "edamame",
      "peas",
      "beans",
      "green beans",
      "lentils",
      "chickpeas",
    ],
  },
  {
    emoji: "🥜",
    labelFr: "Noix / Amandes / Cacahuètes",
    labelEn: "Nuts / Peanuts / Almonds",
    category: "produce",
    keywords: [
      "cacahuete",
      "cacahuetes",
      "amande",
      "amandes",
      "noisette",
      "noisettes",
      "noix",
      "pistache",
      "pistaches",
      "cajou",
      "noix de cajou",
      "beurre de cacahuete",
      "peanut",
      "peanuts",
      "peanut butter",
      "almond",
      "almonds",
      "walnut",
      "nuts",
      "cashew",
      "graines",
    ],
  },
  {
    emoji: "🌿",
    labelFr: "Herbes aromatiques",
    labelEn: "Fresh herbs",
    category: "produce",
    keywords: [
      "basilic",
      "persil",
      "coriandre",
      "menthe",
      "thym",
      "romarin",
      "aneth",
      "herbes",
      "basil",
      "parsley",
      "cilantro",
      "mint",
      "thyme",
      "rosemary",
      "herbs",
    ],
  },

  // Dairy & Eggs
  {
    emoji: "🥛",
    labelFr: "Lait / Boisson végétale",
    labelEn: "Milk / Plant milk",
    category: "dairy",
    keywords: [
      "lait",
      "lait entier",
      "lait demi ecreme",
      "lait ecreme",
      "lait d avoine",
      "lait avoine",
      "lait d amande",
      "lait amande",
      "lait de soja",
      "lait soja",
      "boisson soja",
      "boisson avoine",
      "milk",
      "oat milk",
      "soy milk",
      "almond milk",
      "creme fraiche",
      "creme liquide",
      "creme",
      "cream",
    ],
  },
  {
    emoji: "🥚",
    labelFr: "Œufs",
    labelEn: "Eggs",
    category: "dairy",
    keywords: ["oeuf", "oeufs", "egg", "eggs"],
  },
  {
    emoji: "🥣",
    labelFr: "Yaourt / Céréales / Soupe",
    labelEn: "Yogurt / Cereal / Soup",
    category: "dairy",
    keywords: [
      "yaourt",
      "yaourts",
      "yogourt",
      "yogourts",
      "yogurt",
      "soy yogourt",
      "soy yogurt",
      "yaourt soja",
      "yaourt grec",
      "skyr",
      "fromage blanc",
      "petit suisse",
      "compote",
      "cereales",
      "muesli",
      "granola",
      "flocons d avoine",
      "avoine",
      "porridge",
      "soupe",
      "veloute",
      "bouillon",
      "cereal",
      "oats",
      "oatmeal",
      "soup",
    ],
  },
  {
    emoji: "🧀",
    labelFr: "Fromage",
    labelEn: "Cheese",
    category: "dairy",
    keywords: [
      "fromage",
      "fromages",
      "comte",
      "emmental",
      "gruyere",
      "camembert",
      "chevre",
      "mozzarella",
      "parmesan",
      "feta",
      "raclette",
      "brie",
      "roquefort",
      "cheddar",
      "ricotta",
      "mascarpone",
      "burrata",
      "reblochon",
      "cheese",
    ],
  },
  {
    emoji: "🧈",
    labelFr: "Beurre",
    labelEn: "Butter",
    category: "dairy",
    keywords: ["beurre", "margarine", "butter"],
  },
  {
    emoji: "🍦",
    labelFr: "Glace / Sorbet",
    labelEn: "Ice cream / Sorbet",
    category: "dairy",
    keywords: ["glace", "glaces", "sorbet", "ice cream", "gelato"],
  },

  // Bakery & Grains
  {
    emoji: "🍞",
    labelFr: "Pain",
    labelEn: "Bread",
    category: "bakery",
    keywords: [
      "pain",
      "pains",
      "pain de mie",
      "pain complet",
      "brioche",
      "toast",
      "biscotte",
      "biscottes",
      "bread",
    ],
  },
  {
    emoji: "🥖",
    labelFr: "Baguette",
    labelEn: "Baguette",
    category: "bakery",
    keywords: ["baguette", "baguettes", "ficelle"],
  },
  {
    emoji: "🥐",
    labelFr: "Croissant / Viennoiserie",
    labelEn: "Croissant / Pastry",
    category: "bakery",
    keywords: [
      "croissant",
      "croissants",
      "pain au chocolat",
      "chocolatine",
      "viennoiserie",
      "pain aux raisins",
      "pastry",
    ],
  },
  {
    emoji: "🥯",
    labelFr: "Bagel",
    labelEn: "Bagel",
    category: "bakery",
    keywords: ["bagel", "bagels"],
  },
  {
    emoji: "🫓",
    labelFr: "Tortilla / Wrap / Galette",
    labelEn: "Tortilla / Flatbread",
    category: "bakery",
    keywords: [
      "tortilla",
      "tortillas",
      "wrap",
      "wraps",
      "pita",
      "naan",
      "galette",
      "galettes",
      "pate feuilletee",
      "pate brisee",
      "pate a pizza",
    ],
  },
  {
    emoji: "🥞",
    labelFr: "Crêpe / Pancake",
    labelEn: "Crepe / Pancake",
    category: "bakery",
    keywords: ["crepe", "crepes", "pancake", "pancakes"],
  },
  {
    emoji: "🧇",
    labelFr: "Gaufre",
    labelEn: "Waffle",
    category: "bakery",
    keywords: ["gaufre", "gaufres", "waffle", "waffles"],
  },
  {
    emoji: "🍝",
    labelFr: "Pâtes",
    labelEn: "Pasta",
    category: "bakery",
    keywords: [
      "pates",
      "pate",
      "spaghetti",
      "spaghettis",
      "coquillette",
      "coquillettes",
      "tagliatelle",
      "tagliatelles",
      "penne",
      "fusilli",
      "macaroni",
      "lasagne",
      "lasagnes",
      "gnocchi",
      "gnocchis",
      "nouille",
      "nouilles",
      "ravioli",
      "raviolis",
      "pasta",
      "noodles",
    ],
  },
  {
    emoji: "🍚",
    labelFr: "Riz",
    labelEn: "Rice",
    category: "bakery",
    keywords: ["riz", "riz basmati", "risotto", "rice"],
  },
  {
    emoji: "🌾",
    labelFr: "Farine / Semoule / Quinoa",
    labelEn: "Flour / Grains",
    category: "bakery",
    keywords: [
      "farine",
      "semoule",
      "couscous",
      "quinoa",
      "boulgour",
      "ble",
      "polenta",
      "maizena",
      "levure",
      "flour",
      "yeast",
    ],
  },

  // Meat, Fish & Protein
  {
    emoji: "🥩",
    labelFr: "Viande / Bœuf",
    labelEn: "Meat / Beef",
    category: "protein",
    keywords: [
      "viande",
      "boeuf",
      "steak",
      "steaks",
      "steak hache",
      "viande hachee",
      "roti",
      "entrecote",
      "bavette",
      "veau",
      "agneau",
      "beef",
      "meat",
      "ground beef",
    ],
  },
  {
    emoji: "🍗",
    labelFr: "Poulet / Volaille",
    labelEn: "Chicken / Poultry",
    category: "protein",
    keywords: [
      "poulet",
      "blanc de poulet",
      "filet de poulet",
      "dinde",
      "escalope",
      "canard",
      "volaille",
      "nuggets",
      "chicken",
      "turkey",
      "duck",
    ],
  },
  {
    emoji: "🥓",
    labelFr: "Jambon / Bacon / Lardons",
    labelEn: "Ham / Bacon / Cold cuts",
    category: "protein",
    keywords: [
      "jambon",
      "bacon",
      "lardon",
      "lardons",
      "charcuterie",
      "saucisson",
      "chorizo",
      "porc",
      "cotes de porc",
      "pate",
      "rillettes",
      "ham",
      "pork",
      "salami",
    ],
  },
  {
    emoji: "🌭",
    labelFr: "Saucisse / Merguez",
    labelEn: "Sausage",
    category: "protein",
    keywords: [
      "saucisse",
      "saucisses",
      "merguez",
      "chipolata",
      "chipolatas",
      "knacki",
      "hot dog",
      "sausage",
      "sausages",
    ],
  },
  {
    emoji: "🐟",
    labelFr: "Poisson / Saumon / Thon",
    labelEn: "Fish / Salmon / Tuna",
    category: "protein",
    keywords: [
      "poisson",
      "saumon",
      "thon",
      "cabillaud",
      "colin",
      "sardine",
      "sardines",
      "maquereau",
      "truite",
      "dorade",
      "bar",
      "lieu",
      "surimi",
      "fish",
      "salmon",
      "tuna",
      "cod",
    ],
  },
  {
    emoji: "🦐",
    labelFr: "Crevettes / Fruits de mer",
    labelEn: "Shrimp / Seafood",
    category: "protein",
    keywords: [
      "crevette",
      "crevettes",
      "gambas",
      "fruits de mer",
      "moule",
      "moules",
      "huitre",
      "huitres",
      "calamar",
      "shrimp",
      "prawns",
      "seafood",
    ],
  },
  {
    emoji: "🧆",
    labelFr: "Tofu / Houmous / Falafel",
    labelEn: "Tofu / Hummus / Falafel",
    category: "protein",
    keywords: [
      "tofu",
      "tempeh",
      "seitan",
      "falafel",
      "houmous",
      "hummus",
      "proteine vegetale",
    ],
  },

  // Pantry, Condiments & Treats
  {
    emoji: "🥫",
    labelFr: "Conserve / Sauce tomate",
    labelEn: "Canned goods / Tomato sauce",
    category: "pantry",
    keywords: [
      "conserve",
      "conserves",
      "sauce tomate",
      "coulis",
      "concentre de tomate",
      "tomates pelees",
      "ratatouille",
      "pesto",
      "sauce",
      "tomato sauce",
      "canned",
    ],
  },
  {
    emoji: "🫙",
    labelFr: "Moutarde / Mayonnaise / Condiments",
    labelEn: "Mustard / Mayo / Condiments",
    category: "pantry",
    keywords: [
      "moutarde",
      "mayonnaise",
      "mayo",
      "ketchup",
      "vinaigre",
      "vinaigrette",
      "sauce soja",
      "bocal",
      "mustard",
      "vinegar",
      "soy sauce",
    ],
  },
  {
    emoji: "🧂",
    labelFr: "Sel / Poivre / Épices",
    labelEn: "Salt / Pepper / Spices",
    category: "pantry",
    keywords: [
      "sel",
      "poivre",
      "epice",
      "epices",
      "curry",
      "paprika",
      "cumin",
      "curcuma",
      "cannelle",
      "muscade",
      "herbes de provence",
      "salt",
      "black pepper",
      "spices",
    ],
  },
  {
    emoji: "🍯",
    labelFr: "Miel / Confiture / Sucre",
    labelEn: "Honey / Jam / Spread",
    category: "pantry",
    keywords: [
      "miel",
      "confiture",
      "sirop d erable",
      "sirop d'erable",
      "pate a tartiner",
      "nutella",
      "sucre",
      "cassonade",
      "honey",
      "jam",
      "maple syrup",
      "sugar",
    ],
  },
  {
    emoji: "🍫",
    labelFr: "Chocolat",
    labelEn: "Chocolate",
    category: "pantry",
    keywords: ["chocolat", "cacao", "chocolate", "cocoa"],
  },
  {
    emoji: "🍪",
    labelFr: "Biscuits / Gâteaux",
    labelEn: "Cookies / Biscuits",
    category: "pantry",
    keywords: [
      "biscuit",
      "biscuits",
      "cookie",
      "cookies",
      "gateau",
      "gateaux",
      "madeleine",
      "madeleines",
      "sable",
      "sables",
      "gouter",
      "cake",
    ],
  },
  {
    emoji: "🍰",
    labelFr: "Tarte / Pâtisserie",
    labelEn: "Tart / Cake",
    category: "pantry",
    keywords: ["tarte", "patisserie", "dessert", "flan", "mousse", "pie"],
  },
  {
    emoji: "🍿",
    labelFr: "Chips / Apéritif",
    labelEn: "Chips / Snacks",
    category: "pantry",
    keywords: [
      "chips",
      "popcorn",
      "aperitif",
      "apero",
      "crackers",
      "bretzel",
      "biscuits apero",
      "snacks",
    ],
  },
  {
    emoji: "🍬",
    labelFr: "Bonbons",
    labelEn: "Candy",
    category: "pantry",
    keywords: ["bonbon", "bonbons", "confiserie", "candy", "sweets"],
  },
  {
    emoji: "🍕",
    labelFr: "Pizza / Quiche",
    labelEn: "Pizza / Quiche",
    category: "pantry",
    keywords: ["pizza", "pizzas", "quiche", "tarte salee"],
  },

  // Drinks
  {
    emoji: "☕",
    labelFr: "Café",
    labelEn: "Coffee",
    category: "drinks",
    keywords: [
      "cafe",
      "expresso",
      "espresso",
      "nespresso",
      "dosette",
      "dosettes",
      "capsule",
      "capsules",
      "coffee",
    ],
  },
  {
    emoji: "🍵",
    labelFr: "Thé / Tisane",
    labelEn: "Tea / Herbal tea",
    category: "drinks",
    keywords: ["the", "tisane", "infusion", "matcha", "tea", "green tea"],
  },
  {
    emoji: "💧",
    labelFr: "Eau",
    labelEn: "Water",
    category: "drinks",
    keywords: [
      "eau",
      "eau petillante",
      "eau gazeuse",
      "eau minerale",
      "water",
      "sparkling water",
    ],
  },
  {
    emoji: "🧃",
    labelFr: "Jus de fruits",
    labelEn: "Fruit juice",
    category: "drinks",
    keywords: [
      "jus",
      "jus d orange",
      "jus d'orange",
      "jus de pomme",
      "smoothie",
      "nectar",
      "sirop",
      "juice",
      "orange juice",
      "apple juice",
    ],
  },
  {
    emoji: "🥤",
    labelFr: "Soda / Boisson fraîche",
    labelEn: "Soda / Soft drink",
    category: "drinks",
    keywords: [
      "soda",
      "cola",
      "coca",
      "limonade",
      "ice tea",
      "schweppes",
      "orangina",
      "kombucha",
      "boisson",
      "soft drink",
    ],
  },
  {
    emoji: "🍺",
    labelFr: "Bière",
    labelEn: "Beer",
    category: "drinks",
    keywords: ["biere", "bieres", "beer", "beers"],
  },
  {
    emoji: "🍷",
    labelFr: "Vin",
    labelEn: "Wine",
    category: "drinks",
    keywords: [
      "vin",
      "vin rouge",
      "vin blanc",
      "rose",
      "wine",
      "red wine",
      "white wine",
    ],
  },
  {
    emoji: "🍾",
    labelFr: "Champagne / Cidre",
    labelEn: "Champagne / Cider",
    category: "drinks",
    keywords: ["champagne", "cidre", "prosecco", "cremant", "cider"],
  },

  // Household & Personal Care
  {
    emoji: "🧻",
    labelFr: "Papier toilette / Essuie-tout",
    labelEn: "Toilet paper / Paper towels",
    category: "household",
    keywords: [
      "papier toilette",
      "pq",
      "essuie tout",
      "essuie-tout",
      "sopalin",
      "mouchoir",
      "mouchoirs",
      "serviette en papier",
      "toilet paper",
      "paper towel",
      "tissues",
    ],
  },
  {
    emoji: "🧼",
    labelFr: "Savon / Shampoing / Douche",
    labelEn: "Soap / Shampoo",
    category: "household",
    keywords: [
      "savon",
      "gel douche",
      "shampoing",
      "shampooing",
      "apres shampoing",
      "soap",
      "shampoo",
      "body wash",
    ],
  },
  {
    emoji: "🪥",
    labelFr: "Dentifrice / Brosse à dents",
    labelEn: "Toothpaste / Toothbrush",
    category: "household",
    keywords: [
      "dentifrice",
      "brosse a dents",
      "fil dentaire",
      "bain de bouche",
      "toothpaste",
      "toothbrush",
    ],
  },
  {
    emoji: "🧽",
    labelFr: "Éponge / Vaisselle",
    labelEn: "Sponge / Dish soap",
    category: "household",
    keywords: [
      "eponge",
      "eponges",
      "liquide vaisselle",
      "vaisselle",
      "lave vaisselle",
      "tablettes lave vaisselle",
      "pastilles lave vaisselle",
      "sponge",
      "dish soap",
      "dishwasher",
    ],
  },
  {
    emoji: "🧺",
    labelFr: "Lessive / Linge",
    labelEn: "Laundry detergent",
    category: "household",
    keywords: [
      "lessive",
      "adoucissant",
      "detergent",
      "laundry",
      "linge",
      "detachant",
    ],
  },
  {
    emoji: "🧹",
    labelFr: "Ménage / Sacs poubelle",
    labelEn: "Cleaning / Trash bags",
    category: "household",
    keywords: [
      "menage",
      "nettoyant",
      "javel",
      "vinaigre blanc",
      "sac poubelle",
      "sacs poubelle",
      "poubelle",
      "balai",
      "serpilliere",
      "papier aluminium",
      "film alimentaire",
      "papier cuisson",
      "trash bag",
      "garbage bag",
      "cleaning",
      "foil",
    ],
  },
  {
    emoji: "🧴",
    labelFr: "Crème / Déodorant / Soin",
    labelEn: "Lotion / Deodorant",
    category: "household",
    keywords: [
      "deodorant",
      "creme solaire",
      "creme hydratante",
      "lotion",
      "coton",
      "disques coton",
      "sunscreen",
    ],
  },
  {
    emoji: "🩹",
    labelFr: "Pharmacie / Pansements",
    labelEn: "Pharmacy / Bandages",
    category: "household",
    keywords: [
      "pansement",
      "pansements",
      "pharmacie",
      "medicament",
      "paracetamol",
      "doliprane",
      "ibuprofene",
      "bandage",
      "medicine",
    ],
  },
  {
    emoji: "🔋",
    labelFr: "Piles / Batterie",
    labelEn: "Batteries",
    category: "household",
    keywords: ["pile", "piles", "batterie", "battery", "batteries"],
  },
  {
    emoji: "💡",
    labelFr: "Ampoule",
    labelEn: "Light bulb",
    category: "household",
    keywords: ["ampoule", "ampoules", "lightbulb", "bulb"],
  },
  {
    emoji: "🕯️",
    labelFr: "Bougie / Allumettes",
    labelEn: "Candle",
    category: "household",
    keywords: ["bougie", "bougies", "allumettes", "candle", "candles"],
  },
  {
    emoji: "🍼",
    labelFr: "Bébé / Couches",
    labelEn: "Baby / Diapers",
    category: "household",
    keywords: [
      "couche",
      "couches",
      "lingette",
      "lingettes",
      "bebe",
      "biberon",
      "lait infantile",
      "diaper",
      "diapers",
      "wipes",
      "baby",
    ],
  },
  {
    emoji: "🐾",
    labelFr: "Animaux / Croquettes",
    labelEn: "Pets / Pet food",
    category: "household",
    keywords: [
      "croquette",
      "croquettes",
      "litiere",
      "chat",
      "chien",
      "patee",
      "pet food",
      "cat food",
      "dog food",
      "cat litter",
    ],
  },
  {
    emoji: "🪴",
    labelFr: "Plante / Fleurs",
    labelEn: "Plant / Flowers",
    category: "household",
    keywords: [
      "fleur",
      "fleurs",
      "plante",
      "plantes",
      "terreau",
      "flower",
      "flowers",
      "plant",
    ],
  },
  {
    emoji: "✏️",
    labelFr: "Papeterie / Stylos",
    labelEn: "Stationery / Pens",
    category: "household",
    keywords: [
      "stylo",
      "stylos",
      "crayon",
      "cahier",
      "papier",
      "enveloppe",
      "scotch",
      "colle",
      "pen",
      "pens",
      "notebook",
      "tape",
    ],
  },
  {
    emoji: "🛒",
    labelFr: "Autre article",
    labelEn: "Other item",
    category: "household",
    keywords: ["autre", "courses", "sac", "other"],
  },
];

export type DefaultCatalogItem = {
  normalizedText: string;
  label: string;
  labelEn: string;
  emoji: string;
  category: EmojiCategoryId;
  keywords: ReadonlyArray<string>;
};

function singularize(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 4 && word.endsWith("es") && !word.endsWith("tes")) {
    return word.slice(0, -1);
  }
  if (word.length > 3 && (word.endsWith("s") || word.endsWith("x"))) {
    return word.slice(0, -1);
  }
  return word;
}

function stripTrailingPlural(word: string): string {
  if (word.length > 3 && (word.endsWith("s") || word.endsWith("x"))) {
    return word.slice(0, -1);
  }
  return word;
}

/**
 * Returns normalized singularized key variants for matching singular/plural
 * pairs in both French (`parapluies` -> `parapluie`, `lunettes` -> `lunette`)
 * and English (`berries` -> `berry`, `cookies` -> `cookie`).
 */
export function singularKeyVariants(normalizedText: string): Array<string> {
  const cleaned = normalizedText
    .replace(/['’\-_/.,()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) {
    return [];
  }
  const words = cleaned.split(" ").filter(Boolean);
  const variants = new Set<string>([
    words.map(stripTrailingPlural).join(" "),
    words.map(singularize).join(" "),
  ]);
  variants.delete(normalizedText);
  return [...variants].filter(Boolean);
}

/**
 * Returns true when two item labels match the same normalized or singularized
 * emoji catalog key (e.g. "lunettes" and "lunette", "parapluies" and "parapluie").
 */
export function sharesOverrideKey(a: string, b: string): boolean {
  const normA = normalizeItemName(a);
  const normB = normalizeItemName(b);
  if (normA === normB) {
    return true;
  }
  const keysA = new Set([normA, ...singularKeyVariants(normA)]);
  if (keysA.has(normB)) {
    return true;
  }
  return singularKeyVariants(normB).some((key) => keysA.has(key));
}

/**
 * Picks the emoji of the catalog entry whose keyword is closest to a label
 * (French or English, case- and accent-insensitive), or `null` when no
 * keyword matches. Shared by the item and the store/expense catalogs.
 */
export function matchKeywordEmoji(
  text: string,
  entries: ReadonlyArray<{ emoji: string; keywords: ReadonlyArray<string> }>,
): string | null {
  const normalized = normalizeItemName(text)
    .replace(/['’\-_/.,()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) {
    return null;
  }

  const words = normalized.split(" ");
  const singularWords = words.map(singularize);
  const singularPhrase = singularWords.join(" ");

  let bestEmoji: string | null = null;
  let bestScore = 0;

  for (const entry of entries) {
    for (const rawKeyword of entry.keywords) {
      const keyword = rawKeyword
        .replace(/['’\-_/.,()]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const keywordWords = keyword.split(" ");
      let score = 0;

      if (normalized === keyword || singularPhrase === keyword) {
        score = 1000 + keyword.length;
      } else if (
        keywordWords.length > 1 &&
        (normalized.includes(keyword) || singularPhrase.includes(keyword))
      ) {
        // Multi-word phrase match (e.g. "pomme de terre", "pain au chocolat", "sauce tomate")
        score = 600 + keyword.length * 5;
      } else if (keywordWords.length === 1) {
        const kwSingular = singularize(keyword);
        if (words.includes(keyword) || singularWords.includes(kwSingular)) {
          // Exact token match; prefer earlier/head words (e.g. "yaourt" in "yaourt soja")
          const pos = words.findIndex(
            (w, idx) => w === keyword || singularWords[idx] === kwSingular,
          );
          const positionBonus = pos === 0 ? 40 : 0;
          score = 300 + keyword.length * 3 + positionBonus;
        } else if (
          keyword.length >= 4 &&
          words.some((w) => w.startsWith(keyword) || keyword.startsWith(w))
        ) {
          const matchedWord = words.find(
            (w) =>
              w.length >= 4 && (w.startsWith(keyword) || keyword.startsWith(w)),
          );
          if (matchedWord) {
            score = 100 + Math.min(matchedWord.length, keyword.length);
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestEmoji = entry.emoji;
      }
    }
  }

  return bestEmoji;
}

const MATCHABLE_ITEM_ENTRIES = EMOJI_CATALOG.filter(
  (entry) => entry.emoji !== DEFAULT_ITEM_EMOJI,
);

/**
 * Picks the closest matching default emoji for a grocery/household item label
 * (French or English, case- and accent-insensitive), or returns `null` when
 * no catalog keyword matches.
 */
export function matchDefaultEmoji(text: string): string | null {
  return matchKeywordEmoji(text, MATCHABLE_ITEM_ENTRIES);
}

/**
 * Picks the closest matching emoji for a grocery/household item label
 * (French or English, case- and accent-insensitive). Falls back to 🛒.
 */
export function guessItemEmoji(text: string): string {
  return matchDefaultEmoji(text) ?? DEFAULT_ITEM_EMOJI;
}

/**
 * Looks up a custom emoji override for an item text, checking the exact
 * normalized label first and falling back to its singularized variants.
 */
export function lookupOverrideEmoji(
  text: string,
  overridesByKey: ReadonlyMap<string, string>,
): string | undefined {
  const normalized = normalizeItemName(text);
  const exact = overridesByKey.get(normalized);
  if (exact !== undefined) {
    return exact;
  }
  for (const variant of singularKeyVariants(normalized)) {
    const match = overridesByKey.get(variant);
    if (match !== undefined) {
      return match;
    }
  }
  return undefined;
}

/**
 * Builds a lookup map from custom emoji overrides where exact keys take
 * priority and singularized variants act as fallbacks.
 */
export function buildOverrideMap(
  overrides: ReadonlyArray<{ normalizedText: string; emoji: string }>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of overrides) {
    map.set(row.normalizedText, row.emoji);
  }
  for (const row of overrides) {
    for (const variant of singularKeyVariants(row.normalizedText)) {
      if (!map.has(variant)) {
        map.set(variant, row.emoji);
      }
    }
  }
  return map;
}

/**
 * Deduplicated, alphabetically sorted list of default catalog items built from
 * `EMOJI_CATALOG`, splitting composite labels like `"Orange / Clémentine"`.
 */
export const DEFAULT_CATALOG_ITEMS: ReadonlyArray<DefaultCatalogItem> = (() => {
  const seen = new Set<string>();
  const items: Array<DefaultCatalogItem> = [];
  for (const entry of EMOJI_CATALOG) {
    if (entry.emoji === DEFAULT_ITEM_EMOJI) {
      continue;
    }
    const labelsFr = entry.labelFr
      .split(" / ")
      .map((part) => part.trim())
      .filter(Boolean);
    const labelsEn = entry.labelEn
      .split(" / ")
      .map((part) => part.trim())
      .filter(Boolean);
    for (const [idx, label] of labelsFr.entries()) {
      const normalizedText = normalizeItemName(label);
      if (!normalizedText || seen.has(normalizedText)) {
        continue;
      }
      seen.add(normalizedText);
      items.push({
        normalizedText,
        label,
        labelEn: labelsEn[idx] ?? entry.labelEn,
        emoji: entry.emoji,
        category: entry.category,
        keywords: entry.keywords,
      });
    }
  }
  return items.sort((a, b) => a.label.localeCompare(b.label, "fr"));
})();

/** Filters the emoji picker catalog by a French or English search query. */
export function filterEmojiCatalog(query: string): Array<EmojiEntry> {
  const normalized = normalizeItemName(query);
  if (!normalized) {
    return [...EMOJI_CATALOG];
  }
  return EMOJI_CATALOG.filter((entry) => {
    if (entry.emoji === query.trim()) {
      return true;
    }
    if (
      normalizeItemName(entry.labelFr).includes(normalized) ||
      normalizeItemName(entry.labelEn).includes(normalized)
    ) {
      return true;
    }
    return entry.keywords.some((kw) => kw.includes(normalized));
  });
}

/** The emoji an item label shows in a group, given the group's choices. */
export function resolveDisplayEmoji(
  text: string,
  groupEmojis: ReadonlyMap<string, string>,
): string {
  return (
    lookupOverrideEmoji(text, groupEmojis) ??
    matchDefaultEmoji(text) ??
    DEFAULT_ITEM_EMOJI
  );
}
