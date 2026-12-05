import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { STORAGE_KEYS } from "../services/config.js";
import {
  estadisticasAPI,
  profesionalesAPI,
  resenasAPI,
  serviciosAPI,
  solicitudesAPI
} from "../services/Api.js";
import { useAuth } from "../context/AuthContext.jsx";

/* ============================================================
   1. HELPERS PUROS
   ============================================================ */
const RUTA_PERFIL_OFERENTE = "/perfil-oferente";

const obtenerId = (ref) => {
  if (!ref) return "";
  if (typeof ref === "string") return ref;
  return String(ref._id || ref.id || "");
};

const extraerLista = (resp, clave) =>
  Array.isArray(resp) ? resp : resp?.[clave] || resp?.data || [];

const formatearCategoria = (valor) => {
  const clave = String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  const guarderia = [
    "guarderia",
    "guarderia / cuidado",
    "guarderia / cuidados",
    "cuidado",
    "cuidados"
  ];
  if (guarderia.includes(clave)) return "Guardería / Cuidado";

  const categorias = { paseo: "Paseo", veterinaria: "Veterinaria" };
  return categorias[clave] || valor || "General";
};

const formatearFecha = (fecha) => {
  if (!fecha) return "";
  const d = new Date(fecha);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR");
};

const normalizarServicio = (servicio) => ({
  ...servicio,
  diasDisponibles: Array.isArray(servicio.diasDisponibles)
    ? servicio.diasDisponibles
    : [],
  fechasBloqueadas: Array.isArray(servicio.fechasBloqueadas)
    ? servicio.fechasBloqueadas
    : []
});

const extraerPerfil = (resp) => {
  if (!resp || typeof resp !== "object") return null;
  if (resp.profesional && typeof resp.profesional === "object") {
    return resp.profesional;
  }
  if (resp.data && typeof resp.data === "object" && !Array.isArray(resp.data)) {
    return resp.data;
  }
  return resp._id ? resp : null;
};

const agruparDisponibilidadPorDia = (disponibilidadSemanal = []) => {
  const mapa = new Map();

  for (const item of Array.isArray(disponibilidadSemanal)
    ? disponibilidadSemanal
    : []) {
    const texto = String(item || "").trim();
    if (!texto) continue;

    const partes = texto.split(/\s*-\s*/);
    const dia = partes[0]?.trim();
    const franja = partes.slice(1).join(" - ").trim();

    if (!dia) continue;
    if (!mapa.has(dia)) mapa.set(dia, []);
    if (franja && !mapa.get(dia).includes(franja)) mapa.get(dia).push(franja);
  }
  return mapa;
};

const nombreDiaDesdeISO = (fechaTexto) => {
  const [anio, mes, dia] = fechaTexto.split("-").map(Number);
  const nombre = new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", {
    weekday: "long"
  });
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
};

function calcularPromedioResenas(payload, listaResenas = []) {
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
  return puntajes.reduce((acc, n) => acc + n, 0) / puntajes.length;
}

/* ============================================================
   2. SERVICIOS DE DATOS
   ============================================================ */
async function resolverProfesionalId(usuario, idActual = "", actualizarUsuario) {
  if (idActual) return idActual;

  const usuarioId = usuario?._id ?? usuario?.id;
  if (!usuarioId) return "";

  try {
    const profesionales = extraerLista(
      await profesionalesAPI.listar(),
      "profesionales"
    );
    const encontrado = profesionales.find(
      (p) => obtenerId(p.usuario) === String(usuarioId)
    );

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
  } catch (error) {
    console.warn("No se pudo resolver el perfil del oferente:", error);
  }
  return "";
}

async function obtenerPerfilOferente(usuario, profesionalId) {
  const usuarioId = String(usuario?._id ?? usuario?.id ?? "");

  if (profesionalId) {
    try {
      const perfil = extraerPerfil(
        await profesionalesAPI.obtenerPorId(profesionalId)
      );
      if (perfil) return perfil;
    } catch {
      // Si falla por ID puntual, se busca en el listado general
    }
  }

  if (usuarioId) {
    const profesionales = extraerLista(
      await profesionalesAPI.listar(),
      "profesionales"
    );
    return (
      profesionales.find((p) => obtenerId(p.usuario) === usuarioId) || null
    );
  }
  return null;
}

async function listarServiciosDeOferente({ profesionalId, usuarioId }) {
  if (!profesionalId && !usuarioId) return [];

  const query = profesionalId
    ? `profesional=${encodeURIComponent(profesionalId)}`
    : "";
  const todos = extraerLista(await serviciosAPI.listar(query), "servicios");

  if (profesionalId) {
    return todos.filter(
      (s) =>
        obtenerId(s.profesional) === profesionalId ||
        obtenerId(s.profesional?.usuario) === usuarioId
    );
  }
  return todos.filter(
    (s) =>
      Boolean(usuarioId) &&
      obtenerId(s.usuario || s.profesional?.usuario) === usuarioId
  );
}

const sacarServicio = (resp) => resp?.servicio || resp?.data || resp;

/* ============================================================
   3. HOOKS
   ============================================================ */
function useBootstrapModal(abrir, onCerrado) {
  const ref = useRef(null);
  const instancia = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !window.bootstrap) return undefined;

    instancia.current = window.bootstrap.Modal.getOrCreateInstance(el);
    el.addEventListener("hidden.bs.modal", onCerrado);
    return () => {
      el.removeEventListener("hidden.bs.modal", onCerrado);
      instancia.current?.dispose();
      instancia.current = null;
    };
  }, [onCerrado]);

  useEffect(() => {
    if (abrir) instancia.current?.show();
  }, [abrir]);

  return ref;
}

function usePerfilOferente(usuario, actualizarUsuario) {
  const [profesionalId, setProfesionalId] = useState(
    usuario?.profesionalId ? String(usuario.profesionalId) : ""
  );
  const [perfil, setPerfil] = useState(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let cancelado = false;

    (async () => {
      if (!usuario) {
        setCargando(false);
        return;
      }

      const id = await resolverProfesionalId(
        usuario,
        profesionalId,
        actualizarUsuario
      );

      try {
        const p = await obtenerPerfilOferente(usuario, id);
        if (!cancelado) setPerfil(p);
      } catch (error) {
        console.warn("No se pudo cargar la disponibilidad del perfil:", error);
      }
      if (!cancelado) {
        setProfesionalId(id);
        setCargando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario]);

  return { profesionalId, perfil, cargando };
}

function useServiciosOferente() {
  const [servicios, setServicios] = useState([]);

  const cargar = useCallback(async (ids) => {
    const lista = await listarServiciosDeOferente(ids);
    setServicios(lista.map(normalizarServicio));
  }, []);

  const crear = useCallback(async (datos) => {
    const creado = sacarServicio(await serviciosAPI.crear(datos));
    setServicios((prev) => [normalizarServicio(creado), ...prev]);
  }, []);

  const actualizar = useCallback(async (id, datos) => {
    const actualizado = sacarServicio(await serviciosAPI.actualizar(id, datos));
    setServicios((prev) =>
      prev.map((s) =>
        obtenerId(s) === id ? normalizarServicio({ ...s, ...actualizado }) : s
      )
    );
  }, []);

  const eliminar = useCallback(async (id) => {
    await serviciosAPI.eliminar(id);
    setServicios((prev) => prev.filter((s) => obtenerId(s) !== id));
  }, []);

  const guardarDisponibilidad = useCallback(async (id, datos) => {
    const actualizado = await serviciosAPI.actualizarDisponibilidad(id, datos);
    setServicios((prev) =>
      prev.map((s) =>
        obtenerId(s) === id
          ? {
              ...s,
              diasDisponibles: actualizado.diasDisponibles,
              fechasBloqueadas: actualizado.fechasBloqueadas
            }
          : s
      )
    );
  }, []);

  return {
    servicios,
    cargar,
    crear,
    actualizar,
    eliminar,
    guardarDisponibilidad
  };
}

function useSolicitudesOferente(profesionalId, habilitado, cargandoPerfil) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cargandoPerfil) return undefined;
    if (!habilitado || !profesionalId) {
      setCargando(false);
      return undefined;
    }

    let cancelado = false;
    setCargando(true);
    (async () => {
      try {
        const lista = extraerLista(
          await solicitudesAPI.listarPorProfesional(profesionalId),
          "solicitudes"
        );
        const ordenadas = [...lista].sort(
          (a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0)
        );
        if (!cancelado) {
          setSolicitudes(ordenadas);
          setError("");
        }
      } catch (e) {
        if (!cancelado) {
          setError(
            `No se pudieron cargar las solicitudes recibidas (${e.message}).`
          );
        }
      } finally {
        if (!cancelado) setCargando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [profesionalId, habilitado, cargandoPerfil]);

  const cambiarEstado = useCallback(async (id, nuevoEstado) => {
    await solicitudesAPI.cambiarEstado(id, nuevoEstado);
    setSolicitudes((prev) =>
      prev.map((s) =>
        obtenerId(s) === id ? { ...s, estado: nuevoEstado } : s
      )
    );
  }, []);

  return { solicitudes, cargando, error, cambiarEstado };
}

function useEstadisticasYResenasOferente(profesionalId, habilitado, cargandoPerfil) {
  const [promedioApi, setPromedioApi] = useState(null);
  const [resenas, setResenas] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (cargandoPerfil) return undefined;
    if (!habilitado || !profesionalId) {
      setPromedioApi(0);
      setResenas([]);
      return undefined;
    }

    let cancelado = false;
    setResenas(null);
    setError("");

    (async () => {
      let listaResenas = [];
      let promedioBackend = null;
      const errores = [];

      try {
        const respResenas = await resenasAPI.listarPorProfesional(profesionalId);
        listaResenas = extraerLista(respResenas, "resenas");
      } catch (e) {
        errores.push(`reseñas: ${e.message}`);
      }

      try {
        const respStats =
          await estadisticasAPI.obtenerPorProfesional(profesionalId);
        const payload = respStats?.estadisticas || respStats?.data || respStats || {};
        const directo =
          payload?.calificacionPromedio ??
          payload?.promedio ??
          payload?.ratingPromedio ??
          payload?.promedioCalificacion;
        if (directo !== undefined && directo !== null && Number(directo) > 0) {
          promedioBackend = Number(directo);
        }
      } catch {
        // Si falla el endpoint de estadísticas, se calcula desde las reseñas
      }

      if (cancelado) return;
      setResenas(listaResenas);
      setPromedioApi(
        promedioBackend !== null
          ? promedioBackend
          : calcularPromedioResenas(null, listaResenas)
      );
      if (errores.length > 0 && listaResenas.length === 0) {
        setError(`No se pudieron cargar las reseñas (${errores.join(", ")}).`);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [profesionalId, habilitado, cargandoPerfil]);

  return { promedio: promedioApi ?? 0, resenas, error };
}

/* ============================================================
   4. COMPONENTES: PIEZAS GENÉRICAS
   ============================================================ */
function Alerta({ alerta, onCerrar, className = "" }) {
  if (!alerta) return null;
  return (
    <div
      className={`alert alert-${alerta.tipo} rounded-3 ${
        onCerrar ? "alert-dismissible" : ""
      } ${className}`}
      role="alert"
    >
      {alerta.texto}
      {onCerrar && (
        <button
          type="button"
          className="btn-close"
          aria-label="Cerrar"
          onClick={onCerrar}
        />
      )}
    </div>
  );
}

const ICONO_PASO =
  "cl-icono rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0";

const PASOS = [
  {
    fondo: "cl-fondo-naranja text-white",
    icono: "bi-briefcase-fill",
    titulo: "1. Tus servicios",
    texto: "Configurá precios, descripciones y horarios disponibles."
  },
  {
    fondo: "cl-fondo-turquesa text-white",
    icono: "bi-inbox-fill",
    titulo: "2. Reservas recibidas",
    texto: "Aceptá pedidos y coordiná directo con cada cliente."
  },
  {
    fondo: "cl-fondo-amarillo text-dark",
    icono: "bi-star-fill",
    titulo: "3. Reputación y reseñas",
    texto: "Seguí tu calificación promedio y los comentarios."
  }
];

function PasosOferente() {
  return (
    <div className="row g-3">
      {PASOS.map((paso) => (
        <div className="col-md-4" key={paso.titulo}>
          <div className="card cl-mini rounded-4 h-100 bg-white">
            <div className="card-body d-flex align-items-center gap-3">
              <span className={`${ICONO_PASO} ${paso.fondo}`}>
                <i className={`bi ${paso.icono}`} />
              </span>
              <div>
                <h2 className="h6 fw-bold mb-1">{paso.titulo}</h2>
                <p className="small text-secondary mb-0">{paso.texto}</p>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function TabsPanel({ tabs, activa, onCambiar }) {
  return (
    <ul
      id="panelOferenteTabs"
      className="nav nav-pills gap-2 mb-4"
      role="tablist"
    >
      {tabs.map((tab) => (
        <li className="nav-item" role="presentation" key={tab.id}>
          <button
            type="button"
            role="tab"
            id={`tab-${tab.id}-btn`}
            aria-controls={`panel-${tab.id}`}
            aria-selected={activa === tab.id}
            className={`nav-link fw-semibold rounded-pill px-4 ${
              activa === tab.id ? "active" : ""
            }`}
            onClick={() => onCambiar(tab.id)}
          >
            <i className={`bi ${tab.icono} me-1`} />
            {tab.titulo}
            {tab.badge !== undefined && (
              <span className="badge text-bg-warning rounded-pill ms-1">
                {tab.badge}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

function PanelTab({ id, activa, children }) {
  return (
    <div
      id={`panel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}-btn`}
      tabIndex={0}
      className={`tab-pane fade ${activa ? "show active" : ""}`}
    >
      {children}
    </div>
  );
}

/* ============================================================
   5. PESTAÑA 1: SERVICIOS
   ============================================================ */
function SelectorDiasServicio({
  disponibilidadSemanal,
  seleccion,
  onToggle,
  cargando
}) {
  if (cargando) {
    return (
      <p className="text-muted small mb-0">
        Cargando días disponibles de tu perfil...
      </p>
    );
  }

  const agrupado = agruparDisponibilidadPorDia(disponibilidadSemanal);

  if (agrupado.size === 0) {
    return (
      <div className="alert alert-warning py-2 px-3 small mb-0">
        No tenés días configurados en tu perfil.{" "}
        <Link to={RUTA_PERFIL_OFERENTE} className="alert-link">
          Configurá tu disponibilidad acá
        </Link>{" "}
        antes de publicar.
      </div>
    );
  }

  return [...agrupado.entries()].map(([dia, franjas]) => (
    <div className="border rounded-3 p-2 bg-white" key={dia}>
      <div className="fw-semibold small mb-1">{dia}</div>
      <div className="d-flex flex-wrap gap-3">
        {(franjas.length > 0 ? franjas : [""]).map((franja, idx) => {
          const valor = franja ? `${dia} - ${franja}` : dia;
          const id = `disp-srv-${dia
            .toLowerCase()
            .replace(/\s+/g, "-")}-${idx}`;
          return (
            <div className="form-check" key={id}>
              <input
                type="checkbox"
                className="form-check-input"
                id={id}
                name="diasDisponibles"
                value={valor}
                checked={seleccion.includes(valor)}
                onChange={() => onToggle(valor)}
              />
              <label className="form-check-label small" htmlFor={id}>
                {franja || dia}
              </label>
            </div>
          );
        })}
      </div>
    </div>
  ));
}

const FORM_VACIO = {
  categoria: "",
  nombre: "",
  descripcion: "",
  precio: ""
};

function FormularioServicio({
  servicioEditando,
  disponibilidadSemanal,
  cargandoPerfil,
  onGuardar
}) {
  const formRef = useRef(null);
  const [valores, setValores] = useState(FORM_VACIO);
  const [dias, setDias] = useState([]);
  const [enviando, setEnviando] = useState(false);
  const editando = Boolean(servicioEditando);

  useEffect(() => {
    if (servicioEditando) {
      setValores({
        categoria: servicioEditando.categoria || "",
        nombre: servicioEditando.nombre || "",
        descripcion: servicioEditando.descripcion || "",
        precio: servicioEditando.precio ?? ""
      });
      formRef.current?.scrollIntoView({ behavior: "smooth" });
    } else {
      setValores(FORM_VACIO);
      setDias([]);
    }
  }, [servicioEditando]);

  const cambiar = (campo) => (e) =>
    setValores((v) => ({ ...v, [campo]: e.target.value }));
  const alternarDia = (valor) =>
    setDias((prev) =>
      prev.includes(valor) ? prev.filter((d) => d !== valor) : [...prev, valor]
    );

  const enviar = async (evento) => {
    evento.preventDefault();
    setEnviando(true);
    const ok = await onGuardar(valores, dias);
    setEnviando(false);
    if (ok) {
      setValores(FORM_VACIO);
      setDias([]);
    }
  };

  const clase = (base) => `${base} ${editando ? "of-campo-editando" : ""}`;

  return (
    <div className="card filter-card rounded-4 p-4">
      <h2 className="h4 mb-3">Publicar un servicio</h2>

      <form ref={formRef} onSubmit={enviar}>
        <div className="mb-3">
          <label htmlFor="categoria" className="form-label">
            Categoría
          </label>
          <select
            id="categoria"
            className={clase("form-select")}
            required
            value={valores.categoria}
            onChange={cambiar("categoria")}
          >
            <option value="" disabled>
              Seleccioná una categoría
            </option>
            <option value="paseo">Paseo</option>
            <option value="guarderia">Guardería / Cuidado</option>
            <option value="veterinaria">Veterinaria</option>
          </select>
        </div>

        <div className="mb-3">
          <label htmlFor="nombreServicio" className="form-label">
            Nombre del servicio
          </label>
          <input
            id="nombreServicio"
            type="text"
            className={clase("form-control")}
            placeholder="Ej: Paseos individuales"
            required
            value={valores.nombre}
            onChange={cambiar("nombre")}
          />
        </div>

        <div className="mb-3">
          <label htmlFor="descripcion" className="form-label">
            Descripción
          </label>
          <textarea
            id="descripcion"
            rows={3}
            className={clase("form-control")}
            placeholder="Contá de qué se trata tu servicio..."
            required
            value={valores.descripcion}
            onChange={cambiar("descripcion")}
          />
        </div>

        <div className="mb-4">
          <label htmlFor="precio" className="form-label">
            Precio
          </label>
          <input
            id="precio"
            type="number"
            min="0"
            step="0.01"
            className={clase("form-control")}
            placeholder="Ingresá el precio"
            required
            value={valores.precio}
            onChange={cambiar("precio")}
          />
        </div>

        <fieldset className="mb-4">
          <legend className="form-label">
            Días y franjas disponibles para este servicio
          </legend>
          <p className="form-text mt-0 mb-2">
            Se muestran los días y franjas configurados en tu perfil. Podés
            seleccionar uno o varios.
          </p>
          <div className="d-flex flex-column gap-2">
            <SelectorDiasServicio
              disponibilidadSemanal={disponibilidadSemanal}
              seleccion={dias}
              onToggle={alternarDia}
              cargando={cargandoPerfil}
            />
          </div>
        </fieldset>

        <button
          type="submit"
          className="btn btn-pet-primary fw-semibold text-white w-100"
          disabled={enviando}
        >
          {editando ? (
            "Guardar cambios"
          ) : (
            <>
              <i className="bi bi-plus-circle me-2" />
              Publicar servicio
            </>
          )}
        </button>
      </form>
    </div>
  );
}

function TarjetaServicio({ servicio, onEditar, onEliminar, onDisponibilidad }) {
  const [eliminando, setEliminando] = useState(false);

  const eliminar = async () => {
    if (!window.confirm("¿Estás seguro de que querés eliminar este servicio?"))
      return;
    setEliminando(true);
    const ok = await onEliminar(servicio);
    if (!ok) setEliminando(false);
  };

  return (
    <div className="col-12 col-md-6 col-lg-4">
      <div className="card filter-card rounded-4 shadow-sm h-100 p-3 d-flex flex-column">
        <h3 className="h5">{servicio.nombre || "Servicio sin nombre"}</h3>
        <p className="flex-grow-1">{servicio.descripcion || ""}</p>
        <p className="mb-1 small">
          Categoría: {formatearCategoria(servicio.categoria)}
        </p>
        <p className="mb-2 fw-bold">
          Precio: ${Number(servicio.precio ?? 0).toLocaleString("es-AR")}
        </p>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-link text-warning p-0"
            title="Editar servicio"
            onClick={() => onEditar(servicio)}
          >
            <i className="bi bi-pencil-fill" />
          </button>
          <button
            type="button"
            className="btn btn-link text-danger p-0"
            title="Eliminar servicio"
            disabled={eliminando}
            onClick={eliminar}
          >
            <i className="bi bi-trash3-fill" />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-pet-outline fw-semibold mt-2"
          onClick={() => onDisponibilidad(servicio)}
        >
          Administrar disponibilidad
        </button>
      </div>
    </div>
  );
}

function ListaServicios({ servicios, ...acciones }) {
  return (
    <div className="card filter-card rounded-4 p-4">
      <h2 className="h4 mb-3">Mis servicios publicados</h2>
      <div className="row g-3">
        {servicios.length === 0 && (
          <div className="col-12 text-center py-3">
            <p className="text-muted mb-0">
              Todavía no publicaste ningún servicio.
            </p>
          </div>
        )}
        {servicios.map((s) => (
          <TarjetaServicio key={obtenerId(s)} servicio={s} {...acciones} />
        ))}
      </div>
    </div>
  );
}

const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function CalendarioDisponibilidad({ servicio, onAlternarFecha }) {
  const [mes, setMes] = useState(() => new Date());
  const [guardando, setGuardando] = useState("");
  const idServicio = obtenerId(servicio);

  useEffect(() => setMes(new Date()), [idServicio]);

  if (!servicio) return null;

  const anio = mes.getFullYear();
  const numMes = mes.getMonth();
  const primerDia = new Date(anio, numMes, 1).getDay();
  const cantidadDias = new Date(anio, numMes + 1, 0).getDate();
  const mapa = agruparDisponibilidadPorDia(servicio.diasDisponibles);
  const bloqueadas = servicio.fechasBloqueadas || [];

  const alternar = async (fechaTexto) => {
    setGuardando(fechaTexto);
    await onAlternarFecha(fechaTexto);
    setGuardando("");
  };

  const dias = [];
  for (let dia = 1; dia <= cantidadDias; dia += 1) {
    const fechaTexto = [
      anio,
      String(numMes + 1).padStart(2, "0"),
      String(dia).padStart(2, "0")
    ].join("-");
    const ofrecido = mapa.has(nombreDiaDesdeISO(fechaTexto));
    const bloqueado = bloqueadas.includes(fechaTexto);

    dias.push(
      <div className="col" key={fechaTexto}>
        <button
          type="button"
          className={`btn btn-sm w-100 ${
            ofrecido && !bloqueado ? "btn-success" : "btn-secondary"
          }`}
          disabled={!ofrecido || guardando === fechaTexto}
          onClick={() => alternar(fechaTexto)}
        >
          {dia}
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <button
          type="button"
          className="btn btn-pet-outline fw-semibold btn-sm"
          onClick={() => setMes(new Date(anio, numMes - 1, 1))}
        >
          ‹
        </button>
        <h3 className="h5 mb-0 text-capitalize">
          {mes.toLocaleDateString("es-AR", { month: "long", year: "numeric" })}
        </h3>
        <button
          type="button"
          className="btn btn-pet-outline fw-semibold btn-sm"
          onClick={() => setMes(new Date(anio, numMes + 1, 1))}
        >
          ›
        </button>
      </div>

      <div className="calendario-grilla text-center">
        {DIAS_SEMANA.map((d) => (
          <div key={d} className="col fw-bold small">
            {d}
          </div>
        ))}
        {Array.from({ length: primerDia }, (_, i) => (
          <div key={`vacio-${i}`} />
        ))}
        {dias}
      </div>
    </div>
  );
}

function ModalDisponibilidad({ servicio, onCerrado, onAlternarFecha }) {
  const ref = useBootstrapModal(Boolean(servicio), onCerrado);

  return (
    <div
      ref={ref}
      className="modal fade"
      id="modalCalendario"
      tabIndex={-1}
      aria-labelledby="tituloCalendario"
      aria-hidden="true"
    >
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h2 className="modal-title h5" id="tituloCalendario">
              {servicio
                ? `Disponibilidad: ${servicio.nombre}`
                : "Disponibilidad"}
            </h2>
            <button
              type="button"
              className="btn-close"
              data-bs-dismiss="modal"
              aria-label="Cerrar"
            />
          </div>
          <div className="modal-body">
            <CalendarioDisponibilidad
              servicio={servicio}
              onAlternarFecha={onAlternarFecha}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   6. PESTAÑA 2: SOLICITUDES RECIBIDAS
   ============================================================ */
const ACCIONES_POR_ESTADO = {
  pendiente: [
    { estado: "aceptada", texto: "Aceptar", clase: "btn-outline-success" },
    { estado: "rechazada", texto: "Rechazar", clase: "btn-outline-danger" }
  ],
  aceptada: [
    {
      estado: "completada",
      texto: "Marcar como completada",
      clase: "sol-naranja"
    }
  ],
  rechazada: [],
  completada: []
};

const ESTADOS_CONOCIDOS = ["pendiente", "aceptada", "rechazada", "completada"];

function BadgeEstado({ estado }) {
  const variante = ESTADOS_CONOCIDOS.includes(estado) ? estado : "pendiente";
  return (
    <span className={`sol-estado rounded-pill text-uppercase sol-${variante}`}>
      {estado}
    </span>
  );
}

function TarjetaSolicitudOferente({ solicitud, onCambiarEstado }) {
  const [actualizando, setActualizando] = useState("");
  const id = obtenerId(solicitud);
  const estado = solicitud.estado || "pendiente";
  const acciones = ACCIONES_POR_ESTADO[estado] || [];
  const precio =
    solicitud.servicio?.precio !== undefined
      ? `$${Number(solicitud.servicio.precio).toLocaleString("es-AR")}`
      : "";
  const fechaTexto = formatearFecha(solicitud.fecha);

  const cambiar = async (nuevoEstado) => {
    if (
      nuevoEstado === "rechazada" &&
      !window.confirm("¿Seguro que querés rechazar esta solicitud?")
    ) {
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
          <small className="fw-bold text-secondary">
            {solicitud.diaFranja || ""}
          </small>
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
          {fechaTexto && (
            <small className="text-secondary">Recibida el {fechaTexto}</small>
          )}
        </div>
      </div>
    </div>
  );
}

function TabSolicitudesOferente({
  esOferente,
  solicitudes,
  cargando,
  error,
  onCambiarEstado
}) {
  const [alerta, setAlerta] = useState(null);

  const cambiarEstado = async (id, nuevoEstado) => {
    try {
      await onCambiarEstado(id, nuevoEstado);
      setAlerta({
        texto: `La solicitud ahora está en estado "${nuevoEstado}".`,
        tipo: "success"
      });
      return true;
    } catch (e) {
      setAlerta({
        texto: e.message || "No se pudo actualizar el estado.",
        tipo: "danger"
      });
      return false;
    }
  };

  const mensaje = !esOferente
    ? {
        texto: "Esta vista es exclusiva para cuentas de oferente.",
        tipo: "warning"
      }
    : error
      ? { texto: error, tipo: "warning" }
      : null;

  return (
    <div className="card filter-card rounded-4 p-4">
      <h2 className="h4 mb-2">Solicitudes recibidas</h2>
      <p className="text-secondary small mb-3">
        Aceptar, rechazar o marcar como completadas las solicitudes recibidas.
      </p>

      <div className="mb-3">
        <Alerta
          alerta={mensaje || alerta}
          onCerrar={mensaje ? undefined : () => setAlerta(null)}
        />
      </div>

      <div className="row g-3">
        {esOferente && cargando && (
          <p className="text-secondary">Cargando solicitudes recibidas...</p>
        )}
        {esOferente && !cargando && !error && solicitudes.length === 0 && (
          <p className="text-center text-secondary py-4">
            Todavía no recibiste solicitudes.
          </p>
        )}
        {esOferente &&
          solicitudes.map((s) => (
            <TarjetaSolicitudOferente
              key={obtenerId(s)}
              solicitud={s}
              onCambiarEstado={cambiarEstado}
            />
          ))}
      </div>
    </div>
  );
}

/* ============================================================
   7. PESTAÑA 3: ESTADÍSTICAS Y RESEÑAS
   ============================================================ */
const FILAS_ESTADO = [
  { clave: "pendiente", titulo: "Pendientes", clase: "bg-secondary" },
  { clave: "aceptada", titulo: "Aceptadas", clase: "bg-primary" },
  { clave: "completada", titulo: "Completadas", clase: "bg-success" },
  { clave: "rechazada", titulo: "Rechazadas", clase: "bg-danger" }
];

function TabEstadisticasResenas({ stats, resenas = null, error = "" }) {
  return (
    <section>
      <h2 className="h4 mb-3">Mis estadísticas y reseñas</h2>

      {error && (
        <div className="alert alert-warning" role="alert">
          {error}
        </div>
      )}

      <div className="row g-3 mb-4">
        <div className="col-12 col-md-4">
          <div className="card card-stat rounded-4 shadow-sm h-100 text-center p-3">
            <h3 className="h6 text-muted text-uppercase small mb-2">
              Servicios activos
            </h3>
            <span className="stat-numero fw-bold">{stats.servicios}</span>
          </div>
        </div>

        <div className="col-12 col-md-4">
          <div className="card card-stat rounded-4 shadow-sm h-100 text-center p-3">
            <h3 className="h6 text-muted text-uppercase small mb-2">
              Calificación promedio
            </h3>
            <span className="stat-numero fw-bold">
              {Number(stats.promedio).toFixed(1)} ★
            </span>
          </div>
        </div>

        <div className="col-12 col-md-4">
          <div className="card card-stat rounded-4 shadow-sm h-100 p-3">
            <h3 className="h6 text-muted text-uppercase small text-center mb-2">
              Solicitudes por estado
            </h3>
            <ul className="list-group list-group-flush small">
              {FILAS_ESTADO.map((f) => (
                <li
                  key={f.clave}
                  className="list-group-item d-flex justify-content-between px-0 py-1 bg-transparent"
                >
                  <span>{f.titulo}</span>
                  <span className={`badge ${f.clase} rounded-pill`}>
                    {stats.porEstado[f.clave] ?? 0}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="card card-resena rounded-4 shadow-sm">
        <div className="card-header bg-white fw-semibold">Reseñas recibidas</div>
        <div className="card-body">
          {resenas === null && (
            <p className="text-muted mb-0">Cargando reseñas...</p>
          )}
          {Array.isArray(resenas) && resenas.length === 0 && (
            <p className="text-muted mb-0">Todavía no recibiste reseñas.</p>
          )}
          {Array.isArray(resenas) &&
            resenas.map((resena, idx) => {
              const puntajeNum = Math.max(
                0,
                Math.min(5, Number(resena.puntaje ?? resena.calificacion ?? 0))
              );
              const estrellas =
                "★".repeat(puntajeNum) + "☆".repeat(5 - puntajeNum);
              const fecha = formatearFecha(resena.fecha || resena.createdAt);
              const nombreCliente =
                resena.cliente?.nombre || resena.nombreCliente || "Cliente";
              const comentarioTexto =
                resena.comentario || "Sin comentario adicional.";

              return (
                <div
                  key={obtenerId(resena) || `resena-${idx}`}
                  className={
                    idx < resenas.length - 1 ? "border-bottom pb-3 mb-3" : ""
                  }
                >
                  <div className="d-flex justify-content-between align-items-center">
                    <strong>{nombreCliente}</strong>
                    {fecha && <small className="text-muted">{fecha}</small>}
                  </div>
                  <div className="text-warning my-1">{estrellas}</div>
                  <p className="mb-0 text-secondary">{comentarioTexto}</p>
                </div>
              );
            })}
        </div>
      </div>
    </section>
  );
}

/* ============================================================
   8. PÁGINA
   ============================================================ */
export default function PanelOferente() {
  const { usuario, actualizarUsuario } = useAuth();
  const usuarioId = obtenerId(usuario);
  const esOferente = usuario?.rol === "oferente";
  const primerNombre = usuario?.nombre?.trim().split(" ")[0] || "cuidador";

  const { profesionalId, perfil, cargando: cargandoPerfil } = usePerfilOferente(
    usuario,
    actualizarUsuario
  );
  const {
    servicios,
    cargar,
    crear,
    actualizar,
    eliminar,
    guardarDisponibilidad
  } = useServiciosOferente();
  const sol = useSolicitudesOferente(profesionalId, esOferente, cargandoPerfil);
  const statsResenas = useEstadisticasYResenasOferente(
    profesionalId,
    esOferente,
    cargandoPerfil
  );

  const [tabActiva, setTabActiva] = useState("servicios");
  const [alerta, setAlerta] = useState(null);
  const [servicioEditando, setServicioEditando] = useState(null);
  const [calendarioId, setCalendarioId] = useState("");

  const avisar = (texto, tipo = "info") => setAlerta({ texto, tipo });

  useEffect(() => {
    document.body.classList.add("panel-fondo");
    return () => document.body.classList.remove("panel-fondo");
  }, []);

  useEffect(() => {
    if (cargandoPerfil) return;
    cargar({ profesionalId, usuarioId }).catch((error) => {
      console.error("Error al cargar los servicios del oferente:", error);
      avisar(
        `No se pudieron cargar tus servicios: ${error.message}`,
        "warning"
      );
    });
  }, [cargandoPerfil, profesionalId, usuarioId, cargar]);

  const pendientes = sol.solicitudes.filter(
    (s) => (s.estado || "pendiente") === "pendiente"
  ).length;
  const porEstado = useMemo(
    () =>
      sol.solicitudes.reduce((acc, s) => {
        const e = s.estado || "pendiente";
        return { ...acc, [e]: (acc[e] || 0) + 1 };
      }, {}),
    [sol.solicitudes]
  );

  useEffect(() => {
    const badge = document.getElementById("badge-solicitudes");
    if (!badge) return;
    badge.textContent = String(pendientes);
    badge.classList.toggle("d-none", pendientes === 0);
  }, [pendientes]);

  const servicioCalendario =
    servicios.find((s) => obtenerId(s) === calendarioId) || null;
  const cerrarCalendario = useCallback(() => setCalendarioId(""), []);

  const guardarServicio = async (valores, dias) => {
    setAlerta(null);
    if (!profesionalId && !usuarioId) {
      avisar(
        "Iniciá sesión como oferente para publicar un servicio.",
        "danger"
      );
      return false;
    }

    const payload = {
      nombre: valores.nombre.trim(),
      descripcion: valores.descripcion.trim(),
      precio: Number(valores.precio),
      categoria: valores.categoria
    };

    try {
      if (servicioEditando) {
        await actualizar(obtenerId(servicioEditando), payload);
        setServicioEditando(null);
        avisar("¡Servicio actualizado correctamente!", "success");
      } else {
        await crear({
          ...payload,
          diasDisponibles: dias,
          fechasBloqueadas: [],
          ...(profesionalId ? { profesional: profesionalId } : {}),
          ...(usuarioId ? { usuario: usuarioId } : {})
        });
        avisar("¡Servicio publicado correctamente!", "success");
      }
      return true;
    } catch (error) {
      avisar(`No se pudo guardar el servicio: ${error.message}`, "danger");
      return false;
    }
  };

  const alternarEdicion = (servicio) => {
    const id = obtenerId(servicio);
    if (!id) {
      return avisar(
        "No se pudo identificar el servicio para editarlo.",
        "danger"
      );
    }

    if (obtenerId(servicioEditando) === id) {
      setServicioEditando(null);
      setAlerta(null);
    } else {
      setServicioEditando(servicio);
    }
  };

  const eliminarServicio = async (servicio) => {
    const id = obtenerId(servicio);
    if (!id) {
      avisar(
        "No se pudo identificar el servicio para eliminarlo.",
        "danger"
      );
      return false;
    }
    try {
      await eliminar(id);
      if (obtenerId(servicioEditando) === id) setServicioEditando(null);
      if (calendarioId === id) setCalendarioId("");
      avisar("Servicio eliminado correctamente.", "success");
      return true;
    } catch (error) {
      avisar(`No se pudo eliminar el servicio: ${error.message}`, "danger");
      return false;
    }
  };

  const alternarFechaBloqueada = async (fechaTexto) => {
    if (!servicioCalendario) return;
    const bloqueadas = servicioCalendario.fechasBloqueadas;
    const nuevas = bloqueadas.includes(fechaTexto)
      ? bloqueadas.filter((f) => f !== fechaTexto)
      : [...bloqueadas, fechaTexto];

    try {
      await guardarDisponibilidad(obtenerId(servicioCalendario), {
        diasDisponibles: servicioCalendario.diasDisponibles,
        fechasBloqueadas: nuevas
      });
    } catch (error) {
      avisar(
        `No se pudo guardar la disponibilidad: ${error.message}`,
        "danger"
      );
    }
  };

  const tabs = [
    { id: "servicios", titulo: "1. Servicios", icono: "bi-briefcase" },
    {
      id: "solicitudes",
      titulo: "2. Solicitudes recibidas",
      icono: "bi-inbox",
      badge: pendientes
    },
    {
      id: "stats-resenas",
      titulo: "3. Estadísticas y reseñas",
      icono: "bi-bar-chart-line"
    }
  ];

  return (
    <>
      <main className="container py-4 py-md-5">
        <section className="brand-banner rounded-4 p-4 mb-4">
          <h1 className="cl-saludo display-6 mb-1">
            Hola, {primerNombre} &#128062;
          </h1>
          <p className="mb-4 text-secondary">
            Publicá y administrá tus servicios, solicitudes y estadísticas desde
            un solo lugar.
          </p>
          <PasosOferente />
        </section>

        {!cargandoPerfil && esOferente && !profesionalId && (
          <div className="alert alert-info rounded-3 mb-3" role="alert">
            Todavía no tenés un perfil profesional activado. Podés{" "}
            <Link to={RUTA_PERFIL_OFERENTE} className="alert-link">
              completar tu perfil acá
            </Link>{" "}
            para configurar tu disponibilidad y recibir solicitudes.
          </div>
        )}

        <Alerta alerta={alerta} />

        <TabsPanel tabs={tabs} activa={tabActiva} onCambiar={setTabActiva} />

        <div className="tab-content">
          <PanelTab id="servicios" activa={tabActiva === "servicios"}>
            <div className="row g-4 align-items-start">
              <div className="col-12 col-lg-5">
                <FormularioServicio
                  servicioEditando={servicioEditando}
                  disponibilidadSemanal={perfil?.disponibilidadSemanal || []}
                  cargandoPerfil={cargandoPerfil}
                  onGuardar={guardarServicio}
                />
              </div>
              <div className="col-12 col-lg-7">
                <ListaServicios
                  servicios={servicios}
                  onEditar={alternarEdicion}
                  onEliminar={eliminarServicio}
                  onDisponibilidad={(s) => setCalendarioId(obtenerId(s))}
                />
              </div>
            </div>
          </PanelTab>

          <PanelTab id="solicitudes" activa={tabActiva === "solicitudes"}>
            <TabSolicitudesOferente
              esOferente={esOferente}
              solicitudes={sol.solicitudes}
              cargando={sol.cargando}
              error={sol.error}
              onCambiarEstado={sol.cambiarEstado}
            />
          </PanelTab>

          <PanelTab id="stats-resenas" activa={tabActiva === "stats-resenas"}>
            <TabEstadisticasResenas
              stats={{
                servicios: servicios.length,
                promedio: statsResenas.promedio,
                porEstado
              }}
              resenas={statsResenas.resenas}
              error={statsResenas.error}
            />
          </PanelTab>
        </div>
      </main>

      <ModalDisponibilidad
        servicio={servicioCalendario}
        onCerrado={cerrarCalendario}
        onAlternarFecha={alternarFechaBloqueada}
      />

      <footer className="cl-pie text-white text-center py-3 mt-4">
        <div className="container">
          <p className="mb-0">
            Huellitas <i className="bi bi-paw-fill" /> En buenas manos
          </p>
        </div>
      </footer>
    </>
  );
}