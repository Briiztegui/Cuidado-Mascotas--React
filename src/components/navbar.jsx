import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import logo from "../assets/logo.jpeg";

const MENUS_POR_ROL = {
  cliente: [
    { texto: "Explorar", to: "/explorar-cliente" },
    { texto: "Mis solicitudes", to: "/mis-solicitudes" }
  ],
  oferente: [
    { texto: "Mi panel", to: "/panel-oferente" },
    { texto: "Mi perfil", to: "/perfil-oferente" }
  ]
};

export default function Navbar() {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();

  if (!usuario) return null;

  const destinoHome =
    usuario.rol === "oferente" && !usuario.profesionalId
      ? "/perfil-oferente"
      : usuario.rol === "oferente"
        ? "/panel-oferente"
        : "/explorar-cliente";

  const itemsMenu = MENUS_POR_ROL[usuario.rol] || [];

  function handleLogout() {
    cerrarSesion();
    navigate("/login", { replace: true });
  }

  return (
    <header id="navbarContainer">
      <nav
        id="navbar"
        className="navbar navbar-expand-lg navbar-dark navbar-huellitas"
      >
        <div className="container">
          <Link
            className="navbar-brand fw-bold text-white d-flex align-items-center gap-2"
            to={destinoHome}
          >
            <img
              src={logo}
              alt="Logo Huellitas"
              className="navbar-logo rounded-circle object-fit-cover flex-shrink-0"
            />
            <span>Huellitas</span>
          </Link>

          <button
            className="navbar-toggler"
            type="button"
            data-bs-toggle="collapse"
            data-bs-target="#menu-principal"
            aria-controls="menu-principal"
            aria-expanded="false"
            aria-label="Alternar navegación"
          >
            <span className="navbar-toggler-icon" />
          </button>

          <div className="collapse navbar-collapse" id="menu-principal">
            <ul className="navbar-nav me-auto">
              {itemsMenu.map((item) => (
                <li className="nav-item" key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `nav-link fw-semibold${isActive ? " active" : ""}`
                    }
                  >
                    {item.texto}
                  </NavLink>
                </li>
              ))}
            </ul>

            <span className="navbar-text me-3">
              Hola, {usuario.nombre || ""}{" "}
              <small className="text-white-50">({usuario.rol})</small>
            </span>

            <button
              id="btn-logout"
              type="button"
              className="btn btn-outline-light btn-sm"
              onClick={handleLogout}
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
}