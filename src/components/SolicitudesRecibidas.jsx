import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { solicitudesAPI, profesionalesAPI } from "../services/Api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { STORAGE_KEYS } from "../services/config.js";

/* ============================================================
   1. CONSTANTES Y HELPERS
   ============================================================ */
const ACCIONES_POR_ESTADO = {
  pendiente: [
    { estado: "aceptada", texto: "Aceptar", clase: "btn-outline-success" },
    { estado: "rechazada", texto: "Rechazar", clase: "btn-outline-danger" }
  ],
  aceptada: [{ estado: "completada", texto: "Marcar como completada", clase: "sol-naranja" }],
  rechazada: [],
  completada: []
};

const ESTADOS_CONOCIDOS = ["pendiente", "aceptada", "rechazada", "completada"];

const FILTROS = [
  { estado: "todas", texto: "Todas" },
  { estado: "pendiente", texto: "Pendientes" },
  { estado: "aceptada", texto: "Aceptadas" },
  { estado: "completada", texto: "Completadas" },
  { estado: "rechazada", texto: "Rechazadas" }
];

const obtenerId = (obj) => String(obj?._id || obj?.id || "");

const formatearFecha = (fecha) => {
  if (!fecha) return "";
  const d = new Date(fecha);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR");
};

const estadoDe = (solicitud) => solicitud.estado || "pendiente";

/* ============================================================
   2. ACCESO A DATOS
   ============================================================ */
async function resolverProfesionalId(usuario, actualizarUsuario) {
  if (usuario?.profesionalId) return String(usuario.profesionalId);

  const usuarioId = obtenerId(usuario);
  if (!usuarioId || typeof profesionalesAPI?.listar !== "function") return "";

  try {
    const resp = await profesionalesAPI.listar();
    const lista = Array.isArray(resp) ? resp : resp?.profesionales || resp?.data || [];

    const encontrado = lista.find((prof) => {
      const idUsr =
        typeof prof.usuario === "object" && prof.usuario !== null
          ? obtenerId(prof.usuario)
          : String(prof.usuario || "");
      return idUsr === usuarioId;
    });

    if (encontrado?._id) {
      const idProf = String(encontrado._id);
      if (typeof actualizarUsuario === "function") {
        actualizarUsuario({ profesionalId: idProf });
      } else if (STORAGE_KEYS?.USUARIO) {
        localStorage.setItem(
          STORAGE_KEYS.USUARIO,
          JSON.stringify({ ...usuario, profesionalId: idProf })
        );
      }
      return idProf;
    }
  } catch {
    // Si falla, devolvemos vacío
  }
  return "";
}

async function listarSolicitudesRecibidas(profesionalId) {
  const data = await solicitudesAPI.listarPorProfesional(profesionalId);
  const lista = Array.isArray(data) ? data : data?.solicitudes || data?.data || [];
  return [...lista].sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0));
}

/* ============================================================
   3. HOOK: carga y cambio de estado de las solicitudes
   ============================================================ */
function useSolicitudesRecibidas(usuario, actualizarUsuario) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    let cancelado = false;

    (async () => {
      if (!usuario) {
        setCargando(false);
        return;
      }

      if (usuario.rol !== "oferente") {
        setAviso({ texto: "Esta vista es exclusiva para cuentas de oferente.", tipo: "warning" });
        setCargando(false);
        return;
      }

      const profesionalId = await resolverProfesionalId(usuario, actualizarUsuario);
      if (!profesionalId) {
        if (!cancelado) {
          setAviso({
            texto: "Completá primero tu perfil de oferente para recibir y gestionar solicitudes.",
            tipo: "info"
          });
          setCargando(false);
        }
        return;
      }

      try {
        const lista = await listarSolicitudesRecibidas(profesionalId);
        if (!cancelado) setSolicitudes(lista);
      } catch (error) {
        if (!cancelado) {
          setAviso({
            texto: `No se pudieron cargar las solicitudes recibidas (${error.message}).`,
            tipo: "warning"
          });
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [usuario, actualizarUsuario]);

  const cambiarEstado = async (id, nuevoEstado) => {
    await solicitudesAPI.cambiarEstado(id, nuevoEstado);
    setSolicitudes((prev) =>
      prev.map((s) => (obtenerId(s) === id ? { ...s, estado: nuevoEstado } : s))
    );
  };

  return { solicitudes, cargando, aviso, cambiarEstado };
}

/* ============================================================
   4. COMPONENTES
   ============================================================ */
function BadgeEstado({ estado }) {
  const variante = ESTADOS_CONOCIDOS.includes(estado) ? estado : "pendiente";
  return <span className={`sol-estado rounded-pill text-uppercase sol-${variante}`}>{estado}</span>;
}

function Alerta({ alerta, onCerrar }) {
  if (!alerta) return null;
  return (
    <div className={`alert alert-${alerta.tipo} alert-dismissible rounded-3 mb-0`} role="alert">
      {alerta.texto}
      <button type="button" className="btn-close" aria-label="Cerrar" onClick={onCerrar} />
    </div>
  );
}

function FiltrosEstado({ activo, onCambiar }) {
  return (
    <div
      className="d-flex flex-wrap gap-2 mb-3"
      role="group"
      aria-label="Filtrar solicitudes por estado"
    >
      {FILTROS.map((f) => (
        <button
          key={f.estado}
          type="button"
          className={`btn btn-sm rounded-pill ${
            activo === f.estado ? "btn-dark text-white" : "btn-outline-secondary"
          }`}
          onClick={() => onCambiar(f.estado)}
        >
          {f.texto}
        </button>
      ))}
    </div>
  );
}

function TarjetaSolicitudOferente({ solicitud, onCambiarEstado }) {
  const [actualizando, setActualizando] = useState("");
  const id = obtenerId(solicitud);
  const estado = estadoDe(solicitud);
  const acciones = ACCIONES_POR_ESTADO[estado] || [];
  const precio =
    solicitud.servicio?.precio !== undefined
      ? `$${Number(solicitud.servicio.precio).toLocaleString("es-AR")}`
      : "";
  const fechaTexto = formatearFecha(solicitud.fecha);

  const cambiar = async (nuevoEstado) => {
    if (nuevoEstado === "rechazada" && !window.confirm("¿Seguro que querés rechazar esta solicitud?")) {
      return;
    }
    setActualizando(nuevoEstado);
    const ok = await onCambiarEstado(id, nuevoEstado);
    if (!ok) setActualizando("");
  };

  return (
    <div className="col-12 col-md-6">
      <div className="sol-tarjeta bg-white rounded-4 d-flex flex-column h-100 p-3">
        <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
          <BadgeEstado estado={estado} />
          <small className="fw-bold text-secondary">{solicitud.diaFranja || ""}</small>
        </div>

        <h2 className="h6 fw-bold mb-1">
          {solicitud.servicio?.nombre || "Servicio"}{" "}
          {precio && (
            <>
              · <span className="text-secondary fw-normal">{precio}</span>
            </>
          )}
        </h2>
        <small className="text-secondary">
          Solicitado por <strong>{solicitud.cliente?.nombre || "Cliente"}</strong>
          {solicitud.cliente?.email ? ` (${solicitud.cliente.email})` : ""}
        </small>

        <p className="my-3">{solicitud.descripcion || ""}</p>

        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-auto pt-2 border-top">
          <div className="d-flex flex-wrap align-items-center gap-2">
            {acciones.map((a) => (
              <button
                key={a.estado}
                type="button"
                className={`btn btn-sm rounded-pill ${a.clase}`}
                disabled={Boolean(actualizando)}
                onClick={() => cambiar(a.estado)}
              >
                {actualizando === a.estado ? "Actualizando..." : a.texto}
              </button>
            ))}
          </div>
          {fechaTexto && <small className="text-secondary">Recibida el {fechaTexto}</small>}
        </div>
      </div>
    </div>
  );
}

function ListaSolicitudes({ solicitudes, filtro, cargando, onCambiarEstado }) {
  if (cargando) return <p className="text-secondary">Cargando solicitudes recibidas...</p>;

  if (solicitudes.length === 0) {
    const msg =
      filtro === "todas"
        ? "Todavía no recibiste solicitudes."
        : `No tenés solicitudes en estado "${filtro}".`;
    return <p className="text-center text-secondary py-4">{msg}</p>;
  }

  return solicitudes.map((s) => (
    <TarjetaSolicitudOferente key={obtenerId(s)} solicitud={s} onCambiarEstado={onCambiarEstado} />
  ));
}

/* ============================================================
   5. PÁGINA
   ============================================================ */
export default function SolicitudesRecibidas() {
  const { usuario, actualizarUsuario } = useAuth();
  const { solicitudes, cargando, aviso, cambiarEstado } = useSolicitudesRecibidas(
    usuario,
    actualizarUsuario
  );

  const [filtro, setFiltro] = useState("todas");
  const [alerta, setAlerta] = useState(null);

  useEffect(() => {
    document.body.classList.add("bg-light");
    return () => document.body.classList.remove("bg-light");
  }, []);

  const pendientes = solicitudes.filter((s) => estadoDe(s) === "pendiente").length;

  useEffect(() => {
    const badge = document.getElementById("badge-solicitudes");
    if (!badge) return;
    badge.textContent = String(pendientes);
    badge.classList.toggle("d-none", pendientes === 0);
  }, [pendientes]);

  const filtradas =
    filtro === "todas" ? solicitudes : solicitudes.filter((s) => estadoDe(s) === filtro);

  const manejarCambioEstado = async (id, nuevoEstado) => {
    try {
      await cambiarEstado(id, nuevoEstado);
      setAlerta({ texto: `La solicitud ahora está en estado "${nuevoEstado}".`, tipo: "success" });
      return true;
    } catch (error) {
      setAlerta({ texto: error.message || "No se pudo actualizar el estado.", tipo: "danger" });
      return false;
    }
  };

  const sinLista = Boolean(aviso);

  return (
    <main className="container py-4">
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h1 className="h3 fw-bold mb-0">Solicitudes recibidas</h1>
          <span className="badge rounded-pill text-bg-warning">{pendientes}</span>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <Link to="/panel-oferente" className="btn btn-outline-secondary btn-sm rounded-pill">
            Volver al panel
          </Link>
          <Link to="/perfil-oferente" className="btn btn-outline-primary btn-sm rounded-pill">
            Mi perfil
          </Link>
        </div>
      </div>

      {!sinLista && <FiltrosEstado activo={filtro} onCambiar={setFiltro} />}

      <div className="mb-3">
        {aviso ? (
          <div className={`alert alert-${aviso.tipo} rounded-3 mb-0`} role="alert">
            {aviso.texto}
          </div>
        ) : (
          <Alerta alerta={alerta} onCerrar={() => setAlerta(null)} />
        )}
      </div>

      <div className="row g-3">
        {!sinLista && (
          <ListaSolicitudes
            solicitudes={filtradas}
            filtro={filtro}
            cargando={cargando}
            onCambiarEstado={manejarCambioEstado}
          />
        )}
      </div>
    </main>
  );
}