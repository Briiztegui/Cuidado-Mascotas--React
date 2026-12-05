import { createContext, useContext, useState } from "react";
import { authAPI } from "../services/Api";
import { STORAGE_KEYS } from "../services/config";

const AuthContext = createContext(null);

const ROLES_VALIDOS = ["cliente", "oferente"];

const PANEL_POR_ROL = {
  oferente: "/panel-oferente",
  cliente: "/explorar-cliente"
};

const PERFIL_OFERENTE_RUTA = "/perfil-oferente";

function leerUsuarioGuardado() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USUARIO);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && ROLES_VALIDOS.includes(parsed.rol) ? parsed : null;
  } catch {
    return null;
  }
}

function leerTokenGuardado() {
  try {
    const token = STORAGE_KEYS.TOKEN && localStorage.getItem(STORAGE_KEYS.TOKEN);
    return token || leerUsuarioGuardado()?.token || null;
  } catch {
    return null;
  }
}

function normalizarRespuestaAuth(response) {
  const rawUsuario =
    response && (response.usuario || response.data?.usuario || response.data);
  const id = rawUsuario && (rawUsuario.id ?? rawUsuario._id);

  if (!rawUsuario || !id || !ROLES_VALIDOS.includes(rawUsuario.rol)) {
    throw new Error("El servidor devolvió datos de usuario incompletos.");
  }

  const usuarioNormalizado = {
    ...rawUsuario,
    id: String(id),
    _id: String(rawUsuario._id ?? id)
  };

  const token = response.token || rawUsuario.token || null;
  return { usuario: usuarioNormalizado, token };
}

export function obtenerDestinoUsuario(usuario, isNewAccount = false) {
  if (!usuario) return "/login";

  if (usuario.rol === "cliente") {
    return PANEL_POR_ROL.cliente;
  }

  if (usuario.rol === "oferente") {
    if (isNewAccount || !usuario.profesionalId) {
      return PERFIL_OFERENTE_RUTA;
    }
    return PANEL_POR_ROL.oferente;
  }

  return "/login";
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(() => leerUsuarioGuardado());
  const [token, setToken] = useState(() => leerTokenGuardado());

  function persistirSesion(usuarioNormalizado, tokenNuevo) {
    localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(usuarioNormalizado));
    setUsuario(usuarioNormalizado);

    if (tokenNuevo) {
      localStorage.setItem(STORAGE_KEYS.TOKEN, String(tokenNuevo));
      setToken(String(tokenNuevo));
    }
  }

  async function login(credentials) {
    const response = await authAPI.login(credentials);
    const { usuario: usuarioNormalizado, token: tokenNuevo } =
      normalizarRespuestaAuth(response);
    persistirSesion(usuarioNormalizado, tokenNuevo);
    return usuarioNormalizado;
  }

  async function registro(datos) {
    const response = await authAPI.registro(datos);
    const { usuario: usuarioNormalizado, token: tokenNuevo } =
      normalizarRespuestaAuth(response);
    persistirSesion(usuarioNormalizado, tokenNuevo);
    return usuarioNormalizado;
  }

  function actualizarUsuario(parcial) {
    setUsuario((prev) => {
      if (!prev) return prev;
      const actualizado = { ...prev, ...parcial };
      localStorage.setItem(STORAGE_KEYS.USUARIO, JSON.stringify(actualizado));
      return actualizado;
    });
  }

  function cerrarSesion() {
    if (STORAGE_KEYS.TOKEN) {
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
    }
    localStorage.removeItem(STORAGE_KEYS.USUARIO);
    setUsuario(null);
    setToken(null);
  }

  return (
    <AuthContext.Provider
      value={{
        usuario,
        token,
        estaAutenticado: Boolean(usuario),
        login,
        registro,
        actualizarUsuario,
        cerrarSesion
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de un AuthProvider.");
  }
  return ctx;
}