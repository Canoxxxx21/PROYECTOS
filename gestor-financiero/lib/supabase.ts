import { createClient } from "@supabase/supabase-js";

export type AmbitoTransaccion = "negocio" | "casa";

export type RubroTransaccion =
  | "venta"
  | "empleados"
  | "mercaderia"
  | "operativo_negocio"
  | "esencial_casa"
  | "inesperado_casa"
  | "general";

export type MedioPago =
  | "efectivo"
  | "transferencia"
  | "debito"
  | "credito"
  | "pedidosya_online";

export interface Transaccion {
  id: number;
  tipo: "ingreso" | "egreso";
  monto: number;
  categoria: string;
  descripcion: string | null;
  fecha: string;
  ambito: AmbitoTransaccion;
  rubro: RubroTransaccion;
  medio_pago: MedioPago;
  creado_en?: string;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
