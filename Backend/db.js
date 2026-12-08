const mysql = require("mysql2/promise");
require("dotenv").config();

const isLocal =
  (process.env.DB_HOST || "localhost") === "localhost" ||
  (process.env.DB_HOST || "localhost") === "127.0.0.1";

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "12345",
  database: process.env.DB_NAME || "gabo_shop",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: isLocal ? undefined : { rejectUnauthorized: false }
});

(async () => {
  try {
    const conn = await pool.getConnection();
    console.log("Conexión exitosa a MySQL");
    conn.release();
  } catch (err) {
    console.error("Error al conectar a MySQL:", err.message);
  }
})();

module.exports = pool;