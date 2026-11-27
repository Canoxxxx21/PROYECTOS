"use client";

import {
  guardarTemaModelo,
  leerTemaModelo,
  obtenerConfigModelo,
  type ModoTemaModelo,
} from "@/lib/config-modelo";
import {
  CATEGORIAS_MODELO,
  MENU_MODELO,
  NOMBRE_MODELO,
  SUBTITULO_MODELO,
  type CategoriaModelo,
} from "@/lib/menu-modelo";
import { supabase, type ItemPedido } from "@/lib/supabase";
import {
  Ban,
  CheckCircle2,
  Minus,
  Moon,
  Plus,
  ShoppingBag,
  Sparkles,
  Sun,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

interface EntradaCarrito {
  id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  notas: string;
}

function leerMesaInicial(): number {
  if (typeof window === "undefined") return 1;
  const hash = window.location.hash.replace(/^#/, "");
  const matchHash = hash.match(/mesa[-_]?(\d+)/i);
  if (matchHash) {
    return Math.max(1, Number(matchHash[1]) || 1);
  }
  const params = new URLSearchParams(window.location.search);
  const mesaQuery = params.get("mesa");
  if (mesaQuery) {
    return Math.max(1, Number(mesaQuery) || 1);
  }
  return 1;
}

function formatearPrecio(valor: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(valor);
}

export default function CartaModeloPage() {
  const [tema, setTema] = useState<ModoTemaModelo>("dark");
  const [mesa, setMesa] = useState<number>(1);
  const [cantidadMesas, setCantidadMesas] = useState<number>(8);
  const [deshabilitados, setDeshabilitados] = useState<string[]>([]);
  const [categoriaActiva, setCategoriaActiva] = useState<
    "Todas" | CategoriaModelo
  >("Todas");
  const [carrito, setCarrito] = useState<EntradaCarrito[]>([]);
  const [carritoAbierto, setCarritoAbierto] = useState<boolean>(false);
  const [enviando, setEnviando] = useState<boolean>(false);
  const [pedidoEnviadoOk, setPedidoEnviadoOk] = useState<boolean>(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);

  useEffect(() => {
    setTema(leerTemaModelo());
    setMesa(leerMesaInicial());

    let activo = true;

    obtenerConfigModelo().then((cfg) => {
      if (!activo) return;
      setCantidadMesas(cfg.cantidadMesas);
      setDeshabilitados(cfg.productosDeshabilitados);
    });

    const canal = supabase
      .channel("config-bar-cliente")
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
            setCantidadMesas(Math.max(1, row.cantidad_mesas));
          }
          if (Array.isArray(row.productos_deshabilitados)) {
            setDeshabilitados(row.productos_deshabilitados);
          }
        }
      )
      .subscribe();

    return () => {
      activo = false;
      supabase.removeChannel(canal);
    };
  }, []);

  const esClaro = tema === "light";

  const alternarTema = () => {
    const siguiente: ModoTemaModelo = esClaro ? "dark" : "light";
    setTema(siguiente);
    guardarTemaModelo(siguiente);
  };

  const productosFiltrados = useMemo(() => {
    if (categoriaActiva === "Todas") return MENU_MODELO;
    return MENU_MODELO.filter((item) => item.categoria === categoriaActiva);
  }, [categoriaActiva]);

  const agregarAlCarrito = (producto: (typeof MENU_MODELO)[number]) => {
    if (deshabilitados.includes(producto.id)) return;
    setPedidoEnviadoOk(false);
    setErrorEnvio(null);
    setCarrito((prev) => {
      const idx = prev.findIndex((p) => p.id === producto.id);
      if (idx >= 0) {
        const copia = [...prev];
        copia[idx] = { ...copia[idx], cantidad: copia[idx].cantidad + 1 };
        return copia;
      }
      return [
        ...prev,
        {
          id: producto.id,
          nombre: producto.nombre,
          precio: producto.precio,
          cantidad: 1,
          notas: "",
        },
      ];
    });
  };

  const cambiarCantidad = (id: string, delta: number) => {
    setCarrito((prev) =>
      prev
        .map((item) =>
          item.id === id
            ? { ...item, cantidad: item.cantidad + delta }
            : item
        )
        .filter((item) => item.cantidad > 0)
    );
  };

  const actualizarNota = (id: string, notas: string) => {
    setCarrito((prev) =>
      prev.map((item) => (item.id === id ? { ...item, notas } : item))
    );
  };

  const quitarItem = (id: string) => {
    setCarrito((prev) => prev.filter((item) => item.id !== id));
  };

  const totalItems = useMemo(
    () => carrito.reduce((acc, item) => acc + item.cantidad, 0),
    [carrito]
  );

  const totalMonto = useMemo(
    () => carrito.reduce((acc, item) => acc + item.precio * item.cantidad, 0),
    [carrito]
  );

  const enviarPedido = async () => {
    if (carrito.length === 0 || enviando) return;
    setEnviando(true);
    setErrorEnvio(null);

    const itemsFormateados: ItemPedido[] = carrito.map((item) => ({
      id: item.id,
      nombre: item.nombre,
      cantidad: item.cantidad,
      precio: item.precio,
      ...(item.notas.trim() ? { notas: item.notas.trim() } : {}),
    }));

    const { error } = await supabase.from("pedidos_bar").insert({
      mesa,
      items: itemsFormateados,
      total: totalMonto,
      estado: "pendiente",
    });

    setEnviando(false);

    if (error) {
      setErrorEnvio("No se pudo enviar el pedido. Revisá la conexión.");
      return;
    }

    setCarrito([]);
    setCarritoAbierto(false);
    setPedidoEnviadoOk(true);
  };

  const totalSelectMesas = Math.max(cantidadMesas, mesa);

  return (
    <div
      className={`min-h-screen transition-colors ${esClaro
        ? "bg-zinc-50 text-zinc-900"
        : "bg-zinc-950 text-zinc-100"
        }`}
    >
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${esClaro
          ? "border-zinc-200 bg-white/90"
          : "border-zinc-800 bg-zinc-950/90"
          }`}
      >
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${esClaro
                ? "border-zinc-200 bg-zinc-100 text-zinc-900"
                : "border-zinc-800 bg-zinc-900 text-amber-400"
                }`}
            >
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">
                {NOMBRE_MODELO}
              </h1>
              <p
                className={`text-xs ${esClaro ? "text-zinc-500" : "text-zinc-400"
                  }`}
              >
                {SUBTITULO_MODELO}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="selector-mesa">
              Seleccionar mesa
            </label>
            <select
              id="selector-mesa"
              value={mesa}
              onChange={(e) => setMesa(Number(e.target.value))}
              className={`rounded-xl border px-3 py-2 text-xs font-medium outline-none sm:text-sm ${esClaro
                ? "border-zinc-300 bg-white text-zinc-900"
                : "border-zinc-800 bg-zinc-900 text-zinc-100"
                }`}
            >
              {Array.from({ length: totalSelectMesas }, (_, i) => i + 1).map(
                (num) => (
                  <option key={num} value={num}>
                    Mesa {num}
                  </option>
                )
              )}
            </select>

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

            <button
              type="button"
              onClick={() => setCarritoAbierto(true)}
              className="relative flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Pedido</span>
              {totalItems > 0 && (
                <span className="rounded-full bg-zinc-950 px-2 py-0.5 text-xs font-bold text-amber-400">
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>

        <nav
          aria-label="Categorías del menú"
          className="mx-auto flex max-w-4xl gap-2 overflow-x-auto px-4 pb-3"
        >
          {(["Todas", ...CATEGORIAS_MODELO] as const).map((cat) => {
            const activa = categoriaActiva === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoriaActiva(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${activa
                  ? "bg-amber-500 text-zinc-950"
                  : esClaro
                    ? "bg-zinc-200/70 text-zinc-700 hover:bg-zinc-200"
                    : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  }`}
              >
                {cat}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 pb-28">
        {pedidoEnviadoOk && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>
                ¡Pedido enviado para la <strong>Mesa {mesa}</strong>! Ya figura
                en el panel.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPedidoEnviadoOk(false)}
              className="text-xs underline"
            >
              Cerrar
            </button>
          </div>
        )}

        <div className="grid gap-3.5 sm:grid-cols-2">
          {productosFiltrados.map((producto) => {
            const sinStock = deshabilitados.includes(producto.id);
            const enCarrito = carrito.find((c) => c.id === producto.id);

            return (
              <article
                key={producto.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${esClaro
                  ? "border-zinc-200 bg-white"
                  : "border-zinc-800/90 bg-zinc-900/60"
                  } ${sinStock ? "opacity-55" : ""}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${esClaro
                        ? "bg-zinc-100 text-zinc-600"
                        : "bg-zinc-800 text-zinc-400"
                        }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {producto.categoria}
                    </span>
                    <span className="text-sm font-bold text-amber-400">
                      {formatearPrecio(producto.precio)}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-base font-semibold">
                    {producto.nombre}
                  </h2>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${esClaro ? "text-zinc-600" : "text-zinc-400"
                      }`}
                  >
                    {producto.descripcion}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between pt-2">
                  {sinStock ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400">
                      <Ban className="h-3.5 w-3.5" />
                      No disponible por ahora
                    </span>
                  ) : (
                    <span
                      className={`text-xs ${esClaro ? "text-zinc-500" : "text-zinc-500"
                        }`}
                    >
                      {enCarrito ? `${enCarrito.cantidad} en tu pedido` : "Disponible"}
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={sinStock}
                    onClick={() => agregarAlCarrito(producto)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${sinStock
                      ? "cursor-not-allowed bg-zinc-800 text-zinc-500"
                      : "bg-amber-500 text-zinc-950 hover:bg-amber-400"
                      }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {totalItems > 0 && !carritoAbierto && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-xl px-4">
          <button
            type="button"
            onClick={() => setCarritoAbierto(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-amber-500 px-5 py-3.5 text-zinc-950 shadow-xl transition hover:bg-amber-400"
          >
            <span className="text-sm font-bold">
              Ver pedido ({totalItems} {totalItems === 1 ? "ítem" : "ítems"}) ·
              Mesa {mesa}
            </span>
            <span className="text-sm font-extrabold">
              {formatearPrecio(totalMonto)}
            </span>
          </button>
        </div>
      )}

      {carritoAbierto && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div
            className={`flex h-full w-full max-w-md flex-col justify-between border-l p-5 ${esClaro
              ? "border-zinc-200 bg-white text-zinc-900"
              : "border-zinc-800 bg-zinc-950 text-zinc-100"
              }`}
          >
            <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3.5">
              <div>
                <h2 className="text-base font-bold">Pedido · Mesa {mesa}</h2>
                <p className="text-xs text-zinc-400">
                  Revisá cantidades o agregá notas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCarritoAbierto(false)}
                className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1">
              {carrito.length === 0 ? (
                <p className="py-12 text-center text-sm text-zinc-400">
                  Todavía no agregaste productos.
                </p>
              ) : (
                carrito.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-3.5 ${esClaro
                      ? "border-zinc-200 bg-zinc-50"
                      : "border-zinc-800 bg-zinc-900/70"
                      }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{item.nombre}</p>
                        <p className="text-xs text-amber-400">
                          {formatearPrecio(item.precio * item.cantidad)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => quitarItem(item.id)}
                        aria-label={`Quitar ${item.nombre}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => cambiarCantidad(item.id, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 hover:bg-zinc-800"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-6 text-center text-xs font-bold">
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => cambiarCantidad(item.id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-700 hover:bg-zinc-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={item.notas}
                      onChange={(e) => actualizarNota(item.id, e.target.value)}
                      placeholder="Nota opcional (ej: sin hielo, bien cocido...)"
                      className={`mt-2.5 w-full rounded-xl border px-3 py-1.5 text-xs outline-none ${esClaro
                        ? "border-zinc-300 bg-white text-zinc-900"
                        : "border-zinc-800 bg-zinc-950 text-zinc-100 placeholder:text-zinc-500"
                        }`}
                    />
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-zinc-800/60 pt-4">
              {errorEnvio && (
                <p className="mb-2.5 text-xs font-medium text-rose-400">
                  {errorEnvio}
                </p>
              )}
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="text-zinc-400">Total</span>
                <span className="text-base font-extrabold text-amber-400">
                  {formatearPrecio(totalMonto)}
                </span>
              </div>
              <button
                type="button"
                disabled={carrito.length === 0 || enviando}
                onClick={enviarPedido}
                className="w-full rounded-xl bg-amber-500 py-3 text-sm font-bold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enviando ? "Enviando..." : "Confirmar pedido"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
