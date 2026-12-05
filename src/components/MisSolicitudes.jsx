import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { solicitudesAPI, resenasAPI } from "../services/Api.js";
import { useAuth } from "../context/AuthContext.jsx";

/* ============================================================
   1. CONSTANTES
   ============================================================ */
const ESTADOS_CONOCIDOS = ["pendiente", "aceptada", "rechazada", "completada"];
const FRANJAS_POR_DEFECTO = ["Mañana", "Tarde", "Noche"];
const DIAS_SEMANA_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/* ============================================================
   2. HELPERS (puros, fuera de los componentes)
   ============================================================ */
const obtenerId = (valor) => {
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

const primerDiaDelMes = (fecha = new Date()) =>
  new Date(fecha.getFullYear(), fecha.getMonth(), 1);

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
  const nombre = fecha.toLocaleDateString("es-AR", { weekday: "long" });
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
};

const extraerLista = (resp, clave) =>
  Array.isArray(resp) ? resp : resp?.[clave] || resp?.data || [];

/* Dispara el modal desde cualquier parte (equivale al export original) */
export function abrirModalSolicitud(detalle = {}) {
  document.dispatchEvent(
    new CustomEvent("huellitas:solicitar-servicio", { detail: detalle })
  );
}

/* ============================================================
   3. COMPONENTES CHICOS: ESTADO, WHATSAPP CONDICIONAL, RESEÑA
   ============================================================ */
function BadgeEstado({ estado }) {
  const variante = ESTADOS_CONOCIDOS.includes(estado) ? estado : "pendiente";
  return (
    <span className={`sol-estado rounded-pill text-uppercase sol-${variante}`}>
      {estado}
    </span>
  );
}

function BotonWhatsAppOferente({ solicitud }) {
  if (solicitud.estado !== "aceptada") return null;

  const telefono = limpiarTelefono(solicitud.profesional?.contacto);
  if (!telefono) {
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
      href={`https://wa.me/${telefono}?text=${mensaje}`}
      target="_blank"
      rel="noopener noreferrer"
      className="btn sol-whatsapp fw-bold btn-sm rounded-pill px-3"
    >
      WhatsApp del oferente
    </a>
  );
}

function TextoSinContacto({ estado }) {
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
    <Link
      to={`/resenas?${params.toString()}`}
      className="btn btn-sm sol-naranja rounded-pill px-3"
    >
      Dejar reseña
    </Link>
  );
}

/* ============================================================
   4. VISTA CLIENTE: MIS SOLICITUDES
   ============================================================ */
function TarjetaSolicitud({ solicitud, resenadas }) {
  const id = obtenerId(solicitud);
  const estado = solicitud.estado || "pendiente";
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
          {estado === "aceptada" ? (
            <BotonWhatsAppOferente solicitud={solicitud} />
          ) : (
            <TextoSinContacto estado={estado} />
          )}
          <AccionResena solicitud={solicitud} yaResenada={resenadas.has(id)} />
        </div>

        <small className="text-secondary mt-2">
          Enviada el {formatearFecha(solicitud.fecha)}
        </small>
      </div>
    </div>
  );
}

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
        const lista = extraerLista(
          await resenasAPI.listarPorProfesional(profId),
          "resenas"
        );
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

/* ============================================================
   5. CALENDARIO DEL MODAL
   ============================================================ */
function CalendarioSolicitud({
  mes,
  onCambiarMes,
  fecha,
  onElegirFecha,
  mapaDisponibilidad,
  fechasBloqueadas,
  franjaElegida
}) {
  const anio = mes.getFullYear();
  const numMes = mes.getMonth();
  const primerDia = new Date(anio, numMes, 1).getDay();
  const cantidadDias = new Date(anio, numMes + 1, 0).getDate();
  const hoy = hoyISO();

  const hoyMes = primerDiaDelMes();
  const puedeIrAlMesAnterior = new Date(anio, numMes, 1) > hoyMes;

  const dias = [];
  for (let dia = 1; dia <= cantidadDias; dia += 1) {
    const fechaTexto = [
      anio,
      String(numMes + 1).padStart(2, "0"),
      String(dia).padStart(2, "0")
    ].join("-");

    const nombreDia = obtenerNombreDiaDesdeISO(fechaTexto);
    const franjasDelDia = mapaDisponibilidad.get(nombreDia) || [];
    const coincideFranja =
      !franjaElegida || franjasDelDia.length === 0 || franjasDelDia.includes(franjaElegida);

    const disponible =
      fechaTexto >= hoy &&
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
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <button
          type="button"
          className="btn btn-pet-outline fw-semibold btn-sm"
          aria-label="Mes anterior"
          disabled={!puedeIrAlMesAnterior}
          onClick={() => onCambiarMes(new Date(anio, numMes - 1, 1))}
        >
          ‹
        </button>
        <h3 className="h6 mb-0 text-capitalize">
          {mes.toLocaleDateString("es-AR", { month: "long", year: "numeric" })}
        </h3>
        <button
          type="button"
          className="btn btn-pet-outline fw-semibold btn-sm"
          aria-label="Mes siguiente"
          onClick={() => onCambiarMes(new Date(anio, numMes + 1, 1))}
        >
          ›
        </button>
      </div>

      <div className="calendario-grilla text-center">
        {DIAS_SEMANA_CORTO.map((d) => (
          <span key={d} className="fw-bold small">
            {d}
          </span>
        ))}
        {Array.from({ length: primerDia }, (_, i) => (
          <span key={`vacio-${i}`} />
        ))}
        {dias}
      </div>
    </div>
  );
}

/* ============================================================
   6. MODAL DE RESERVA
   ============================================================ */
export function ModalSolicitud({ datos, onCerrado, onEnviada }) {
  const { usuario } = useAuth();
  const modalRef = useRef(null);
  const instanciaRef = useRef(null);
  const timeoutRef = useRef(null);

  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [franja, setFranja] = useState("");
  const [mes, setMes] = useState(primerDiaDelMes());
  const [alerta, setAlerta] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const diasDisponibles = datos?.diasDisponibles || [];
  const fechasBloqueadas = datos?.fechasBloqueadas || [];

  const mapaDisponibilidad = useMemo(
    () => parsearDisponibilidadServicio(diasDisponibles),
    [datos] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Franjas posibles según la fecha elegida
  const opcionesFranja = useMemo(() => {
    const nombreDia = obtenerNombreDiaDesdeISO(fecha);

    if (nombreDia && mapaDisponibilidad.has(nombreDia)) {
      const delDia = mapaDisponibilidad.get(nombreDia);
      return delDia.length > 0 ? delDia : FRANJAS_POR_DEFECTO;
    }
    // Sin día elegido: franjas presentes en todo el servicio o las generales
    const todas = [...new Set([...mapaDisponibilidad.values()].flat())];
    return todas.length > 0 ? todas : FRANJAS_POR_DEFECTO;
  }, [fecha, mapaDisponibilidad]);

  // Mantiene la franja previa si sigue siendo válida; autoselecciona si hay una sola
  useEffect(() => {
    setFranja((previa) => {
      if (opcionesFranja.includes(previa)) return previa;
      if (fecha && opcionesFranja.length === 1) return opcionesFranja[0];
      return "";
    });
  }, [opcionesFranja, fecha]);

  // Crear/destruir la instancia de Bootstrap Modal
  useEffect(() => {
    const el = modalRef.current;
    if (!el || !window.bootstrap) return undefined;

    instanciaRef.current = window.bootstrap.Modal.getOrCreateInstance(el);
    const alOcultar = () => onCerrado?.();
    el.addEventListener("hidden.bs.modal", alOcultar);

    return () => {
      el.removeEventListener("hidden.bs.modal", alOcultar);
      clearTimeout(timeoutRef.current);
      instanciaRef.current?.dispose();
      instanciaRef.current = null;
    };
  }, [onCerrado]);

  // Cada vez que llegan datos nuevos: reinicia el formulario y abre el modal
  useEffect(() => {
    if (!datos) return;
    setDescripcion("");
    setFecha("");
    setFranja("");
    setAlerta(null);
    setEnviando(false);
    setMes(primerDiaDelMes());
    instanciaRef.current?.show();
  }, [datos]);

  const cambiarFranja = (nuevaFranja) => {
    // Si la franja no corresponde a la fecha elegida, se limpia la fecha
    if (fecha && nuevaFranja) {
      const delDia = mapaDisponibilidad.get(obtenerNombreDiaDesdeISO(fecha)) || [];
      if (delDia.length > 0 && !delDia.includes(nuevaFranja)) setFecha("");
    }
    setFranja(nuevaFranja);
  };

  const enviar = async (evento) => {
    evento.preventDefault();

    const clienteId = obtenerId(usuario);
    const texto = descripcion.trim();
    const diaFranja = [fecha, franja].filter(Boolean).join(" - ");

    if (usuario?.rol !== "cliente" || !clienteId) {
      setAlerta({ texto: "Solo los clientes pueden solicitar servicios.", tipo: "warning" });
      return;
    }
    if (!texto || !fecha || !franja) {
      setAlerta({
        texto: "Completá la descripción de tu mascota, el día y la franja horaria.",
        tipo: "warning"
      });
      return;
    }
    if (!datos?.servicioId || !datos?.profesionalId) {
      setAlerta({
        texto: "No se pudo identificar el servicio. Cerrá el formulario y volvé a elegirlo.",
        tipo: "danger"
      });
      return;
    }

    setEnviando(true);
    try {
      await solicitudesAPI.crear({
        servicio: datos.servicioId,
        profesional: datos.profesionalId,
        cliente: clienteId,
        descripcion: texto,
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
      timeoutRef.current = setTimeout(() => instanciaRef.current?.hide(), 1500);
      onEnviada?.();
    } catch (error) {
      setAlerta({ texto: error.message, tipo: "danger" });
    } finally {
      setEnviando(false);
    }
  };

  const resumen = [datos?.servicioNombre, datos?.profesionalNombre]
    .filter(Boolean)
    .join(" · ");

  const textoDias = diasDisponibles.length
    ? diasDisponibles.join(", ")
    : "Todavía no se indicaron días disponibles para este servicio.";

  return (
    <div
      ref={modalRef}
      id="modalSolicitud"
      className="modal fade"
      tabIndex={-1}
      aria-labelledby="tituloModalSolicitud"
      aria-hidden="true"
    >
      <div className="modal-dialog modal-dialog-centered modal-lg">
        <div className="modal-content rounded-4">
          <form id="formNuevaSolicitud" noValidate onSubmit={enviar}>
            <div className="modal-header">
              <h2 className="modal-title h5" id="tituloModalSolicitud">
                Solicitar servicio
              </h2>
              <button
                type="button"
                className="btn-close"
                data-bs-dismiss="modal"
                aria-label="Cerrar"
              />
            </div>

            <div className="modal-body">
              <p className="text-secondary small">{resumen}</p>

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
                />
              </div>

              <div className="row g-3">
                <div className="col-12 col-sm-6">
                  <label className="form-label">Elegí un día</label>
                  <CalendarioSolicitud
                    mes={mes}
                    onCambiarMes={setMes}
                    fecha={fecha}
                    onElegirFecha={setFecha}
                    mapaDisponibilidad={mapaDisponibilidad}
                    fechasBloqueadas={fechasBloqueadas}
                    franjaElegida={franja}
                  />
                </div>

                <div className="col-12 col-sm-6">
                  <label htmlFor="franjaHoraria" className="form-label">
                    Franja horaria
                  </label>
                  <select
                    id="franjaHoraria"
                    className="form-select"
                    required
                    value={franja}
                    onChange={(e) => cambiarFranja(e.target.value)}
                  >
                    <option value="">Elegí una franja</option>
                    {opcionesFranja.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <div className="form-text">
                    Se habilitan las franjas correspondientes al día seleccionado.
                  </div>
                </div>
              </div>

              <p className="form-text mt-3 mb-0">
                Disponibilidad del servicio: {textoDias}
              </p>

              <div className="mt-3">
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

/* ============================================================
   7. PÁGINA: MIS SOLICITUDES
   ============================================================ */
export default function MisSolicitudes() {
  const { usuario } = useAuth();
  const clienteId = obtenerId(usuario);
  const primerNombre = usuario?.nombre?.trim().split(" ")[0] || "amante de las mascotas";

  const [solicitudes, setSolicitudes] = useState([]);
  const [resenadas, setResenadas] = useState(() => new Set());
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [datosModal, setDatosModal] = useState(null);

  const cargarSolicitudes = useCallback(async () => {
    if (!usuario || !clienteId) {
      setCargando(false);
      return;
    }

    try {
      const resp = await solicitudesAPI.listarPorCliente(clienteId);
      const lista = extraerLista(resp, "solicitudes");
      setSolicitudes(lista);
      setResenadas(await obtenerSolicitudesResenadas(lista, clienteId));
      setErrorCarga("");
    } catch (error) {
      setSolicitudes([]);
      setErrorCarga(`No se pudieron cargar tus solicitudes (${error.message}).`);
    } finally {
      setCargando(false);
    }
  }, [usuario, clienteId]);

  useEffect(() => {
    cargarSolicitudes();
  }, [cargarSolicitudes]);

  // Escucha el evento global para abrir el modal desde otras pantallas
  useEffect(() => {
    const alSolicitar = (evento) => setDatosModal({ ...(evento.detail || {}) });
    document.addEventListener("huellitas:solicitar-servicio", alSolicitar);
    return () => document.removeEventListener("huellitas:solicitar-servicio", alSolicitar);
  }, []);

  const cerrarModal = useCallback(() => {
    setDatosModal(null);
  }, []);

  return (
    <>
      {/* Encabezado */}
      <section className="brand-banner py-4 mb-4">
        <div className="container">
          <h1 className="font-brand display-6 mb-1">Mis solicitudes</h1>
          <p className="mb-0 text-secondary">
            Consultá el estado de tus reservas, accedé al contacto directo cuando sean
            aceptadas y coordiná con tu cuidador.
          </p>
        </div>
      </section>

      <main className="container pb-5">
        {/* Bienvenida y guía de estados */}
        <section className="card filter-card shadow-sm mb-4">
          <div className="card-body p-4">
            <h2 className="cl-saludo h2 mb-1">Hola, {primerNombre} 🐾</h2>
            <p className="mb-4 text-secondary">Seguí el estado de tus reservas en tiempo real.</p>

            <div className="row g-3">
              {[
                {
                  fondo: "cl-fondo-amarillo text-dark",
                  icono: "bi-hourglass-split",
                  titulo: "1. Esperá respuesta",
                  texto: "El profesional revisa la fecha y te confirma."
                },
                {
                  fondo: "cl-fondo-turquesa text-white",
                  icono: "bi-whatsapp",
                  titulo: "2. Coordiná por WhatsApp",
                  texto: "El botón verde se habilita al aceptar tu pedido."
                },
                {
                  fondo: "cl-fondo-naranja text-white",
                  icono: "bi-star-fill",
                  titulo: "3. Dejá tu reseña",
                  texto: "Cuando finalice el cuidado, contá tu experiencia."
                }
              ].map((paso) => (
                <div className="col-md-4" key={paso.titulo}>
                  <div className="card cl-mini rounded-4 h-100 bg-white">
                    <div className="card-body d-flex align-items-center gap-3">
                      <span
                        className={`cl-icono ${paso.fondo} rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0`}
                      >
                        <i className={`bi ${paso.icono}`} />
                      </span>
                      <div>
                        <h3 className="h6 fw-bold mb-1">{paso.titulo}</h3>
                        <p className="small text-secondary mb-0">{paso.texto}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Listado de solicitudes */}
        <section className="card filter-card shadow-sm" aria-labelledby="tituloSolicitudes">
          <div className="card-body p-4">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h2 id="tituloSolicitudes" className="font-brand h4 mb-0">
                Tus solicitudes
              </h2>
              <Link
                to="/explorar-cliente"
                className="btn btn-pet-primary fw-semibold text-white rounded-pill px-4"
              >
                Buscar un servicio
              </Link>
            </div>

            {/* Avisos y errores */}
            <div className="mb-3">
              {errorCarga && (
                <div className="alert alert-warning rounded-3 mb-0" role="alert">
                  {errorCarga}
                </div>
              )}
            </div>

            <div className="row g-3">
              {cargando && <p className="text-secondary">Cargando tus solicitudes...</p>}

              {!cargando && !errorCarga && solicitudes.length === 0 && (
                <p className="text-center text-secondary py-4">
                  Todavía no hiciste ninguna solicitud. Buscá un servicio en Explorar.
                </p>
              )}

              {!cargando &&
                solicitudes.map((sol) => (
                  <TarjetaSolicitud
                    key={obtenerId(sol) || `${sol.diaFranja}-${sol.fecha}`}
                    solicitud={sol}
                    resenadas={resenadas}
                  />
                ))}
            </div>
          </div>
        </section>
      </main>

      {/* Pie de página */}
      <footer className="cl-pie text-white text-center py-3 mt-4">
        <div className="container">
          <p className="mb-0">
            Huellitas <i className="bi bi-paw-fill" /> En buenas manos
          </p>
        </div>
      </footer>

      <ModalSolicitud
        datos={datosModal}
        onCerrado={cerrarModal}
        onEnviada={cargarSolicitudes}
      />
    </>
  );
}