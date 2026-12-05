import { useState } from "react";
import { obtenerIconoCategoria } from "../utils/catalogoCliente.js";

export default function TarjetaServicio({
  item,
  onVerResenas,
  onSolicitarServicio
}) {
  const [errorFoto, setErrorFoto] = useState(false);

  const promedioSeguro = Number(item.calificacionPromedio ?? 0).toFixed(1);
  const fotoUrl =
    typeof item.foto === "string" && item.foto.trim() !== ""
      ? item.foto.trim()
      : "";
  const inicialProfesional = (item.nombreProfesional || "P")
    .charAt(0)
    .toUpperCase();
  const iconoCategoria = obtenerIconoCategoria(item.categoria);

  return (
    <div className="col">
      <article className="card service-card h-100 bg-white">
        <div className="cl-card-banner d-flex justify-content-between align-items-center">
          <div className="d-flex align-items-center gap-2">
            <i className={`bi ${iconoCategoria}`}></i>
            <span className="badge badge-categoria rounded-pill px-3 py-2">
              {item.categoria || "Servicio"}
            </span>
          </div>
          <span className="badge badge-rating rounded-pill px-3 py-2">
            ★ {promedioSeguro}
          </span>
        </div>

        <div className="card-body d-flex flex-column">
          <h3 className="font-brand h5 mb-2">{item.nombreServicio}</h3>

          <div className="d-flex align-items-center gap-2 mb-2">
            {fotoUrl && !errorFoto ? (
              <img
                src={fotoUrl}
                alt={`Foto de ${item.nombreProfesional}`}
                className="rounded-circle object-fit-cover flex-shrink-0 border"
                style={{ width: "38px", height: "38px" }}
                onError={() => setErrorFoto(true)}
              />
            ) : (
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-circle bg-light text-secondary fw-bold flex-shrink-0 border"
                style={{ width: "38px", height: "38px", fontSize: "0.95rem" }}
              >
                {inicialProfesional}
              </span>
            )}

            <p className="text-muted small mb-0">
              Por <strong>{item.nombreProfesional}</strong>
              {item.zona ? ` · ${item.zona}` : ""}
            </p>
          </div>

          <p className="card-text small mb-3">{item.descripcion}</p>

          <div className="mb-3">
            <p className="text-muted small fw-semibold mb-1">
              Disponibilidad del servicio:
            </p>
            <div className="d-flex flex-wrap gap-1">
              {item.disponibilidadServicio.length > 0 ? (
                item.disponibilidadServicio.map((slot, index) => (
                  <span
                    key={`${item.id}-slot-${index}`}
                    className="badge bg-light text-dark border rounded-pill px-2 py-1 tag-disponibilidad"
                  >
                    {slot}
                  </span>
                ))
              ) : (
                <span className="badge bg-light text-secondary border rounded-pill px-2 py-1 tag-disponibilidad">
                  Consultar disponibilidad
                </span>
              )}
            </div>
          </div>

          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 mt-auto border-top">
            <span className="price-tag fs-5">
              ${Number(item.precio ?? 0).toLocaleString("es-AR")}
            </span>

            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-sm btn-pet-outline fw-semibold btn-ver-resenas"
                onClick={() =>
                  onVerResenas(item.profesionalId, item.nombreProfesional)
                }
              >
                Ver reseñas
              </button>
              <button
                type="button"
                className="btn btn-sm btn-pet-primary fw-semibold text-white btn-solicitar-servicio"
                onClick={() => onSolicitarServicio(item)}
              >
                Solicitar servicio
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}