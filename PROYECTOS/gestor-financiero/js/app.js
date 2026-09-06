let movimientos = JSON.parse(
    localStorage.getItem("movimientos")
) || [];

const formulario = document.getElementById("formMovimiento");

const ingresosElemento = document.getElementById("ingresos");
const gastosElemento = document.getElementById("gastos");
const gananciaElemento = document.getElementById("ganancia");
const margenElemento = document.getElementById("margen");

const listaMovimientos = document.getElementById("listaMovimientos");


formulario.addEventListener("submit", function(event) {

    event.preventDefault();

    const tipo = document.getElementById("tipo").value;
    const monto = Number(document.getElementById("monto").value);
    const categoria = document.getElementById("categoria").value;
    const descripcion = document.getElementById("descripcion").value;
    const fecha = document.getElementById("fecha").value;

    const movimiento = {
        id: Date.now(),
        tipo: tipo,
        monto: monto,
        categoria: categoria,
        descripcion: descripcion,
        fecha: fecha
    };

    movimientos.push(movimiento);

    guardarMovimientos();

    formulario.reset();

    mostrarMovimientos();

    actualizarResumen();
});


function guardarMovimientos() {

    localStorage.setItem(
        "movimientos",
        JSON.stringify(movimientos)
    );
}


function actualizarResumen() {

    let ingresos = 0;
    let gastos = 0;

    movimientos.forEach(function(movimiento) {

        if (movimiento.tipo === "ingreso") {
            ingresos += movimiento.monto;
        } else {
            gastos += movimiento.monto;
        }

    });

    const ganancia = ingresos - gastos;

    let margen = 0;

    if (ingresos > 0) {
        margen = (ganancia / ingresos) * 100;
    }

    ingresosElemento.textContent = formatearDinero(ingresos);
    gastosElemento.textContent = formatearDinero(gastos);
    gananciaElemento.textContent = formatearDinero(ganancia);
    margenElemento.textContent = margen.toFixed(2) + "%";
}


function formatearDinero(numero) {

    return numero.toLocaleString("es-AR", {
        style: "currency",
        currency: "ARS"
    });
}


function mostrarMovimientos() {

    if (movimientos.length === 0) {

        listaMovimientos.innerHTML =
            "<p>No hay movimientos registrados.</p>";

        return;
    }

    listaMovimientos.innerHTML = "";

    movimientos
        .slice()
        .reverse()
        .forEach(function(movimiento) {

            const elemento = document.createElement("div");

            elemento.classList.add("movimiento");

            elemento.innerHTML = `
                <div>
                    <strong>${movimiento.descripcion}</strong>
                    <br>
                    <small>
                        ${movimiento.fecha} · ${movimiento.categoria}
                    </small>
                </div>

                <strong class="${movimiento.tipo}">
                    ${movimiento.tipo === "ingreso" ? "+" : "-"}
                    ${formatearDinero(movimiento.monto)}
                </strong>
            `;

            listaMovimientos.appendChild(elemento);
        });
}


mostrarMovimientos();
actualizarResumen();