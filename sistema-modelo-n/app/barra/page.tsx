"use client";

import {
  guardarCantidadMesasModelo,
  guardarProductosDeshabilitadosModelo,
  guardarTemaModelo,
  leerTemaModelo,
  obtenerConfigModelo,
  type ModoTemaModelo,
} from "@/lib/config-modelo";
import {
  MENU_MODELO,
  NOMBRE_MODELO,
} from "@/lib/menu-modelo";
import { supabase, type ItemPedido } from "@/lib/supabase";
import {
  ArrowLeft,
  Check,
  Clock,
  Flame,
  Moon,
  QrCode,
  RefreshCw,
  Sun,
  Trash2,
  Utensils,
} from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useState } from "react";

type EstadoPedido = "pendiente" | "preparando" | "listo" | "entregado";

interface PedidoBar {
  id: string;
  mesa: number;
  items: ItemPedido[];
  total: number;
  estado: EstadoPedido;
  creado_en: string;
}

function formatearPrecio(valor: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(valor);
}

function formatearHora(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("es-AR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function BarraPanelPage() {
  const [tema, setTema] = useState<ModoTemaModelo>("dark");
  const [pedidos, setPedidos] = useState<PedidoBar[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [cantidadMesas, setCantidadMesas] = useState<number>(8);
  const [inputMesas, setInputMesas] = useState<string>("8");
  const [guardandoMesas, setGuardandoMesas] = useState<boolean>(false);
  const [deshabilitados, setDeshabilitados] = useState<string[]>([]);
  const [mesaQr, setMesaQr] = useState<number>(1);
  const [origenUrl, setOrigenUrl] = useState<string>("http://localhost:3000");

  const cargarPedidos = useCallback(async () => {
    setCargando(true);
    const { data } = await supabase
      .from("pedidos_bar")
      .select("id, mesa, items, total, estado, creado_en")
      .neq("estado", "entregado")
      .order("creado_en", { ascending: false });

    if (Array.isArray(data)) {
      setPedidos(data as PedidoBar[]);
    }
    setCargando(false);
  }, []);

  useEffect(() => {
    setTema(leerTemaModelo());
    if (typeof window !== "undefined") {
      setOrigenUrl(window.location.origin);
    }

    let activo = true;

    obtenerConfigModelo().then((cfg) => {
      if (!activo) return;
      setCantidadMesas(cfg.cantidadMesas);
      setInputMesas(String(cfg.cantidadMesas));
      setDeshabilitados(cfg.productosDeshabilitados);
    });

    cargarPedidos();

    const canalPedidos = supabase
      .channel("pedidos-bar-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pedidos_bar",
        },
        () => {
          cargarPedidos();
        }
      )
      .subscribe();

    const canalConfig = supabase
      .channel("config-bar-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "config_bar",
          filter: "id=eq.1",
        },
        (payload) => {
          const row = payload.new as
            | {
              cantidad_mesas?: number;
              productos_deshabilitados?: string[];
            }
            | undefined;
          if (!row) return;
          if (typeof row.cantidad_mesas === "number") {
            const limpia = Math.max(1, row.cantidad_mesas);
            setCantidadMesas(limpia);
            setInputMesas(String(limpia));
          }
          if (Array.isArray(row.productos_deshabilitados)) {
            setDeshabilitados(row.productos_deshabilitados);
          }
        }
      )
      .subscribe();

    return () => {
      activo = false;
      supabase.removeChannel(canalPedidos);
      supabase.removeChannel(canalConfig);
    };
  }, [cargarPedidos]);

  const esClaro = tema === "light";

  const alternarTema = () => {
    const siguiente: ModoTemaModelo = esClaro ? "dark" : "light";
    setTema(siguiente);
    guardarTemaModelo(siguiente);
  };

  const cambiarEstado = async (id: string, estado: EstadoPedido) => {
    setPedidos((prev) =>
      estado === "entregado"
        ? prev.filter((p) => p.id !== id)
        : prev.map((p) => (p.id === id ? { ...p, estado } : p))
    );
    await supabase.from("pedidos_bar").update({ estado }).eq("id", id);
  };

  const eliminarPedido = async (id: string) => {
    setPedidos((prev) => prev.filter((p) => p.id !== id));
    await supabase.from("pedidos_bar").delete().eq("id", id);
  };

  const guardarMesas = async () => {
    const numero = Math.max(1, Math.min(100, Number(inputMesas) || 1));
    setGuardandoMesas(true);
    setCantidadMesas(numero);
    setInputMesas(String(numero));
    if (mesaQr > numero) setMesaQr(1);
    await guardarCantidadMesasModelo(numero);
    setGuardandoMesas(false);
  };

  const toggleProducto = async (idProducto: string) => {
    const existe = deshabilitados.includes(idProducto);
    const actualizada = existe
      ? deshabilitados.filter((id) => id !== idProducto)
      : [...deshabilitados, idProducto];
    setDeshabilitados(actualizada);
    await guardarProductosDeshabilitadosModelo(actualizada);
  };

  const urlQrMesa = useMemo(
    () => `${origenUrl}/#mesa-${mesaQr}`,
    [origenUrl, mesaQr]
  );

  return (
    <div
      className={`min-h-screen transition-colors ${esClaro ? "bg-zinc-50 text-zinc-900" : "bg-zinc-950 text-zinc-100"
        }`}
    >
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${esClaro
          ? "border-zinc-200 bg-white/90"
          : "border-zinc-800 bg-zinc-950/90"
          }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${esClaro
                ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Carta</span>
            </Link>
            <div>
              <h1 className="text-base font-bold sm:text-lg">
                Panel · {NOMBRE_MODELO}
              </h1>
              <p className="text-xs text-zinc-400">
                Pedidos activos en tiempo real, stock y QR por mesa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cargarPedidos}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${esClaro
                ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`}
              />
              <span>Actualizar</span>
            </button>

            <button
              type="button"
              onClick={alternarTema}
              aria-label="Cambiar tema"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${esClaro
                ? "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
            >
              {esClaro ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-3">
        {/* Columna principal: pedidos en vivo */}
        <section className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">
              Pedidos en curso ({pedidos.length})
            </h2>
          </div>

          {pedidos.length === 0 ? (
            <div
              className={`rounded-2xl border p-8 text-center text-sm ${esClaro
                ? "border-zinc-200 bg-white text-zinc-500"
                : "border-zinc-800 bg-zinc-900/50 text-zinc-400"
                }`}
            >
              No hay pedidos pendientes ni en preparación.
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {pedidos.map((pedido) => (
                <article
                  key={pedido.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 ${esClaro
                    ? "border-zinc-200 bg-white"
                    : "border-zinc-800 bg-zinc-900/70"
                    }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-400">
                        Mesa {pedido.mesa}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                        <Clock className="h-3.5 w-3.5" />
                        {formatearHora(pedido.creado_en)}
                      </span>
                    </div>

                    <ul className="mt-3 space-y-2 border-t border-zinc-800/60 pt-3">
                      {Array.isArray(pedido.items) &&
                        pedido.items.map((item, idx) => (
                          <li key={`${item.id}-${idx}`} className="text-xs">
                            <div className="flex justify-between font-medium">
                              <span>
                                <strong>{item.cantidad}x</strong> {item.nombre}
                              </span>
                              <span className="text-zinc-400">
                                {formatearPrecio(item.precio * item.cantidad)}
                              </span>
                            </div>
                            {item.notas && (
                              <p className="mt-0.5 text-[11px] italic text-amber-300/90">
                                Nota: {item.notas}
                              </p>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>

                  <div className="mt-4 border-t border-zinc-800/60 pt-3">
                    <div className="mb-3 flex items-center justify-between text-xs">
                      <span className="uppercase tracking-wide text-zinc-400">
                        Estado: <strong className="text-zinc-200">{pedido.estado}</strong>
                      </span>
                      <span className="text-sm font-extrabold text-amber-400">
                        {formatearPrecio(pedido.total)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {pedido.estado !== "preparando" && (
                        <button
                          type="button"
                          onClick={() => cambiarEstado(pedido.id, "preparando")}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-sky-500/20 px-2.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/30"
                        >
                          <Flame className="h-3.5 w-3.5" />
                          Preparar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => cambiarEstado(pedido.id, "entregado")}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500/20 px-2.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Entregado
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminarPedido(pedido.id)}
                        aria-label="Eliminar pedido"
                        className="rounded-xl border border-rose-500/30 p-2 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Columna lateral: mesas + QR + disponibilidad */}
        <aside className="space-y-6">
          {/* Mesas y QR */}
          <div
            className={`rounded-2xl border p-4 ${esClaro
              ? "border-zinc-200 bg-white"
              : "border-zinc-800 bg-zinc-900/70"
              }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <QrCode className="h-4 w-4 text-amber-400" />
              <span>Mesas y QR</span>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="number"
                min={1}
                max={100}
                value={inputMesas}
                onChange={(e) => setInputMesas(e.target.value)}
                aria-label="Cantidad de mesas"
                className={`w-24 rounded-xl border px-3 py-2 text-xs font-semibold outline-none ${esClaro
                  ? "border-zinc-300 bg-zinc-50 text-zinc-900"
                  : "border-zinc-800 bg-zinc-950 text-zinc-100"
                  }`}
              />
              <button
                type="button"
                disabled={guardandoMesas}
                onClick={guardarMesas}
                className="flex-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {guardandoMesas ? "Guardando..." : "Guardar mesas"}
              </button>
            </div>

            <div className="mt-4">
              <label
                htmlFor="qr-mesa-select"
                className="block text-xs text-zinc-400"
              >
                Generar QR para mesa:
              </label>
              <select
                id="qr-mesa-select"
                value={mesaQr}
                onChange={(e) => setMesaQr(Number(e.target.value))}
                className={`mt-1.5 w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none ${esClaro
                  ? "border-zinc-300 bg-zinc-50 text-zinc-900"
                  : "border-zinc-800 bg-zinc-950 text-zinc-100"
                  }`}
              >
                {Array.from({ length: cantidadMesas }, (_, i) => i + 1).map(
                  (num) => (
                    <option key={num} value={num}>
                      Mesa {num}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-xl bg-white p-4 text-zinc-950">
              <QRCodeSVG value={urlQrMesa} size={144} />
              <span className="mt-2 break-all text-center text-[11px] font-medium text-zinc-600">
                {urlQrMesa}
              </span>
            </div>
          </div>

          {/* Disponibilidad de productos */}
          <div
            className={`rounded-2xl border p-4 ${esClaro
              ? "border-zinc-200 bg-white"
              : "border-zinc-800 bg-zinc-900/70"
              }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <Utensils className="h-4 w-4 text-amber-400" />
              <span>Disponibilidad en carta</span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Desactivá lo que se agote para ocultarlo al pedir.
            </p>

            <div className="mt-3 space-y-2">
              {MENU_MODELO.map((prod) => {
                const pausado = deshabilitados.includes(prod.id);
                return (
                  <div
                    key={prod.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${esClaro
                      ? "border-zinc-200 bg-zinc-50"
                      : "border-zinc-800 bg-zinc-950/70"
                      }`}
                  >
                    <span className={pausado ? "line-through opacity-55" : ""}>
                      {prod.nombre}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleProducto(prod.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${pausado
                        ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                        : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                        }`}
                    >
                      {pausado ? "Pausado" : "Activo"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
