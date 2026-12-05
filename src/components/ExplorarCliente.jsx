import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import {
  combinarYFiltrarCatalogo,
  obtenerDatosCatalogo
} from "../utils/catalogoCliente.js";
import TarjetaServicio from "../components/TarjetaServicio.jsx";
import ModalResenasProfesional from "../components/ModalResenas.jsx";
import { ModalSolicitud } from "./MisSolicitudes.jsx";

const FILTROS_INICIALES = {
  busqueda: "",
  categoria: "",
  precioMax: "",
  estrellasMin: "",
  zona: "",
  disponibilidad: ""
};

export default function ExplorarCliente({ navbar = null }) {
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [resultados, setResultados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [datosModal, setDatosModal] = useState(null);

  const [modalResenas, setModalResenas] = useState({
    abierto: false,
    profesionalId: "",
    nombreProfesional: ""
  });

  const { usuario } = useAuth();
  const primerNombre = usuario?.nombre
    ? usuario.nombre.split(" ")[0]
    : "bienvenida";

  const cargarCatalogo = useCallback(async (filtrosActivos) => {
    setCargando(true);
    setError(false);

    try {
      const { servicios, profesionales } =
        await obtenerDatosCatalogo(filtrosActivos);
      const filtrados = combinarYFiltrarCatalogo(
        servicios,
        profesionales,
        filtrosActivos
      );
      setResultados(filtrados);
    } catch (err) {
      console.error("Error al cargar el catálogo:", err);
      setError(true);
      setResultados([]);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarCatalogo(FILTROS_INICIALES);
  }, [cargarCatalogo]);

  useEffect(() => {
    function manejarEventoVerResenas(event) {
      const { profesionalId, nombreProfesional } = event.detail || {};
      if (!profesionalId) return;
      setModalResenas({
        abierto: true,
        profesionalId,
        nombreProfesional: nombreProfesional || ""
      });
    }

    document.addEventListener("huellitas:ver-resenas", manejarEventoVerResenas);
    return () => {
      document.removeEventListener(
        "huellitas:ver-resenas",
        manejarEventoVerResenas
      );
    };
  }, []);

  const cerrarModalSolicitud = useCallback(() => {
    setDatosModal(null);
  }, []);

  function actualizarCampo(campo, valor) {
    setFiltros((prev) => ({
      ...prev,
      [campo]: valor
    }));
  }

  function handleBuscarSubmit(e) {
    e.preventDefault();
    cargarCatalogo(filtros);
  }

  function handleLimpiarFiltros() {
    setFiltros(FILTROS_INICIALES);
    cargarCatalogo(FILTROS_INICIALES);
  }

  function handleVerResenas(profesionalId, nombreProfesional) {
    if (!profesionalId) return;
    setModalResenas({
      abierto: true,
      profesionalId,
      nombreProfesional: nombreProfesional || ""
    });
  }

  function handleSolicitarServicio(item) {
    const disponibilidadServicio =
      item.disponibilidadServicio?.length > 0
        ? item.disponibilidadServicio
        : item.diasDisponibles || [];

    const detalle = {
      servicioId: item.id,
      profesionalId: item.profesionalId,
      servicioNombre: item.nombreServicio,
      profesionalNombre: item.nombreProfesional,
      diasDisponibles:
        item.diasDisponibles?.length > 0
          ? item.diasDisponibles
          : disponibilidadServicio,
      disponibilidadSemanal: disponibilidadServicio,
      fechasBloqueadas: item.fechasBloqueadas || []
    };

    setDatosModal(detalle);
    document.dispatchEvent(
      new CustomEvent("huellitas:solicitar-servicio", { detail: detalle })
    );
  }

  let textoContador = "Mostrando resultados disponibles";
  if (error) {
    textoContador = "Error al cargar el catálogo";
  } else if (!cargando) {
    if (resultados.length === 0) {
      textoContador = "0 resultados encontrados";
    } else if (resultados.length === 1) {
      textoContador = "1 servicio disponible";
    } else {
      textoContador = `${resultados.length} servicios disponibles`;
    }
  }

  return (
    <>
      {/* Contenedor para el navbar dinámico */}
      <header id="navbarContainer">{navbar}</header>

      {/* Encabezado y buscador */}
      <section className="brand-banner py-4 mb-4">
        <div className="container d-flex justify-content-center">
          <form
            id="buscadorHeaderForm"
            className="mx-auto"
            style={{ width: "100%", maxWidth: "520px" }}
            role="search"
            onSubmit={handleBuscarSubmit}
          >
            <div className="input-group shadow-sm">
              <input
                type="search"
                id="inputBuscadorTexto"
                className="form-control border-0"
                placeholder="Buscar por servicio, profesional o mascota..."
                aria-label="Buscar servicios o profesionales"
                value={filtros.busqueda}
                onChange={(e) => actualizarCampo("busqueda", e.target.value)}
              />
              <button type="submit" className="btn btn-pet-primary fw-semibold px-4">
                Buscar
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Bienvenida: tarjetas y grilla de Bootstrap */}
      <section className="container mb-4">
        <h1 className="cl-saludo h2 mb-1">
          Hola, <span id="clNombre">{primerNombre}</span> 🐾
        </h1>
        <p className="text-secondary mb-4">
          Encontrá a alguien de confianza para cuidar a tu mascota.
        </p>

        <div className="row g-3">
          <div className="col-12 col-md-4">
            <div className="card cl-mini rounded-4 h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <div className="cl-icono cl-fondo-naranja rounded-circle d-flex align-items-center justify-content-center text-white flex-shrink-0">
                  <i className="bi bi-shield-check"></i>
                </div>
                <div>
                  <strong>Profesionales de confianza</strong>
                  <div className="small text-secondary">
                    Cuidadores con perfil y servicios claros.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div className="card cl-mini rounded-4 h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <div className="cl-icono cl-fondo-turquesa rounded-circle d-flex align-items-center justify-content-center text-white flex-shrink-0">
                  <i className="bi bi-whatsapp"></i>
                </div>
                <div>
                  <strong>Contacto directo</strong>
                  <div className="small text-secondary">
                    El WhatsApp aparece cuando aceptan tu solicitud.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-12 col-md-4">
            <div className="card cl-mini rounded-4 h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <div className="cl-icono cl-fondo-amarillo rounded-circle d-flex align-items-center justify-content-center flex-shrink-0">
                  <i className="bi bi-star-fill"></i>
                </div>
                <div>
                  <strong>Reseñas reales</strong>
                  <div className="small text-secondary">
                    Solo opinan clientes con servicios completados.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="container pb-5">
        {/* Cards de los filtros */}
        <section
          className="card filter-card shadow-sm mb-4"
          aria-label="Filtros de búsqueda"
        >
          <div className="card-body p-4">
            <h2 className="font-brand h4 mb-3">Filtrar búsqueda</h2>

            <form
              id="filtrosForm"
              className="row g-3 align-items-end"
              onSubmit={handleBuscarSubmit}
            >
              {/* Categoría */}
              <div className="col-12 col-sm-6 col-lg-2">
                <label htmlFor="filtroCategoria" className="form-label fw-semibold">
                  Categoría
                </label>
                <select
                  id="filtroCategoria"
                  name="categoria"
                  className="form-select"
                  value={filtros.categoria}
                  onChange={(e) => actualizarCampo("categoria", e.target.value)}
                >
                  <option value="">Todas</option>
                  <option value="paseo">Paseo</option>
                  <option value="veterinaria">Veterinaria</option>
                  <option value="guarderia">Guardería / Cuidado</option>
                </select>
              </div>

              {/* Precio máximo */}
              <div className="col-12 col-sm-6 col-lg-2">
                <label htmlFor="filtroPrecioMax" className="form-label fw-semibold">
                  Precio máx. ($)
                </label>
                <input
                  type="number"
                  id="filtroPrecioMax"
                  name="precioMax"
                  className="form-control"
                  min="0"
                  step="100"
                  placeholder="Ej: 15000"
                  value={filtros.precioMax}
                  onChange={(e) => actualizarCampo("precioMax", e.target.value)}
                />
              </div>

              {/* Estrellas mínimas */}
              <div className="col-12 col-sm-6 col-lg-2">
                <label
                  htmlFor="filtroEstrellasMin"
                  className="form-label fw-semibold"
                >
                  Estrellas mín.
                </label>
                <select
                  id="filtroEstrellasMin"
                  name="estrellasMin"
                  className="form-select"
                  value={filtros.estrellasMin}
                  onChange={(e) =>
                    actualizarCampo("estrellasMin", e.target.value)
                  }
                >
                  <option value="">Cualquiera</option>
                  <option value="1">1+ estrellas</option>
                  <option value="2">2+ estrellas</option>
                  <option value="3">3+ estrellas</option>
                  <option value="4">4+ estrellas</option>
                  <option value="4.5">4.5+ estrellas</option>
                </select>
              </div>

              {/* Zona */}
              <div className="col-12 col-sm-6 col-lg-3">
                <label htmlFor="filtroZona" className="form-label fw-semibold">
                  Zona
                </label>
                <input
                  type="text"
                  id="filtroZona"
                  name="zona"
                  className="form-control"
                  placeholder="Ej: Centro, Parque..."
                  value={filtros.zona}
                  onChange={(e) => actualizarCampo("zona", e.target.value)}
                />
              </div>

              {/* Disponibilidad semanal */}
              <div className="col-12 col-sm-6 col-lg-3">
                <label
                  htmlFor="filtroDisponibilidad"
                  className="form-label fw-semibold"
                >
                  Disponibilidad
                </label>
                <input
                  type="text"
                  id="filtroDisponibilidad"
                  name="disponibilidad"
                  className="form-control"
                  placeholder="Ej: Lunes, Tarde..."
                  value={filtros.disponibilidad}
                  onChange={(e) =>
                    actualizarCampo("disponibilidad", e.target.value)
                  }
                />
              </div>

              {/* Acciones de filtros */}
              <div className="col-12 d-flex flex-wrap gap-2 justify-content-end pt-2">
                <button
                  type="button"
                  id="btnLimpiarFiltros"
                  className="btn btn-pet-outline"
                  onClick={handleLimpiarFiltros}
                >
                  Limpiar filtros
                </button>
                <button
                  type="submit"
                  id="btnAplicarFiltros"
                  className="btn btn-pet-primary fw-semibold"
                >
                  Aplicar filtros
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Resumen de resultados */}
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <span
            id="contadorResultados"
            className="text-muted small fw-medium"
          >
            {textoContador}
          </span>
        </div>

        {/* Estado: Cargando */}
        {cargando && (
          <div id="estadoCarga" className="text-center py-5" role="status">
            <div
              className="spinner-border mb-2"
              style={{ color: "var(--color-naranja)" }}
              aria-hidden="true"
            ></div>
            <p className="text-muted mb-0">
              Buscando profesionales y servicios disponibles...
            </p>
          </div>
        )}

        {/* Estado: Error */}
        {!cargando && error && (
          <div id="estadoError" className="alert alert-danger" role="alert">
            No se pudo cargar el catálogo en este momento. Verificá la conexión
            con el servidor e intentá nuevamente.
          </div>
        )}

        {/* Estado: Sin resultados */}
        {!cargando && !error && resultados.length === 0 && (
          <div id="estadoVacio" className="card filter-card text-center py-5">
            <div className="card-body">
              <h2 className="font-brand h4 mb-2">
                No encontramos coincidencias
              </h2>
              <p className="text-muted mb-3">
                Probá ampliar el precio máximo, bajar las estrellas mínimas o
                limpiar los filtros.
              </p>
              <button
                type="button"
                id="btnLimpiarDesdeVacio"
                className="btn btn-pet-primary fw-semibold"
                onClick={handleLimpiarFiltros}
              >
                Restablecer filtros
              </button>
            </div>
          </div>
        )}

        {/* Grilla de tarjetas */}
        {!cargando && !error && resultados.length > 0 && (
          <section
            id="grillaResultados"
            className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-4"
            aria-label="Resultados de servicios y profesionales"
          >
            {resultados.map((item, idx) => (
              <TarjetaServicio
                key={item.id || `${item.profesionalId}-${idx}`}
                item={item}
                onVerResenas={handleVerResenas}
                onSolicitarServicio={handleSolicitarServicio}
              />
            ))}
          </section>
        )}
      </main>

      {/* Pie de página */}
      <footer className="cl-pie text-center text-white py-3 mt-4">
        Huellitas 🐾 En buenas manos
      </footer>

      {/* Modal para leer las reseñas del profesional */}
      <ModalResenasProfesional
        abierto={modalResenas.abierto}
        profesionalId={modalResenas.profesionalId}
        nombreProfesional={modalResenas.nombreProfesional}
        onCerrar={() =>
          setModalResenas((prev) => ({ ...prev, abierto: false }))
        }
      />

      {/* Modal para solicitar el servicio */}
      <ModalSolicitud
        datos={datosModal}
        onCerrado={cerrarModalSolicitud}
        onEnviada={() => {}}
      />
    </>
  );
}