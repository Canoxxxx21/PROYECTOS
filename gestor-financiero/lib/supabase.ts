import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Transaccion = {
  id: number;
  tipo: "ingreso" | "egreso";
  monto: number;
  categoria: string;
  descripcion: string | null;
  fecha: string;
  creado_en?: string;
};
