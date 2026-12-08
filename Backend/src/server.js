const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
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

// 3. Ruta para iniciar sesión
app.post("/api/login", async (req, res) => {
  try {
    const { usuario, password } = req.body;

    if (!usuario || !password) {
      return res.status(400).json({
        ok: false,
        mensaje: "Debes ingresar usuario/correo y contraseña."
      });
    }

    const nombreLimpio = usuario.includes("@") ? usuario.split("@")[0] : usuario;
    return res.json({
      ok: true,
      usuario: {
        nombre: nombreLimpio,
        correo: usuario.trim()
      }
    });
  } catch (error) {
    console.error("Error en POST /api/login:", error);
    res.status(500).json({
      ok: false,
      mensaje: "Error interno al iniciar sesión."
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