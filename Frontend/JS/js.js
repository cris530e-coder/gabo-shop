// ===== CONFIGURACIÓN DE API =====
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

// ===== LOGIN / REGISTRO =====
function actualizarEstadoSesionUI() {
    const panelActiva = document.getElementById("panel-sesion-activa");
    const infoUsuario = document.getElementById("info-usuario-activo");
    const btnLoginHeader = document.getElementById("btn-login");

    if (usuarioActivo) {
        if (panelActiva) panelActiva.style.display = "block";
        if (infoUsuario) infoUsuario.textContent = `Conectado como: ${usuarioActivo.nombre} (${usuarioActivo.email || ""})`;
        if (btnLoginHeader) btnLoginHeader.title = `Sesión: ${usuarioActivo.nombre}`;
    } else {
        if (panelActiva) panelActiva.style.display = "none";
        if (infoUsuario) infoUsuario.textContent = "";
        if (btnLoginHeader) btnLoginHeader.title = "Iniciar Sesión";
    }
}

function mostrarFormularioLogin() {
    const formLogin = document.getElementById("form-login");
    const formRegistro = document.getElementById("form-registro");
    const titulo = document.getElementById("titulo-login");
    const msg = document.getElementById("mensaje-login");

    actualizarEstadoSesionUI();

    if (formLogin) formLogin.style.display = "block";
    if (formRegistro) formRegistro.style.display = "none";
    if (titulo) {
        titulo.textContent = usuarioActivo ? "Mi Cuenta" : "Iniciar Sesión";
    }
    if (msg) msg.textContent = "";
}

function mostrarFormularioRegistro() {
    const formLogin = document.getElementById("form-login");
    const formRegistro = document.getElementById("form-registro");
    const panelActiva = document.getElementById("panel-sesion-activa");
    const titulo = document.getElementById("titulo-login");
    const msg = document.getElementById("mensaje-login");

    if (panelActiva) panelActiva.style.display = "none";
    if (formLogin) formLogin.style.display = "none";
    if (formRegistro) formRegistro.style.display = "block";
    if (titulo) titulo.textContent = "Crear Cuenta";
    if (msg) msg.textContent = "";
}

function abrirModalLogin() {
    mostrarFormularioLogin();
    abrirModalPorId("modal-login");
}

function cerrarSesionUsuario() {
    usuarioActivo = null;
    localStorage.removeItem("gaboShopUsuario");
    actualizarEstadoSesionUI();
    mostrarFormularioLogin();
    const msg = document.getElementById("mensaje-login");
    if (msg) msg.textContent = "Sesión cerrada.";
}

async function manejarLogin(event) {
    event.preventDefault();
    const usuarioInput = document.getElementById("login-usuario")?.value.trim() || "";
    const passwordInput = document.getElementById("login-password")?.value || "";
    const msg = document.getElementById("mensaje-login");

    if (!usuarioInput || !passwordInput) {
        if (msg) msg.textContent = "Ingresa tu correo/usuario y contraseña.";
        return;
    }

    if (msg) msg.textContent = "Verificando credenciales...";

    try {
        const resp = await fetch(`${API_URL}/api/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: usuarioInput,
                usuario: usuarioInput,
                password: passwordInput
            })
        });

        const data = await resp.json().catch(() => ({}));

        // Bloquea el acceso si el correo no existe o la contraseña no coincide
        if (!resp.ok || !data.usuario) {
            usuarioActivo = null;
            localStorage.removeItem("gaboShopUsuario");
            actualizarEstadoSesionUI();
            if (msg) msg.textContent = data.error || data.mensaje || "Correo o contraseña incorrectos.";
            return;
        }

        usuarioActivo = data.usuario;
        localStorage.setItem("gaboShopUsuario", JSON.stringify(usuarioActivo));
        actualizarEstadoSesionUI();
        document.getElementById("form-login")?.reset();
        if (msg) msg.textContent = `¡Bienvenido, ${usuarioActivo.nombre}!`;

        setTimeout(() => {
            cerrarModalLogin();
        }, 700);
    } catch (error) {
        console.error("Error en login:", error);
        if (msg) msg.textContent = "No se pudo conectar con el servidor para validar tu cuenta.";
    }
}

async function manejarRegistro(event) {
    event.preventDefault();
    const nombre = document.getElementById("reg-nombre")?.value.trim() || "";
    const email = document.getElementById("reg-email")?.value.trim() || "";
    const password = document.getElementById("reg-password")?.value || "";
    const msg = document.getElementById("mensaje-login");

    if (!nombre || !email || !password) {
        if (msg) msg.textContent = "Completa todos los campos para registrarte.";
        return;
    }

    if (msg) msg.textContent = "Registrando cuenta...";

    try {
        const resp = await fetch(`${API_URL}/api/registro`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nombre, email, password })
        });

        const data = await resp.json().catch(() => ({}));

        if (!resp.ok) {
            if (msg) msg.textContent = data.error || data.mensaje || "No se pudo crear la cuenta.";
            return;
        }

        if (msg) msg.textContent = "¡Cuenta creada! Ahora inicia sesión con tu correo y contraseña.";
        document.getElementById("form-registro")?.reset();
        setTimeout(() => {
            mostrarFormularioLogin();
            const loginUser = document.getElementById("login-usuario");
            if (loginUser) loginUser.value = email;
        }, 900);
    } catch (error) {
        console.error("Error en registro:", error);
        if (msg) msg.textContent = "No se pudo conectar con el servidor para registrar la cuenta.";
    }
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
            if (msgPago) msgPago.textContent = errorData.mensaje || errorData.error || "No se pudo procesar el pago.";
            return;
        }

        if (msgPago) msgPago.textContent = "¡Compra realizada con éxito! Gracias por comprar en Gabo Shop.";
        vaciarCarrito();
        filtrarProductos("todos", "todos");
        setTimeout(() => {
            cerrarModalPago();
        }, 1200);
    } catch (error) {
        console.error("Error al confirmar cobro:", error);
        if (msgPago) msgPago.textContent = "Error de conexión al procesar el pago.";
    }
}

// ===== EVENTOS INICIALES =====
document.addEventListener("DOMContentLoaded", () => {
    actualizarContadorCarrito();
    actualizarEstadoSesionUI();
    filtrarProductos("todos", "todos");

    document.getElementById("btn-login")?.addEventListener("click", abrirModalLogin);
    document.getElementById("cerrar-login")?.addEventListener("click", cerrarModalLogin);
    document.getElementById("btn-cerrar-sesion")?.addEventListener("click", cerrarSesionUsuario);
    document.getElementById("btn-ir-registro")?.addEventListener("click", mostrarFormularioRegistro);
    document.getElementById("btn-ir-login")?.addEventListener("click", mostrarFormularioLogin);
    document.getElementById("form-login")?.addEventListener("submit", manejarLogin);
    document.getElementById("form-registro")?.addEventListener("submit", manejarRegistro);

    document.getElementById("btn-abrir-carrito")?.addEventListener("click", abrirModalCarrito);
    document.getElementById("cerrar-carrito")?.addEventListener("click", cerrarModalCarrito);
    document.getElementById("btn-vaciar-carrito")?.addEventListener("click", vaciarCarrito);
    document.getElementById("btn-comprar-carrito")?.addEventListener("click", abrirModalPago);

    document.getElementById("cerrar-pago")?.addEventListener("click", cerrarModalPago);
    document.getElementById("pago-metodo")?.addEventListener("change", toggleCamposTarjeta);
    document.getElementById("form-pago")?.addEventListener("submit", confirmarCobro);

    document.getElementById("cerrar-producto")?.addEventListener("click", cerrarDetalleProducto);
    document.getElementById("btn-buscar")?.addEventListener("click", buscarProductos);
    document.getElementById("input-buscar")?.addEventListener("keyup", (e) => {
        if (e.key === "Enter") buscarProductos();
    });
});