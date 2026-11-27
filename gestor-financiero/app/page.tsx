"use client";

import {
  supabase,
  type AmbitoTransaccion,
  type MedioPago,
  type RubroTransaccion,
  type Transaccion,
} from "@/lib/supabase";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Building2,
  CalendarSearch,
  CreditCard,
  Download,
  FileSpreadsheet,
  Home,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import * as XLSX from "xlsx";

const MESES = [
  { valor: "01", nombre: "Enero" },
  { valor: "02", nombre: "Febrero" },
  { valor: "03", nombre: "Marzo" },
  { valor: "04", nombre: "Abril" },
  { valor: "05", nombre: "Mayo" },
  { valor: "06", nombre: "Junio" },
  { valor: "07", nombre: "Julio" },
  { valor: "08", nombre: "Agosto" },
  { valor: "09", nombre: "Septiembre" },
  { valor: "10", nombre: "Octubre" },
  { valor: "11", nombre: "Noviembre" },
  { valor: "12", nombre: "Diciembre" },
];

const CATEGORIAS_POR_RUBRO: Record<RubroTransaccion, string[]> = {
  venta: [
    "Milanesas y Empanadas",
    "Ventas Mostrador",
    "Tarjeta / QR",
    "Pedidos Ya",
    "Otro Ingreso",
  ],
  empleados: ["Sueldos / Empleados", "Adelantos", "Extras"],
  mercaderia: [
    "Pollo",
    "Carnes",
    "Cerdo",
    "Pescado",
    "Pan",
    "Hamburguesas",
    "Fiambre",
    "Huevo",
    "Papas / McCain",
    "Verdura / Feria",
    "Sin TACC",
    "Cerveza",
    "Gaseosas",
    "Vinos",
    "Empanadas / Pizzetas",
    "Descartable",
    "Cloro / Limpieza",
    "Mercadería General",
  ],
  operativo_negocio: [
    "Alquiler Local",
    "Luz / Gas",
    "Internet",
    "AFIP / Contador",
    "Mantenimiento / Celu",
    "Nafta / Envío",
    "Pedidos Ya Comisión",
    "Expensas / Impuestos",
  ],
  esencial_casa: [
    "Alquiler Casa",
    "Luz",
    "Gas",
    "Internet",
    "Comida / Supermercado",
  ],
  inesperado_casa: [
    "Salidas",
    "Ropa",
    "Juntada con amigos",
    "Imprevisto Casa",
  ],
  general: ["General"],
};

function normalizarNumero(valor: unknown): number {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
  if (!valor) return 0;
  const limpio = String(valor)
    .replace(/\$/g, "")
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  const n = parseFloat(limpio);
  return Number.isFinite(n) ? n : 0;
}

function normalizarFecha(valor: unknown, fallback: string): string {
  if (!valor) return fallback;
  if (typeof valor === "number") {
    const parsed = XLSX.SSF.parse_date_code(valor);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(
        parsed.d
      ).padStart(2, "0")}`;
    }
  }
  const str = String(valor).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const slashMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const d = slashMatch[1].padStart(2, "0");
    const m = slashMatch[2].padStart(2, "0");
    const y =
      slashMatch[3].length === 2 ? `20${slashMatch[3]}` : slashMatch[3];
    return `${y}-${m}-${d}`;
  }
  return fallback;
}

export default function HomePage() {
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [autenticado, setAutenticado] = useState(false);
  const [claveInput, setClaveInput] = useState("");
  const [errorClave, setErrorClave] = useState("");
  const [ingresando, setIngresando] = useState(false);

  const [transacciones, setTransacciones] = useState<Transaccion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [importandoExcel, setImportandoExcel] = useState(false);
  const [mensajeImport, setMensajeImport] = useState("");

  // Filtros principales
  const [filtroTipo, setFiltroTipo] = useState<"todos" | "ingreso" | "egreso">(
    "todos"
  );
  const [filtroAmbito, setFiltroAmbito] = useState<"todos" | AmbitoTransaccion>(
    "todos"
  );

  // Fondo a dejar en efectivo para calcular cuánto se retira / lleva
  const [fondoEfectivoADejar, setFondoEfectivoADejar] = useState<string>("20000");

  // Consulta por Día / Mes / Año
  const [anioConsulta, setAnioConsulta] = useState<string>("todos");
  const [mesConsulta, setMesConsulta] = useState<string>("todos");
  const [diaConsulta, setDiaConsulta] = useState<string>("todos");

  // Formulario de nuevo movimiento
  const [ambito, setAmbito] = useState<AmbitoTransaccion>("negocio");
  const [tipo, setTipo] = useState<"ingreso" | "egreso">("ingreso");
  const [rubro, setRubro] = useState<RubroTransaccion>("venta");
  const [medioPago, setMedioPago] = useState<MedioPago>("efectivo");
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState("Milanesas y Empanadas");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [anioActual, setAnioActual] = useState("");

  useEffect(() => {
    const hoy = new Date();
    const yyyy = hoy.getFullYear();
    const mm = String(hoy.getMonth() + 1).padStart(2, "0");
    const dd = String(hoy.getDate()).padStart(2, "0");
    setFecha(`${yyyy}-${mm}-${dd}`);
    setAnioActual(String(yyyy));
  }, []);

  const cambiarAmbito = (nuevoAmbito: AmbitoTransaccion) => {
    setAmbito(nuevoAmbito);
    if (nuevoAmbito === "negocio") {
      setTipo("ingreso");
      setRubro("venta");
      setCategoria("Milanesas y Empanadas");
    } else {
      setTipo("egreso");
      setRubro("esencial_casa");
      setCategoria("Comida / Supermercado");
    }
  };

  const cambiarRubro = (nuevoRubro: RubroTransaccion) => {
    setRubro(nuevoRubro);
    if (nuevoRubro === "venta") {
      setTipo("ingreso");
      setAmbito("negocio");
    } else if (
      nuevoRubro === "esencial_casa" ||
      nuevoRubro === "inesperado_casa"
    ) {
      setTipo("egreso");
      setAmbito("casa");
    } else {
      setTipo("egreso");
      setAmbito("negocio");
    }
    const sugeridas = CATEGORIAS_POR_RUBRO[nuevoRubro] || ["General"];
    setCategoria(sugeridas[0]);
  };

  const cargarTransacciones = async () => {
    setCargando(true);
    const { data, error } = await supabase
      .from("transacciones")
      .select("*")
      .order("fecha", { ascending: false })
      .order("id", { ascending: false });

    if (error) {
      console.error("Error cargando transacciones:", error.message || error);
    } else if (data) {
      const normalizadas: Transaccion[] = (
        data as Partial<Transaccion>[]
      ).map((item) => {
        const tipoSeguro: "ingreso" | "egreso" =
          item.tipo === "egreso" ? "egreso" : "ingreso";
        return {
          id: Number(item.id),
          tipo: tipoSeguro,
          monto: Number(item.monto || 0),
          categoria: item.categoria || "General",
          descripcion: item.descripcion ?? null,
          fecha: item.fecha || "",
          ambito: (item.ambito === "casa"
            ? "casa"
            : "negocio") as AmbitoTransaccion,
          rubro: (item.rubro ||
            (tipoSeguro === "ingreso" ? "venta" : "general")) as RubroTransaccion,
          medio_pago: (item.medio_pago || "efectivo") as MedioPago,
          creado_en: item.creado_en,
        };
      });
      setTransacciones(normalizadas);
    }
    setCargando(false);
  };

  useEffect(() => {
    const revisarAuth = async () => {
      try {
        const res = await fetch("/api/auth");
        const data = await res.json();
        if (data?.authenticated) {
          setAutenticado(true);
          await cargarTransacciones();
        } else {
          setAutenticado(false);
          setCargando(false);
        }
      } catch {
        setAutenticado(false);
        setCargando(false);
      } finally {
        setVerificandoSesion(false);
      }
    };

    revisarAuth();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorClave("");
    setIngresando(true);

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: claveInput }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorClave(data?.error || "Contraseña incorrecta.");
        setIngresando(false);
        return;
      }

      setClaveInput("");
      setAutenticado(true);
      await cargarTransacciones();
    } catch {
      setErrorClave("No se pudo validar la contraseña.");
    } finally {
      setIngresando(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setAutenticado(false);
    setTransacciones([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      alert("Ingresá un monto válido mayor a 0.");
      return;
    }

    const fechaAEnviar =
      fecha ||
      (() => {
        const hoy = new Date();
        const yyyy = hoy.getFullYear();
        const mm = String(hoy.getMonth() + 1).padStart(2, "0");
        const dd = String(hoy.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
      })();

    setGuardando(true);
    const { error } = await supabase.from("transacciones").insert([
      {
        ambito,
        tipo,
        rubro,
        medio_pago: medioPago,
        monto: montoNum,
        categoria: categoria.trim() || "General",
        descripcion: descripcion.trim() || null,
        fecha: fechaAEnviar,
      },
    ]);

    setGuardando(false);

    if (error) {
      console.error("Error guardando:", error.message || JSON.stringify(error));
      alert(
        `No se pudo guardar: ${error.message || "Revisá la tabla en Supabase"}`
      );
      return;
    }

    setMonto("");
    setDescripcion("");
    cargarTransacciones();
  };

  const handleEliminar = async (id: number) => {
    const { error } = await supabase.from("transacciones").delete().eq("id", id);
    if (error) {
      console.error("Error al eliminar:", error.message || error);
      alert("No se pudo eliminar el movimiento.");
      return;
    }
    setTransacciones((prev) => prev.filter((item) => item.id !== id));
  };

  // Importar planilla Excel (.xlsx / .csv)
  const handleImportarExcel = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportandoExcel(true);
    setMensajeImport("");

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
        defval: "",
      });

      const fechaFallback = fecha || new Date().toISOString().slice(0, 10);

      const registrosAInsertar: Omit<Transaccion, "id" | "creado_en">[] = [];

      for (const row of rows) {
        const lowerEntries: [string, unknown][] = Object.entries(row).map(
          ([k, v]) => [String(k).toLowerCase().trim(), v]
        );
        const getCol = (...keys: string[]) => {
          for (const key of keys) {
            const found = lowerEntries.find(([k]) => k.includes(key));
            if (found && String(found[1]).trim() !== "") return found[1];
          }
          return "";
        };

        const rawMonto = getCol(
          "monto",
          "importe",
          "total",
          "venta",
          "ventas",
          "ingreso",
          "gasto",
          "egreso"
        );
        const montoNum = normalizarNumero(rawMonto);
        if (montoNum <= 0) continue;

        const rawTipo = String(getCol("tipo", "movimiento")).toLowerCase();
        const esVentaCol =
          String(getCol("venta", "ventas", "ingreso")).trim() !== "" &&
          String(getCol("gasto", "egreso")).trim() === "";

        const tipoFinal: "ingreso" | "egreso" =
          rawTipo.includes("egreso") ||
            rawTipo.includes("gasto") ||
            rawTipo.includes("salida")
            ? "egreso"
            : rawTipo.includes("ingreso") ||
              rawTipo.includes("venta") ||
              esVentaCol
              ? "ingreso"
              : "ingreso";

        const rawAmbito = String(
          getCol("ambito", "origen", "sector")
        ).toLowerCase();
        const ambitoFinal: AmbitoTransaccion =
          rawAmbito.includes("casa") || rawAmbito.includes("hogar")
            ? "casa"
            : "negocio";

        const categoriaTexto =
          String(
            getCol("categoria", "categoría", "producto", "rubro", "concepto")
          ).trim() ||
          (tipoFinal === "ingreso" ? "Venta Excel" : "Gasto Excel");

        const descTexto =
          String(
            getCol(
              "descripcion",
              "descripción",
              "observaciones",
              "detalle",
              "nota"
            )
          ).trim() || `Importado desde ${file.name}`;

        const rawMedio = String(
          getCol(
            "medio",
            "pago",
            "canal",
            "efectivo",
            "tarjeta",
            "transferencia"
          )
        ).toLowerCase();

        const medioFinal: MedioPago = rawMedio.includes("transf")
          ? "transferencia"
          : rawMedio.includes("credito") || rawMedio.includes("crédito")
            ? "credito"
            : rawMedio.includes("debito") ||
              rawMedio.includes("débito") ||
              rawMedio.includes("qr") ||
              rawMedio.includes("tarjeta")
              ? "debito"
              : rawMedio.includes("pedidos") || rawMedio.includes("online")
                ? "pedidosya_online"
                : "efectivo";

        const rubroFinal: RubroTransaccion =
          tipoFinal === "ingreso"
            ? "venta"
            : ambitoFinal === "casa"
              ? categoriaTexto.toLowerCase().includes("salida") ||
                categoriaTexto.toLowerCase().includes("ropa") ||
                categoriaTexto.toLowerCase().includes("juntada")
                ? "inesperado_casa"
                : "esencial_casa"
              : categoriaTexto.toLowerCase().includes("emplead") ||
                categoriaTexto.toLowerCase().includes("sueldo")
                ? "empleados"
                : categoriaTexto.toLowerCase().includes("alquiler") ||
                  categoriaTexto.toLowerCase().includes("luz") ||
                  categoriaTexto.toLowerCase().includes("gas") ||
                  categoriaTexto.toLowerCase().includes("internet") ||
                  categoriaTexto.toLowerCase().includes("afip") ||
                  categoriaTexto.toLowerCase().includes("contador")
                  ? "operativo_negocio"
                  : "mercaderia";

        const fechaFinal = normalizarFecha(
          getCol("fecha", "dia", "día"),
          fechaFallback
        );

        registrosAInsertar.push({
          ambito: ambitoFinal,
          tipo: tipoFinal,
          rubro: rubroFinal,
          medio_pago: medioFinal,
          monto: montoNum,
          categoria: categoriaTexto,
          descripcion: descTexto,
          fecha: fechaFinal,
        });
      }

      if (registrosAInsertar.length === 0) {
        setMensajeImport(
          "No se encontraron filas con montos válidos en la planilla."
        );
        setImportandoExcel(false);
        return;
      }

      const { error } = await supabase
        .from("transacciones")
        .insert(registrosAInsertar);

      if (error) {
        console.error("Error importando Excel:", error.message || error);
        setMensajeImport(`Error al guardar en Supabase: ${error.message}`);
      } else {
        setMensajeImport(
          `Se importaron ${registrosAInsertar.length} movimientos desde "${file.name}".`
        );
        await cargarTransacciones();
      }
    } catch (err) {
      console.error(err);
      setMensajeImport("No se pudo leer el archivo Excel/CSV.");
    } finally {
      setImportandoExcel(false);
      e.target.value = "";
    }
  };

  // Exportar movimientos a Excel (.xlsx)
  const handleExportarExcel = () => {
    const filasMovimientos = transacciones.map((t) => ({
      Fecha: t.fecha,
      Ambito: t.ambito === "casa" ? "Casa" : "Negocio",
      Tipo: t.tipo === "ingreso" ? "Ingreso" : "Egreso",
      Rubro: t.rubro,
      Categoria: t.categoria,
      Medio_Pago: t.medio_pago,
      Monto: Number(t.monto),
      Descripcion: t.descripcion || "",
    }));

    const resumenCanales = [
      {
        Concepto: "Efectivo Neto en Mano",
        Monto: efectivoNeto,
      },
      {
        Concepto: "Fondo Efectivo a Dejar",
        Monto: fondoNumerico,
      },
      {
        Concepto: "Efectivo Disponible para Retirar / Llevar",
        Monto: efectivoParaLlevar,
      },
      {
        Concepto: "Transferencia / Débito Neto",
        Monto: bancoYDebitoNeto,
      },
      {
        Concepto: "Gasto Tarjeta de Crédito (Resumen a Reservar)",
        Monto: gastoTarjetaCredito,
      },
      {
        Concepto: "Total Gastos Negocio",
        Monto: totalGastosNegocio,
      },
      {
        Concepto: "Total Gastos Casa (Esenciales + Inesperados)",
        Monto: totalGastosCasa,
      },
    ];

    const wb = XLSX.utils.book_new();
    const wsMov = XLSX.utils.json_to_sheet(filasMovimientos);
    const wsRes = XLSX.utils.json_to_sheet(resumenCanales);

    XLSX.utils.book_append_sheet(wb, wsMov, "Movimientos");
    XLSX.utils.book_append_sheet(wb, wsRes, "Arqueo y Resumen");

    XLSX.writeFile(wb, `gestor_apanando_${fecha || "export"}.xlsx`);
  };

  // Métricas generales y por medio de pago
  const totalIngresos = transacciones
    .filter((t) => t.tipo === "ingreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const totalEgresos = transacciones
    .filter((t) => t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const balanceNeto = totalIngresos - totalEgresos;

  const efectivoIngresos = transacciones
    .filter((t) => t.tipo === "ingreso" && t.medio_pago === "efectivo")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const efectivoEgresos = transacciones
    .filter((t) => t.tipo === "egreso" && t.medio_pago === "efectivo")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const efectivoNeto = efectivoIngresos - efectivoEgresos;
  const fondoNumerico = Math.max(0, parseFloat(fondoEfectivoADejar) || 0);
  const efectivoParaLlevar = efectivoNeto - fondoNumerico;

  const bancoYDebitoNeto = transacciones
    .filter(
      (t) =>
        t.medio_pago === "transferencia" ||
        t.medio_pago === "debito" ||
        t.medio_pago === "pedidosya_online"
    )
    .reduce(
      (acc, t) =>
        acc + (t.tipo === "ingreso" ? Number(t.monto) : -Number(t.monto)),
      0
    );

  const gastoTarjetaCredito = transacciones
    .filter((t) => t.medio_pago === "credito" && t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  // Negocio vs Casa
  const totalGastosNegocio = transacciones
    .filter((t) => t.ambito === "negocio" && t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const gastosEmpleados = transacciones
    .filter((t) => t.tipo === "egreso" && t.rubro === "empleados")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const gastosMercaderia = transacciones
    .filter((t) => t.tipo === "egreso" && t.rubro === "mercaderia")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const gastosOperativosNegocio = transacciones
    .filter((t) => t.tipo === "egreso" && t.rubro === "operativo_negocio")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const totalGastosCasa = transacciones
    .filter((t) => t.ambito === "casa" && t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const gastosCasaEsenciales = transacciones
    .filter((t) => t.tipo === "egreso" && t.rubro === "esencial_casa")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const gastosCasaInesperados = transacciones
    .filter((t) => t.tipo === "egreso" && t.rubro === "inesperado_casa")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const transaccionesFiltradas = transacciones.filter((t) => {
    if (filtroTipo !== "todos" && t.tipo !== filtroTipo) return false;
    if (filtroAmbito !== "todos" && t.ambito !== filtroAmbito) return false;
    return true;
  });

  const aniosDisponibles = Array.from(
    new Set([
      ...(anioActual ? [anioActual] : []),
      ...transacciones
        .map((t) => String(t.fecha || "").split("-")[0])
        .filter(Boolean),
    ])
  ).sort((a, b) => Number(b) - Number(a));

  const diasDisponibles = Array.from({ length: 31 }, (_, i) =>
    String(i + 1).padStart(2, "0")
  );

  const movimientosPorFecha = transacciones.filter((t) => {
    const partes = String(t.fecha || "").split("-");
    const anio = partes[0] || "";
    const mes = partes[1] || "";
    const dia = partes[2] || "";

    if (anioConsulta !== "todos" && anio !== anioConsulta) return false;
    if (mesConsulta !== "todos" && mes !== mesConsulta) return false;
    if (diaConsulta !== "todos" && dia !== diaConsulta) return false;
    return true;
  });

  const ingresosConsulta = movimientosPorFecha
    .filter((t) => t.tipo === "ingreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const egresosConsulta = movimientosPorFecha
    .filter((t) => t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const balanceConsulta = ingresosConsulta - egresosConsulta;

  const limpiarFiltroFecha = () => {
    setAnioConsulta("todos");
    setMesConsulta("todos");
    setDiaConsulta("todos");
  };

  const formatoMoneda = (valor: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
      maximumFractionDigits: 0,
    }).format(valor);

  if (verificandoSesion) {
    return (
      <main className="min-h-screen bg-[#f7f4ee] text-[#181512] flex items-center justify-center p-4">
        <p className="text-sm text-[#575047]">Verificando acceso...</p>
      </main>
    );
  }

  if (!autenticado) {
    return (
      <main className="relative min-h-screen bg-[#f7f4ee] text-[#181512] flex items-center justify-center p-4 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-center bg-no-repeat bg-contain opacity-30 scale-125"
          style={{ backgroundImage: "url('/logo-apanando.jpeg')" }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-[#f7f4ee]/65"
        />

        <form
          onSubmit={handleLogin}
          className="relative z-10 w-full max-w-sm bg-white/90 backdrop-blur-sm border border-[#181512]/15 shadow-md rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col items-center text-center gap-2">
            <img
              src="/logo-apanando.jpeg"
              alt="Apanando Compañía de Milanesas"
              className="w-20 h-20 rounded-full object-contain p-1 bg-[#f7f4ee] border-2 border-[#f59e0b]"
            />
            <span className="inline-block text-[11px] uppercase tracking-wider font-bold text-[#92400e] bg-[#fde68a]/70 border border-[#f59e0b]/40 px-2.5 py-0.5 rounded-full">
              Acceso Privado
            </span>
            <h1 className="font-apanando text-4xl font-bold text-[#181512] leading-none">
              Gestor Financiero · Apanando
            </h1>
            <p className="text-xs text-[#575047]">
              Ingresá la contraseña para ver y cargar movimientos
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#575047] mb-1">
              Contraseña
            </label>
            <input
              type="password"
              placeholder="Escribí la clave"
              value={claveInput}
              onChange={(e) => setClaveInput(e.target.value)}
              required
              autoFocus
              className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] placeholder:text-[#9c9284] focus:outline-none focus:border-[#f59e0b]"
            />
          </div>

          {errorClave && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-600/10 border border-rose-600/20 rounded-xl px-3 py-2">
              {errorClave}
            </p>
          )}

          <button
            type="submit"
            disabled={ingresando}
            className="w-full bg-[#fbbf24] hover:bg-[#f59e0b] disabled:opacity-50 text-[#181512] font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
          >
            <Lock className="w-4 h-4" />
            {ingresando ? "Entrando..." : "Entrar a la caja"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="relative min-h-screen bg-[#f7f4ee] text-[#181512] py-8 px-4 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-center bg-no-repeat bg-contain opacity-30 scale-125"
        style={{ backgroundImage: "url('/logo-apanando.jpeg')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[#f7f4ee]/60"
      />

      <div className="relative z-10 max-w-6xl mx-auto space-y-8">
        {/* Encabezado + Acciones Excel */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-4 sm:px-6">
          <div className="flex items-center gap-4">
            <img
              src="/logo-apanando.jpeg"
              alt="Apanando Compañía de Milanesas"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-contain p-1 bg-[#f7f4ee] border-2 border-[#f59e0b] shrink-0"
            />
            <div>
              <span className="inline-block text-[11px] uppercase tracking-wider font-bold text-[#92400e] bg-[#fde68a]/70 border border-[#f59e0b]/40 px-2.5 py-0.5 rounded-full mb-1">
                Negocio (Apanando) + Casa
              </span>
              <h1 className="font-apanando text-4xl sm:text-5xl font-bold tracking-tight text-[#181512] leading-none">
                Gestor Financiero · Apanando
              </h1>
              <p className="text-[#575047] text-sm mt-1">
                Control de ventas, empleados, mercadería, gastos de casa, medios de pago y Excel
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer">
              <Upload className="w-4 h-4 text-emerald-700" />
              {importandoExcel ? "Importando..." : "Importar Excel"}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportarExcel}
                disabled={importandoExcel}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleExportarExcel}
              className="bg-[#fbbf24] hover:bg-[#f59e0b] text-[#181512] border border-[#181512]/10 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Exportar Excel
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Bloquear
            </button>
          </div>
        </header>

        {mensajeImport && (
          <div className="bg-white/90 border border-[#f59e0b]/50 rounded-2xl px-4 py-3 text-xs font-semibold text-[#181512] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{mensajeImport}</span>
          </div>
        )}

        {/* Resumen principal */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#575047]">Total Ingresos</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                {formatoMoneda(totalIngresos)}
              </p>
            </div>
            <ArrowUpCircle className="w-8 h-8 text-emerald-600" />
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#575047]">Total Egresos</p>
              <p className="text-2xl font-bold text-rose-700 mt-1">
                {formatoMoneda(totalEgresos)}
              </p>
            </div>
            <ArrowDownCircle className="w-8 h-8 text-rose-600" />
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#575047]">Balance Neto</p>
              <p
                className={`text-2xl font-bold mt-1 ${balanceNeto >= 0 ? "text-amber-700" : "text-rose-700"
                  }`}
              >
                {formatoMoneda(balanceNeto)}
              </p>
            </div>
            <Wallet className="w-8 h-8 text-amber-600" />
          </div>
        </section>

        {/* Cálculo por medio de pago: cuánto se deja / efectivo / transferencia / tarjeta */}
        <section className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-amber-700" />
              <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                Arqueo por medio de pago y cuánto se deja
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#575047]">
                Efectivo a dejar en caja:
              </label>
              <input
                type="number"
                value={fondoEfectivoADejar}
                onChange={(e) => setFondoEfectivoADejar(e.target.value)}
                className="w-32 bg-white border border-[#181512]/20 rounded-xl px-2.5 py-1.5 text-xs font-bold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">Efectivo neto en mano</p>
              <p className="text-lg font-bold text-emerald-800 mt-1">
                {formatoMoneda(efectivoNeto)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">
                Te llevás / retirá (descontando {formatoMoneda(fondoNumerico)})
              </p>
              <p
                className={`text-lg font-bold mt-1 ${efectivoParaLlevar >= 0 ? "text-amber-800" : "text-rose-700"
                  }`}
              >
                {formatoMoneda(efectivoParaLlevar)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">
                Transferencia / Débito / Online
              </p>
              <p className="text-lg font-bold text-[#181512] mt-1">
                {formatoMoneda(bancoYDebitoNeto)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">
                Gastos con Tarjeta de Crédito
              </p>
              <p className="text-lg font-bold text-rose-700 mt-1">
                {formatoMoneda(gastoTarjetaCredito)}
              </p>
            </div>
          </div>
        </section>

        {/* Desglose Negocio vs Casa */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-700" />
                <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                  Gastos Negocio (Apanando)
                </h2>
              </div>
              <span className="text-base font-bold text-rose-700">
                {formatoMoneda(totalGastosNegocio)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-[#f7f4ee] rounded-xl p-3">
                <p className="text-[#575047]">Empleados</p>
                <p className="font-bold text-sm text-[#181512] mt-0.5">
                  {formatoMoneda(gastosEmpleados)}
                </p>
              </div>
              <div className="bg-[#f7f4ee] rounded-xl p-3">
                <p className="text-[#575047]">Mercadería</p>
                <p className="font-bold text-sm text-[#181512] mt-0.5">
                  {formatoMoneda(gastosMercaderia)}
                </p>
              </div>
              <div className="bg-[#f7f4ee] rounded-xl p-3">
                <p className="text-[#575047]">Operativos</p>
                <p className="font-bold text-sm text-[#181512] mt-0.5">
                  {formatoMoneda(gastosOperativosNegocio)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Home className="w-5 h-5 text-amber-700" />
                <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                  Gastos Casa
                </h2>
              </div>
              <span className="text-base font-bold text-rose-700">
                {formatoMoneda(totalGastosCasa)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#f7f4ee] rounded-xl p-3">
                <p className="text-[#575047]">
                  Esenciales (Alquiler, Luz, Gas, Internet, Comida)
                </p>
                <p className="font-bold text-sm text-[#181512] mt-0.5">
                  {formatoMoneda(gastosCasaEsenciales)}
                </p>
              </div>
              <div className="bg-[#f7f4ee] rounded-xl p-3">
                <p className="text-[#575047]">
                  Inesperados (Salidas, Ropa, Juntada)
                </p>
                <p className="font-bold text-sm text-[#181512] mt-0.5">
                  {formatoMoneda(gastosCasaInesperados)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Formulario + Lista */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-apanando text-3xl font-bold text-[#181512]">
              Nuevo movimiento
            </h2>

            {/* Ámbito: Negocio / Casa */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cambiarAmbito("negocio")}
                className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${ambito === "negocio"
                  ? "bg-[#fbbf24] border-[#f59e0b] text-[#181512]"
                  : "bg-[#f7f4ee] border-[#181512]/15 text-[#575047]"
                  }`}
              >
                Negocio (Apanando)
              </button>
              <button
                type="button"
                onClick={() => cambiarAmbito("casa")}
                className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${ambito === "casa"
                  ? "bg-[#fbbf24] border-[#f59e0b] text-[#181512]"
                  : "bg-[#f7f4ee] border-[#181512]/15 text-[#575047]"
                  }`}
              >
                Casa
              </button>
            </div>

            {/* Tipo: Ingreso / Egreso */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTipo("ingreso");
                  setRubro("venta");
                  setCategoria("Milanesas y Empanadas");
                }}
                className={`py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${tipo === "ingreso"
                  ? "bg-emerald-600/15 border-emerald-600 text-emerald-800"
                  : "bg-[#f7f4ee] border-[#181512]/15 text-[#575047]"
                  }`}
              >
                Ingreso
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipo("egreso");
                  const nextRubro: RubroTransaccion =
                    ambito === "casa" ? "esencial_casa" : "mercaderia";
                  setRubro(nextRubro);
                  setCategoria(CATEGORIAS_POR_RUBRO[nextRubro][0]);
                }}
                className={`py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${tipo === "egreso"
                  ? "bg-rose-600/15 border-rose-600 text-rose-800"
                  : "bg-[#f7f4ee] border-[#181512]/15 text-[#575047]"
                  }`}
              >
                Egreso
              </button>
            </div>

            {/* Rubro / Sección */}
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Sección / Clasificación
              </label>
              <select
                value={rubro}
                onChange={(e) =>
                  cambiarRubro(e.target.value as RubroTransaccion)
                }
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="venta">Ventas / Ingresos</option>
                <option value="empleados">Negocio · Pago de Empleados</option>
                <option value="mercaderia">Negocio · Mercadería / Insumos</option>
                <option value="operativo_negocio">
                  Negocio · Gastos Operativos / Fijos
                </option>
                <option value="esencial_casa">
                  Casa · Esenciales (Alquiler, Luz, Gas, Internet, Comida)
                </option>
                <option value="inesperado_casa">
                  Casa · Inesperados (Salidas, Ropa, Juntada)
                </option>
              </select>
            </div>

            {/* Medio de pago */}
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Medio de pago
              </label>
              <select
                value={medioPago}
                onChange={(e) => setMedioPago(e.target.value as MedioPago)}
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="efectivo">Efectivo</option>
                <option value="transferencia">Transferencia</option>
                <option value="debito">Tarjeta de Débito / QR</option>
                <option value="credito">Tarjeta de Crédito</option>
                <option value="pedidosya_online">Pedidos Ya / Online</option>
              </select>
            </div>

            {/* Monto */}
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Monto
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="Ej: 18000"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                required
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] placeholder:text-[#9c9284] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>

            {/* Categoría */}
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Categoría
              </label>
              <input
                type="text"
                list="sugerencias-categoria"
                placeholder="Ej: Pollo, Alquiler, Comida, Ropa..."
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                required
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] placeholder:text-[#9c9284] focus:outline-none focus:border-[#f59e0b]"
              />
              <datalist id="sugerencias-categoria">
                {(CATEGORIAS_POR_RUBRO[rubro] || []).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            {/* Fecha */}
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Fecha
              </label>
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                required
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>

            {/* Descripción */}
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Descripción (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: Pedido mediodía, supermercado..."
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] placeholder:text-[#9c9284] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>

            <button
              type="submit"
              disabled={guardando}
              className="w-full bg-[#fbbf24] hover:bg-[#f59e0b] disabled:opacity-50 text-[#181512] font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {guardando ? "Guardando..." : "Registrar movimiento"}
            </button>
          </form>

          {/* Listado de movimientos */}
          <div className="lg:col-span-2 bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                Movimientos
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {(["todos", "negocio", "casa"] as const).map((amb) => (
                  <button
                    key={amb}
                    type="button"
                    onClick={() => setFiltroAmbito(amb)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${filtroAmbito === amb
                      ? "bg-[#181512] text-white"
                      : "bg-[#f7f4ee] text-[#575047] hover:bg-[#ebe5d8]"
                      }`}
                  >
                    {amb}
                  </button>
                ))}
                {(["todos", "ingreso", "egreso"] as const).map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setFiltroTipo(op)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${filtroTipo === op
                      ? "bg-[#fbbf24] text-[#181512]"
                      : "bg-[#f7f4ee] text-[#575047] hover:bg-[#ebe5d8]"
                      }`}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>

            {cargando ? (
              <p className="text-[#575047] text-sm py-8 text-center">
                Cargando movimientos...
              </p>
            ) : transaccionesFiltradas.length === 0 ? (
              <p className="text-[#575047] text-sm py-8 text-center">
                Todavía no hay movimientos cargados.
              </p>
            ) : (
              <div className="divide-y divide-[#181512]/10">
                {transaccionesFiltradas.map((t) => (
                  <div
                    key={t.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full ${t.tipo === "ingreso"
                            ? "bg-emerald-600/15 text-emerald-800"
                            : "bg-rose-600/15 text-rose-800"
                            }`}
                        >
                          {t.tipo}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#f7f4ee] border border-[#181512]/10 text-[#575047] uppercase">
                          {t.ambito}
                        </span>
                        <span className="font-semibold text-sm text-[#181512]">
                          {t.categoria}
                        </span>
                        <span className="text-xs text-[#73695c]">
                          · {t.medio_pago} · {t.fecha}
                        </span>
                      </div>
                      {t.descripcion && (
                        <p className="text-xs text-[#575047] mt-1">
                          {t.descripcion}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`font-bold text-sm ${t.tipo === "ingreso"
                          ? "text-emerald-700"
                          : "text-rose-700"
                          }`}
                      >
                        {t.tipo === "ingreso" ? "+" : "-"}
                        {formatoMoneda(Number(t.monto))}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleEliminar(t.id)}
                        title="Eliminar"
                        className="text-[#73695c] hover:text-rose-700 transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Buscar movimientos por Día, Mes y Año */}
        <section className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CalendarSearch className="w-6 h-6 text-amber-700 shrink-0" />
              <div>
                <h2 className="font-apanando text-3xl font-bold text-[#181512] leading-none">
                  Buscar movimientos por fecha
                </h2>
                <p className="text-xs text-[#575047] mt-1">
                  Elegí día, mes o año para revisar un día puntual, un mes entero o todo el año
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={limpiarFiltroFecha}
              className="self-start sm:self-center bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ver todo
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Día
              </label>
              <select
                value={diaConsulta}
                onChange={(e) => setDiaConsulta(e.target.value)}
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="todos">Todos los días</option>
                {diasDisponibles.map((d) => (
                  <option key={d} value={d}>
                    Día {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Mes
              </label>
              <select
                value={mesConsulta}
                onChange={(e) => setMesConsulta(e.target.value)}
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="todos">Todos los meses</option>
                {MESES.map((m) => (
                  <option key={m.valor} value={m.valor}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Año
              </label>
              <select
                value={anioConsulta}
                onChange={(e) => setAnioConsulta(e.target.value)}
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="todos">Todos los años</option>
                {aniosDisponibles.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3.5">
            <div>
              <span className="text-xs text-[#575047]">Ingresos del filtro</span>
              <p className="text-base font-bold text-emerald-700">
                {formatoMoneda(ingresosConsulta)}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#575047]">Egresos del filtro</span>
              <p className="text-base font-bold text-rose-700">
                {formatoMoneda(egresosConsulta)}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#575047]">Balance del filtro</span>
              <p
                className={`text-base font-bold ${balanceConsulta >= 0 ? "text-amber-700" : "text-rose-700"
                  }`}
              >
                {formatoMoneda(balanceConsulta)}
              </p>
            </div>
          </div>

          {cargando ? (
            <p className="text-[#575047] text-sm py-6 text-center">
              Buscando movimientos...
            </p>
          ) : movimientosPorFecha.length === 0 ? (
            <p className="text-[#575047] text-sm py-6 text-center">
              No hay movimientos que coincidan con la fecha seleccionada.
            </p>
          ) : (
            <div className="divide-y divide-[#181512]/10">
              {movimientosPorFecha.map((t) => (
                <div
                  key={t.id}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${t.tipo === "ingreso"
                          ? "bg-emerald-600/15 text-emerald-800"
                          : "bg-rose-600/15 text-rose-800"
                          }`}
                      >
                        {t.tipo}
                      </span>
                      <span className="font-semibold text-sm text-[#181512]">
                        {t.categoria}
                      </span>
                      <span className="text-xs font-medium text-[#575047]">
                        · {t.ambito} · {t.medio_pago} · {t.fecha}
                      </span>
                    </div>
                    {t.descripcion && (
                      <p className="text-xs text-[#575047] mt-1">
                        {t.descripcion}
                      </p>
                    )}
                  </div>

                  <span
                    className={`font-bold text-sm ${t.tipo === "ingreso" ? "text-emerald-700" : "text-rose-700"
                      }`}
                  >
                    {t.tipo === "ingreso" ? "+" : "-"}
                    {formatoMoneda(Number(t.monto))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
