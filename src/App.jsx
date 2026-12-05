import { useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { useAuth, obtenerDestinoUsuario } from "./context/AuthContext.jsx";
import PerfilOferente from "./components/PerfilOferente.jsx";
import PanelOferente from "./components/PanelOferente.jsx";
import SolicitudesRecibidas from "./components/SolicitudesRecibidas.jsx";
import MisSolicitudes from "./components/MisSolicitudes.jsx";
import Resenas from "./components/Resenas.jsx";
import ExplorarCliente from "./components/ExplorarCliente.jsx";
import Estadisticas from "./components/Estadisticas.jsx";
import Navbar from "./components/navbar.jsx";
import logo from "./assets/logo.jpeg";

const petPattern = [
  "🐾", "🐾", "🐾", "🐾", "🐾", "🦴", "🐶", "🐾",
  "🐱", "🦴", "🐾", "🐾", "🐶", "🐾", "🐱", "🦴"
];

function LoginScreen() {
  const [activeTab, setActiveTab] = useState("login");
  const [submitting, setSubmitting] = useState(false);
  const [messages, setMessages] = useState({ login: null, register: null });
  const { login, registro } = useAuth();
  const navigate = useNavigate();

  function showPanel(panel) {
    setActiveTab(panel);
    setMessages({ login: null, register: null });
  }

  async function handleSubmit(event, formType) {
    event.preventDefault();
    setMessages({ login: null, register: null });

    const formData = new FormData(event.currentTarget);
    const isLogin = formType === "login";
    const payload = isLogin
      ? {
          email: String(formData.get("email")).trim().toLowerCase(),
          password: String(formData.get("password"))
        }
      : {
          nombre: String(formData.get("nombre")).trim(),
          email: String(formData.get("email")).trim().toLowerCase(),
          password: String(formData.get("password")),
          rol: String(formData.get("rol"))
        };

    if (!isLogin && !payload.nombre) {
      setMessages((current) => ({
        ...current,
        register: { text: "Ingresá tu nombre y apellido.", isError: true }
      }));
      return;
    }

    if (!isLogin && !["cliente", "oferente"].includes(payload.rol)) {
      setMessages((current) => ({
        ...current,
        register: { text: "Seleccioná un tipo de cuenta válido.", isError: true }
      }));
      return;
    }

    setSubmitting(true);
    try {
      const usuario = isLogin
        ? await login(payload)
        : await registro(payload);

      const destino = obtenerDestinoUsuario(usuario, !isLogin);
      navigate(destino);
    } catch (error) {
      setMessages((current) => ({
        ...current,
        [formType]: {
          text:
            error instanceof Error
              ? error.message
              : "Ocurrió un error inesperado.",
          isError: true
        }
      }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-intro" aria-labelledby="brand-title">
        <div className="auth-pet-pattern" aria-hidden="true">
          {petPattern.map((pet, index) => (
            <span key={`${pet}-${index}`}>{pet}</span>
          ))}
        </div>

        <a className="auth-brand" href="/" aria-label="Huellitas, inicio">
          <img
            src={logo}
            alt="Huellitas"
            width="112"
            height="112"
            className="rounded-circle object-fit-cover border-0"
            style={{
              mixBlendMode: "multiply",
              backgroundColor: "transparent"
            }}
          />
        </a>

        <div className="auth-intro-copy">
          <p className="auth-eyebrow">Cuidado cerca tuyo</p>
          <h1 id="brand-title">El bienestar de tu mascota, en buenas manos.</h1>
          <p className="auth-lead">
            Encontrá profesionales de confianza para paseos, cuidados y atención
            veterinaria.
          </p>
        </div>

        <p className="auth-community">Una comunidad que cuida con amor.</p>
      </section>

      <section className="auth-main" aria-label="Acceso a Huellitas">
        <div className="auth-card">
          <div className="auth-card-body">
            <div className="auth-tabs" role="tablist" aria-label="Acceso o registro">
              <button
                className={`auth-tab${activeTab === "login" ? " active" : ""}`}
                id="login-tab"
                type="button"
                role="tab"
                aria-selected={activeTab === "login"}
                onClick={() => showPanel("login")}
              >
                Iniciar sesión
              </button>
              <button
                className={`auth-tab${activeTab === "register" ? " active" : ""}`}
                id="register-tab"
                type="button"
                role="tab"
                aria-selected={activeTab === "register"}
                onClick={() => showPanel("register")}
              >
                Crear cuenta
              </button>
            </div>

            {activeTab === "login" ? (
              <section className="auth-panel" id="login-panel" role="tabpanel">
                <h2>¡Qué bueno verte!</h2>
                <p className="auth-panel-description">
                  Ingresá a tu cuenta para continuar.
                </p>

                <form onSubmit={(event) => handleSubmit(event, "login")}>
                  <div className="auth-field">
                    <label htmlFor="login-email">Correo electrónico</label>
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="nombre@correo.com"
                      required
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor="login-password">Contraseña</label>
                    <input
                      id="login-password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      placeholder="Tu contraseña"
                      required
                    />
                  </div>

                  <button className="auth-submit" type="submit" disabled={submitting}>
                    {submitting ? "Un momento..." : "Iniciar sesión"}
                  </button>
                  <p
                    className={`auth-message${
                      messages.login
                        ? ` ${messages.login.isError ? "error" : "success"}`
                        : ""
                    }`}
                    role="status"
                    aria-live="polite"
                  >
                    {messages.login?.text || ""}
                  </p>
                </form>

                <p className="auth-switch">
                  ¿Todavía no tenés cuenta?{" "}
                  <button
                    className="auth-inline-button"
                    type="button"
                    onClick={() => showPanel("register")}
                  >
                    Registrate
                  </button>
                </p>
              </section>
            ) : (
              <section className="auth-panel" id="register-panel" role="tabpanel">
                <h2>Sumate a Huellitas</h2>
                <p className="auth-panel-description">
                  Creá una cuenta para empezar.
                </p>

                <form onSubmit={(event) => handleSubmit(event, "register")}>
                  <div className="auth-field">
                    <label htmlFor="register-name">Nombre y apellido</label>
                    <input
                      id="register-name"
                      name="nombre"
                      type="text"
                      autoComplete="name"
                      placeholder="Tu nombre"
                      maxLength="80"
                      required
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor="register-email">Correo electrónico</label>
                    <input
                      id="register-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="nombre@correo.com"
                      required
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor="register-password">Contraseña</label>
                    <input
                      id="register-password"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength="8"
                      placeholder="Mínimo 8 caracteres"
                      required
                    />
                  </div>

                  <fieldset className="auth-roles">
                    <legend>Quiero registrarme como</legend>
                    <label className="auth-role-option" htmlFor="rol-cliente">
                      <input
                        id="rol-cliente"
                        type="radio"
                        name="rol"
                        value="cliente"
                        defaultChecked
                      />
                      <span>
                        🐾 <strong>Cliente</strong>
                        <small>Busco servicios para mi mascota</small>
                      </span>
                    </label>
                    <label className="auth-role-option" htmlFor="rol-oferente">
                      <input
                        id="rol-oferente"
                        type="radio"
                        name="rol"
                        value="oferente"
                      />
                      <span>
                        ✦ <strong>Oferente</strong>
                        <small>Ofrezco servicios para mascotas</small>
                      </span>
                    </label>
                  </fieldset>

                  <p className="auth-role-note">
                    El rol elegido queda asociado a tu cuenta y no se puede cambiar.
                  </p>
                  <button className="auth-submit" type="submit" disabled={submitting}>
                    {submitting ? "Un momento..." : "Crear cuenta"}
                  </button>
                  <p
                    className={`auth-message${
                      messages.register
                        ? ` ${messages.register.isError ? "error" : "success"}`
                        : ""
                    }`}
                    role="status"
                    aria-live="polite"
                  >
                    {messages.register?.text || ""}
                  </p>
                </form>

                <p className="auth-switch">
                  ¿Ya tenés cuenta?{" "}
                  <button
                    className="auth-inline-button"
                    type="button"
                    onClick={() => showPanel("login")}
                  >
                    Iniciá sesión
                  </button>
                </p>
              </section>
            )}
          </div>
        </div>

        <p className="auth-legal">
          Al continuar, tus datos se usarán para gestionar tu cuenta en Huellitas.
        </p>
      </section>
    </main>
  );
}

function RutaProtegida({ rolRequerido, children }) {
  const { usuario } = useAuth();

  if (!usuario) {
    return <Navigate to="/login" replace />;
  }

  if (rolRequerido && usuario.rol !== rolRequerido) {
    const destino = obtenerDestinoUsuario(usuario);
    return <Navigate to={destino} replace />;
  }

  return (
    <>
      <Navbar />
      {children}
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginScreen />} />
      <Route path="/login" element={<LoginScreen />} />

      <Route
        path="/explorar-cliente"
        element={
          <RutaProtegida rolRequerido="cliente">
            <ExplorarCliente />
          </RutaProtegida>
        }
      />

      <Route
        path="/mis-solicitudes"
        element={
          <RutaProtegida rolRequerido="cliente">
            <MisSolicitudes />
          </RutaProtegida>
        }
      />

      <Route
        path="/resenas"
        element={
          <RutaProtegida rolRequerido="cliente">
            <Resenas />
          </RutaProtegida>
        }
      />

      <Route
        path="/perfil-oferente"
        element={
          <RutaProtegida rolRequerido="oferente">
            <PerfilOferente />
          </RutaProtegida>
        }
      />

      <Route
        path="/panel-oferente"
        element={
          <RutaProtegida rolRequerido="oferente">
            <PanelOferente />
          </RutaProtegida>
        }
      />

      <Route
        path="/solicitudes-recibidas"
        element={
          <RutaProtegida rolRequerido="oferente">
            <SolicitudesRecibidas />
          </RutaProtegida>
        }
      />

      <Route
        path="/estadisticas"
        element={
          <RutaProtegida rolRequerido="oferente">
            <Estadisticas />
          </RutaProtegida>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
