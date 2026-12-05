import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import path from "path";
import { fileURLToPath } from "url";

import Usuario from "./modelos/cliente.js";
import Profesional from "./modelos/oferente.js";
import Servicio from "./modelos/servicio.js";
import Solicitud from "./modelos/solicitud.js";
import Resena from "./modelos/resena.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendPath = path.resolve(__dirname, "../../");

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(cors());
app.use(express.static(frontendPath));

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
];

const TRANSICIONES = {
  pendiente: ["aceptada", "rechazada"],
  aceptada: ["completada"],
  rechazada: [],
  completada: []
};

// 1. FUNCIONES AUXILIARES
function esFechaServicioValida(fecha) {
  if (typeof fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return false;
  }

  const fechaUTC = new Date(`${fecha}T00:00:00.000Z`);
  return !Number.isNaN(fechaUTC.getTime()) && fechaUTC.toISOString().slice(0, 10) === fecha;
}

function obtenerFechaServicio(solicitud) {
  if (esFechaServicioValida(solicitud.fechaServicio)) {
    return solicitud.fechaServicio;
  }

  const fechaAnterior = typeof solicitud.diaFranja === "string"
    ? solicitud.diaFranja.split(" - ")[0].trim()
    : "";
  return esFechaServicioValida(fechaAnterior) ? fechaAnterior : "";
}

function obtenerDiaSemana(fecha) {
  return DIAS_SEMANA[new Date(`${fecha}T00:00:00.000Z`).getUTCDay()];
}

function servicioTieneDiaDisponible(diasDisponibles = [], nombreDia = "") {
  const diaObjetivo = String(nombreDia || "").trim().toLowerCase();
  if (!diaObjetivo) return false;

  return (Array.isArray(diasDisponibles) ? diasDisponibles : []).some((item) => {
    const parteDia = String(item || "").split(/\s*-\s*/)[0].trim().toLowerCase();
    return parteDia === diaObjetivo;
  });
}

// Datos mal enviados son error del pedido (400)
const codigoDeError = (error) =>
  error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;

// 2. CONEXIÓN A MONGODB
mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("Conectado a MongoDB"))
  .catch((err) => console.error("Error conectando a MongoDB:", err));

// 3. ENDPOINTS - AUTH
app.post("/api/auth/registro", async (req, res) => {
  try {
    const { nombre, email, password, rol } = req.body;
    const salt = await bcrypt.genSalt(10);
    const passwordHasheada = await bcrypt.hash(password, salt);

    const nuevoUsuario = new Usuario({ nombre, email, password: passwordHasheada, rol });
    await nuevoUsuario.save();

    res.status(201).json({
      usuario: {
        id: nuevoUsuario._id,
        nombre: nuevoUsuario.nombre,
        email: nuevoUsuario.email,
        rol: nuevoUsuario.rol
      }
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const usuario = await Usuario.findOne({ email });
    if (!usuario) return res.status(404).json({ mensaje: "Usuario no encontrado" });

    const esValida = await bcrypt.compare(password, usuario.password);
    if (!esValida) return res.status(400).json({ mensaje: "Credenciales inválidas" });

    let profesionalId = null;
    if (usuario.rol === "oferente") {
      const prof = await Profesional.findOne({ usuario: usuario._id });
      if (prof) profesionalId = prof._id;
    }

    res.json({
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        profesionalId
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. ENDPOINTS - PROFESIONALES
app.get("/api/profesionales", async (req, res) => {
  try {
    const { zona, disponibilidad } = req.query;
    const filtro = {};
    if (zona) filtro.zona = new RegExp(zona, "i");
    if (disponibilidad) filtro.disponibilidadSemanal = disponibilidad;

    const profesionales = await Profesional.find(filtro)
      .select("-contacto")
      .populate("usuario", "nombre email");
    res.json(profesionales);
  } catch (error) {
    console.error("Error en GET /api/profesionales:", error);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/profesionales/:id", async (req, res) => {
  try {
    const profesional = await Profesional.findById(req.params.id).populate("usuario", "nombre email");
    if (!profesional) return res.status(404).json({ mensaje: "Profesional no encontrado" });

    const servicios = await Servicio.find({ profesional: profesional._id });
    const resenas = await Resena.find({ profesional: req.params.id })
      .populate("cliente", "nombre")
      .sort({ fecha: -1 });

    res.json({ profesional, servicios, resenas });
  } catch (error) {
    console.error("Error en GET /api/profesionales/:id:", error);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/profesionales", async (req, res) => {
  try {
    const { usuario, zona, contacto, disponibilidadSemanal, foto } = req.body;
    const datosActualizados = { zona, contacto, disponibilidadSemanal };

    if (typeof foto === "string") {
      datosActualizados.foto = foto;
    }

    const profesional = await Profesional.findOneAndUpdate(
      { usuario },
      datosActualizados,
      { new: true, upsert: true }
    );
    res.status(201).json(profesional);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 5. ENDPOINTS - SERVICIOS
app.get("/api/servicios", async (req, res) => {
  try {
    const { categoria, precioMax, estrellasMin, profesional } = req.query;
    const filtro = {};
    if (typeof categoria === "string" && categoria.trim() !== "") {
      filtro.categoria = categoria.trim();
    }

    if (precioMax !== undefined && String(precioMax).trim() !== "") {
      const maxNum = Number(precioMax);
      if (Number.isFinite(maxNum) && maxNum >= 0) {
        filtro.precio = { $lte: maxNum };
      }
    }
    if (profesional) filtro.profesional = profesional;

    let servicios = await Servicio.find(filtro)
      .populate({
        path: "profesional",
        select: "usuario zona disponibilidadSemanal calificacionPromedio",
        populate: { path: "usuario", select: "nombre" }
      })
      .lean();

    if (estrellasMin !== undefined && String(estrellasMin).trim() !== "") {
      const minEstrellas = Number(estrellasMin);
      if (Number.isFinite(minEstrellas)) {
        servicios = servicios.filter(
          (s) => s.profesional && Number(s.profesional.calificacionPromedio ?? 0) >= minEstrellas
        );
      }
    }

    res.json(servicios);
  } catch (error) {
    console.error("Error en GET /api/servicios:", error);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/servicios", async (req, res) => {
  try {
    const datosServicio = { ...req.body };

    if (!datosServicio.profesional && datosServicio.usuario) {
      const prof = await Profesional.findOne({ usuario: datosServicio.usuario });
      if (prof) {
        datosServicio.profesional = prof._id;
      }
    }

    const nuevoServicio = new Servicio(datosServicio);
    await nuevoServicio.save();
    res.status(201).json(nuevoServicio);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put("/api/servicios/:id/disponibilidad", async (req, res) => {
  try {
    const { diasDisponibles, fechasBloqueadas } = req.body;
    if (!Array.isArray(diasDisponibles) || !Array.isArray(fechasBloqueadas)) {
      return res.status(400).json({ mensaje: "La disponibilidad debe enviarse como listas." });
    }

    const servicio = await Servicio.findByIdAndUpdate(
      req.params.id,
      { diasDisponibles, fechasBloqueadas },
      { new: true, runValidators: true }
    );
    if (!servicio) {
      return res.status(404).json({ mensaje: "Servicio no encontrado" });
    }

    res.json(servicio);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put("/api/servicios/:id", async (req, res) => {
  try {
    const { nombre, descripcion, precio, categoria } = req.body;

    const servicioActualizado = await Servicio.findByIdAndUpdate(
      req.params.id,
      { nombre, descripcion, precio, categoria },
      { new: true, runValidators: true }
    );

    if (!servicioActualizado) {
      return res.status(404).json({ mensaje: "Servicio no encontrado" });
    }

    res.json({
      mensaje: "Servicio actualizado correctamente",
      servicio: servicioActualizado
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete("/api/servicios/:id", async (req, res) => {
  try {
    const servicio = await Servicio.findByIdAndDelete(req.params.id);
    if (!servicio) {
      return res.status(404).json({ mensaje: "Servicio no encontrado" });
    }

    res.json({ mensaje: "Servicio eliminado correctamente" });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 6. ENDPOINTS - SOLICITUDES
app.post("/api/solicitudes", async (req, res) => {
  try {
    const { servicio: servicioId, cliente: clienteId, descripcion, diaFranja } = req.body;

    const cliente = await Usuario.findById(clienteId);
    if (!cliente || cliente.rol !== "cliente") {
      return res.status(403).json({ mensaje: "Solo los clientes pueden solicitar servicios." });
    }

    const fechaServicio = obtenerFechaServicio(req.body);
    if (!fechaServicio) {
      return res.status(400).json({ mensaje: "Elegí una fecha válida para el servicio." });
    }

    const servicio = await Servicio.findById(servicioId);
    if (!servicio) {
      return res.status(404).json({ mensaje: "Servicio no encontrado." });
    }

    if ((servicio.fechasBloqueadas || []).includes(fechaServicio)) {
      return res.status(409).json({ mensaje: "Ese día ya no está disponible para este servicio." });
    }

    if (!servicioTieneDiaDisponible(servicio.diasDisponibles, obtenerDiaSemana(fechaServicio))) {
      return res.status(409).json({ mensaje: "El servicio no está disponible ese día de la semana." });
    }

    const nuevaSolicitud = new Solicitud({
      servicio: servicio._id,
      profesional: servicio.profesional,
      cliente: cliente._id,
      descripcion,
      diaFranja,
      fechaServicio
    });
    await nuevaSolicitud.save();
    res.status(201).json(nuevaSolicitud);
  } catch (error) {
    res.status(codigoDeError(error)).json({ error: error.message });
  }
});

app.get("/api/solicitudes/profesional/:id", async (req, res) => {
  try {
    const solicitudes = await Solicitud.find({ profesional: req.params.id })
      .populate("cliente", "nombre email")
      .populate("servicio", "nombre precio categoria");
    res.json(solicitudes);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/api/solicitudes/:id/estado", async (req, res) => {
  try {
    const { estado } = req.body;

    if (!Object.keys(TRANSICIONES).includes(estado)) {
      return res.status(400).json({ mensaje: "Estado inválido." });
    }

    if (estado === "aceptada") {
      const solicitud = await Solicitud.findById(req.params.id);
      if (!solicitud) {
        return res.status(404).json({ mensaje: "Solicitud no encontrada." });
      }

      const fechaServicio = obtenerFechaServicio(solicitud);
      if (!fechaServicio) {
        return res.status(409).json({
          mensaje: "No se puede aceptar la solicitud porque no tiene un día válido."
        });
      }

      if (solicitud.estado === "aceptada") {
        const resultado = await Servicio.updateOne(
          { _id: solicitud.servicio },
          { $addToSet: { fechasBloqueadas: fechaServicio } }
        );
        if (resultado.matchedCount === 0) {
          return res.status(404).json({ mensaje: "Servicio no encontrado." });
        }
        return res.json(solicitud);
      }

      if (solicitud.estado !== "pendiente") {
        return res.status(409).json({ mensaje: "Solo se pueden aceptar solicitudes pendientes." });
      }

      const servicioActual = await Servicio.findById(solicitud.servicio);
      if (!servicioActual) {
        return res.status(404).json({ mensaje: "Servicio no encontrado." });
      }
      if ((servicioActual.fechasBloqueadas || []).includes(fechaServicio)) {
        return res.status(409).json({ mensaje: "Ese día ya no está disponible para este servicio." });
      }
      if (!servicioTieneDiaDisponible(servicioActual.diasDisponibles, obtenerDiaSemana(fechaServicio))) {
        return res.status(409).json({ mensaje: "El servicio no está disponible ese día de la semana." });
      }

      const servicio = await Servicio.findOneAndUpdate(
        {
          _id: solicitud.servicio,
          fechasBloqueadas: { $ne: fechaServicio }
        },
        { $addToSet: { fechasBloqueadas: fechaServicio } },
        { new: true }
      );

      if (!servicio) {
        return res.status(409).json({
          mensaje: "Ese día ya no está disponible para este servicio."
        });
      }

      let solicitudActualizada;
      try {
        solicitudActualizada = await Solicitud.findOneAndUpdate(
          { _id: solicitud._id, estado: "pendiente" },
          { estado },
          { new: true, runValidators: true }
        );
      } catch (error) {
        await Servicio.updateOne(
          { _id: solicitud.servicio },
          { $pull: { fechasBloqueadas: fechaServicio } }
        );
        throw error;
      }

      if (!solicitudActualizada) {
        await Servicio.updateOne(
          { _id: solicitud.servicio },
          { $pull: { fechasBloqueadas: fechaServicio } }
        );
        return res.status(409).json({
          mensaje: "La solicitud cambió mientras se intentaba aceptar."
        });
      }

      return res.json(solicitudActualizada);
    }

    const solicitud = await Solicitud.findById(req.params.id);
    if (!solicitud) {
      return res.status(404).json({ mensaje: "Solicitud no encontrada." });
    }

    if (!TRANSICIONES[solicitud.estado].includes(estado)) {
      return res.status(409).json({
        mensaje: `No se puede pasar de "${solicitud.estado}" a "${estado}".`
      });
    }

    solicitud.estado = estado;
    await solicitud.save();
    res.json(solicitud);
  } catch (error) {
    res.status(codigoDeError(error)).json({ error: error.message });
  }
});

app.get("/api/solicitudes/cliente/:id", async (req, res) => {
  try {
    const solicitudes = await Solicitud.find({ cliente: req.params.id })
      .populate("servicio", "nombre precio categoria")
      .populate({
        path: "profesional",
        model: Profesional,
        select: "zona contacto calificacionPromedio foto usuario",
        populate: { path: "usuario", select: "nombre" }
      })
      .sort({ fecha: -1 });

    const resultado = solicitudes.map((solicitud) => {
      const dato = solicitud.toObject();
      if (dato.estado !== "aceptada" && dato.profesional) {
        delete dato.profesional.contacto;
      }
      return dato;
    });
    res.json(resultado);
  } catch (error) {
    console.error("Error en GET /api/solicitudes/cliente/:id:", error);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/solicitudes/pendientes", async (req, res) => {
  try {
    const filtro = { estado: "pendiente" };
    if (req.query.profesionalId) {
      filtro.profesional = req.query.profesionalId;
    }
    if (req.query.clienteId) {
      filtro.cliente = req.query.clienteId;
    }
    const pendientes = await Solicitud.find(filtro).lean();
    res.json(pendientes);
  } catch (error) {
    console.error("Error en GET /api/solicitudes/pendientes:", error);
    res.status(500).json({ error: error.message });
  }
});

// 7. ENDPOINTS - RESEÑAS Y ESTADÍSTICAS
app.post("/api/resenas", async (req, res) => {
  try {
    const { solicitud, profesional, cliente, puntaje, comentario } = req.body;

    const sol = await Solicitud.findById(solicitud);
    if (!sol || sol.estado !== "completada") {
      return res.status(400).json({
        mensaje: "La reseña solo puede crearse si la solicitud está completada."
      });
    }

    const resenaExistente = await Resena.findOne({ solicitud });
    if (resenaExistente) {
      return res.status(400).json({ mensaje: "Ya existe una reseña para esta solicitud." });
    }

    const nuevaResena = new Resena({ solicitud, profesional, cliente, puntaje, comentario });
    await nuevaResena.save();

    const todasLasResenas = await Resena.find({ profesional });
    const suma = todasLasResenas.reduce((acc, r) => acc + r.puntaje, 0);
    const promedio = Number((suma / todasLasResenas.length).toFixed(1));

    await Profesional.findByIdAndUpdate(profesional, { calificacionPromedio: promedio });

    res.status(201).json({ nuevaResena, calificacionPromedio: promedio });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/resenas/profesional/:id", async (req, res) => {
  try {
    const resenas = await Resena.find({ profesional: req.params.id })
      .populate("cliente", "nombre")
      .sort({ fecha: -1 });
    res.json(resenas);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/estadisticas/profesional/:id", async (req, res) => {
  try {
    const profesionalId = req.params.id;
    const totalServicios = await Servicio.countDocuments({ profesional: profesionalId });
    const solicitudes = await Solicitud.find({ profesional: profesionalId });

    const porEstado = {
      pendiente: solicitudes.filter((s) => s.estado === "pendiente").length,
      aceptada: solicitudes.filter((s) => s.estado === "aceptada").length,
      rechazada: solicitudes.filter((s) => s.estado === "rechazada").length,
      completada: solicitudes.filter((s) => s.estado === "completada").length
    };

    const profesional = await Profesional.findById(profesionalId);

    res.json({
      totalServicios,
      solicitudesPorEstado: porEstado,
      calificacionPromedio: profesional ? profesional.calificacionPromedio : 0
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});