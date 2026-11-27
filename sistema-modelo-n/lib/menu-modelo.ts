export type CategoriaModelo = "Entradas" | "Principales" | "Bebidas" | "Postres";

export interface ProductoModelo {
  id: string;
  nombre: string;
  descripcion: string;
  precio: number;
  categoria: CategoriaModelo;
}

export const NOMBRE_MODELO = "Sistema Modelo";
export const SUBTITULO_MODELO = "Carta digital y gestión en tiempo real";

export const CATEGORIAS_MODELO: CategoriaModelo[] = [
  "Entradas",
  "Principales",
  "Bebidas",
  "Postres",
];

export const MENU_MODELO: ProductoModelo[] = [
  {
    id: "mod-ent-1",
    nombre: "Papas rústicas de la casa",
    descripcion: "Porción crocantes con dips a elección.",
    precio: 6500,
    categoria: "Entradas",
  },
  {
    id: "mod-pri-1",
    nombre: "Hamburguesa de la casa",
    descripcion: "Doble medallón, queso, cebolla y salsa especial con papas.",
    precio: 11000,
    categoria: "Principales",
  },
  {
    id: "mod-beb-1",
    nombre: "Bebida especial",
    descripcion: "Trago o bebida fría de la casa bien helada.",
    precio: 7500,
    categoria: "Bebidas",
  },
  {
    id: "mod-pos-1",
    nombre: "Postre del día",
    descripcion: "Opción dulce casera para cerrar.",
    precio: 5800,
    categoria: "Postres",
  },
];