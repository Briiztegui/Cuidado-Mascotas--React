import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { profesionalesAPI } from "../services/Api";
import { STORAGE_KEYS } from "../services/config";
import { useAuth } from "../context/AuthContext.jsx";

const TAMANO_MAX_FOTO_BYTES = 500 * 1024; // 500 KB

const DIAS_SEMANA = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo"
];

const FRANJAS_HORARIAS = ["Mañana", "Tarde", "Noche"];

function extraerPerfil(resp) {
  if (!resp || typeof resp !== "object") return null;
  if (resp.profesional && typeof resp.profesional === "object") {
    return resp.profesional;
  }
  if (resp.data && typeof resp.data === "object" && !Array.isArray(resp.data)) {
    return resp.data;
  }
  return resp._id ? resp : null;
}

function extraerListaProfesionales(lista) {
  if (Array.isArray(lista)) return lista;
  if (Array.isArray(lista?.profesionales)) return lista.profesionales;
  if (Array.isArray(lista?.data)) return lista.data;
  return [];
}

function obtenerIdUsuarioDePerfil(perfil) {
  if (!perfil || perfil.usuario === undefined || perfil.usuario === null) {
    return "";
  }
  if (typeof perfil.usuario === "object") {
    return String(perfil.usuario._id ?? perfil.usuario.id ?? "");
  }
  return String(perfil.usuario);
}

export default function PerfilOferente() {
  const navigate = useNavigate();
  const { usuario: usuarioLogueado, actualizarUsuario } = useAuth();

  const usuarioIdPrincipal = usuarioLogueado?._id
    ? String(usuarioLogueado._id)
    : usuarioLogueado?.id
      ? String(usuarioLogueado.id)
      : "";

  const [profesionalIdActual, setProfesionalIdActual] = useState(
    usuarioLogueado?.profesionalId ? String(usuarioLogueado.profesionalId) : null
  );
  const [zona, setZona] = useState("");
  const [contacto, setContacto] = useState("");
  const [fotoBase64Actual, setFotoBase64Actual] = useState("");
  const [disponibilidadSeleccionada, setDisponibilidadSeleccionada] = useState([]);
  const [inputFileKey, setInputFileKey] = useState(0);

  const [cargandoPerfil, setCargandoPerfil] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [alerta, setAlerta] = useState(null);

  useEffect(() => {
    if (!usuarioLogueado || usuarioLogueado.rol !== "oferente") {
      return;
    }

    if (!usuarioIdPrincipal) {
      setAlerta({
        mensaje: "No se pudo identificar el ID del usuario en la sesión actual.",
        tipo: "danger"
      });
      return;
    }

    let activo = true;
    const idsUsuarioPosibles = new Set(
      [usuarioLogueado?._id, usuarioLogueado?.id]
        .filter(
          (val) => val !== undefined && val !== null && String(val).trim() !== ""
        )
        .map((val) => String(val))
    );

    async function cargarPerfilExistente() {
      if (idsUsuarioPosibles.size === 0 && !profesionalIdActual) return;

      setCargandoPerfil(true);
      setAlerta({
        mensaje: "Cargando datos de tu perfil...",
        tipo: "info"
      });

      try {
        let perfil = null;

        if (profesionalIdActual) {
          try {
            const resp = await profesionalesAPI.obtenerPorId(profesionalIdActual);
            perfil = extraerPerfil(resp);
          } catch {
            perfil = null;
          }
        }

        if (!perfil && idsUsuarioPosibles.size > 0) {
          const lista = await profesionalesAPI.listar();
          const profesionales = extraerListaProfesionales(lista);

          perfil =
            profesionales.find((p) => {
              const idUsuarioPerfil = obtenerIdUsuarioDePerfil(p);
              return idUsuarioPerfil && idsUsuarioPosibles.has(idUsuarioPerfil);
            }) || null;
        }

        if (!activo) return;

        if (perfil && perfil._id) {
          const idProf = String(perfil._id);
          setProfesionalIdActual(idProf);

          if (typeof actualizarUsuario === "function") {
            actualizarUsuario({ profesionalId: idProf });
          } else {
            localStorage.setItem(
              STORAGE_KEYS.USUARIO,
              JSON.stringify({ ...usuarioLogueado, profesionalId: idProf })
            );
          }

          setZona(perfil.zona || "");
          setContacto(perfil.contacto || "");

          const fotoGuardada =
            perfil.foto || perfil.fotoPerfil || perfil.imagen || "";
          setFotoBase64Actual(fotoGuardada);

          const franjasGuardadas = Array.isArray(perfil.disponibilidadSemanal)
            ? perfil.disponibilidadSemanal.map((f) => String(f).trim())
            : [];
          setDisponibilidadSeleccionada(franjasGuardadas);
        }

        setAlerta(null);
      } catch (error) {
        if (!activo) return;
        setAlerta(null);
        console.warn("Aún no hay un perfil previo para precargar:", error.message);
      } finally {
        if (activo) {
          setCargandoPerfil(false);
        }
      }
    }

    cargarPerfilExistente();

    return () => {
      activo = false;
    };
  }, [usuarioIdPrincipal, usuarioLogueado?.rol]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!usuarioLogueado || usuarioLogueado.rol !== "oferente") {
    return null;
  }

  const todasLasFranjas = DIAS_SEMANA.flatMap((dia) =>
    FRANJAS_HORARIAS.map((franja) => `${dia} - ${franja}`)
  );

  const todosMarcados =
    todasLasFranjas.length > 0 &&
    todasLasFranjas.every((valor) => disponibilidadSeleccionada.includes(valor));

  function handleFotoChange(event) {
    setAlerta(null);
    const archivo = event.target.files?.[0];

    if (!archivo) {
      setFotoBase64Actual("");
      return;
    }

    if (archivo.size > TAMANO_MAX_FOTO_BYTES) {
      setAlerta({
        mensaje:
          "La imagen supera los 500 KB. Elegí un archivo más liviano.",
        tipo: "danger"
      });
      setInputFileKey((prev) => prev + 1);
      setFotoBase64Actual("");
      return;
    }

    const lector = new FileReader();
    lector.onload = () => {
      setFotoBase64Actual(String(lector.result || ""));
    };
    lector.onerror = () => {
      setAlerta({
        mensaje: "No se pudo leer la imagen seleccionada.",
        tipo: "danger"
      });
    };
    lector.readAsDataURL(archivo);
  }

  function handleToggleFranja(valor) {
    setDisponibilidadSeleccionada((prev) =>
      prev.includes(valor)
        ? prev.filter((item) => item !== valor)
        : [...prev, valor]
    );
  }

  function handleSeleccionarTodo() {
    setDisponibilidadSeleccionada(todosMarcados ? [] : todasLasFranjas);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setAlerta(null);

    if (!usuarioIdPrincipal) {
      setAlerta({
        mensaje: "Sesión inválida: falta el identificador del usuario.",
        tipo: "danger"
      });
      return;
    }

    const zonaLimpia = zona.trim();
    const contactoLimpio = contacto.trim();
    const digitosContacto = contactoLimpio.replace(/\D/g, "");

    if (!zonaLimpia) {
      setAlerta({
        mensaje: "Ingresá tu zona o ciudad de cobertura.",
        tipo: "danger"
      });
      return;
    }

    if (!contactoLimpio || digitosContacto.length < 8) {
      setAlerta({
        mensaje:
          "Ingresá un número de WhatsApp válido (al menos 8 dígitos).",
        tipo: "danger"
      });
      return;
    }

    if (disponibilidadSeleccionada.length === 0) {
      setAlerta({
        mensaje:
          "Seleccioná al menos una franja horaria de disponibilidad semanal.",
        tipo: "danger"
      });
      return;
    }

    const payloadPerfil = {
      usuario: usuarioIdPrincipal,
      zona: zonaLimpia,
      contacto: contactoLimpio,
      disponibilidadSemanal: disponibilidadSeleccionada,
      foto: fotoBase64Actual
    };

    try {
      setGuardando(true);

      const resultado = await profesionalesAPI.guardarPerfil(payloadPerfil);
      const perfilGuardado = extraerPerfil(resultado);

      if (perfilGuardado?._id) {
        const idProf = String(perfilGuardado._id);
        setProfesionalIdActual(idProf);
        if (typeof actualizarUsuario === "function") {
          actualizarUsuario({ profesionalId: idProf });
        } else {
          localStorage.setItem(
            STORAGE_KEYS.USUARIO,
            JSON.stringify({ ...usuarioLogueado, profesionalId: idProf })
          );
        }
      }

      setAlerta({
        mensaje:
          "¡Perfil guardado y activado correctamente! Redirigiendo a tu panel...",
        tipo: "success"
      });
      window.scrollTo({ top: 0, behavior: "smooth" });

      setTimeout(() => {
        navigate("/panel-oferente");
      }, 1000);
    } catch (error) {
      setAlerta({
        mensaje:
          error.message ||
          "No se pudo guardar el perfil. Verificá que el backend esté encendido.",
        tipo: "danger"
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setGuardando(false);
    }
  }

  const deshabilitado = cargandoPerfil || guardando;
  const tituloBienvenida = usuarioLogueado?.nombre
    ? `¡Hola, ${usuarioLogueado.nombre}! Ayudá a los clientes a encontrarte`
    : "¡Ayudá a los clientes a encontrarte!";

  return (
    <main className="container py-4 py-md-5">
      <div className="row justify-content-center">
        <div className="col-12 col-lg-9 col-xl-8">
          <div className="text-center mb-4">
            <h1 className="fw-bold text-uppercase mb-1">
              Configurá tu Perfil Profesional
            </h1>
            <p className="text-muted mb-0">
              Completá tus datos para que los dueños de mascotas puedan
              encontrarte y reservarte.
            </p>
          </div>

          <div className="card card-huellitas rounded-4 shadow-sm p-4 p-md-5">
            <div
              className="row align-items-center g-3 mb-4 pb-3 border-bottom"
              style={{ borderColor: "var(--color-crema)" }}
            >
              <div className="col-12 col-sm-auto text-center">
                <div
                  className="avatar-oferente-box rounded-circle position-relative d-inline-flex align-items-center justify-content-center overflow-hidden"
                  style={{ width: "84px", height: "84px" }}
                >
                  {fotoBase64Actual ? (
                    <img
                      src={fotoBase64Actual}
                      alt="Foto de perfil del oferente"
                      className="w-100 h-100"
                      style={{ objectFit: "cover" }}
                    />
                  ) : (
                    <i className="bi bi-heart-pulse-fill" />
                  )}
                </div>
              </div>

              <div className="col-12 col-sm text-center text-sm-start">
                <span className="badge badge-turquesa rounded-pill px-3 py-2 mb-2">
                  Rol: Oferente / Profesional
                </span>
                <h3 className="fw-bold mb-1">{tituloBienvenida}</h3>
                <p className="text-muted small mb-0">
                  Definí tu foto, tu zona de cobertura, tu WhatsApp y los días y
                  franjas horarias en los que trabajás.
                </p>
              </div>
            </div>

            {alerta && (
              <div
                className={`alert alert-${alerta.tipo} d-block rounded-3`}
                role="alert"
              >
                {alerta.mensaje}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-4">
                <label htmlFor="fotoPerfil" className="form-label fw-bold">
                  <i className="bi bi-camera-fill me-1" />
                  Foto de Perfil
                </label>
                <input
                  key={inputFileKey}
                  type="file"
                  className="form-control input-huellitas"
                  id="fotoPerfil"
                  accept="image/png, image/jpeg, image/webp"
                  disabled={deshabilitado}
                  onChange={handleFotoChange}
                />
                <div className="form-text">
                  Formatos JPG, PNG o WEBP (recomendado hasta 500 KB). Se
                  mostrará a los clientes en el catálogo.
                </div>
              </div>

              <div className="row g-3 mb-4">
                <div className="col-12 col-md-6">
                  <label htmlFor="zona" className="form-label fw-bold">
                    <i className="bi bi-geo-alt-fill text-danger me-1" />
                    Zona de Cobertura
                  </label>
                  <input
                    type="text"
                    className="form-control input-huellitas"
                    id="zona"
                    placeholder="Ej: Fray Luis Beltrán, San Lorenzo, Rosario"
                    value={zona}
                    disabled={deshabilitado}
                    onChange={(e) => setZona(e.target.value)}
                    required
                  />
                  <div className="form-text">
                    Ciudad o barrios donde brindás atención.
                  </div>
                </div>

                <div className="col-12 col-md-6">
                  <label htmlFor="contacto" className="form-label fw-bold">
                    <i className="bi bi-whatsapp text-success me-1" />
                    Teléfono de WhatsApp
                  </label>
                  <input
                    type="tel"
                    className="form-control input-huellitas"
                    id="contacto"
                    placeholder="Ej: +54 9 341 555 1234"
                    value={contacto}
                    disabled={deshabilitado}
                    onChange={(e) => setContacto(e.target.value)}
                    required
                  />
                  <div className="aviso-privacidad-wa mt-2">
                    <i className="bi bi-lock-fill me-1" />
                    <strong>Privado:</strong> solo visible para el cliente cuando
                    aceptes su solicitud.
                  </div>
                </div>
              </div>

              <div className="mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <label className="form-label fw-bold mb-0 fs-5 titulo-huellitas">
                    Tu Disponibilidad Horaria Semanal
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-turquesa-outline fw-bold rounded-pill px-3"
                    disabled={deshabilitado}
                    onClick={handleSeleccionarTodo}
                  >
                    Seleccionar / Quitar Todo
                  </button>
                </div>

                <div className="caja-disponibilidad p-3">
                  <div className="d-flex flex-column gap-2">
                    {DIAS_SEMANA.map((dia) => (
                      <div
                        key={dia}
                        className="fila-dia d-flex flex-wrap align-items-center justify-content-between gap-2"
                      >
                        <span className="nombre-dia fw-bold">{dia}</span>
                        <div className="d-flex flex-wrap gap-2">
                          {FRANJAS_HORARIAS.map((franja) => {
                            const valor = `${dia} - ${franja}`;
                            const inputId = `${dia.toLowerCase()}-${franja.toLowerCase()}`;
                            const checked =
                              disponibilidadSeleccionada.includes(valor);

                            return (
                              <span key={valor} className="d-inline-flex">
                                <input
                                  type="checkbox"
                                  className="btn-check disp-check"
                                  id={inputId}
                                  value={valor}
                                  checked={checked}
                                  disabled={deshabilitado}
                                  autoComplete="off"
                                  onChange={() => handleToggleFranja(valor)}
                                />
                                <label
                                  className="btn btn-franja fw-bold rounded-pill"
                                  htmlFor={inputId}
                                >
                                  {franja}
                                </label>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="d-grid gap-2 text-center">
                <button
                  type="submit"
                  className="btn btn-naranja-huellitas btn-lg fw-semibold border-0 text-white rounded-pill py-3 shadow-sm"
                  disabled={deshabilitado}
                >
                  {guardando
                    ? "Guardando perfil..."
                    : cargandoPerfil
                      ? "CARGANDO PERFIL..."
                      : "GUARDAR Y ACTIVAR PERFIL"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}