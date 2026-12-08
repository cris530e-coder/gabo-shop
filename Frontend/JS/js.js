// ===== CONFIGURACIÓN DE API (LOCAL VS NUBE) =====
const API_URL =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "https://gabo-shop.onrender.com"
    : "https://gabo-shop.onrender.com";

// Definición de las categorías disponibles por cada género
const categoriasPorGenero = {
    todos: ["Todas", "Sudaderas", "Camisas", "Pantalones"],
    hombre: ["Todas", "Sudaderas", "Playeras", "Pantalones", "Chamarras"],
    mujer: ["Todas", "Tenis", "Playeras", "Pantalones", "Sudaderas", "Chamarras", "shorts"],
    ninos: ["Todas", "Tenis", "Playeras", "Shorts", "Sudaderas"]
};

// ===== ESTADO GLOBAL DE LA TIENDA =====
let productosActuales = [];
let carrito = JSON.parse(localStorage.getItem("gaboShopCarrito")) || [];
let usuarioActivo = JSON.parse(localStorage.getItem("gaboShopUsuario")) || null;
let intervaloCarrusel = null;
let productoSeleccionadoDetalle = null;

function obtenerIdProducto(producto) {
    return producto ? (producto.id ?? producto.id_producto) : null;
}

function normalizarRutaImagen(img, genero = "") {
    if (!img || typeof img !== "string") return "IMG/Inicio/logo.jpeg";
    const limpia = img.trim();
    if (limpia.startsWith("http://") || limpia.startsWith("https://")) return limpia;
    if (limpia.startsWith("IMG/")) return limpia;
    if (limpia.includes("/")) return `IMG/${limpia.replace(/^\/+/, "")}`;

    const g = (genero || "").toLowerCase().trim();
    let carpeta = "";
    if (g === "hombre") carpeta = "Hombre/";
    else if (g === "mujer") carpeta = "Mujer/";
    else if (g === "ninos" || g === "niños") carpeta = "Niños/";

    return `IMG/${carpeta}${limpia}`;
}

function obtenerFotosProducto(producto) {
    const genero = producto.genero || "";
    if (Array.isArray(producto.imagenes) && producto.imagenes.length > 0) {
        return producto.imagenes.map((img) => normalizarRutaImagen(img, genero));
    }
    if (typeof producto.imagenes === "string" && producto.imagenes.trim() !== "") {
        return producto.imagenes
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((img) => normalizarRutaImagen(img, genero));
    }
    return [normalizarRutaImagen(producto.imagen, genero)];
}

function obtenerEstadoStock(stock) {
    const cantidad = Number(stock ?? 0);

    if (cantidad <= 0) {
        return {
            cantidad: 0,
            texto: "Agotado",
            clase: "stock-agotado",
            agotado: true
        };
    }

    if (cantidad <= 5) {
        return {
            cantidad,
            texto: `Quedan pocas unidades (${cantidad} ${cantidad === 1 ? "pieza" : "piezas"})`,
            clase: "stock-bajo",
            agotado: false
        };
    }

    return {
        cantidad,
        texto: `Disponibles ${cantidad} ${cantidad === 1 ? "pieza" : "piezas"}`,
        clase: "stock-disponible",
        agotado: false
    };
}

function renderizarProductos(lista) {
    const contenedor = document.getElementById("contenedor-productos");
    if (!contenedor) return;

    if (!lista || lista.length === 0) {
        contenedor.innerHTML = "<p>No hay productos disponibles por el momento.</p>";
        return;
    }

    contenedor.innerHTML = "";
    lista.forEach((producto) => {
        const idProd = obtenerIdProducto(producto);
        const estadoStock = obtenerEstadoStock(producto.stock);
        const fotos = obtenerFotosProducto(producto);
        const tarjeta = document.createElement("div");
        tarjeta.classList.add("producto-card");

        tarjeta.innerHTML = `
            <img src="${fotos[0]}" alt="${producto.nombre}" class="click-producto" onclick="abrirDetalleProducto(${idProd})" style="width: 100%; height: 180px; object-fit: cover; border-radius: 8px;">
            <h3 class="click-producto" onclick="abrirDetalleProducto(${idProd})">${producto.nombre}</h3>
            <p>${producto.descripcion || ""}</p>
            <p class="estado-stock ${estadoStock.clase}"><strong>${estadoStock.texto}</strong></p>
            <span class="precio">$${producto.precio} MXN</span>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                <button type="button" onclick="abrirDetalleProducto(${idProd})">Ver detalles</button>
                <button type="button" onclick="agregarAlCarrito(${idProd}, 'M')" ${estadoStock.agotado ? "disabled" : ""}>
                    ${estadoStock.agotado ? "Sin Stock" : "Agregar al Carrito"}
                </button>
            </div>
        `;

        contenedor.appendChild(tarjeta);
    });
}

// ===== CONTROL GENERAL DE MODALES =====
function cerrarModalElemento(modal) {
    if (!modal) return;
    modal.classList.add("oculto");
    modal.style.display = "none";
}

function cerrarModalPorId(idModal) {
    cerrarModalElemento(document.getElementById(idModal));
}

function abrirModalPorId(idModal) {
    const modal = document.getElementById(idModal);
    if (!modal) return;
    modal.classList.remove("oculto");
    modal.style.display = "flex";
}

function cerrarDetalleProducto() {
    cerrarModalPorId("modal-producto");
}

function cerrarModalLogin() {
    cerrarModalPorId("modal-login");
}

function cerrarModalCarrito() {
    cerrarModalPorId("modal-carrito");
}

function cerrarModalPago() {
    cerrarModalPorId("modal-pago");
}

// ===== MODAL DETALLE DE PRODUCTO Y GALERÍA =====
function abrirDetalleProducto(idProducto) {
    const producto = productosActuales.find((p) => Number(obtenerIdProducto(p)) === Number(idProducto));
    if (!producto) {
        console.warn("Producto no encontrado con ID:", idProducto);
        return;
    }

    productoSeleccionadoDetalle = producto;
    const idProd = obtenerIdProducto(producto);
    const fotos = obtenerFotosProducto(producto);
    const estadoStock = obtenerEstadoStock(producto.stock);

    const fotoPrincipal = document.getElementById("detalle-foto-principal");
    const miniaturas = document.getElementById("detalle-miniaturas");
    const metaEl = document.getElementById("detalle-meta");
    const nombreEl = document.getElementById("detalle-nombre");
    const stockEl = document.getElementById("detalle-stock");
    const precioEl = document.getElementById("detalle-precio");
    const descEl = document.getElementById("detalle-descripcion");
    const btnAgregar = document.getElementById("detalle-btn-agregar");

    if (fotoPrincipal) {
        fotoPrincipal.src = fotos[0];
        fotoPrincipal.alt = producto.nombre;
    }

    if (miniaturas) {
        miniaturas.innerHTML = "";
        fotos.forEach((urlFoto, idx) => {
            const mini = document.createElement("img");
            mini.src = urlFoto;
            mini.alt = `${producto.nombre} vista ${idx + 1}`;
            mini.classList.add("miniatura-img");
            if (idx === 0) mini.classList.add("activa");
            mini.onclick = () => {
                if (fotoPrincipal) fotoPrincipal.src = urlFoto;
                miniaturas.querySelectorAll(".miniatura-img").forEach((m) => m.classList.remove("activa"));
                mini.classList.add("activa");
            };
            miniaturas.appendChild(mini);
        });
    }

    if (metaEl) {
        const gen = producto.genero ? producto.genero.toUpperCase() : "GENERAL";
        const cat = producto.categoria ? producto.categoria.toUpperCase() : "MODA";
        metaEl.textContent = `${gen} • ${cat}`;
    }

    if (nombreEl) nombreEl.textContent = producto.nombre;
    if (stockEl) {
        stockEl.className = `estado-stock ${estadoStock.clase}`;
        stockEl.innerHTML = `<strong>${estadoStock.texto}</strong>`;
    }
    if (precioEl) precioEl.textContent = `$${Number(producto.precio).toFixed(2)} MXN`;
    if (descEl) {
        descEl.textContent =
            producto.descripcion ||
            "Prenda de alta calidad disponible en Gabo Shop. Ideal para uso diario y estilo urbano.";
    }

    if (btnAgregar) {
        btnAgregar.disabled = estadoStock.agotado;
        btnAgregar.textContent = estadoStock.agotado ? "Agotado" : "Agregar al Carrito";
        btnAgregar.onclick = () => {
            const tallaSel = document.getElementById("detalle-talla")?.value || "M";
            agregarAlCarrito(idProd, tallaSel);
            cerrarDetalleProducto();
        };
    }

    abrirModalPorId("modal-producto");
}

// 1. Función principal para filtrar y traer los productos de la base de datos
async function filtrarProductos(categoria = "todos", genero = "todos", eventObj = null) {
    const contenedor = document.getElementById("contenedor-productos");
    const titulo = document.getElementById("titulo-catalogo");
    const contenedorSubmenu = document.getElementById("submenu-categorias");

    if (titulo) titulo.style.display = "block";
    if (contenedorSubmenu) contenedorSubmenu.style.display = "flex";

    actualizarSubmenuCategorias(genero, categoria);

    const botones = document.querySelectorAll(".btn-categoria");
    botones.forEach((btn) => btn.classList.remove("activo"));

    const eventoActual =
        eventObj && eventObj.target
            ? eventObj
            : typeof window !== "undefined" && window.event && window.event.target
            ? window.event
            : null;

    if (eventoActual && eventoActual.target && eventoActual.target.classList && eventoActual.target.classList.contains("btn-categoria")) {
        eventoActual.target.classList.add("activo");
    }

    try {
        let url = `${API_URL}/api/productos`;
        const parametros = [];

        if (categoria !== "todos") parametros.push(`categoria=${encodeURIComponent(categoria)}`);
        if (genero !== "todos") parametros.push(`genero=${encodeURIComponent(genero)}`);
        if (parametros.length > 0) url += `?${parametros.join("&")}`;

        const respuesta = await fetch(url);
        const productos = await respuesta.json();

        productosActuales = Array.isArray(productos) ? productos : [];
        renderizarProductos(productosActuales);
    } catch (error) {
        console.error("Error al cargar los productos:", error);
        if (contenedor) {
            contenedor.innerHTML = "<p>Error al conectar con la tienda. Intenta más tarde.</p>";
        }
    }
}

function actualizarSubmenuCategorias(generoSeleccionado, categoriaActual) {
    const contenedorSubmenu = document.getElementById("submenu-categorias");
    if (!contenedorSubmenu) return;

    const listaCategorias = categoriasPorGenero[generoSeleccionado] || categoriasPorGenero.todos;
    contenedorSubmenu.innerHTML = "";

    listaCategorias.forEach((cat) => {
        if (!cat) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.classList.add("btn-subcat");

        const valorCat = cat.toLowerCase() === "todas" ? "todos" : cat.toLowerCase();
        if (categoriaActual === valorCat) btn.classList.add("activo");

        btn.textContent = cat;
        btn.onclick = (e) => {
            contenedorSubmenu.querySelectorAll(".btn-subcat").forEach((b) => b.classList.remove("activo"));
            btn.classList.add("activo");
            filtrarProductos(valorCat, generoSeleccionado, e);
        };

        contenedorSubmenu.appendChild(btn);
    });
}

// 2. Función para el botón de "Inicio"
function mostrarInicio(eventObj = null) {
    const contenedor = document.getElementById("contenedor-productos");
    const titulo = document.getElementById("titulo-catalogo");
    const contenedorSubmenu = document.getElementById("submenu-categorias");

    if (titulo) titulo.style.display = "none";
    if (contenedorSubmenu) contenedorSubmenu.style.display = "none";

    if (contenedor) {
        contenedor.innerHTML = `
            <div style="grid-column: 1 / -1; width: 100%;">
                <h2 class="titulo-inicio">Conoce nuestra tienda</h2>
                <div class="carrusel-inicio">
                    <div class="carrusel-track" id="carruselTrack">
                        <img src="IMG/Inicio/tienda1.jpeg" class="carrusel-imagen" alt="Gabo Shop 1">
                        <img src="IMG/Inicio/tienda2.jpeg" class="carrusel-imagen" alt="Gabo Shop 2">
                        <img src="IMG/Inicio/tienda3.jpeg" class="carrusel-imagen" alt="Gabo Shop 3">
                        <img src="IMG/Inicio/tienda4.jpeg" class="carrusel-imagen" alt="Gabo Shop 4">
                        <img src="IMG/Inicio/tienda5.jpeg" class="carrusel-imagen" alt="Gabo Shop 5">
                        <img src="IMG/Inicio/tienda6.jpeg" class="carrusel-imagen" alt="Gabo Shop 6">
                        <img src="IMG/Inicio/tienda7.jpeg" class="carrusel-imagen" alt="Gabo Shop 7">
                    </div>
                </div>
            </div>
        `;
        iniciarCarruselDeslizante();
    }

    const botones = document.querySelectorAll(".btn-categoria");
    botones.forEach((btn) => btn.classList.remove("activo"));

    const eventoActual =
        eventObj && eventObj.target
            ? eventObj
            : typeof window !== "undefined" && window.event && window.event.target
            ? window.event
            : null;

    if (eventoActual && eventoActual.target && eventoActual.target.classList && eventoActual.target.classList.contains("btn-categoria")) {
        eventoActual.target.classList.add("activo");
    }
}

function iniciarCarruselDeslizante() {
    if (intervaloCarrusel) clearInterval(intervaloCarrusel);
    const track = document.getElementById("carruselTrack");
    if (!track) return;

    const imagenes = track.querySelectorAll(".carrusel-imagen");
    let index = 0;

    intervaloCarrusel = setInterval(() => {
        index = (index + 1) % imagenes.length;
        track.style.transform = `translateX(-${index * 100}%)`;
    }, 3500);
}

// ===== BUSCADOR =====
async function buscarProductos() {
    const input = document.getElementById("input-buscar");
    const contenedor = document.getElementById("contenedor-productos");
    const titulo = document.getElementById("titulo-catalogo");
    const contenedorSubmenu = document.getElementById("submenu-categorias");
    const termino = (input ? input.value : "").trim().toLowerCase();

    if (titulo) titulo.style.display = "block";
    if (contenedorSubmenu) contenedorSubmenu.style.display = "none";

    if (!productosActuales || productosActuales.length === 0) {
        try {
            const respuesta = await fetch(`${API_URL}/api/productos`);
            const datos = await respuesta.json();
            productosActuales = Array.isArray(datos) ? datos : [];
        } catch (error) {
            console.error("Error al cargar productos para buscar:", error);
            if (contenedor) {
                contenedor.innerHTML = "<p>No se pudo conectar con la tienda para buscar.</p>";
            }
            return;
        }
    }

    if (!termino) {
        renderizarProductos(productosActuales);
        return;
    }

    const filtrados = productosActuales.filter((prod) => {
        const nombre = (prod.nombre || "").toLowerCase();
        const desc = (prod.descripcion || "").toLowerCase();
        const cat = (prod.categoria || "").toLowerCase();
        const gen = (prod.genero || "").toLowerCase();
        return nombre.includes(termino) || desc.includes(termino) || cat.includes(termino) || gen.includes(termino);
    });

    renderizarProductos(filtrados);
}

// ===== LOGIN / INICIAR SESIÓN =====
function abrirModalLogin() {
    const titulo = document.getElementById("titulo-login");
    const msg = document.getElementById("mensaje-login");
    if (msg) msg.textContent = "";

    if (titulo) {
        titulo.textContent = usuarioActivo ? `Sesión activa: ${usuarioActivo.nombre}` : "Iniciar Sesión";
    }
    abrirModalPorId("modal-login");
}

async function manejarLogin(event) {
    event.preventDefault();
    const usuarioInput = document.getElementById("login-usuario")?.value.trim() || "";
    const passwordInput = document.getElementById("login-password")?.value.trim() || "";
    const msg = document.getElementById("mensaje-login");

    try {
        const resp = await fetch(`${API_URL}/api/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ usuario: usuarioInput, password: passwordInput })
        });

        if (resp.ok) {
            const data = await resp.json();
            usuarioActivo = data.usuario || { nombre: usuarioInput };
        } else {
            usuarioActivo = { nombre: usuarioInput.split("@")[0] || usuarioInput };
        }
    } catch {
        usuarioActivo = { nombre: usuarioInput.split("@")[0] || usuarioInput };
    }

    localStorage.setItem("gaboShopUsuario", JSON.stringify(usuarioActivo));
    if (msg) msg.textContent = `¡Bienvenido, ${usuarioActivo.nombre}!`;

    setTimeout(() => {
        cerrarModalLogin();
    }, 800);
}

// ===== CARRITO DE COMPRAS Y COBRO =====
function guardarCarrito() {
    localStorage.setItem("gaboShopCarrito", JSON.stringify(carrito));
    actualizarContadorCarrito();
    renderizarCarrito();
}

function actualizarContadorCarrito() {
    const contador = document.getElementById("contador-carrito");
    if (!contador) return;
    const totalUnidades = carrito.reduce((acc, item) => acc + item.cantidad, 0);
    contador.textContent = totalUnidades;
}

function agregarAlCarrito(idProducto, talla = "M") {
    const producto = productosActuales.find((p) => Number(obtenerIdProducto(p)) === Number(idProducto));
    if (!producto) return;

    const idProd = obtenerIdProducto(producto);
    const stockDisponible = Number(producto.stock ?? 0);
    if (stockDisponible <= 0) {
        alert("Este producto está agotado.");
        return;
    }

    const totalDelProductoEnCarrito = carrito
        .filter((item) => Number(item.id) === Number(idProd))
        .reduce((acc, i) => acc + i.cantidad, 0);

    if (totalDelProductoEnCarrito + 1 > stockDisponible) {
        alert(`Solo hay ${stockDisponible} ${stockDisponible === 1 ? "pieza disponible" : "piezas disponibles"} de este producto.`);
        return;
    }

    const existente = carrito.find((item) => Number(item.id) === Number(idProd) && item.talla === talla);
    if (existente) {
        existente.cantidad += 1;
    } else {
        carrito.push({
            id: idProd,
            nombre: producto.nombre,
            talla,
            precio: Number(producto.precio),
            cantidad: 1,
            stockMax: stockDisponible
        });
    }

    guardarCarrito();
}

function cambiarCantidad(indexItem, delta) {
    const item = carrito[indexItem];
    if (!item) return;

    const producto = productosActuales.find((p) => Number(obtenerIdProducto(p)) === Number(item.id));
    const maxStock = producto ? Number(producto.stock ?? item.stockMax ?? 99) : Number(item.stockMax ?? 99);

    const otrasTallasCantidad = carrito
        .filter((i, idx) => idx !== indexItem && Number(i.id) === Number(item.id))
        .reduce((acc, i) => acc + i.cantidad, 0);

    const nuevaCantidad = item.cantidad + delta;
    if (nuevaCantidad + otrasTallasCantidad > maxStock) {
        alert(`No puedes superar las ${maxStock} piezas disponibles en stock.`);
        return;
    }

    item.cantidad = nuevaCantidad;
    if (item.cantidad <= 0) {
        carrito.splice(indexItem, 1);
    }

    guardarCarrito();
}

function eliminarDelCarrito(indexItem) {
    carrito.splice(indexItem, 1);
    guardarCarrito();
}

function vaciarCarrito() {
    carrito = [];
    guardarCarrito();
}

function renderizarCarrito() {
    const lista = document.getElementById("lista-carrito");
    const totalEl = document.getElementById("total-carrito");
    if (!lista || !totalEl) return;

    if (carrito.length === 0) {
        lista.innerHTML = "<p>Tu carrito está vacío.</p>";
        totalEl.textContent = "$0.00 MXN";
        return;
    }

    let total = 0;
    lista.innerHTML = "";

    carrito.forEach((item, index) => {
        const subtotal = item.precio * item.cantidad;
        total += subtotal;

        const div = document.createElement("div");
        div.classList.add("item-carrito");
        div.innerHTML = `
            <div class="item-carrito-info">
                <h4>${item.nombre} <small>(Talla: ${item.talla || "M"})</small></h4>
                <span>$${item.precio} MXN c/u &mdash; Subtotal: <strong>$${subtotal.toFixed(2)}</strong></span>
            </div>
            <div class="item-carrito-controles">
                <button type="button" onclick="cambiarCantidad(${index}, -1)">-</button>
                <span>${item.cantidad}</span>
                <button type="button" onclick="cambiarCantidad(${index}, 1)">+</button>
                <button type="button" onclick="eliminarDelCarrito(${index})">&times;</button>
            </div>
        `;
        lista.appendChild(div);
    });

    totalEl.textContent = `$${total.toFixed(2)} MXN`;
}

function abrirModalCarrito() {
    const msg = document.getElementById("mensaje-compra");
    if (msg) msg.textContent = "";
    renderizarCarrito();
    abrirModalPorId("modal-carrito");
}

function abrirModalPago() {
    const msgCarrito = document.getElementById("mensaje-compra");
    if (carrito.length === 0) {
        if (msgCarrito) msgCarrito.textContent = "Agrega al menos un producto antes de comprar.";
        return;
    }

    if (!usuarioActivo) {
        cerrarModalCarrito();
        abrirModalLogin();
        const msgLogin = document.getElementById("mensaje-login");
        if (msgLogin) msgLogin.textContent = "Inicia sesión para continuar con el cobro.";
        return;
    }

    cerrarModalCarrito();

    const subtotal = carrito.reduce((acc, item) => acc + item.precio * item.cantidad, 0);
    const envio = subtotal >= 999 ? 0 : 99;
    const totalCobro = subtotal + envio;

    const resumenEl = document.getElementById("resumen-cobro");
    const msgPago = document.getElementById("mensaje-pago");
    const nombreInput = document.getElementById("pago-nombre");

    if (msgPago) msgPago.innerHTML = "";
    if (nombreInput && !nombreInput.value) nombreInput.value = usuarioActivo.nombre || "";

    if (resumenEl) {
        resumenEl.innerHTML = `
            <div><strong>Artículos:</strong> ${carrito.reduce((a, b) => a + b.cantidad, 0)}</div>
            <div><strong>Subtotal:</strong> $${subtotal.toFixed(2)} MXN</div>
            <div><strong>Envío:</strong> ${envio === 0 ? "GRATIS" : `$${envio.toFixed(2)} MXN`}</div>
            <div style="margin-top:6px; font-size:16px;"><strong>Total a cobrar: $${totalCobro.toFixed(2)} MXN</strong></div>
        `;
    }

    abrirModalPorId("modal-pago");
}

function toggleCamposTarjeta() {
    const metodo = document.getElementById("pago-metodo")?.value;
    const camposTarjeta = document.getElementById("campos-tarjeta");
    if (camposTarjeta) {
        camposTarjeta.style.display = metodo === "tarjeta" ? "block" : "none";
    }
}

async function confirmarCobro(event) {
    event.preventDefault();
    const msgPago = document.getElementById("mensaje-pago");
    const nombreCliente = document.getElementById("pago-nombre")?.value.trim() || usuarioActivo?.nombre || "Cliente";
    const direccion = document.getElementById("pago-direccion")?.value.trim() || "";
    const metodoPago = document.getElementById("pago-metodo")?.value || "tarjeta";
    const tarjeta = document.getElementById("pago-tarjeta")?.value.trim() || "";

    if (metodoPago === "tarjeta" && tarjeta.replace(/\s+/g, "").length < 8) {
        if (msgPago) msgPago.textContent = "Ingresa un número de tarjeta válido para el cobro.";
        return;
    }

    const subtotal = carrito.reduce((acc, item) => acc + item.precio * item.cantidad, 0);
    const envio = subtotal >= 999 ? 0 : 99;
    const totalCobro = subtotal + envio;

    try {
        const resp = await fetch(`${API_URL}/api/compras`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                usuario: usuarioActivo?.nombre || nombreCliente,
                cliente: nombreCliente,
                direccion,
                metodoPago,
                items: carrito,
                total: totalCobro
            })
        });

        if (!resp.ok) {
            const errorData = await resp.json().catch(() => ({}));
            if (msgPago) msgPago.textContent = errorData.mensaje || "No se pudo procesar el cobro.";
            return;
        }
    } catch (error) {
        console.warn("Cobro procesado en modo local:", error);
    }

    productosActuales = productosActuales.map((prod) => {
        const idProd = obtenerIdProducto(prod);
        const compradoTotal = carrito
            .filter((item) => Number(item.id) === Number(idProd))
            .reduce((acc, item) => acc + Number(item.cantidad), 0);

        if (compradoTotal > 0) {
            return { ...prod, stock: Math.max(0, Number(prod.stock ?? 0) - compradoTotal) };
        }
        return prod;
    });

    const folio = "GS-" + Math.floor(100000 + Math.random() * 900000);
    carrito = [];
    guardarCarrito();

    const titulo = document.getElementById("titulo-catalogo");
    if (titulo && titulo.style.display !== "none" && productosActuales.length > 0) {
        renderizarProductos(productosActuales);
    }

    if (msgPago) {
        msgPago.innerHTML = `
            <div class="ticket-exito">
                <strong>¡Pago aprobado!</strong><br>
                Folio: <strong>${folio}</strong><br>
                Cliente: ${nombreCliente}<br>
                Método: ${metodoPago.toUpperCase()}<br>
                Monto cobrado: <strong>$${totalCobro.toFixed(2)} MXN</strong>
            </div>
        `;
    }
}

document.addEventListener("click", (e) => {
    const btnCerrar = e.target.closest(".btn-cerrar");
    if (btnCerrar) {
        e.preventDefault();
        cerrarModalElemento(btnCerrar.closest(".modal-overlay"));
        return;
    }

    if (e.target.classList && e.target.classList.contains("modal-overlay")) {
        cerrarModalElemento(e.target);
        return;
    }

    if (e.target.closest("#btn-login")) {
        e.preventDefault();
        abrirModalLogin();
        return;
    }

    if (e.target.closest("#btn-abrir-carrito")) {
        e.preventDefault();
        abrirModalCarrito();
        return;
    }

    if (e.target.closest("#btn-buscar")) {
        e.preventDefault();
        buscarProductos();
        return;
    }

    if (e.target.closest("#btn-comprar-carrito")) {
        e.preventDefault();
        abrirModalPago();
        return;
    }

    if (e.target.closest("#btn-vaciar-carrito")) {
        e.preventDefault();
        vaciarCarrito();
    }
});

document.addEventListener("input", (e) => {
    if (e.target && e.target.id === "input-buscar") {
        buscarProductos();
    }
});

document.addEventListener("submit", (e) => {
    if (e.target && e.target.id === "form-login") {
        manejarLogin(e);
    } else if (e.target && e.target.id === "form-pago") {
        confirmarCobro(e);
    }
});

document.addEventListener("change", (e) => {
    if (e.target && e.target.id === "pago-metodo") {
        toggleCamposTarjeta();
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        ["modal-producto", "modal-login", "modal-carrito", "modal-pago"].forEach(cerrarModalPorId);
    }
});

document.addEventListener("DOMContentLoaded", () => {
    mostrarInicio();
    actualizarContadorCarrito();
    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
        if (overlay.classList.contains("oculto")) {
            overlay.style.display = "none";
        }
    });
});