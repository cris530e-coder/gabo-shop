const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const rutaDbLocal = path.join(__dirname, "db.js");
const rutaDbPadre = path.join(__dirname, "..", "db.js");
const conexionRaw = require(
  fs.existsSync(rutaDbLocal) ? "./db" : fs.existsSync(rutaDbPadre) ? "../db" : "./db"
);

const db = typeof conexionRaw.promise === "function" ? conexionRaw.promise() : conexionRaw;

const app = express();
const PORT = process.env.PORT || 3000;

const origenesPermitidos = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(",").map((u) => u.trim()).filter(Boolean)
  : null;

app.use(
  cors({
    origin: origenesPermitidos && origenesPermitidos.length > 0 ? origenesPermitidos : true
  })
);
app.use(express.json());

// 1. Ruta de prueba de la API
app.get("/api/status", (req, res) => {
  res.json({
    estado: "Servidor activo",
    mensaje: "La API REST de Gabo Shop funciona al 100%"
  });
});

// 1b. Ruta para comprobar conexión con MySQL en la nube
app.get("/api/health/db", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT 1 AS ok");
    res.json({ ok: true, db: rows[0] });
  } catch (error) {
    console.error("Error en GET /api/health/db:", error);
    res.status(500).json({ ok: false, mensaje: "Sin conexión a MySQL" });
  }
});

// 2. Ruta para obtener productos con filtros opcionales de categoria y genero
app.get("/api/productos", async (req, res) => {
  try {
    const { categoria, genero } = req.query;

    let sql = "SELECT * FROM productos WHERE activo = 1";
    const params = [];

    if (categoria && categoria.toLowerCase() !== "todos") {
      sql += " AND LOWER(categoria) = LOWER(?)";
      params.push(categoria.trim());
    }

    if (genero && genero.toLowerCase() !== "todos") {
      sql += " AND LOWER(genero) = LOWER(?)";
      params.push(genero.trim());
    }

    sql += " ORDER BY 1 DESC";

    const [rows] = await db.query(sql, params);
    res.json(rows);
  } catch (error) {
    console.error("Error en GET /api/productos:", error);
    res.status(500).json({
      ok: false,
      mensaje: "Error al consultar los productos en la base de datos."
    });
  }
});

// 3a. Ruta para registrar una cuenta nueva en MySQL
app.post("/api/registro", async (req, res) => {
  try {
    const { nombre, email, password } = req.body;

    if (!nombre || !email || !password) {
      return res.status(400).json({
        ok: false,
        error: "Debes ingresar nombre, correo y contraseña."
      });
    }

    const nombreLimpio = String(nombre).trim();
    const emailLimpio = String(email).trim().toLowerCase();

    if (String(password).length < 6) {
      return res.status(400).json({
        ok: false,
        error: "La contraseña debe tener al menos 6 caracteres."
      });
    }

    const [existentes] = await db.query(
      "SELECT id FROM usuarios WHERE LOWER(email) = ?",
      [emailLimpio]
    );

    if (existentes.length > 0) {
      return res.status(409).json({
        ok: false,
        error: "Ese correo ya está registrado."
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);

    const [resultado] = await db.query(
      "INSERT INTO usuarios (nombre, email, password) VALUES (?, ?, ?)",
      [nombreLimpio, emailLimpio, passwordHash]
    );

    return res.status(201).json({
      ok: true,
      mensaje: "Cuenta creada correctamente.",
      usuario: {
        id: resultado.insertId,
        nombre: nombreLimpio,
        email: emailLimpio,
        rol: "cliente"
      }
    });
  } catch (error) {
    console.error("Error en POST /api/registro:", error);
    return res.status(500).json({
      ok: false,
      error: "Error al registrar la cuenta en la base de datos."
    });
  }
});

// 3b. Ruta para iniciar sesión validando estrictamente contra MySQL
app.post("/api/login", async (req, res) => {
  try {
    const { email, usuario, password } = req.body;
    const identificador = String(email || usuario || "").trim();

    if (!identificador || !password) {
      return res.status(400).json({
        ok: false,
        error: "Debes ingresar correo/usuario y contraseña."
      });
    }

    const [rows] = await db.query(
      "SELECT id, nombre, email, password, rol FROM usuarios WHERE LOWER(email) = LOWER(?) OR LOWER(nombre) = LOWER(?) LIMIT 1",
      [identificador, identificador]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        ok: false,
        error: "La cuenta no existe o los datos son incorrectos."
      });
    }

    const userDb = rows[0];
    const passwordValida = await bcrypt.compare(String(password), userDb.password);

    if (!passwordValida) {
      return res.status(401).json({
        ok: false,
        error: "Contraseña incorrecta."
      });
    }

    return res.json({
      ok: true,
      mensaje: "Inicio de sesión exitoso.",
      usuario: {
        id: userDb.id,
        nombre: userDb.nombre,
        email: userDb.email,
        rol: userDb.rol
      }
    });
  } catch (error) {
    console.error("Error en POST /api/login:", error);
    return res.status(500).json({
      ok: false,
      error: "Error interno al iniciar sesión."
    });
  }
});

// 4. Ruta para procesar compra y descontar stock en MySQL
app.post("/api/compras", async (req, res) => {
  const { usuario, cliente, direccion, metodoPago, items, total } = req.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      ok: false,
      mensaje: "El carrito está vacío."
    });
  }

  let conexion;
  try {
    conexion = typeof db.getConnection === "function" ? await db.getConnection() : db;
    if (typeof conexion.beginTransaction === "function") {
      await conexion.beginTransaction();
    }

    for (const item of items) {
      const idProducto = Number(item.id);
      const cantidadComprada = Number(item.cantidad);

      if (!idProducto || !Number.isInteger(cantidadComprada) || cantidadComprada <= 0) {
        if (typeof conexion.rollback === "function") await conexion.rollback();
        return res.status(400).json({
          ok: false,
          mensaje: "Datos de producto o cantidad inválidos."
        });
      }

      const [resultado] = await conexion.query(
        `UPDATE productos
         SET stock = stock - ?
         WHERE id = ? AND activo = 1 AND stock >= ?`,
        [cantidadComprada, idProducto, cantidadComprada]
      );

      if (resultado.affectedRows === 0) {
        if (typeof conexion.rollback === "function") await conexion.rollback();
        return res.status(409).json({
          ok: false,
          mensaje: `Stock insuficiente para: ${item.nombre || "el producto seleccionado"}`
        });
      }
    }

    if (typeof conexion.commit === "function") {
      await conexion.commit();
    }

    console.log("Compra confirmada y stock descontado:", {
      usuario: usuario || "Cliente",
      cliente,
      direccion,
      metodoPago,
      total
    });

    return res.status(201).json({
      ok: true,
      mensaje: "Compra realizada y stock actualizado en MySQL."
    });
  } catch (error) {
    if (conexion && typeof conexion.rollback === "function") {
      try {
        await conexion.rollback();
      } catch (_) {}
    }
    console.error("Error en POST /api/compras:", error);
    return res.status(500).json({
      ok: false,
      mensaje: "Error al procesar la compra en la base de datos."
    });
  } finally {
    if (conexion && typeof conexion.release === "function" && conexion !== db) {
      conexion.release();
    }
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Servidor de Gabo Shop corriendo en puerto ${PORT}`);
});