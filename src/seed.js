/**
 * Seed data for Saffron & Hearth restaurant.
 */

export const SEATING_ZONES = [
  { id: 'main', name: 'Main Dining Room', capacityPerSlot: 24, description: 'Warm oak tables beside the open wood hearth' },
  { id: 'counter', name: "Chef's Counter", capacityPerSlot: 8, description: 'Front-row seats watching the wood-fired grill & plating' },
  { id: 'patio', name: 'Olive Garden Patio', capacityPerSlot: 16, description: 'Heated lantern-lit courtyard under olive trees' },
  { id: 'booth', name: 'Velvet Corner Booth', capacityPerSlot: 12, description: 'Intimate curved booths for celebrations & groups' }
];

export const TIME_SLOTS = [
  '17:00', '17:30', '18:00', '18:30', '19:00',
  '19:30', '20:00', '20:30', '21:00', '21:30'
];

export const PROMO_CODES = {
  HEARTH10: { code: 'HEARTH10', discountPercent: 10, minSubtotal: 0, label: '10% off your entire order' },
  WELCOME15: { code: 'WELCOME15', discountPercent: 15, minSubtotal: 40, label: '15% off orders $40+' },
  DATE5: { code: 'DATE5', discountFixed: 5, minSubtotal: 25, label: '$5 off orders $25+' }
};

export const INITIAL_MENU = [
  {
    id: 'burrata-figs',
    name: 'Heirloom Burrata & Charred Figs',
    category: 'Starters',
    price: 17.50,
    description: 'Creamy Pugliese burrata over roasted black mission figs, pistachio dukkah, basil oil, and blistered hearth sourdough.',
    image: '/images/dish-burrata.jpg',
    dietary: ['V'],
    prepMinutes: 10,
    calories: 460,
    allergens: ['Dairy', 'Tree Nuts', 'Wheat'],
    featured: true,
    popular: 96,
    inStock: true,
    addons: [
      { id: 'gf-bread', name: 'Swap for Gluten-Free Seeded Toast', price: 2.50 },
      { id: 'prosciutto-add', name: 'Add 24-Month Prosciutto di Parma', price: 5.50 }
    ]
  },
  {
    id: 'whipped-ricotta',
    name: 'Smoked Ricotta & Hot Honey Dip',
    category: 'Starters',
    price: 14.00,
    description: 'Whipped lemon-thyme sheep milk ricotta finished with wildflower chili honey, toasted pine nuts, and warm flatbread.',
    image: '/images/dish-flatbread.jpg',
    dietary: ['V', 'Spicy'],
    prepMinutes: 8,
    calories: 410,
    allergens: ['Dairy', 'Tree Nuts', 'Wheat'],
    featured: false,
    popular: 84,
    inStock: true,
    addons: [
      { id: 'extra-flatbread', name: 'Extra Charred Flatbread', price: 3.50 }
    ]
  },
  {
    id: 'hearth-lamb',
    name: 'Wood-Fired Herb-Crusted Lamb Chops',
    category: 'Wood-Fired Mains',
    price: 36.00,
    description: 'Pasture-raised double lamb chops seared over white oak embers, smoked eggplant puree, pomegranate molasses, and charred heirloom carrots.',
    image: '/images/dish-lamb.jpg',
    dietary: ['GF'],
    prepMinutes: 22,
    calories: 740,
    allergens: [],
    featured: true,
    popular: 98,
    inStock: true,
    addons: [
      { id: 'temp-mr', name: 'Cook: Medium Rare (Chef Recommended)', price: 0 },
      { id: 'temp-m', name: 'Cook: Medium', price: 0 },
      { id: 'extra-jus', name: 'Extra Rosemary Marrow Jus', price: 3.00 }
    ]
  },
  {
    id: 'crispy-seabass',
    name: 'Ember-Roasted Mediterranean Sea Bass',
    category: 'Wood-Fired Mains',
    price: 33.50,
    description: 'Line-caught branzino fillet with blistered cherry tomatoes, braised fennel bulb, charred Meyer lemon, and bright herb salsa verde.',
    image: '/images/dish-seabass.jpg',
    dietary: ['GF'],
    prepMinutes: 18,
    calories: 540,
    allergens: ['Fish'],
    featured: true,
    popular: 94,
    inStock: true,
    addons: [
      { id: 'capers-olives', name: 'Add Castelvetrano Olive & Caper Tapenade', price: 3.00 }
    ]
  },
  {
    id: 'charred-cauliflower',
    name: 'Saffron-Glazed Hearth Cauliflower Steak',
    category: 'Wood-Fired Mains',
    price: 24.00,
    description: 'Whole-roasted cauliflower caramelized in saffron harissa butter over tahini hummus, crispy chickpeas, and herb gremolata.',
    image: '/images/hero-spread.jpg',
    dietary: ['VG', 'GF', 'Spicy'],
    prepMinutes: 18,
    calories: 480,
    allergens: ['Sesame'],
    featured: false,
    popular: 82,
    inStock: true,
    addons: [
      { id: 'halloumi-add', name: 'Add Grilled Halloumi Cheese', price: 5.00 }
    ]
  },
  {
    id: 'saffron-tagliatelle',
    name: 'Handmade Saffron & Wild Mushroom Tagliatelle',
    category: 'Handmade Pasta',
    price: 27.50,
    description: 'Silky saffron-infused egg ribbons tossed with wood-roasted chanterelles, cultured truffle butter, thyme, and 24-month Parmigiano.',
    image: '/images/dish-pasta.jpg',
    dietary: ['V'],
    prepMinutes: 15,
    calories: 650,
    allergens: ['Wheat', 'Eggs', 'Dairy'],
    featured: true,
    popular: 97,
    inStock: true,
    addons: [
      { id: 'black-truffle', name: 'Fresh Shaved Black Winter Truffle', price: 9.00 },
      { id: 'gf-pasta', name: 'Substitute Gluten-Free Chickpea Pasta', price: 2.50 }
    ]
  },
  {
    id: 'spicy-nduja-rigatoni',
    name: 'Calabrian Chili & Smoked Tomato Rigatoni',
    category: 'Handmade Pasta',
    price: 25.00,
    description: 'Bronze-die rigatoni folded into slow-charred San Marzano tomato sauce, Calabrian chili crisp, sweet basil, and aged pecorino.',
    image: '/images/dish-pasta.jpg',
    dietary: ['V', 'Spicy'],
    prepMinutes: 14,
    calories: 610,
    allergens: ['Wheat', 'Dairy'],
    featured: false,
    popular: 89,
    inStock: true,
    addons: [
      { id: 'burrata-top', name: 'Top with Half Fresh Burrata', price: 5.50 }
    ]
  },
  {
    id: 'prosciutto-fig-flatbread',
    name: 'Prosciutto, Fig & Hot Honey Flatbread',
    category: 'Flatbreads',
    price: 21.00,
    description: '48-hour fermented sourdough baked at 850°F with fior di latte mozzarella, prosciutto di Parma, black figs, wild arugula, and chili honey.',
    image: '/images/dish-flatbread.jpg',
    dietary: ['Spicy'],
    prepMinutes: 12,
    calories: 690,
    allergens: ['Wheat', 'Dairy'],
    featured: true,
    popular: 95,
    inStock: true,
    addons: [
      { id: 'vegan-cheese', name: 'Make Vegetarian (Omit Prosciutto)', price: 0 },
      { id: 'extra-honey', name: 'Side of Calabrian Hot Honey', price: 1.75 }
    ]
  },
  {
    id: 'wild-herb-flatbread',
    name: 'Za\'atar & Blistered Garlic Hearth Bread',
    category: 'Flatbreads',
    price: 13.50,
    description: 'Wood-blistered sourdough brushed with cold-pressed olive oil, wild mountain za\'atar, roasted garlic confit, and flaky sea salt.',
    image: '/images/hero-spread.jpg',
    dietary: ['VG'],
    prepMinutes: 9,
    calories: 380,
    allergens: ['Wheat', 'Sesame'],
    featured: false,
    popular: 87,
    inStock: true,
    addons: [
      { id: 'labneh-side', name: 'Add Whipped Labneh Dip', price: 4.00 }
    ]
  },
  {
    id: 'basque-cheesecake',
    name: 'Burnt Basque Saffron Cheesecake',
    category: 'Desserts',
    price: 14.50,
    description: 'Caramelized custard-center cheesecake infused with Spanish saffron and Madagascar vanilla, served with roasted figs and blackberry compote.',
    image: '/images/dish-dessert.svg',
    dietary: ['V', 'GF'],
    prepMinutes: 6,
    calories: 520,
    allergens: ['Dairy', 'Eggs'],
    featured: true,
    popular: 93,
    inStock: true,
    addons: [
      { id: 'pistachio-gelato', name: 'Add Scoop of Bronte Pistachio Gelato', price: 4.50 }
    ]
  },
  {
    id: 'blood-orange-negroni',
    name: 'Smoked Blood Orange & Rosemary Negroni',
    category: 'Craft Drinks',
    price: 16.00,
    description: 'Small-batch botanical gin, Campari, sweet vermouth, and charred Sicilian blood orange stirred over a hand-cut sphere with rosemary smoke.',
    image: '/images/dish-cocktail.jpg',
    dietary: ['VG', 'GF'],
    prepMinutes: 5,
    calories: 190,
    allergens: [],
    featured: true,
    popular: 91,
    inStock: true,
    addons: [
      { id: 'zero-proof', name: 'Make Zero-Proof Botanical Spritz', price: -3.00 }
    ]
  },
  {
    id: 'pomegranate-spritz',
    name: 'Sparkling Pomegranate & Thyme Spritz (Zero-Proof)',
    category: 'Craft Drinks',
    price: 11.00,
    description: 'Cold-pressed pomegranate juice, house-made Meyer lemon shrub, garden thyme syrup, and crisp sparkling mineral water.',
    image: '/images/dish-cocktail.jpg',
    dietary: ['VG', 'GF'],
    prepMinutes: 4,
    calories: 95,
    allergens: [],
    featured: false,
    popular: 85,
    inStock: true,
    addons: [
      { id: 'extra-citrus', name: 'Add Ginger-Turmeric Boost', price: 1.50 }
    ]
  }
];

export const INITIAL_REVIEWS = [
  {
    id: 'rev-1',
    author: 'Elena Vance',
    rating: 5,
    favoriteDish: 'Wood-Fired Herb-Crusted Lamb Chops',
    comment: 'The smoked eggplant puree under those lamb chops is unforgettable. We sat at the Chef\'s Counter and watched every flatbread pull out of the oak oven.',
    createdAt: '2026-11-18T19:45:00.000Z'
  },
  {
    id: 'rev-2',
    author: 'Marcus Thorne',
    rating: 5,
    favoriteDish: 'Handmade Saffron & Wild Mushroom Tagliatelle',
    comment: 'Ordered delivery twice this month and dined in on Friday. Packaging keeps the pasta piping hot, and the Burnt Basque cheesecake travels like a dream.',
    createdAt: '2026-11-22T21:10:00.000Z'
  },
  {
    id: 'rev-3',
    author: 'Priya Nair',
    rating: 5,
    favoriteDish: 'Heirloom Burrata & Charred Figs',
    comment: 'Gorgeous atmosphere, effortless online reservation, and genuinely thoughtful gluten-free options so everyone at our table ate wonderfully.',
    createdAt: '2026-11-25T18:30:00.000Z'
  }
];
