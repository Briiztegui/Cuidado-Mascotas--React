import { useEffect, useState } from "react";
import { resenasAPI } from "../services/Api.js";

export default function ModalResenasProfesional({
  abierto,
  profesionalId,
  nombreProfesional,
  onCerrar
}) {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);
  const [resenas, setResenas] = useState([]);

  useEffect(() => {
    if (!abierto || !profesionalId) return;

    let cancelado = false;

    async function cargarResenas() {
      setCargando(true);
      setError(false);
      setResenas([]);

      try {
        const data = await resenasAPI.listarPorProfesional(profesionalId);
        if (cancelado) return;

        const lista = Array.isArray(data)
          ? data
          : data?.resenas || data?.data || [];
        setResenas(lista);
      } catch (err) {
        if (!cancelado) {
          console.error("Error al cargar reseñas:", err);
          setError(true);
        }
      } finally {
        if (!cancelado) {
          setCargando(false);
        }
      }
    }

    cargarResenas();

    return () => {
      cancelado = true;
    };
  }, [abierto, profesionalId]);

  useEffect(() => {
    if (!abierto) return;

    function manejarEscape(e) {
      if (e.key === "Escape") onCerrar();
    }

    document.body.classList.add("modal-open");
    document.addEventListener("keydown", manejarEscape);

    return () => {
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", manejarEscape);
    };
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <>
      <div
        className="modal fade show d-block"
        id="modalResenasProfesional"
        tabIndex="-1"
        role="dialog"
        aria-labelledby="modalResenasTitulo"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onCerrar();
        }}
      >
        <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable">
          <div className="modal-content border-0 rounded-4 overflow-hidden">
            <div className="modal-header brand-banner py-3">
              <div>
                <h2 className="font-brand h4 mb-0" id="modalResenasTitulo">
                  {nombreProfesional
                    ? `Reseñas de ${nombreProfesional}`
                    : "Reseñas del profesional"}
                </h2>
                <small className="text-secondary">
                  Opiniones de clientes con servicios completados
                </small>
              </div>
              <button
                type="button"
                className="btn-close"
                aria-label="Cerrar"
                onClick={onCerrar}
              ></button>
            </div>

            <div className="modal-body p-4">
              {cargando && (
                <div className="text-center py-4">
                  <div
                    className="spinner-border"
                    style={{ color: "var(--color-naranja)" }}
                    role="status"
                  ></div>
                  <p className="text-muted small mt-2 mb-0">
                    Cargando reseñas...
                  </p>
                </div>
              )}

              {!cargando && error && (
                <div className="alert alert-danger" role="alert">
                  No se pudieron cargar las reseñas en este momento.
                </div>
              )}

              {!cargando && !error && resenas.length === 0 && (
                <div className="text-center py-4">
                  <p className="text-muted mb-0">
                    Este profesional todavía no tiene reseñas publicadas.
                  </p>
                </div>
              )}

              {!cargando && !error && resenas.length > 0 && (
                <div className="d-flex flex-column gap-3">
                  {resenas.map((resena, idx) => {
                    const puntajeNum = Math.max(
                      0,
                      Math.min(
                        5,
                        Number(resena.puntaje ?? resena.estrellas ?? 0)
                      )
                    );
                    const estrellas =
                      "★".repeat(puntajeNum) + "☆".repeat(5 - puntajeNum);
                    const fecha = resena.fecha
                      ? new Date(resena.fecha).toLocaleDateString("es-AR")
                      : "";
                    const nombreCliente = resena.cliente?.nombre || "Cliente";
                    const comentarioTexto =
                      resena.comentario || "Sin comentario adicional.";

                    return (
                      <div
                        key={resena._id || resena.id || idx}
                        className="border rounded-3 p-3 bg-white"
                      >
                        <div className="d-flex justify-content-between align-items-center">
                          <strong>{nombreCliente}</strong>
                          <small className="text-muted">{fecha}</small>
                        </div>
                        <div className="text-warning my-1">{estrellas}</div>
                        <p className="mb-0 text-secondary small">
                          {comentarioTexto}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="modal-footer bg-light">
              <button
                type="button"
                className="btn btn-pet-outline"
                onClick={onCerrar}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show"></div>
    </>
  );
}