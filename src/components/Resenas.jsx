import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { resenasAPI, solicitudesAPI } from "../services/Api.js";
import { useAuth } from "../context/AuthContext.jsx";

const obtenerId = (valor) => {
  if (!valor) return "";
  if (typeof valor === "string") return valor;
  return String(valor._id || valor.id || "");
};

const extraerLista = (resp, clave) =>
  Array.isArray(resp) ? resp : resp?.[clave] || resp?.data || [];

export default function Resenas() {
  const [searchParams] = useSearchParams();
  const { usuario } = useAuth();

  const solicitudId =
    searchParams.get("solicitud") || searchParams.get("solicitudId") || "";
  const profesionalId =
    searchParams.get("profesional") || searchParams.get("profesionalId") || "";
  const clienteId = obtenerId(usuario);

  const [puntaje, setPuntaje] = useState(0);
  const [hoverPuntaje, setHoverPuntaje] = useState(0);
  const [comentario, setComentario] = useState("");
  const [mensaje, setMensaje] = useState({ texto: "", error: false });
  const [habilitado, setHabilitado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let cancelado = false;

    async function verificar() {
      setHabilitado(false);

      if (!clienteId || usuario?.rol !== "cliente") {
        if (!cancelado) {
          setMensaje({
            texto: "Solo los clientes con sesión iniciada pueden dejar una reseña.",
            error: true
          });
        }
        return;
      }

      if (!solicitudId || !profesionalId) {
        if (!cancelado) {
          setMensaje({
            texto: "Faltan datos de la solicitud para dejar una reseña.",
            error: true
          });
        }
        return;
      }

      try {
        const resp = await solicitudesAPI.listarPorCliente(clienteId);
        const lista = extraerLista(resp, "solicitudes");
        const valida = lista.find(
          (s) => obtenerId(s) === solicitudId && s.estado === "completada"
        );

        if (!valida) {
          if (!cancelado) {
            setMensaje({
              texto:
                "Solo podés dejar una reseña cuando la solicitud está completada.",
              error: true
            });
          }
          return;
        }

        const respResenas = await resenasAPI.listarPorProfesional(profesionalId);
        const listaResenas = extraerLista(respResenas, "resenas");
        const yaReseno = listaResenas.some(
          (r) =>
            obtenerId(r.cliente) === clienteId &&
            (!r.solicitud || obtenerId(r.solicitud) === solicitudId)
        );

        if (yaReseno) {
          if (!cancelado) {
            setMensaje({
              texto: "Ya dejaste una reseña para esta solicitud.",
              error: false
            });
          }
          return;
        }

        if (!cancelado) {
          setMensaje({ texto: "", error: false });
          setHabilitado(true);
        }
      } catch (error) {
        if (!cancelado) {
          setMensaje({
            texto: `No se pudo verificar la solicitud: ${error.message}`,
            error: true
          });
        }
      }
    }

    verificar();

    return () => {
      cancelado = true;
    };
  }, [clienteId, usuario?.rol, solicitudId, profesionalId]);

  async function enviar(e) {
    e.preventDefault();
    if (!puntaje) {
      setMensaje({
        texto: "Por favor, elegí entre 1 y 5 estrellas.",
        error: true
      });
      return;
    }

    try {
      setEnviando(true);
      await resenasAPI.crear({
        solicitud: solicitudId,
        profesional: profesionalId,
        cliente: clienteId,
        puntaje,
        comentario: comentario.trim()
      });
      setMensaje({
        texto: "¡Reseña enviada con éxito! Gracias por compartir tu experiencia.",
        error: false
      });
      setPuntaje(0);
      setHoverPuntaje(0);
      setComentario("");
      setHabilitado(false);
    } catch (error) {
      setMensaje({
        texto: `Error al enviar: ${error.message}`,
        error: true
      });
    } finally {
      setEnviando(false);
    }
  }

  const valorActivo = hoverPuntaje || puntaje;

  return (
    <main className="container py-4 py-md-5">
      <div
        className="card card-resena rounded-4 shadow-sm mx-auto"
        style={{ maxWidth: 500 }}
      >
        <div className="card-body p-4">
          <div className="d-flex align-items-center justify-content-between gap-2 mb-3">
            <h1 className="h3 titulo mb-0">Dejá tu reseña</h1>
            <Link
              to="/mis-solicitudes"
              className="btn btn-outline-secondary btn-sm rounded-pill"
            >
              Volver
            </Link>
          </div>

          <form onSubmit={enviar} noValidate>
            <div
              className="estrellas mb-3"
              onMouseLeave={() => setHoverPuntaje(0)}
            >
              {[1, 2, 3, 4, 5].map((n) => {
                const activa = n <= valorActivo;
                return (
                  <span key={n}>
                    <input
                      type="radio"
                      name="puntaje"
                      id={`e${n}`}
                      value={n}
                      checked={puntaje === n}
                      onChange={() => setPuntaje(n)}
                      disabled={!habilitado || enviando}
                    />
                    <label
                      htmlFor={`e${n}`}
                      title={`${n} ${n === 1 ? "estrella" : "estrellas"}`}
                      className={activa ? "estrella-activa" : ""}
                      onClick={() => {
                        if (habilitado && !enviando) setPuntaje(n);
                      }}
                      onMouseEnter={() => {
                        if (habilitado && !enviando) setHoverPuntaje(n);
                      }}
                    >
                      ★
                    </label>
                  </span>
                );
              })}
            </div>

            {puntaje > 0 && (
              <div className="small text-secondary mb-2">
                Puntaje seleccionado: {puntaje} de 5
              </div>
            )}

            <div className="mb-3">
              <label htmlFor="comentario" className="form-label">
                Comentario
              </label>
              <textarea
                id="comentario"
                className="form-control"
                rows="4"
                placeholder="Contanos tu experiencia"
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="btn btn-mascotas text-white rounded-pill px-4"
              disabled={!habilitado || enviando}
            >
              {enviando ? "Enviando..." : "Enviar"}
            </button>
          </form>

          {mensaje.texto && (
            <p
              className="mt-3 mb-0 fw-bold"
              style={{ color: mensaje.error ? "#c0392b" : undefined }}
            >
              {mensaje.texto}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}