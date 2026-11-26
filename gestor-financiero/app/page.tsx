"use client";

import { supabase, type Transaccion } from "@/lib/supabase";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarSearch,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  Trash2,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";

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

export default function HomePage() {
  const [verificandoSesion, setVerificandoSesion] = useState(true);
  const [autenticado, setAutenticado] = useState(false);
  const [claveInput, setClaveInput] = useState("");
  const [errorClave, setErrorClave] = useState("");
  const [ingresando, setIngresando] = useState(false);

  const [transacciones, setTransacciones] = useState<Transaccion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [filtro, setFiltro] = useState<"todos" | "ingreso" | "egreso">("todos");

  // Estados para la consulta por Día / Mes / Año
  const [anioConsulta, setAnioConsulta] = useState<string>("todos");
  const [mesConsulta, setMesConsulta] = useState<string>("todos");
  const [diaConsulta, setDiaConsulta] = useState<string>("todos");

  const [tipo, setTipo] = useState<"ingreso" | "egreso">("ingreso");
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
      setTransacciones(data as Transaccion[]);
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
        tipo,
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
        `No se pudo guardar: ${error.message || "Revisá la tabla en Supabase o las variables .env.local"}`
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

  const totalIngresos = transacciones
    .filter((t) => t.tipo === "ingreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const totalEgresos = transacciones
    .filter((t) => t.tipo === "egreso")
    .reduce((acc, t) => acc + Number(t.monto), 0);

  const balanceNeto = totalIngresos - totalEgresos;

  const transaccionesFiltradas =
    filtro === "todos"
      ? transacciones
      : transacciones.filter((t) => t.tipo === filtro);

  // Años disponibles en las transacciones + año actual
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

  // Filtrado por Día / Mes / Año para la sección inferior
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

      <div className="relative z-10 max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-4 sm:px-6">
          <div className="flex items-center gap-4">
            <img
              src="/logo-apanando.jpeg"
              alt="Apanando Compañía de Milanesas"
              className="w-24 h-24 rounded-full object-contain p-1 bg-[#f7f4ee] border-2 border-[#f59e0b] shrink-0"
            />
            <div>
              <span className="inline-block text-[11px] uppercase tracking-wider font-bold text-[#92400e] bg-[#fde68a]/70 border border-[#f59e0b]/40 px-2.5 py-0.5 rounded-full mb-1">
                Compañía de Milanesas
              </span>
              <h1 className="font-apanando text-4xl sm:text-5xl font-bold tracking-tight text-[#181512] leading-none">
                Gestor Financiero · Apanando
              </h1>
              <p className="text-[#575047] text-sm mt-1">
                Control rápido de ingresos, egresos y caja del negocio
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="self-start sm:self-center bg-[#f7f4ee] hover:bg-[#ebe5d8] text-[#181512] border border-[#181512]/15 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Bloquear
          </button>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#575047]">Ingresos</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">
                {formatoMoneda(totalIngresos)}
              </p>
            </div>
            <ArrowUpCircle className="w-8 h-8 text-emerald-600" />
          </div>

          <div className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-[#575047]">Egresos</p>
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

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSubmit}
            className="bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4 h-fit"
          >
            <h2 className="font-apanando text-3xl font-bold text-[#181512]">
              Nuevo movimiento
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTipo("ingreso");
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
                  setCategoria("Carne / Pollo / Insumos");
                }}
                className={`py-2 rounded-xl text-sm font-semibold border transition cursor-pointer ${tipo === "egreso"
                  ? "bg-rose-600/15 border-rose-600 text-rose-800"
                  : "bg-[#f7f4ee] border-[#181512]/15 text-[#575047]"
                  }`}
              >
                Egreso
              </button>
            </div>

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

            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Categoría
              </label>
              <input
                type="text"
                placeholder="Ej: Milanesas, Empanadas, Insumos, Envío..."
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                required
                className="w-full bg-white border border-[#181512]/20 rounded-xl px-3 py-2 text-sm text-[#181512] placeholder:text-[#9c9284] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>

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

            <div>
              <label className="block text-xs font-medium text-[#575047] mb-1">
                Descripción (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: Pedido mediodía, bolsa de rebozado..."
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

          <div className="lg:col-span-2 bg-white/85 backdrop-blur-sm border border-[#181512]/15 shadow-sm rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-apanando text-3xl font-bold text-[#181512]">
                Movimientos
              </h2>
              <div className="flex gap-1.5">
                {(["todos", "ingreso", "egreso"] as const).map((op) => (
                  <button
                    key={op}
                    onClick={() => setFiltro(op)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${filtro === op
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
                        <span className="font-semibold text-sm text-[#181512]">
                          {t.categoria}
                        </span>
                        <span className="text-xs text-[#73695c]">{t.fecha}</span>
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

        {/* Sección inferior: Consultar movimientos por Día, Mes y Año */}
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

          {/* Selectores Día / Mes / Año */}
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

          {/* Resumen del filtro de fecha */}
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

          {/* Lista de resultados por fecha */}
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
                        {t.fecha}
                      </span>
                    </div>
                    {t.descripcion && (
                      <p className="text-xs text-[#575047] mt-1">
                        {t.descripcion}
                      </p>
                    )}
                  </div>

                  <span
                    className={`font-bold text-sm ${t.tipo === "ingreso"
                      ? "text-emerald-700"
                      : "text-rose-700"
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
