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
  ArrowRight,
  ArrowUpCircle,
  Building2,
  CalendarSearch,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Home,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import * as XLSX from "xlsx";

interface FilaPlanillaEditable {
  idFila: string;
  producto: string;
  ventaEfectivo: string;
  ventaTarjetaQr: string;
  pyEfectivo: string;
  pyOnline: string;
  gastoEfectivo: string;
  gastoMercadoPago: string;
}

const PRODUCTOS_BASE = [
  "Pollo",
  "Carnes",
  "Pan",
  "Hamburguesas",
  "Casero",
  "Pescado",
  "Descartable",
  "Huevo",
  "/empleado",
  "Cerdo",
  "Fiambre",
  "Papas / McCain",
  "Verdura/Feria",
  "Sin tac",
  "Cerveza",
  "Gaseosas",
  "Empanadas/Pizzetas",
  "Cloro",
  "Alquiler",
  "Afip",
  "Sal / Sales de campo",
  "Luz/gas",
  "Nafta",
  "Mtto/Matias/celu",
  "Contador",
  "Pedidos YA",
  "Mercaderia",
];

function crearFilasIniciales(
  cantidad = 50,
  prefijo = "init"
): FilaPlanillaEditable[] {
  const totalFilas = Math.max(50, cantidad);
  return Array.from({ length: totalFilas }, (_, idx) => ({
    idFila: `fila-${prefijo}-${idx}`,
    producto: PRODUCTOS_BASE[idx] || "",
    ventaEfectivo: "",
    ventaTarjetaQr: "",
    pyEfectivo: "",
    pyOnline: "",
    gastoEfectivo: "",
    gastoMercadoPago: "",
  }));
}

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

function deducirRubroEgreso(
  categoriaTexto: string,
  ambitoFinal: AmbitoTransaccion
): RubroTransaccion {
  const c = categoriaTexto.toLowerCase().trim();
  if (ambitoFinal === "casa") {
    return c.includes("salida") ||
      c.includes("ropa") ||
      c.includes("juntada") ||
      c.includes("imprevisto")
      ? "inesperado_casa"
      : "esencial_casa";
  }
  if (
    c.includes("emplead") ||
    c.includes("sueldo") ||
    c.includes("adelanto") ||
    c.includes("extra")
  ) {
    return "empleados";
  }
  if (
    c.includes("alquiler") ||
    c.includes("luz") ||
    c.includes("gas") ||
    c.includes("internet") ||
    c.includes("afip") ||
    c.includes("contador") ||
    c.includes("nafta") ||
    c.includes("envío") ||
    c.includes("envio") ||
    c.includes("pedidos ya") ||
    c.includes("expensa") ||
    c.includes("impuesto") ||
    c.includes("mantenimiento") ||
    c.includes("celu") ||
    c.includes("policia") ||
    c.includes("bombero") ||
    c.includes("propaganda") ||
    c.includes("radio")
  ) {
    return "operativo_negocio";
  }
  return "mercaderia";
}

export default function HomePage() {
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [autenticado, setAutenticado] = useState(false);
  const [claveInput, setClaveInput] = useState("");
  const [errorClave, setErrorClave] = useState("");
  const [ingresando, setIngresando] = useState(false);

  const [transacciones, setTransacciones] = useState<Transaccion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardandoPlanilla, setGuardandoPlanilla] = useState(false);
  const [importandoExcel, setImportandoExcel] = useState(false);
  const [mensajeEstado, setMensajeEstado] = useState("");
  const [pestanaActiva, setPestanaActiva] = useState<"resumen" | "planilla">(
    "planilla"
  );

  // Grilla interactiva en la misma pantalla + animación al pasar a otra planilla
  const [filasPlanilla, setFilasPlanilla] = useState<FilaPlanillaEditable[]>(
    () => crearFilasIniciales(50, "init")
  );
  const [nombrePlanillaActiva, setNombrePlanillaActiva] =
    useState("Planilla Diaria");
  const [animandoPlanilla, setAnimandoPlanilla] = useState(false);

  // Filtros principales
  const [filtroTipo, setFiltroTipo] = useState<"todos" | "ingreso" | "egreso">(
    "todos"
  );
  const [filtroAmbito, setFiltroAmbito] = useState<"todos" | AmbitoTransaccion>(
    "todos"
  );
  const [filtroMedioPago, setFiltroMedioPago] = useState<"todos" | MedioPago>(
    "todos"
  );

  // Fondo a dejar en efectivo
  const [fondoEfectivoADejar, setFondoEfectivoADejar] = useState<string>("20000");

  // Consulta por Día / Mes / Año
  const [anioConsulta, setAnioConsulta] = useState<string>("todos");
  const [mesConsulta, setMesConsulta] = useState<string>("todos");
  const [diaConsulta, setDiaConsulta] = useState<string>("todos");

  // Fecha de la planilla / movimientos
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

  const handleEliminar = async (id: number) => {
    const { error } = await supabase.from("transacciones").delete().eq("id", id);
    if (error) {
      console.error("Error al eliminar:", error.message || error);
      alert("No se pudo eliminar el movimiento.");
      return;
    }
    setTransacciones((prev) => prev.filter((item) => item.id !== id));
  };

  const actualizarCeldaPlanilla = (
    idFila: string,
    campo: keyof Omit<FilaPlanillaEditable, "idFila">,
    valor: string
  ) => {
    setFilasPlanilla((prev) =>
      prev.map((f) => (f.idFila === idFila ? { ...f, [campo]: valor } : f))
    );
  };

  const bloquearEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
    }
  };

  const agregarFilaPlanilla = () => {
    setFilasPlanilla((prev) => [
      ...prev,
      {
        idFila: `fila-add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        producto: "",
        ventaEfectivo: "",
        ventaTarjetaQr: "",
        pyEfectivo: "",
        pyOnline: "",
        gastoEfectivo: "",
        gastoMercadoPago: "",
      },
    ]);
  };

  const correrSiguientePlanilla = () => {
    setPestanaActiva("planilla");
    setAnimandoPlanilla(true);
    const sello = String(Date.now());
    setTimeout(() => {
      setFilasPlanilla(crearFilasIniciales(50, sello));
      setNombrePlanillaActiva(`Planilla (${fecha || "Nueva"})`);
      setAnimandoPlanilla(false);
      document
        .getElementById("seccion-planilla-carga")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 220);
  };

  const construirRegistrosDesdeFilas = (
    filas: FilaPlanillaEditable[],
    fechaDestino: string,
    etiquetaOrigen: string
  ): Omit<Transaccion, "id" | "creado_en">[] => {
    const registros: Omit<Transaccion, "id" | "creado_en">[] = [];
    const diaStr = fechaDestino.split("-")[2] || "01";

    for (const fila of filas) {
      const prod = fila.producto.trim();
      const prodLower = prod.toLowerCase();
      const esTransf = prodLower.includes("transf");

      const vEf = normalizarNumero(fila.ventaEfectivo);
      if (vEf > 0) {
        registros.push({
          ambito: "negocio",
          tipo: "ingreso",
          rubro: "venta",
          medio_pago: "efectivo",
          monto: vEf,
          categoria: "Ventas Mostrador",
          descripcion: `${etiquetaOrigen} · Día ${diaStr} · Efectivo`,
          fecha: fechaDestino,
        });
      }

      const vTarj = normalizarNumero(fila.ventaTarjetaQr);
      if (vTarj > 0) {
        registros.push({
          ambito: "negocio",
          tipo: "ingreso",
          rubro: "venta",
          medio_pago: esTransf ? "transferencia" : "debito",
          monto: vTarj,
          categoria: esTransf ? "Transferencia" : "Tarjeta / QR",
          descripcion: `${etiquetaOrigen} · Día ${diaStr} · ${esTransf ? "Transferencia" : "Débito / Tarjeta QR"
            }`,
          fecha: fechaDestino,
        });
      }

      const pyEf = normalizarNumero(fila.pyEfectivo);
      if (pyEf > 0) {
        registros.push({
          ambito: "negocio",
          tipo: "ingreso",
          rubro: "venta",
          medio_pago: "efectivo",
          monto: pyEf,
          categoria: "Pedidos Ya",
          descripcion: `${etiquetaOrigen} · Día ${diaStr} · Pedidos Ya Efectivo`,
          fecha: fechaDestino,
        });
      }

      const pyOn = normalizarNumero(fila.pyOnline);
      if (pyOn > 0) {
        registros.push({
          ambito: "negocio",
          tipo: "ingreso",
          rubro: "venta",
          medio_pago: "pedidosya_online",
          monto: pyOn,
          categoria: "Pedidos Ya",
          descripcion: `${etiquetaOrigen} · Día ${diaStr} · Pedidos Ya Online`,
          fecha: fechaDestino,
        });
      }

      const gEf = normalizarNumero(fila.gastoEfectivo);
      if (gEf > 0) {
        const cat = prod || "Gasto Efectivo";
        registros.push({
          ambito: "negocio",
          tipo: "egreso",
          rubro: deducirRubroEgreso(cat, "negocio"),
          medio_pago: "efectivo",
          monto: gEf,
          categoria: cat,
          descripcion: `${etiquetaOrigen} · ${cat} (Efectivo)`,
          fecha: fechaDestino,
        });
      }

      const gMp = normalizarNumero(fila.gastoMercadoPago);
      if (gMp > 0) {
        const cat = prod || "Transferencia";
        registros.push({
          ambito: "negocio",
          tipo: "egreso",
          rubro: deducirRubroEgreso(cat, "negocio"),
          medio_pago: "transferencia",
          monto: gMp,
          categoria: cat,
          descripcion: `${etiquetaOrigen} · ${cat} (Transferencia / MP)`,
          fecha: fechaDestino,
        });
      }
    }

    return registros;
  };

  // Guardar lo anotado en la planilla en vivo y pasar a la siguiente planilla
  const handleGuardarPlanillaEnVivo = async () => {
    const fechaDestino =
      fecha ||
      (() => {
        const hoy = new Date();
        const yyyy = hoy.getFullYear();
        const mm = String(hoy.getMonth() + 1).padStart(2, "0");
        const dd = String(hoy.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
      })();

    const registros = construirRegistrosDesdeFilas(
      filasPlanilla,
      fechaDestino,
      nombrePlanillaActiva
    );

    if (registros.length === 0) {
      setMensajeEstado(
        "Anotá al menos un monto mayor a 0 en la planilla antes de guardar."
      );
      return;
    }

    setGuardandoPlanilla(true);
    setMensajeEstado("");

    const tamanoLote = 50;
    for (let i = 0; i < registros.length; i += tamanoLote) {
      const lote = registros.slice(i, i + tamanoLote);
      const { error } = await supabase.from("transacciones").insert(lote);
      if (error) {
        console.error("Error guardando planilla:", error.message || error);
        setMensajeEstado(`Error al guardar en Supabase: ${error.message}`);
        setGuardandoPlanilla(false);
        return;
      }
    }

    setGuardandoPlanilla(false);
    setMensajeEstado(
      `Se guardaron ${registros.length} movimientos de "${nombrePlanillaActiva}" (${fechaDestino}). Listo para la siguiente planilla.`
    );
    await cargarTransacciones();
    correrSiguientePlanilla();
  };

  // Importar planilla Excel (.xlsx / .csv), cargarla en la grilla en vivo y guardarla
  const handleImportarExcel = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportandoExcel(true);
    setMensajeEstado("");

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", cellDates: false });

      const fechaFallback = fecha || new Date().toISOString().slice(0, 10);
      const [anioDefecto, mesDefecto] = fechaFallback.split("-");

      const nombreLower = file.name.toLowerCase();
      const matchAnio = nombreLower.match(/\b(20\d{2})\b/);
      const anioArchivo = matchAnio ? matchAnio[1] : anioDefecto || "2026";

      const mapaMesesNombre: Record<string, string> = {
        enero: "01",
        febrero: "02",
        marzo: "03",
        abril: "04",
        mayo: "05",
        junio: "06",
        julio: "07",
        agosto: "08",
        septiembre: "09",
        setiembre: "09",
        octubre: "10",
        noviembre: "11",
        diciembre: "12",
      };

      let mesArchivo = mesDefecto || "12";
      for (const [nombreMes, numMes] of Object.entries(mapaMesesNombre)) {
        if (nombreLower.includes(nombreMes)) {
          mesArchivo = numMes;
          break;
        }
      }

      const registrosAInsertar: Omit<Transaccion, "id" | "creado_en">[] = [];
      const filasCargadasEnGrilla: FilaPlanillaEditable[] = [];

      for (const nombreHoja of workbook.SheetNames) {
        const ws = workbook.Sheets[nombreHoja];
        const matriz = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          defval: "",
        });

        if (!matriz || matriz.length === 0) continue;

        const matchDiaHoja = nombreHoja.trim().match(/^(\d{1,2})$/);
        const diaStr = matchDiaHoja
          ? String(Number(matchDiaHoja[1])).padStart(2, "0")
          : fechaFallback.split("-")[2] || "01";
        const fechaHoja = `${anioArchivo}-${mesArchivo}-${diaStr}`;

        for (let i = 2; i < matriz.length; i++) {
          const fila = matriz[i] || [];
          const colA = String(fila[0] ?? "").trim().toLowerCase();
          const colProd = String(fila[5] ?? "").trim();
          const colProdLower = colProd.toLowerCase();

          if (
            colProdLower === "total" ||
            colA === "total" ||
            colA === "ventas" ||
            String(fila[1] ?? "").trim().toLowerCase() === "ventas"
          ) {
            break;
          }

          const vEf = normalizarNumero(fila[1]);
          const vTarj = normalizarNumero(fila[2]);
          const pyEf = normalizarNumero(fila[3]);
          const pyOn = normalizarNumero(fila[4]);
          const gEf = normalizarNumero(fila[6]);
          const gMp = normalizarNumero(fila[7]);

          if (
            colProd ||
            vEf > 0 ||
            vTarj > 0 ||
            pyEf > 0 ||
            pyOn > 0 ||
            gEf > 0 ||
            gMp > 0
          ) {
            filasCargadasEnGrilla.push({
              idFila: `${nombreHoja}-${i}`,
              producto: colProd,
              ventaEfectivo: vEf > 0 ? String(vEf) : "",
              ventaTarjetaQr: vTarj > 0 ? String(vTarj) : "",
              pyEfectivo: pyEf > 0 ? String(pyEf) : "",
              pyOnline: pyOn > 0 ? String(pyOn) : "",
              gastoEfectivo: gEf > 0 ? String(gEf) : "",
              gastoMercadoPago: gMp > 0 ? String(gMp) : "",
            });
          }

          const esTransf =
            colA.includes("transf") || colProdLower.includes("transf");

          if (vEf > 0) {
            registrosAInsertar.push({
              ambito: "negocio",
              tipo: "ingreso",
              rubro: "venta",
              medio_pago: "efectivo",
              monto: vEf,
              categoria: "Ventas Mostrador",
              descripcion: `Día ${diaStr} · Efectivo`,
              fecha: fechaHoja,
            });
          }

          if (vTarj > 0) {
            registrosAInsertar.push({
              ambito: "negocio",
              tipo: "ingreso",
              rubro: "venta",
              medio_pago: esTransf ? "transferencia" : "debito",
              monto: vTarj,
              categoria: esTransf ? "Transferencia" : "Tarjeta / QR",
              descripcion: `Día ${diaStr} · ${esTransf ? "Transferencia" : "Débito / Tarjeta QR"
                }`,
              fecha: fechaHoja,
            });
          }

          if (pyEf > 0) {
            registrosAInsertar.push({
              ambito: "negocio",
              tipo: "ingreso",
              rubro: "venta",
              medio_pago: "efectivo",
              monto: pyEf,
              categoria: "Pedidos Ya",
              descripcion: `Día ${diaStr} · Pedidos Ya Efectivo`,
              fecha: fechaHoja,
            });
          }

          if (pyOn > 0) {
            registrosAInsertar.push({
              ambito: "negocio",
              tipo: "ingreso",
              rubro: "venta",
              medio_pago: "pedidosya_online",
              monto: pyOn,
              categoria: "Pedidos Ya",
              descripcion: `Día ${diaStr} · Pedidos Ya Online`,
              fecha: fechaHoja,
            });
          }

          if (gEf > 0) {
            const cat = colProd || "Gasto Efectivo";
            registrosAInsertar.push({
              ambito: "negocio",
              tipo: "egreso",
              rubro: deducirRubroEgreso(cat, "negocio"),
              medio_pago: "efectivo",
              monto: gEf,
              categoria: cat,
              descripcion: `Día ${diaStr} · ${cat} (Efectivo)`,
              fecha: fechaHoja,
            });
          }

          if (gMp > 0) {
            const cat = colProd || "Transferencia";
            registrosAInsertar.push({
              ambito: "negocio",
              tipo: "egreso",
              rubro: deducirRubroEgreso(cat, "negocio"),
              medio_pago: "transferencia",
              monto: gMp,
              categoria: cat,
              descripcion: `Día ${diaStr} · ${cat} (Transferencia / MP)`,
              fecha: fechaHoja,
            });
          }
        }
      }

      if (filasCargadasEnGrilla.length > 0) {
        const filasConMinimo50 = [...filasCargadasEnGrilla];
        const idsFilaImportada = new Set(
          filasConMinimo50.map((fila) => fila.idFila)
        );
        while (filasConMinimo50.length < 50) {
          const idx = filasConMinimo50.length;
          let idFila = `imp-extra-${file.name}-${idx}`;
          while (idsFilaImportada.has(idFila)) {
            idFila = `imp-extra-${idFila}`;
          }
          idsFilaImportada.add(idFila);
          filasConMinimo50.push({
            idFila,
            producto: PRODUCTOS_BASE[idx] || "",
            ventaEfectivo: "",
            ventaTarjetaQr: "",
            pyEfectivo: "",
            pyOnline: "",
            gastoEfectivo: "",
            gastoMercadoPago: "",
          });
        }

        setPestanaActiva("planilla");
        setAnimandoPlanilla(true);
        setTimeout(() => {
          setFilasPlanilla(filasConMinimo50);
          setNombrePlanillaActiva(file.name);
          setAnimandoPlanilla(false);
        }, 180);
      }

      if (registrosAInsertar.length === 0) {
        setMensajeEstado(
          `Planilla "${file.name}" cargada en la grilla para anotar (sin montos numéricos previos).`
        );
        setImportandoExcel(false);
        return;
      }

      const tamanoLote = 50;
      for (let i = 0; i < registrosAInsertar.length; i += tamanoLote) {
        const lote = registrosAInsertar.slice(i, i + tamanoLote);
        const { error } = await supabase.from("transacciones").insert(lote);
        if (error) {
          console.error("Error importando Excel:", error.message || error);
          setMensajeEstado(`Error al guardar en Supabase: ${error.message}`);
          setImportandoExcel(false);
          return;
        }
      }

      setMensajeEstado(
        `Se importaron ${registrosAInsertar.length} movimientos desde "${file.name}" y podés seguir anotando en la planilla.`
      );
      await cargarTransacciones();
    } catch (err) {
      console.error(err);
      setMensajeEstado("No se pudo leer el archivo Excel/CSV.");
    } finally {
      setImportandoExcel(false);
      e.target.value = "";
    }
  };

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
      { Concepto: "Total de Caja (=B49+D49-G43)", Monto: totalCajaPlanilla },
      { Concepto: "Fondo Efectivo a Dejar", Monto: fondoNumerico },
      {
        Concepto: "Efectivo Disponible para Retirar / Llevar",
        Monto: efectivoParaLlevar,
      },
      { Concepto: "Tarjeta / QR Neto", Monto: tarjetaQrNeto },
      {
        Concepto: "Transferencia / Mercado Pago Neto",
        Monto: transferenciaNeto,
      },
      { Concepto: "Pedidos Ya Online Neto", Monto: pedidosYaOnlineNeto },
    ];

    const wb = XLSX.utils.book_new();
    const wsMov = XLSX.utils.json_to_sheet(filasMovimientos);
    const wsRes = XLSX.utils.json_to_sheet(resumenCanales);

    XLSX.utils.book_append_sheet(wb, wsMov, "Movimientos");
    XLSX.utils.book_append_sheet(wb, wsRes, "Arqueo y Resumen");

    XLSX.writeFile(wb, `gestor_apanando_${fecha || "export"}.xlsx`);
  };

  // Totales de la planilla en vivo
  const vivoVentaEf = filasPlanilla.reduce(
    (acc, f) => acc + normalizarNumero(f.ventaEfectivo),
    0
  );
  const vivoVentaTarj = filasPlanilla.reduce(
    (acc, f) => acc + normalizarNumero(f.ventaTarjetaQr),
    0
  );
  const vivoPyEf = filasPlanilla.reduce(
    (acc, f) => acc + normalizarNumero(f.pyEfectivo),
    0
  );
  const vivoPyOn = filasPlanilla.reduce(
    (acc, f) => acc + normalizarNumero(f.pyOnline),
    0
  );
  const vivoGastoEf = filasPlanilla.reduce(
    (acc, f) => acc + normalizarNumero(f.gastoEfectivo),
    0
  );
  const vivoGastoMp = filasPlanilla.reduce(
    (acc, f) => acc + normalizarNumero(f.gastoMercadoPago),
    0
  );
  const vivoTotalCaja = vivoVentaEf + vivoPyEf - vivoGastoEf;

  // Métricas generales
  const totalIngresos = transacciones
    .filter((t) => t.tipo === "ingreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const totalEgresos = transacciones
    .filter((t) => t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const balanceNeto = totalIngresos - totalEgresos;

  const fechaReferencia = fecha || "";

  // Caja del día anterior (todo lo anterior a la fecha de trabajo actual)
  const cajaDiaAnterior = fechaReferencia
    ? transacciones
        .filter(
          (t) =>
            t.ambito === "negocio" &&
            t.medio_pago === "efectivo" &&
            t.fecha < fechaReferencia
        )
        .reduce(
          (acc, t) =>
            acc + (t.tipo === "ingreso" ? Number(t.monto) : -Number(t.monto)),
          0
        )
    : 0;

  // Caja neta solo de la fecha seleccionada
  const cajaDelDiaActual = fechaReferencia
    ? transacciones
        .filter(
          (t) =>
            t.ambito === "negocio" &&
            t.medio_pago === "efectivo" &&
            t.fecha === fechaReferencia
        )
        .reduce(
          (acc, t) =>
            acc + (t.tipo === "ingreso" ? Number(t.monto) : -Number(t.monto)),
          0
        )
    : 0;

  // Arrastre día anterior + movimiento de hoy
  const cajaAcumuladaConAyer = cajaDiaAnterior + cajaDelDiaActual;
  const totalCajaPlanilla = cajaAcumuladaConAyer;

  const fondoNumerico = Math.max(0, parseFloat(fondoEfectivoADejar) || 0);
  const efectivoParaLlevar = totalCajaPlanilla - fondoNumerico;

  const tarjetaQrNeto = transacciones
    .filter((t) => t.medio_pago === "debito")
    .reduce(
      (acc, t) =>
        acc + (t.tipo === "ingreso" ? Number(t.monto) : -Number(t.monto)),
      0
    );

  const transferenciaNeto = transacciones
    .filter((t) => t.medio_pago === "transferencia")
    .reduce(
      (acc, t) =>
        acc + (t.tipo === "ingreso" ? Number(t.monto) : -Number(t.monto)),
      0
    );

  const pedidosYaOnlineNeto = transacciones
    .filter((t) => t.medio_pago === "pedidosya_online")
    .reduce(
      (acc, t) =>
        acc + (t.tipo === "ingreso" ? Number(t.monto) : -Number(t.monto)),
      0
    );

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

  const transaccionesFiltradas = movimientosPorFecha.filter((t) => {
    if (filtroTipo !== "todos" && t.tipo !== filtroTipo) return false;
    if (filtroAmbito !== "todos" && t.ambito !== filtroAmbito) return false;
    if (filtroMedioPago !== "todos" && t.medio_pago !== filtroMedioPago)
      return false;
    return true;
  });

  const ingresosConsulta = movimientosPorFecha
    .filter((t) => t.tipo === "ingreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const egresosConsulta = movimientosPorFecha
    .filter((t) => t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const balanceConsulta = ingresosConsulta - egresosConsulta;

  const cajaConsulta =
    movimientosPorFecha
      .filter(
        (t) =>
          t.ambito === "negocio" &&
          t.tipo === "ingreso" &&
          t.medio_pago === "efectivo"
      )
      .reduce((acc, t) => acc + Number(t.monto), 0) -
    movimientosPorFecha
      .filter(
        (t) =>
          t.ambito === "negocio" &&
          t.tipo === "egreso" &&
          t.medio_pago === "efectivo"
      )
      .reduce((acc, t) => acc + Number(t.monto), 0);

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

  const etiquetaMedioPago = (medio: MedioPago) => {
    switch (medio) {
      case "efectivo":
        return "Efectivo";
      case "debito":
        return "Tarjeta / QR";
      case "transferencia":
        return "Transferencia / MP";
      case "pedidosya_online":
        return "Pedidos Ya Online";
      case "credito":
        return "Tarjeta de Crédito";
      default:
        return medio;
    }
  };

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

      <div className="relative z-10 max-w-6xl mx-auto space-y-6">
        {/* Encabezado + Acciones */}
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
                Todo en una misma vista: subí tu planilla, anotá directo y corré a la siguiente
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer">
              <Upload className="w-4 h-4 text-emerald-700" />
              {importandoExcel ? "Importando..." : "Subir Planilla Excel"}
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

        {mensajeEstado && (
          <div className="bg-white/95 border border-[#f59e0b]/60 rounded-2xl px-4 py-3 text-xs font-semibold text-[#181512] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{mensajeEstado}</span>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Secciones del gestor financiero"
          className="flex gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={pestanaActiva === "planilla"}
            onClick={() => setPestanaActiva("planilla")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              pestanaActiva === "planilla"
                ? "bg-[#fbbf24] text-[#181512]"
                : "bg-white/85 border border-[#181512]/15 text-[#575047]"
            }`}
          >
            Planilla
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pestanaActiva === "resumen"}
            onClick={() => setPestanaActiva("resumen")}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              pestanaActiva === "resumen"
                ? "bg-[#fbbf24] text-[#181512]"
                : "bg-white/85 border border-[#181512]/15 text-[#575047]"
            }`}
          >
            Resumen
          </button>
        </div>

        {pestanaActiva === "resumen" && (
          <>
        {/* 1. Totales generales */}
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

        {/* 2. Barra de Día / Mes / Año debajo de los totales */}
        <section className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarSearch className="w-5 h-5 text-amber-700" />
              <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                Filtro por día, mes y año
              </h2>
            </div>

            <button
              type="button"
              onClick={limpiarFiltroFecha}
              className="bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer self-start sm:self-auto"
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
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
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
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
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
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3.5">
              <p className="text-xs text-[#575047]">Ingresos del filtro</p>
              <p className="text-lg font-bold text-emerald-700 mt-1">
                {formatoMoneda(ingresosConsulta)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3.5">
              <p className="text-xs text-[#575047]">Egresos del filtro</p>
              <p className="text-lg font-bold text-rose-700 mt-1">
                {formatoMoneda(egresosConsulta)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3.5">
              <p className="text-xs text-[#575047]">Caja Efectivo del filtro</p>
              <p
                className={`text-lg font-bold mt-1 ${cajaConsulta >= 0 ? "text-emerald-800" : "text-rose-700"
                  }`}
              >
                {formatoMoneda(cajaConsulta)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3.5">
              <p className="text-xs text-[#575047]">Balance del filtro</p>
              <p
                className={`text-lg font-bold mt-1 ${balanceConsulta >= 0 ? "text-amber-800" : "text-rose-700"
                  }`}
              >
                {formatoMoneda(balanceConsulta)}
              </p>
            </div>
          </div>
        </section>
          </>
        )}

        {/* 3. Planilla en vivo: Subir, Anotar y Correr a la siguiente */}
        {pestanaActiva === "planilla" && (
        <div
          id="seccion-planilla-carga"
          className={`bg-white/90 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4 transition-all duration-200 ${animandoPlanilla
            ? "opacity-30 translate-x-3"
            : "opacity-100 translate-x-0"
            }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-amber-700" />
              <div>
                <h2 className="font-apanando text-3xl font-bold text-[#181512] leading-none">
                  Planilla en vivo · {nombrePlanillaActiva}
                </h2>
                <p className="text-xs text-[#575047] mt-1">
                  Anotá directo en las celdas o subí un Excel; al guardar podés correr a la siguiente planilla
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-semibold text-[#575047]">
                  Fecha:
                </label>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="bg-white border border-[#181512]/20 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
                />
              </div>

              <button
                type="button"
                onClick={agregarFilaPlanilla}
                className="bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar fila
              </button>

              <button
                type="button"
                onClick={correrSiguientePlanilla}
                className="bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                Correr planilla
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={guardandoPlanilla}
                onClick={handleGuardarPlanillaEnVivo}
                className="bg-[#fbbf24] hover:bg-[#f59e0b] disabled:opacity-50 text-[#181512] font-bold px-4 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                {guardandoPlanilla
                  ? "Guardando..."
                  : "Guardar y pasar a siguiente"}
              </button>
            </div>
          </div>

          {/* Resumen rápido de la planilla actual */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-2.5">
              <p className="text-[#575047]">Ventas Efectivo</p>
              <p className="font-bold text-emerald-800 mt-0.5">
                {formatoMoneda(vivoVentaEf)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-2.5">
              <p className="text-[#575047]">Tarjeta / QR</p>
              <p className="font-bold text-sky-800 mt-0.5">
                {formatoMoneda(vivoVentaTarj)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-2.5">
              <p className="text-[#575047]">PY Efectivo</p>
              <p className="font-bold text-emerald-800 mt-0.5">
                {formatoMoneda(vivoPyEf)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-2.5">
              <p className="text-[#575047]">PY Online</p>
              <p className="font-bold text-[#181512] mt-0.5">
                {formatoMoneda(vivoPyOn)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-2.5">
              <p className="text-[#575047]">Gastos Efectivo</p>
              <p className="font-bold text-rose-700 mt-0.5">
                {formatoMoneda(vivoGastoEf)}
              </p>
            </div>
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-2.5">
              <p className="text-[#575047]">Gastos MP / Transf.</p>
              <p className="font-bold text-indigo-800 mt-0.5">
                {formatoMoneda(vivoGastoMp)}
              </p>
            </div>
            <div className="bg-[#fde68a]/40 border border-[#f59e0b]/40 rounded-xl p-2.5">
              <p className="text-[#575047]">Total Caja Planilla</p>
              <p
                className={`font-bold mt-0.5 ${vivoTotalCaja >= 0 ? "text-emerald-900" : "text-rose-800"
                  }`}
              >
                {formatoMoneda(vivoTotalCaja)}
              </p>
            </div>
          </div>

          {/* Grilla editable */}
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto border border-[#181512]/15 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#f7f4ee] text-[#181512] border-b border-[#181512]/15">
                <tr>
                  <th className="py-2 px-2.5 font-bold">Ventas · Efectivo</th>
                  <th className="py-2 px-2.5 font-bold">Ventas · Tarjeta / QR</th>
                  <th className="py-2 px-2.5 font-bold">Pedidos Ya · Ef.</th>
                  <th className="py-2 px-2.5 font-bold">Pedidos Ya · Online</th>
                  <th className="py-2 px-2.5 font-bold">Gasto · Producto</th>
                  <th className="py-2 px-2.5 font-bold">Gasto · Efectivo</th>
                  <th className="py-2 px-2.5 font-bold">
                    Gasto · Mercado Pago
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#181512]/10 bg-white">
                {filasPlanilla.map((fila) => (
                  <tr key={fila.idFila} className="hover:bg-[#f7f4ee]/50">
                    <td className="p-1.5">
                      <input
                        type="number"
                        placeholder="0"
                        value={fila.ventaEfectivo}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "ventaEfectivo",
                            e.target.value
                          )
                        }
                        className="w-24 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        placeholder="0"
                        value={fila.ventaTarjetaQr}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "ventaTarjetaQr",
                            e.target.value
                          )
                        }
                        className="w-28 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        placeholder="0"
                        value={fila.pyEfectivo}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "pyEfectivo",
                            e.target.value
                          )
                        }
                        className="w-24 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        placeholder="0"
                        value={fila.pyOnline}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "pyOnline",
                            e.target.value
                          )
                        }
                        className="w-24 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="text"
                        placeholder="Producto / concepto"
                        value={fila.producto}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "producto",
                            e.target.value
                          )
                        }
                        className="w-40 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs font-medium focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        placeholder="0"
                        value={fila.gastoEfectivo}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "gastoEfectivo",
                            e.target.value
                          )
                        }
                        className="w-24 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        placeholder="0"
                        value={fila.gastoMercadoPago}
                        onKeyDown={bloquearEnter}
                        onChange={(e) =>
                          actualizarCeldaPlanilla(
                            fila.idFila,
                            "gastoMercadoPago",
                            e.target.value
                          )
                        }
                        className="w-28 bg-white border border-[#181512]/15 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[#f59e0b]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {pestanaActiva === "resumen" && (
          <>
        {/* 4. Arqueo por medio de pago */}
        <section className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-amber-700" />
              <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                Arqueo por medio de pago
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">
                Total de Caja (Ef. + PY Ef. − Gastos Ef.)
              </p>
              <p
                className={`text-lg font-bold mt-1 ${totalCajaPlanilla >= 0 ? "text-emerald-800" : "text-rose-700"
                  }`}
              >
                {formatoMoneda(totalCajaPlanilla)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">
                Disponible (desc. {formatoMoneda(fondoNumerico)})
              </p>
              <p className="text-lg font-bold text-amber-800 mt-1">
                {formatoMoneda(efectivoParaLlevar)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">Débito / Tarjeta QR</p>
              <p className="text-lg font-bold text-sky-800 mt-1">
                {formatoMoneda(tarjetaQrNeto)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">
                Transferencia / Mercado Pago
              </p>
              <p className="text-lg font-bold text-indigo-800 mt-1">
                {formatoMoneda(transferenciaNeto)}
              </p>
            </div>

            <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-4">
              <p className="text-xs text-[#575047]">Pedidos Ya Online</p>
              <p className="text-lg font-bold text-[#181512] mt-1">
                {formatoMoneda(pedidosYaOnlineNeto)}
              </p>
            </div>
          </div>
        </section>

        {/* 5. Negocio vs Casa */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-700" />
                <h3 className="font-apanando text-2xl font-bold text-[#181512]">
                  Gastos Negocio (Apanando)
                </h3>
              </div>
              <span className="text-base font-bold text-rose-700">
                {formatoMoneda(totalGastosNegocio)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3">
                <p className="text-[#575047]">Mercadería</p>
                <p className="font-bold text-[#181512] mt-1">
                  {formatoMoneda(gastosMercaderia)}
                </p>
              </div>
              <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3">
                <p className="text-[#575047]">Empleados</p>
                <p className="font-bold text-[#181512] mt-1">
                  {formatoMoneda(gastosEmpleados)}
                </p>
              </div>
              <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3">
                <p className="text-[#575047]">Operativos</p>
                <p className="font-bold text-[#181512] mt-1">
                  {formatoMoneda(gastosOperativosNegocio)}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Home className="w-5 h-5 text-amber-700" />
                <h3 className="font-apanando text-2xl font-bold text-[#181512]">
                  Gastos Casa
                </h3>
              </div>
              <span className="text-base font-bold text-rose-700">
                {formatoMoneda(totalGastosCasa)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3">
                <p className="text-[#575047]">Esenciales</p>
                <p className="font-bold text-[#181512] mt-1">
                  {formatoMoneda(gastosCasaEsenciales)}
                </p>
              </div>
              <div className="bg-[#f7f4ee] border border-[#181512]/10 rounded-xl p-3">
                <p className="text-[#575047]">Inesperados</p>
                <p className="font-bold text-[#181512] mt-1">
                  {formatoMoneda(gastosCasaInesperados)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Listado de movimientos */}
        <section className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="font-apanando text-3xl font-bold text-[#181512]">
              Movimientos ({transaccionesFiltradas.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filtroTipo}
                onChange={(e) =>
                  setFiltroTipo(
                    e.target.value as "todos" | "ingreso" | "egreso"
                  )
                }
                className="bg-white border border-[#181512]/20 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="todos">Todos los tipos</option>
                <option value="ingreso">Solo ingresos</option>
                <option value="egreso">Solo egresos</option>
              </select>

              <select
                value={filtroAmbito}
                onChange={(e) =>
                  setFiltroAmbito(e.target.value as "todos" | AmbitoTransaccion)
                }
                className="bg-white border border-[#181512]/20 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="todos">Negocio + Casa</option>
                <option value="negocio">Solo Negocio</option>
                <option value="casa">Solo Casa</option>
              </select>

              <select
                value={filtroMedioPago}
                onChange={(e) =>
                  setFiltroMedioPago(e.target.value as "todos" | MedioPago)
                }
                className="bg-white border border-[#181512]/20 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#181512] focus:outline-none focus:border-[#f59e0b]"
              >
                <option value="todos">Todos los medios</option>
                <option value="efectivo">Efectivo</option>
                <option value="debito">Tarjeta / QR</option>
                <option value="transferencia">Transferencia / MP</option>
                <option value="pedidosya_online">Pedidos Ya Online</option>
                <option value="credito">Tarjeta de Crédito</option>
              </select>
            </div>
          </div>

          {cargando ? (
            <p className="text-sm text-[#575047] py-6 text-center">
              Cargando movimientos...
            </p>
          ) : transaccionesFiltradas.length === 0 ? (
            <p className="text-sm text-[#575047] py-6 text-center">
              No hay movimientos para mostrar con estos filtros.
            </p>
          ) : (
            <div className="divide-y divide-[#181512]/10 max-h-[540px] overflow-y-auto pr-1">
              {transaccionesFiltradas.map((t) => (
                <div
                  key={t.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#181512]">
                        {t.categoria}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#f7f4ee] border border-[#181512]/10 text-[#575047] font-semibold">
                        {t.ambito === "casa" ? "Casa" : "Negocio"} ·{" "}
                        {etiquetaMedioPago(t.medio_pago)}
                      </span>
                      <span className="text-[11px] text-[#786f64]">
                        {t.fecha}
                      </span>
                    </div>
                    {t.descripcion && (
                      <p className="text-xs text-[#575047] truncate mt-0.5">
                        {t.descripcion}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-bold ${t.tipo === "ingreso"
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
                      className="text-[#786f64] hover:text-rose-700 p-1 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
          </>
        )}
      </div>
    </main>
  );
}
