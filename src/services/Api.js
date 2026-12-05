import { CONFIG, STORAGE_KEYS } from "./config.js";

function construirUrl(endpoint) {
  const base = String(CONFIG.API_URL || "http://localhost:3000/api").replace(
    /\/+$/,
    ""
  );
  const ruta = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return `${base}${ruta}`;
}

function normalizarQuery(queryString = "") {
  if (!queryString) return "";
  const limpia = String(queryString).trim().replace(/^\?/, "");
  return limpia ? `?${limpia}` : "";
}

async function peticionApi(endpoint, opciones = {}) {
  const url = construirUrl(endpoint);
  const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
  const esRutaAuth = endpoint.startsWith("/auth/");

  const headers = {
    "Content-Type": "application/json",
    ...(token && !esRutaAuth ? { Authorization: `Bearer ${token}` } : {}),
    ...(opciones.headers || {})
  };

  let respuesta;
  try {
    respuesta = await fetch(url, {
      ...opciones,
      headers
    });
  } catch {
    throw new Error(
      "No se pudo conectar con el servidor. Verificá que el backend esté encendido."
    );
  }

  const datos = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    if (respuesta.status === 401 && !esRutaAuth) {
      localStorage.removeItem(STORAGE_KEYS.TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USUARIO);
    }
    throw new Error(
      datos.error || datos.mensaje || `Error HTTP ${respuesta.status}`
    );
  }

  return datos;
}

export const authAPI = {
  registro: (payload) =>
    peticionApi("/auth/registro", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  login: (payload) =>
    peticionApi("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    })
};

export const profesionalesAPI = {
  guardarPerfil: (payload) =>
    peticionApi("/profesionales", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  crearOActualizar: (payload) =>
    peticionApi("/profesionales", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  obtenerPorId: (id) => peticionApi(`/profesionales/${id}`),
  listar: (queryString = "") =>
    peticionApi(`/profesionales${normalizarQuery(queryString)}`)
};

export const serviciosAPI = {
  listar: (queryString = "") =>
    peticionApi(`/servicios${normalizarQuery(queryString)}`),
  crear: (payload) =>
    peticionApi("/servicios", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  actualizar: (id, datos) =>
    peticionApi(`/servicios/${id}`, {
      method: "PUT",
      body: JSON.stringify(datos)
    }),
  actualizarDisponibilidad: (id, payload) =>
    peticionApi(`/servicios/${id}/disponibilidad`, {
      method: "PUT",
      body: JSON.stringify(payload)
    }),
  eliminar: (id) =>
    peticionApi(`/servicios/${id}`, {
      method: "DELETE"
    })
};

export const solicitudesAPI = {
  crear: (payload) =>
    peticionApi("/solicitudes", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  listarPorCliente: (clienteId) =>
    peticionApi(`/solicitudes/cliente/${clienteId}`),
  listarPorProfesional: (profesionalId) =>
    peticionApi(`/solicitudes/profesional/${profesionalId}`),
  cambiarEstado: (id, estado) =>
    peticionApi(`/solicitudes/${id}/estado`, {
      method: "PUT",
      body: JSON.stringify({ estado })
    })
};

export const resenasAPI = {
  crear: (payload) =>
    peticionApi("/resenas", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  listarPorProfesional: (profesionalId) =>
    peticionApi(`/resenas/profesional/${profesionalId}`)
};

export const estadisticasAPI = {
  profesional: (id) => peticionApi(`/estadisticas/profesional/${id}`),
  obtenerPorProfesional: (id) => peticionApi(`/estadisticas/profesional/${id}`)
};