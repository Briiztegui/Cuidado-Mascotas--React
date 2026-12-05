// ARCHIVO 2 de 2  ->  src/components/solicitudes.jsx
// MÓDULO 6: Flujo de Solicitudes y WhatsApp Condicional (migración de solicitudes.js)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "bootstrap";
import { solicitudesAPI, resenasAPI } from "../services/Api";
import { useAuth } from "../context/AuthContext";

/* ------------------------------------------------------------------ */
/* 1. CONSTANTES                                                       */
/* ------------------------------------------------------------------ */
const ESTADOS_CONOCIDOS = ["pendiente", "aceptada", "rechazada", "completada"];
const FRANJAS_POR_DEFECTO = ["Mañana", "Tarde", "Noche"];
const EVENTO_SOLICITAR = "huellitas:solicitar-servicio";

/* ------------------------------------------------------------------ */
/* 2. HELPERS (esc() ya no hace falta: JSX escapa el texto solo)       */
/* ------------------------------------------------------------------ */
export const obtenerId = (valor) => {
  if (!valor) return "";
  if (typeof valor === "string") return valor;
  return String(valor._id || valor.id || "");
};

const limpiarTelefono = (telefono) =>
  telefono ? String(telefono).replace(/\D/g, "") : "";

const formatearFecha = (fecha) => {
  const d = new Date(fecha);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR");
};

const hoyISO = () => {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
};

const parsearDisponibilidadServicio = (diasDisponibles = []) => {
  const mapa = new Map();

  for (const item of Array.isArray(diasDisponibles) ? diasDisponibles : []) {
    const texto = String(item || "").trim();
    if (!texto) continue;

    // Soporta "Martes - Noche" o "Martes"
    const partes = texto.split(/\s*-\s*/);
    const dia = partes[0]?.trim();
    const franja = partes.slice(1).join(" - ").trim();

    if (!dia) continue;
    if (!mapa.has(dia)) mapa.set(dia, []);
    if (franja && !mapa.get(dia).includes(franja)) {
      mapa.get(dia).push(franja);
    }
  }

  return mapa;
};

const obtenerNombreDiaDesdeISO = (fechaTexto) => {
  if (!fechaTexto) return "";
  const [anio, mes, dia] = fechaTexto.split("-").map(Number);
  if (!anio || !mes || !dia) return "";

  const fecha = new Date(anio, mes - 1, dia);
  const nombreEnMinuscula = fecha.toLocaleDateString("es-AR", { weekday: "long" });
  return nombreEnMinuscula.charAt(0).toUpperCase() + nombreEnMinuscula.slice(1);
};

const calcularFranjas = (mapaDisponibilidad, nombreDia) => {
  if (nombreDia && mapaDisponibilidad.has(nombreDia)) {
    const franjasDelDia = mapaDisponibilidad.get(nombreDia);
    return franjasDelDia.length > 0 ? franjasDelDia : FRANJAS_POR_DEFECTO;
  }
  // Si aún no se eligió día, mostramos las franjas presentes en todo el servicio o las generales
  const todasLasFranjas = [...new Set([...mapaDisponibilidad.values()].flat())];
  return todasLasFranjas.length > 0 ? todasLasFranjas : FRANJAS_POR_DEFECTO;
};

const comoArray = (resp, clave) =>
  Array.isArray(resp) ? resp : resp?.[clave] || resp?.data || [];

/* ------------------------------------------------------------------ */
/* 3. HOOK: carga de solicitudes del cliente + reseñas ya enviadas     */
/* ------------------------------------------------------------------ */
async function obtenerSolicitudesResenadas(solicitudes, clienteId) {
  const resenadas = new Set();
  if (typeof resenasAPI?.listarPorProfesional !== "function") return resenadas;

  const completadas = solicitudes.filter((s) => s.estado === "completada");
  const profIds = [
    ...new Set(completadas.map((s) => obtenerId(s.profesional)).filter(Boolean))
  ];

  await Promise.all(
    profIds.map(async (profId) => {
      try {
        const lista = comoArray(await resenasAPI.listarPorProfesional(profId), "resenas");
        lista.forEach((r) => {
          if (obtenerId(r.cliente) === String(clienteId) && r.solicitud) {
            resenadas.add(obtenerId(r.solicitud));
          }
        });
      } catch {
        // No bloquea el listado si falla la consulta de reseñas
      }
    })
  );

  return resenadas;
}

export function useSolicitudes(clienteId) {
  const [solicitudes, setSolicitudes] = useState([]);
  const [resenadas, setResenadas] = useState(new Set());
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const recargar = useCallback(async () => {
    if (!clienteId) return;

    try {
      const resp = await solicitudesAPI.listarPorCliente(clienteId);
      const lista = comoArray(resp, "solicitudes");
      const marcadas = lista.length
        ? await obtenerSolicitudesResenadas(lista, clienteId)
        : new Set();

      setError("");
      setSolicitudes(lista);
      setResenadas(marcadas);
    } catch (e) {
      setSolicitudes([]);
      setError(`No se pudieron cargar tus solicitudes (${e.message}).`);
    } finally {
      setCargando(false);
    }
  }, [clienteId]);

  useEffect(() => {
    recargar();
  }, [recargar]);

  return { solicitudes, resenadas, cargando, error, recargar };
}

/* ------------------------------------------------------------------ */
/* 4. VISTA CLIENTE: tarjeta, badge, WhatsApp condicional y reseña     */
/* ------------------------------------------------------------------ */
function BadgeEstado({ estado }) {
  const variante = ESTADOS_CONOCIDOS.includes(estado) ? estado : "pendiente";
  return (
    <span className={`sol-estado rounded-pill text-uppercase sol-${variante}`}>
      {estado}
    </span>
  );
}

function Contacto({ solicitud }) {
  const { estado } = solicitud;

  if (estado === "aceptada") {
    const telefonoLimpio = limpiarTelefono(solicitud.profesional?.contacto);
    if (!telefonoLimpio) {
      return (
        <small className="text-secondary">
          El profesional todavía no cargó su contacto.
        </small>
      );
    }

    const mensaje = encodeURIComponent(
      `Hola! Te escribo por la solicitud de cuidado de mascotas (${solicitud.diaFranja || ""}).`
    );

    return (
      <a
        href={`https://wa.me/${telefonoLimpio}?text=${mensaje}`}
        target="_blank"
        rel="noopener noreferrer"
        className="btn sol-whatsapp fw-bold btn-sm rounded-pill px-3"
      >
        WhatsApp del oferente
      </a>
    );
  }

  if (estado === "pendiente") {
    return (
      <small className="text-secondary">
        El contacto se habilita cuando el profesional acepte.
      </small>
    );
  }
  if (estado === "rechazada") {
    return (
      <small className="text-secondary">
        El profesional no pudo aceptar esta solicitud.
      </small>
    );
  }
  return null;
}

function AccionResena({ solicitud, yaResenada }) {
  if (solicitud.estado !== "completada") return null;

  if (yaResenada) {
    return (
      <span className="badge bg-light text-secondary border rounded-pill px-3 py-2">
        Reseña enviada
      </span>
    );
  }

  const solId = obtenerId(solicitud);
  const profId = obtenerId(solicitud.profesional);
  const srvId = obtenerId(solicitud.servicio);

  const params = new URLSearchParams({
    solicitud: solId,
    profesional: profId,
    solicitudId: solId,
    profesionalId: profId,
    servicioId: srvId
  });

  return (
    <Link to={`/resenas?${params.toString()}`} className="btn btn-sm sol-naranja rounded-pill px-3">
      Dejar reseña
    </Link>
  );
}

export function TarjetaSolicitud({ solicitud, yaResenada = false }) {
  const estado = solicitud.estado || "pendiente";
  const sol = { ...solicitud, estado };
  const servicio = solicitud.servicio?.nombre || "Servicio";
  const profesional = solicitud.profesional?.usuario?.nombre || "";

  return (
    <div className="col-12 col-md-6">
      <div className="sol-tarjeta bg-white rounded-4 d-flex flex-column h-100 p-3">
        <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
          <BadgeEstado estado={estado} />
          <small className="fw-bold text-secondary">{solicitud.diaFranja || ""}</small>
        </div>
        <h2 className="h6 fw-bold mb-0">{servicio}</h2>
        {profesional && <small className="text-secondary">{profesional}</small>}
        <p className="my-3">{solicitud.descripcion || ""}</p>
        <div className="d-flex flex-wrap align-items-center gap-2 mt-auto">
          <Contacto solicitud={sol} />
          <AccionResena solicitud={sol} yaResenada={yaResenada} />
        </div>
        <small className="text-secondary mt-2">
          Enviada el {formatearFecha(solicitud.fecha)}
        </small>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. CALENDARIO DE LA SOLICITUD                                       */
/* ------------------------------------------------------------------ */
function CalendarioSolicitud({
  mes: mesCalendario,
  onCambiarMes,
  fecha,
  onElegirFecha,
  franjaElegida,
  diasDisponibles,
  fechasBloqueadas
}) {
  const mapaDisponibilidad = useMemo(
    () => parsearDisponibilidadServicio(diasDisponibles),
    [diasDisponibles]
  );

  const anio = mesCalendario.getFullYear();
  const mes = mesCalendario.getMonth();
  const primerDia = new Date(anio, mes, 1).getDay();
  const cantidadDias = new Date(anio, mes + 1, 0).getDate();

  const encabezados = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

  const mesActual = new Date();
  const puedeIrAlMesAnterior =
    new Date(anio, mes, 1) > new Date(mesActual.getFullYear(), mesActual.getMonth(), 1);

  const dias = [];
  for (let dia = 1; dia <= cantidadDias; dia += 1) {
    const fechaTexto = [
      anio,
      String(mes + 1).padStart(2, "0"),
      String(dia).padStart(2, "0")
    ].join("-");
    const nombreDia = obtenerNombreDiaDesdeISO(fechaTexto);
    const franjasDelDia = mapaDisponibilidad.get(nombreDia) || [];
    const coincideFranja =
      !franjaElegida || franjasDelDia.length === 0 || franjasDelDia.includes(franjaElegida);

    const disponible =
      fechaTexto >= hoyISO() &&
      mapaDisponibilidad.has(nombreDia) &&
      coincideFranja &&
      !fechasBloqueadas.includes(fechaTexto);

    dias.push(
      <button
        key={fechaTexto}
        type="button"
        className={`btn btn-sm w-100 ${disponible ? "btn-success" : "btn-secondary"} ${
          fecha === fechaTexto ? "active" : ""
        }`}
        disabled={!disponible}
        onClick={() => onElegirFecha(fechaTexto)}
      >
        {dia}
      </button>
    );
  }

  return (
    <div id="calendarioSolicitud">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <button
          type="button"
          className="btn btn-pet-outline fw-semibold btn-sm"
          aria-label="Mes anterior"
          disabled={!puedeIrAlMesAnterior}
          onClick={() => onCambiarMes(new Date(anio, mes - 1, 1))}
        >
          ‹
        </button>
        <h3 className="h6 mb-0 text-capitalize">
          {mesCalendario.toLocaleDateString("es-AR", { month: "long", year: "numeric" })}
        </h3>
        <button
          type="button"
          className="btn btn-pet-outline fw-semibold btn-sm"
          aria-label="Mes siguiente"
          onClick={() => onCambiarMes(new Date(anio, mes + 1, 1))}
        >
          ›
        </button>
      </div>
      <div className="calendario-grilla text-center">
        {encabezados.map((d) => (
          <span key={d} className="fw-bold small">{d}</span>
        ))}
        {Array.from({ length: primerDia }, (_, i) => (
          <span key={`vacio-${i}`}></span>
        ))}
        {dias}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 6. MODAL DE RESERVA                                                 */
/* ------------------------------------------------------------------ */
const DATOS_INICIALES = {
  servicioId: "",
  profesionalId: "",
  servicioNombre: "",
  profesionalNombre: "",
  diasDisponibles: [],
  fechasBloqueadas: []
};

const primerDiaDelMesActual = () => {
  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
};

// Reemplaza a abrirModalSolicitud() original: cualquier página puede llamarla
// o disparar el evento "huellitas:solicitar-servicio" con el mismo detalle.
export function abrirModalSolicitud(detalle = {}) {
  document.dispatchEvent(new CustomEvent(EVENTO_SOLICITAR, { detail: detalle }));
}

export function ModalSolicitud({ onEnviada }) {
  const { usuario } = useAuth();
  const modalRef = useRef(null);
  const modalBootstrap = useRef(null);
  const temporizador = useRef(null);

  const [datos, setDatos] = useState(DATOS_INICIALES);
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [franja, setFranja] = useState("");
  const [mes, setMes] = useState(primerDiaDelMesActual);
  const [alerta, setAlerta] = useState(null); // { texto, tipo }
  const [enviando, setEnviando] = useState(false);

  // Instancia de Bootstrap Modal + escucha del evento global
  useEffect(() => {
    modalBootstrap.current = Modal.getOrCreateInstance(modalRef.current);

    const abrir = (evento) => {
      const detalle = evento.detail || {};
      clearTimeout(temporizador.current);
      setDatos({
        servicioId: detalle.servicioId || "",
        profesionalId: detalle.profesionalId || "",
        servicioNombre: detalle.servicioNombre || "",
        profesionalNombre: detalle.profesionalNombre || "",
        diasDisponibles: detalle.diasDisponibles || [],
        fechasBloqueadas: detalle.fechasBloqueadas || []
      });
      setDescripcion("");
      setFecha("");
      setFranja("");
      setMes(primerDiaDelMesActual());
      setAlerta(null);
      modalBootstrap.current.show();
    };

    document.addEventListener(EVENTO_SOLICITAR, abrir);
    return () => {
      document.removeEventListener(EVENTO_SOLICITAR, abrir);
      clearTimeout(temporizador.current);
      modalBootstrap.current?.dispose();
      modalBootstrap.current = null;
    };
  }, []);

  const mapaDisponibilidad = useMemo(
    () => parsearDisponibilidadServicio(datos.diasDisponibles),
    [datos.diasDisponibles]
  );

  const opcionesFranja = useMemo(
    () => calcularFranjas(mapaDisponibilidad, obtenerNombreDiaDesdeISO(fecha)),
    [mapaDisponibilidad, fecha]
  );

  const textoDias = datos.diasDisponibles.length
    ? datos.diasDisponibles.join(", ")
    : "Todavía no se indicaron días disponibles para este servicio.";

  const resumen = [datos.servicioNombre, datos.profesionalNombre].filter(Boolean).join(" · ");

  // Al elegir un día en el calendario se recalculan las franjas
  const elegirFecha = (nuevaFecha) => {
    const nombreDia = obtenerNombreDiaDesdeISO(nuevaFecha);
    const opciones = calcularFranjas(mapaDisponibilidad, nombreDia);
    setFecha(nuevaFecha);
    setFranja((previa) =>
      opciones.includes(previa)
        ? previa
        : nombreDia && opciones.length === 1
          ? opciones[0]
          : ""
    );
  };

  // Si la franja elegida no corresponde al día elegido, se limpia el día
  const cambiarFranja = (nuevaFranja) => {
    if (fecha && nuevaFranja) {
      const franjasDelDia = mapaDisponibilidad.get(obtenerNombreDiaDesdeISO(fecha)) || [];
      if (franjasDelDia.length > 0 && !franjasDelDia.includes(nuevaFranja)) {
        setFecha("");
      }
    }
    setFranja(nuevaFranja);
  };

  const enviarSolicitud = async (evento) => {
    evento.preventDefault();

    const clienteId = obtenerId(usuario);
    const descripcionLimpia = descripcion.trim();
    const diaFranja = [fecha, franja].filter(Boolean).join(" - ");

    if (usuario?.rol !== "cliente" || !clienteId) {
      setAlerta({ texto: "Solo los clientes pueden solicitar servicios.", tipo: "warning" });
      return;
    }

    if (!descripcionLimpia || !fecha || !franja) {
      setAlerta({
        texto: "Completá la descripción de tu mascota, el día y la franja horaria.",
        tipo: "warning"
      });
      return;
    }

    const { servicioId, profesionalId } = datos;
    if (!servicioId || !profesionalId) {
      setAlerta({
        texto: "No se pudo identificar el servicio. Cerrá el formulario y volvé a elegirlo.",
        tipo: "danger"
      });
      return;
    }

    setEnviando(true);
    try {
      await solicitudesAPI.crear({
        servicio: servicioId,
        profesional: profesionalId,
        cliente: clienteId,
        descripcion: descripcionLimpia,
        fechaServicio: fecha,
        diaFranja
      });

      setAlerta({
        texto: "Solicitud enviada. Quedó pendiente hasta que el profesional responda.",
        tipo: "success"
      });
      setDescripcion("");
      setFecha("");
      setFranja("");
      temporizador.current = setTimeout(() => modalBootstrap.current?.hide(), 1500);
      onEnviada?.();
    } catch (error) {
      setAlerta({ texto: error.message, tipo: "danger" });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      id="modalSolicitud"
      ref={modalRef}
      className="modal fade"
      tabIndex={-1}
      aria-labelledby="tituloModalSolicitud"
      aria-hidden="true"
    >
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content rounded-4">
          <form id="formNuevaSolicitud" noValidate onSubmit={enviarSolicitud}>
            <div className="modal-header">
              <h2 className="modal-title h5" id="tituloModalSolicitud">Solicitar servicio</h2>
              <button
                type="button"
                className="btn-close"
                data-bs-dismiss="modal"
                aria-label="Cerrar"
              ></button>
            </div>

            <div className="modal-body">
              <p id="resumenSolicitud" className="text-secondary small">{resumen}</p>

              <div className="mb-3">
                <label htmlFor="descripcionMascota" className="form-label">
                  Descripción de tu mascota
                </label>
                <textarea
                  id="descripcionMascota"
                  className="form-control"
                  rows={3}
                  required
                  placeholder="Tipo de animal, tamaño, edad, cuidados especiales..."
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                ></textarea>
              </div>

              <div className="row g-3">
                <div className="col-12 col-sm-6">
                  <label className="form-label">Elegí un día</label>
                  <CalendarioSolicitud
                    mes={mes}
                    onCambiarMes={setMes}
                    fecha={fecha}
                    onElegirFecha={elegirFecha}
                    franjaElegida={franja}
                    diasDisponibles={datos.diasDisponibles}
                    fechasBloqueadas={datos.fechasBloqueadas}
                  />
                </div>

                <div className="col-12 col-sm-6">
                  <label htmlFor="franjaHoraria" className="form-label">Franja horaria</label>
                  <select
                    id="franjaHoraria"
                    className="form-select"
                    required
                    value={franja}
                    onChange={(e) => cambiarFranja(e.target.value)}
                  >
                    <option value="">Elegí una franja</option>
                    {opcionesFranja.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                  <div className="form-text">
                    Se habilitan las franjas correspondientes al día seleccionado.
                  </div>
                </div>
              </div>

              <p id="disponibilidadServicio" className="form-text mt-3 mb-0">
                Disponibilidad del servicio: {textoDias}
              </p>

              <div id="alertaModalSolicitud" className="mt-3">
                {alerta && (
                  <div className={`alert alert-${alerta.tipo} rounded-3 mb-0`} role="alert">
                    {alerta.texto}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline-secondary rounded-pill"
                data-bs-dismiss="modal"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn sol-naranja rounded-pill"
                id="btnEnviarSolicitud"
                disabled={enviando}
              >
                Enviar solicitud
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
