import { normalize } from "./navigation";

// El primer sustantivo reconocido distingue "pan de queso" de "queso para pan".
const names = {
  tomato: "tomate jitomate",
  onion: "cebolla cebollita",
  garlic: "ajo",
  pepper: "pimiento pimentón",
  corn: "choclo maíz mazorca",
  potato: "papa patata",
  avocado: "aguacate palta",
  banana: "banano banana guineo plátano maduro",
  pineapple: "piña",
  mango: "mango",
  orange: "naranja mandarina",
  watermelon: "sandía",
  drumstick: "muslo muslito alita",
  shrimp: "camarón langostino gamba",
  bacon: "tocino tocineta bacon panceta",
  sausage: "salchicha chorizo longaniza",
  rice: "arroz",
  beans: "fréjol frijol poroto habichuela",
  burger: "hamburguesa burger hamburguesita",
  pizza: "pizza pizzeta",
  empanada: "empanada empanadita",
  sandwich: "sándwich sánduche sanduiche",
  fries: "papasfritas",
  soup: "sopa caldo locro encebollado",
  noodles: "fideos fideo pasta espagueti ramen tallarín",
  salad: "ensalada",
  sushi: "sushi maki",
  taco: "taco",
  chicken: "pollo pollito",
  hotdog: "hotdog perrocaliente",
  coconut: "coco",
  blueberry: "arándano blueberry blueberries",
  grapes: "uvas uva",
  peanut: "maní cacahuate cacahuete",
  cinnamon: "canela",
  vanilla: "vainilla",
  shirt: "camiseta camisa blusa polo playera",
  jeans: "jeans jean pantalón vaquero",
  dress: "vestido",
  sneaker: "zapatilla zapato tenis calzado",
  handbag: "cartera bolso",
  cap: "gorra gorro",
  ring: "anillo sortija",
  necklace: "collar cadena colgante",
  earrings: "aretes arete pendiente zarcillo",
  watch: "reloj",
  glasses: "gafas gafa lente",
  belt: "cinturón correa",
  perfume: "perfume colonia fragancia",
  lipstick: "labial pintalabios",
  soap: "jabón jaboncito",
  shampoo: "champú shampoo acondicionador",
  skincare: "cremafacial hidratante loción",
  polish: "esmalte",
  bouquet: "ramo bouquet rosa flor arreglo",
  candle: "vela velita velón",
  succulent: "suculenta cactus maceta planta",
  mug: "taza jarro mug",
  bear: "peluche osito oso",
  gift: "regalo obsequio detalle",
  thread: "hilo carrete",
  yarn: "lana estambre ovillo",
  fabric: "tela algodón tejido",
  scissors: "tijeras tijera",
  notebook: "cuaderno libreta agenda",
  pencils: "lápices lápiz colores crayón",
  cup: "vaso vasito",
  paperbag: "bolsadepapel funda bolsa bolsita",
  carton: "cartón cajacarton",
  stickers: "etiquetas etiqueta sticker stickers adhesivo",
  jar: "frasco tarro botella",
  ribbon: "cinta lazo listón",
  croissant: "croissant croissants cruasán medialuna cachito",
  donut: "dona donut donuts rosquilla",
  icecream: "helado heladito gelato sorbete",
  brownie: "brownie browniecito browni",
  chocolate: "chocolate cacao cocoa chocochip",
  cookie: "galleta galleton galletita cookie alfajor",
  cupcake: "cupcake muffin muffins magdalena ponquecito",
  wholecake: "torta tarta cake pastel cheesecake bizcocho bizcochuelo ponque tresleches postre",
  cakeslice: "rebanada tajada pedazo slice",
  bread: "pan panecillo baguette bollo brioche",
  flour: "harina maicena maizena fecula almidon avena trigo cereal",
  sugar: "azucar panela endulzante stevia",
  mix: "mezcla premezcla levadura bicarbonato",
  milk: "leche crema yogurt yogur nata",
  butter: "mantequilla margarina manteca",
  oil: "aceite oliva",
  honey: "miel jarabe sirope",
  cheese: "queso mozzarella parmesano",
  egg: "huevo clara yema",
  coffee: "cafe espresso capuchino cappuccino latte mocaccino",
  drink: "jugo zumo batido bebida limonada gaseosa refresco malteada smoothie agua",
  berry: "fresa frutilla",
  fruit: "manzana fruta pera",
  lemon: "limon citrico",
  carrot: "zanahoria",
  meat: "carne res cerdo chancho lomo filete",
  fish: "pescado atun salmon tilapia corvina",
  plant: "hierba hierbabuena menta cilantro albahaca oregano perejil espinaca verdura lechuga",
  box: "caja cajita paquete empaque envase pack packs combo kit kits estuche docena",
};
export type IconKey = keyof typeof names | "supply" | "product";
const dictionary = new Map<string, IconKey>();
for (const key of Object.keys(names) as (keyof typeof names)[]) {
  // Una rebanada también puede ser de pan. Solo identifica la forma al reconocer la torta.
  if (key === "cakeslice") continue;
  for (const word of normalize(names[key]).split(" ")) {
    dictionary.set(word, key);
    const plural = word.endsWith("z")
      ? word.slice(0, -1) + "ces"
      : word + (/[aeiou]$/.test(word) ? "s" : "es");
    dictionary.set(plural, key);
  }
}
// Una torta de 12 porciones sigue siendo una torta entera.
function cakeIcon(words: string[]): IconKey {
  if (words.some((w) => /^(entera|entero|completa|completo)$/.test(w))) return "wholecake";
  return words.some((w) => /^(porcion|rebanada|tajada|pedazo|slice|individual)$/.test(w))
    ? "cakeslice"
    : "wholecake";
}

export function iconFor(name: string, kind: "supply" | "product"): IconKey {
  const words = normalize(name)
    .replace(/\btres[\s-]+leches\b/g, "tresleches")
    .replace(/\bpapas?\s+fritas?\b/g, "papasfritas")
    .replace(
      /\bcremas?\s+(?:facial(?:es)?|hidratantes?|corporal(?:es)?|de manos|para la cara)\b/g,
      "cremafacial",
    )
    .replace(/\bhot[ -]?dogs?\b|\bperros? calientes?\b/g, "hotdog")
    .replace(/\bcajas? (?:de )?carton\b/g, "cajacarton")
    .replace(/\b(?:alitas?|muslos?) de pollo\b/g, "muslo")
    .split(/[^a-z0-9]+/);
  for (const word of words) {
    const match = dictionary.get(word);
    if (match === "wholecake") return cakeIcon(words);
    if (match) return match;
  }
  return kind;
}

export const labels: Record<IconKey, string> = {
  tomato: "Tomate",
  onion: "Cebolla",
  garlic: "Ajo",
  pepper: "Pimiento",
  corn: "Choclo",
  potato: "Papa",
  avocado: "Aguacate",
  banana: "Banano",
  pineapple: "Piña",
  mango: "Mango",
  orange: "Naranja",
  watermelon: "Sandía",
  drumstick: "Muslo",
  shrimp: "Camarón",
  bacon: "Tocino",
  sausage: "Salchicha",
  rice: "Arroz",
  beans: "Fréjol",
  burger: "Hamburguesa",
  pizza: "Pizza",
  empanada: "Empanada",
  sandwich: "Sándwich",
  fries: "Papas fritas",
  soup: "Sopa",
  noodles: "Fideos",
  salad: "Ensalada",
  sushi: "Sushi",
  taco: "Taco",
  chicken: "Pollo",
  hotdog: "Hot dog",
  coconut: "Coco",
  blueberry: "Arándano",
  grapes: "Uvas",
  peanut: "Maní",
  cinnamon: "Canela",
  vanilla: "Vainilla",
  shirt: "Camiseta",
  jeans: "Jeans",
  dress: "Vestido",
  sneaker: "Zapatilla",
  handbag: "Cartera",
  cap: "Gorra",
  ring: "Anillo",
  necklace: "Collar",
  earrings: "Aretes",
  watch: "Reloj",
  glasses: "Gafas",
  belt: "Cinturón",
  perfume: "Perfume",
  lipstick: "Labial",
  soap: "Jabón",
  shampoo: "Champú",
  skincare: "Crema facial",
  polish: "Esmalte",
  bouquet: "Ramo",
  candle: "Vela",
  succulent: "Suculenta",
  mug: "Taza",
  bear: "Peluche",
  gift: "Regalo",
  thread: "Hilo",
  yarn: "Lana",
  fabric: "Tela",
  scissors: "Tijeras",
  notebook: "Cuaderno",
  pencils: "Lápices",
  cup: "Vaso",
  paperbag: "Bolsa de papel",
  carton: "Cartón",
  stickers: "Etiquetas",
  jar: "Frasco",
  ribbon: "Cinta",
  croissant: "Cruasán",
  donut: "Dona",
  icecream: "Helado",
  brownie: "Brownie",
  chocolate: "Chocolate",
  cookie: "Galleta",
  cupcake: "Cupcake",
  wholecake: "Torta entera",
  cakeslice: "Porción de torta",
  bread: "Pan",
  flour: "Harina",
  sugar: "Azúcar",
  mix: "Mezcla",
  milk: "Leche",
  butter: "Mantequilla",
  oil: "Aceite",
  honey: "Miel",
  cheese: "Queso",
  egg: "Huevo",
  coffee: "Café",
  drink: "Bebida",
  berry: "Fresa",
  fruit: "Manzana",
  lemon: "Limón",
  carrot: "Zanahoria",
  meat: "Carne",
  fish: "Pescado",
  plant: "Hierbas",
  box: "Caja",
  supply: "Cesta",
  product: "Bolsa",
};
export const categories: Record<string, IconKey[]> = {
  "Pan y dulces": [
    "bread",
    "croissant",
    "donut",
    "cookie",
    "brownie",
    "wholecake",
    "cakeslice",
    "cupcake",
    "icecream",
    "chocolate",
  ],
  Despensa: ["flour", "sugar", "mix", "milk", "butter", "oil", "honey", "cheese", "egg", "coffee", "drink"],
  Frutas: [
    "berry",
    "fruit",
    "lemon",
    "banana",
    "pineapple",
    "mango",
    "orange",
    "watermelon",
    "coconut",
    "blueberry",
    "grapes",
  ],
  Frescos: ["tomato", "onion", "garlic", "pepper", "corn", "potato", "avocado", "carrot", "plant"],
  Ingredientes: [
    "meat",
    "fish",
    "drumstick",
    "shrimp",
    "bacon",
    "sausage",
    "rice",
    "beans",
    "peanut",
    "cinnamon",
    "vanilla",
  ],
  Comidas: [
    "burger",
    "pizza",
    "empanada",
    "sandwich",
    "fries",
    "soup",
    "noodles",
    "salad",
    "sushi",
    "taco",
    "chicken",
    "hotdog",
  ],
  Moda: [
    "shirt",
    "jeans",
    "dress",
    "sneaker",
    "handbag",
    "cap",
    "ring",
    "necklace",
    "earrings",
    "watch",
    "glasses",
    "belt",
  ],
  Belleza: ["perfume", "lipstick", "soap", "shampoo", "skincare", "polish"],
  Regalos: ["bouquet", "candle", "succulent", "mug", "bear", "gift"],
  Manualidades: ["thread", "yarn", "fabric", "scissors", "notebook", "pencils"],
  Empaques: ["box", "product", "supply", "cup", "paperbag", "carton", "stickers", "jar", "ribbon"],
};
export function knownIcon(value?: string | null): IconKey | undefined {
  return value && Object.prototype.hasOwnProperty.call(labels, value) ? (value as IconKey) : undefined;
}
export function itemIcon(name: string, kind: "product" | "supply", icon?: string | null): IconKey {
  // Las presentaciones antiguas compartían "cake", incluso las cotizaciones guardadas.
  if (icon === "cake") return cakeIcon(normalize(name).split(/[^a-z0-9]+/));
  return knownIcon(icon) ?? iconFor(name, kind);
}

export function categoryOrder(preferred?: IconKey) {
  const order = Object.keys(categories);
  if (!preferred || preferred === "product" || preferred === "supply") return order;
  const first = order.find((k) => categories[k].includes(preferred));
  return first ? [first, ...order.filter((k) => k !== first)] : order;
}
export function findIcons(query: string, category: string, preferred?: IconKey) {
  const keys = categories[category] ?? categoryOrder(preferred).flatMap((k) => categories[k]);
  const term = normalize(query);
  const match = dictionary.get(term.replace(/\s+/g, ""));
  const results = keys.filter((key) => {
    const aliases = key === "supply" || key === "product" ? "" : names[key];
    return normalize(labels[key] + " " + aliases).includes(term) || match === key;
  });
  if (preferred && results.includes(preferred)) {
    return [preferred, ...results.filter((k) => k !== preferred)];
  }
  return results;
}
