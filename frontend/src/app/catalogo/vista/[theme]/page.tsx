import { notFound } from "next/navigation";
import Store from "../../[code]/Store";
import type { Theme } from "@/lib/localCatalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vista previa de tienda", robots: { index: false, follow: false } };

type Example = [string, string, [string, string, number, string][]];
const examples: Record<Theme, Example> = {
  costa: [
    "Costa Azul",
    "Velas y aromas inspirados en las playas de Manabí. Elaborados en pequeños lotes en Manta.",
    [
      ["candle", "Vela de sal marina", 1490, "Velas"],
      ["soap", "Jabón de coco", 590, "Cuidado"],
      ["perfume", "Bruma Océano", 1890, "Aromas"],
    ],
  ],
  tinta: [
    "Tinta Club",
    "Papelería e ilustración independiente. Diseñamos en Quito y enviamos a todo Ecuador.",
    [
      ["stickers", "Colección Pop", 450, "Adhesivos"],
      ["notebook", "Agenda gráfica", 1390, "Libretas"],
      ["pencils", "Lápices de color", 790, "Dibujo"],
    ],
  ],
  miel: [
    "Casa Miel",
    "Horneamos en pequeñas tandas en Cuenca. Elige tus favoritos para la próxima merienda.",
    [
      ["croissant", "Croissant de mantequilla", 260, "Panadería"],
      ["brownie", "Brownie de cacao", 320, "Dulces"],
      ["cookie", "Galleta de avellana", 190, "Dulces"],
      ["cake", "Torta de fresas", 2400, "Dulces"],
    ],
  ],
  bosque: [
    "Raíz Viva",
    "Plantas de interior y arreglos de temporada desde nuestro vivero en Tumbaco.",
    [
      ["plant", "Albahaca fresca", 1450, "Plantas"],
      ["succulent", "Echeveria", 650, "Plantas"],
      ["bouquet", "Ramo de estación", 2200, "Flores"],
    ],
  ],
  ebano: [
    "Áurea",
    "Piezas de joyería en series cortas. Trabajamos cada detalle a mano en nuestro taller.",
    [
      ["earrings", "Aros Aurora", 4200, "Aretes"],
      ["necklace", "Colgante Sol", 5800, "Collares"],
      ["ring", "Anillo Alba", 3600, "Anillos"],
      ["watch", "Reloj Noche", 8900, "Relojes"],
    ],
  ],
  lino: [
    "Taller Lino",
    "Prendas de fibras naturales hechas a tu medida en nuestro taller de Quito.",
    [
      ["dress", "Vestido Mar", 6400, "Prendas"],
      ["shirt", "Camisa Nube", 3800, "Prendas"],
      ["handbag", "Bolso Arena", 3200, "Accesorios"],
      ["fabric", "Pañuelo Coral", 1800, "Accesorios"],
    ],
  ],
  brasa: [
    "La Brasa",
    "Pan del día, carne a la parrilla y salsas de la casa. Pide para retirar en el local.",
    [
      ["burger", "La clásica", 680, "Parrilla"],
      ["fries", "Papas rústicas", 250, "Extras"],
      ["pizza", "Pizza de la casa", 950, "Horno"],
      ["taco", "Tacos al carbón", 500, "Parrilla"],
    ],
  ],
  estudio: [
    "Estudio Sur",
    "Diseño e impresión para marcas independientes. Cuéntanos tu idea al enviar la solicitud.",
    [
      ["notebook", "Diseño editorial", 8500, "Diseño"],
      ["pencils", "Ilustración", 4500, "Diseño"],
      ["mug", "Taza personalizada", 1250, "Impresión"],
    ],
  ],
};

export default async function Page({ params }: { params: Promise<{ theme: string }> }) {
  const { theme } = await params;
  if (process.env.SOMA_LOCAL_CATALOG !== "1" || !Object.hasOwn(examples, theme)) notFound();
  const [name, intro, items] = examples[theme as Theme];
  return (
    <Store
      preview
      code=""
      shop={{
        name,
        intro,
        theme: theme as Theme,
        closed: [],
        accent: "",
        logo: "",
        version: 0,
        items: items.map(([id, name, price, category]) => ({ id, name, price, category, pictured: true })),
      }}
    />
  );
}
