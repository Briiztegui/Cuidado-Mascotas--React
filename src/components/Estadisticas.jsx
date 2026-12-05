import { useEffect, useState } from "react";
import {
  estadisticasAPI,
  profesionalesAPI,
  resenasAPI
} from "../services/Api.js";
import { useAuth } from "../context/AuthContext.jsx";

const STATS_INICIALES = {
  servicios: 0,
  pendiente: 0,
  aceptada: 0,
  rechazada: 0,
  completada: 0,
  promedio: "0.0"
};

const TARJETAS = [
  { clave: "servicios", etiqueta: "Servicios" },
  { clave: "pendiente", etiqueta: "Pendientes" },
  { clave: "aceptada", etiqueta: "Aceptadas" },
  { clave: "rechazada", etiqueta: "Rechazadas" },
  { clave: "completada", etiqueta: "Completadas" },
  { clave: "promedio", etiqueta: "Promedio ⭐" }
];

function obtenerId(obj) {
  if (!obj) return "";
  if (typeof obj === "string") return obj;
  return String(obj?._id || obj?.id || "");
}

function extraerLista(resp, clave) {
  return Array.isArray(resp) ? resp : resp?.[clave] || resp?.data || [];
}

function extraerPromedio(payload, listaResenas = []) {
  const directo =
    payload?.calificacionPromedio ??
    payload?.promedio ??
    payload?.ratingPromedio ??
    payload?.promedioCalificacion;

  if (directo !== undefined && directo !== null && Number(directo) > 0) {
    return Number(directo);
  }

  const puntajes = listaResenas
    .map((r) => Number(r?.puntaje ?? r?.calificacion ?? r?.rating))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (puntajes.length === 0) return 0;
  const suma = puntajes.reduce((acc, n) => acc + n, 0);
  return suma / puntajes.length;
}

async function resolverProfesionalId(usuario) {
  if (!usuario) return "";
  if (usuario.profesionalId) return String(usuario.profesionalId);

  const usuarioId = obtenerId(usuario);
  if (!usuarioId) return "";

  const lista = await profesionalesAPI.listar();
  const arr = extraerLista(lista, "profesionales");
  const prof = arr.find((p) => {
    const dueno =
      obtenerId(p?.usuario) || obtenerId(p?.usuarioId) || obtenerId(p?.user);
    return dueno === usuarioId;
  });

  return obtenerId(prof);
}

function TarjetaStat({ numero, etiqueta }) {
  return (
    <div className="col">
      <div className="card card-stat rounded-4 p-3 h-100">
        <span className="stat-numero fw-bold">{numero}</span>
        <p className="mb-0 stat-label">{etiqueta}</p>
      </div>
    </div>
  );
}

export default function Estadisticas() {
  const { usuario } = useAuth();
  const [stats, setStats] = useState(STATS_INICIALES);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    let cancelado = false;

    async function cargarEstadisticas() {
      setCargando(true);
      setMensaje("");

      try {
        const profesionalId = await resolverProfesionalId(usuario);
        if (!profesionalId) {
          if (!cancelado) {
            setStats(STATS_INICIALES);
            setMensaje(
              "Completá tu perfil de oferente para ver tus estadísticas."
            );
          }
          return;
        }

        const [datos, respResenas] = await Promise.all([
          estadisticasAPI.obtenerPorProfesional(profesionalId),
          resenasAPI?.listarPorProfesional
            ? resenasAPI.listarPorProfesional(profesionalId).catch(() => [])
            : Promise.resolve([])
        ]);

        const payload = datos?.estadisticas || datos?.data || datos || {};
        const estados = payload.solicitudesPorEstado || {};
        const listaResenas = extraerLista(respResenas, "resenas");
        const promedioCalculado = extraerPromedio(payload, listaResenas);

        if (cancelado) return;
        setStats({
          servicios:
            payload.totalServicios ??
            payload.cantidadServicios ??
            payload.servicios ??
            0,
          pendiente: estados.pendiente ?? payload.pendiente ?? 0,
          aceptada: estados.aceptada ?? payload.aceptada ?? 0,
          rechazada: estados.rechazada ?? payload.rechazada ?? 0,
          completada: estados.completada ?? payload.completada ?? 0,
          promedio: promedioCalculado.toFixed(1)
        });
      } catch (error) {
        if (!cancelado) {
          setStats(STATS_INICIALES);
          setMensaje(`No se pudieron cargar las estadísticas: ${error.message}`);
        }
      } finally {
        if (!cancelado) {
          setCargando(false);
        }
      }
    }

    cargarEstadisticas();
    return () => {
      cancelado = true;
    };
  }, [usuario]);

  return (
    <main className="container py-5">
      <div
        className="card card-resena rounded-4 shadow-sm mx-auto"
        style={{ maxWidth: 600 }}
      >
        <div className="card-body">
          <h1 className="h3 titulo">Tus estadísticas</h1>

          {cargando ? (
            <p className="text-secondary mt-3 mb-0">Cargando estadísticas...</p>
          ) : (
            <div className="row row-cols-2 row-cols-md-3 g-3 mt-1 text-center">
              {TARJETAS.map(({ clave, etiqueta }) => (
                <TarjetaStat
                  key={clave}
                  numero={stats[clave]}
                  etiqueta={etiqueta}
                />
              ))}
            </div>
          )}

          {mensaje && <p className="mt-3 mb-0 text-danger">{mensaje}</p>}
        </div>
      </div>
    </main>
  );
}