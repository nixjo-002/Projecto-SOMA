import { normalize } from "./navigation";

// El primer sustantivo reconocido distingue "pan de queso" de "queso para pan".
const names = {
  croissant: "croissant croissants cruasán medialuna cachito",
  donut: "dona donut donuts rosquilla",
  icecream: "helado heladito gelato sorbete",
  brownie: "brownie browniecito browni",
  chocolate: "chocolate cacao cocoa chocochip",
  cookie: "galleta galleton galletita cookie alfajor",
  cupcake: "cupcake muffin muffins magdalena ponquecito",
  cake: "torta tarta cake pastel cheesecake bizcocho bizcochuelo ponque tresleches postre",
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
  lemon: "limon naranja mandarina citrico",
  carrot: "zanahoria",
  meat: "carne res cerdo chancho lomo filete",
  fish: "pescado atun salmon tilapia corvina",
  plant: "hierba hierbabuena menta cilantro albahaca oregano perejil espinaca verdura lechuga",
  box: "caja cajita paquete empaque envase pack packs combo kit kits estuche docena",
};
export type IconKey = keyof typeof names | "supply" | "product";
const dictionary = new Map<string, IconKey>();
for (const key of Object.keys(names) as (keyof typeof names)[]) {
  for (const word of normalize(names[key]).split(" ")) {
    dictionary.set(word, key);
    dictionary.set(word + (/[aeiou]$/.test(word) ? "s" : "es"), key);
  }
}
export function iconFor(name: string, kind: "supply" | "product"): IconKey {
  const words = normalize(name)
    .replace(/\btres[\s-]+leches\b/g, "tresleches")
    .split(/[^a-z0-9]+/);
  for (const word of words) {
    const match = dictionary.get(word);
    if (match) return match;
  }
  return kind;
}
