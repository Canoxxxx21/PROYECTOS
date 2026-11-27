import { supabase } from "@/lib/supabase";

export type ModoTemaModelo = "dark" | "light";

const CLAVE_TEMA_MODELO = "modelo-demo-tema";

export interface ConfigModelo {
  cantidadMesas: number;
  productosDeshabilitados: string[];
}

export function leerTemaModelo(): ModoTemaModelo {
  if (typeof window === "undefined") return "dark";
  return window.localStorage.getItem(CLAVE_TEMA_MODELO) === "light"
    ? "light"
    : "dark";
}

export function guardarTemaModelo(tema: ModoTemaModelo): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLAVE_TEMA_MODELO, tema);
}

export async function obtenerConfigModelo(): Promise<ConfigModelo> {
  const { data, error } = await supabase
    .from("config_bar")
    .select("cantidad_mesas, productos_deshabilitados")
    .eq("id", 1)
    .single();

  if (error || !data) {
    return { cantidadMesas: 8, productosDeshabilitados: [] };
  }

  const cantidadMesas = Math.max(1, Number(data.cantidad_mesas) || 8);
  const productosDeshabilitados = Array.isArray(data.productos_deshabilitados)
    ? data.productos_deshabilitados.filter(
        (id): id is string => typeof id === "string"
      )
    : [];

  return { cantidadMesas, productosDeshabilitados };
}

export async function guardarCantidadMesasModelo(
  cantidad: number
): Promise<void> {
  const limpia = Math.max(1, Math.min(100, Math.floor(cantidad) || 1));
  await supabase.from("config_bar").upsert({
    id: 1,
    cantidad_mesas: limpia,
    actualizado_en: new Date().toISOString(),
  });
}

export async function guardarProductosDeshabilitadosModelo(
  ids: string[]
): Promise<void> {
  const unicos = Array.from(new Set(ids));
  await supabase.from("config_bar").upsert({
    id: 1,
    productos_deshabilitados: unicos,
    actualizado_en: new Date().toISOString(),
  });
}