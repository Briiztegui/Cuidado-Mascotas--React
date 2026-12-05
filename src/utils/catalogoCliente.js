import { CONFIG, STORAGE_KEYS } from "../services/config.js";

export function construirQueryString(paramsObj) {
  const params = new URLSearchParams();

  Object.entries(paramsObj).forEach(([clave, valor]) => {
    if (valor !== "") {
      params.append(clave, valor);
    }
  });

  const query = params.toString();
  return query ? `?${query}` : "";
}

export function obtenerApiRoot() {
  const base =
    CONFIG?.API_URL ||
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) ||
    "http://localhost:3000/api";
  const limpia = String(base).replace(/\/+$/, "");
  return limpia.endsWith("/api") ? limpia : `${limpia}/api`;
}

async function fetchJson(url) {
  const respuesta = await fetch(url);

  if (!respuesta.ok) {
    throw new Error(`Error HTTP ${respuesta.status} al consultar ${url}`);
  }

  return await respuesta.json();
}

export async function obtenerDatosCatalogo(filtros) {
  const apiRoot = obtenerApiRoot();

  const queryServicios = construirQueryString({
    precioMax: filtros.precioMax,
    estrellasMin: filtros.estrellasMin
  });

  const queryProfesionales = construirQueryString({
    zona: filtros.zona,
    disponibilidad: filtros.disponibilidad
  });

  const [serviciosData, profesionalesData] = await Promise.all([
    fetchJson(`${apiRoot}/servicios${queryServicios}`),
    fetchJson(`${apiRoot}/profesionales${queryProfesionales}`)
  ]);

  const servicios = Array.isArray(serviciosData)
    ? serviciosData
    : serviciosData.servicios || serviciosData.data || [];

  const profesionales = Array.isArray(profesionalesData)
    ? profesionalesData
    : profesionalesData.profesionales || profesionalesData.data || [];

  return { servicios, profesionales };
}

export function normalizarTexto(texto) {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function esCategoriaGuarderiaOCuidado(categoriaNormalizada) {
  return (
    categoriaNormalizada.includes("guarder") ||
    categoriaNormalizada.includes("cuidad") ||
    categoriaNormalizada.includes("hosped")
  );
}

export function coincideCategoria(categoriaItem, filtroCategoria) {
  const itemCat = normalizarTexto(categoriaItem);
  const filtroCat = normalizarTexto(filtroCategoria);

  if (!filtroCat) return true;
  if (
    itemCat === filtroCat ||
    itemCat.includes(filtroCat) ||
    filtroCat.includes(itemCat)
  ) {
    return true;
  }

  if (
    esCategoriaGuarderiaOCuidado(itemCat) &&
    esCategoriaGuarderiaOCuidado(filtroCat)
  ) {
    return true;
  }

  return false;
}

function obtenerIdReferencia(ref) {
  if (!ref) return "";
  if (typeof ref === "string") return ref;
  return String(ref._id || ref.id || "");
}

function obtenerNombreUsuarioSesionSiCoincide(idUsuarioRef) {
  if (!idUsuarioRef || !STORAGE_KEYS?.USUARIO) return "";

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USUARIO);
    const u = raw ? JSON.parse(raw) : null;
    if (!u) return "";

    const idsSesion = [u._id, u.id].filter(Boolean).map(String);
    if (idsSesion.includes(String(idUsuarioRef))) {
      return u.nombre || "";
    }
  } catch {
    // Ignorar JSON inválido en sesión
  }

  return "";
}

export function normalizarListaDisponibilidad(valor) {
  if (!valor) return [];

  if (Array.isArray(valor)) {
    return valor
      .flatMap((item) => {
        if (item && typeof item === "object") {
          const dia = item.dia || item.day || "";
          const franja = item.franja || item.turno || item.horario || "";
          return [dia && franja ? `${dia} - ${franja}` : dia || franja];
        }
        return [String(item)];
      })
      .map((item) => String(item).trim())
      .filter(Boolean);
  }

  if (typeof valor === "object") {
    return Object.entries(valor)
      .filter(([, v]) => Boolean(v))
      .map(([k, v]) => (typeof v === "string" ? `${k} - ${v}` : String(k)))
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof valor === "string" && valor.trim()) {
    return valor
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

export function obtenerIconoCategoria(categoria) {
  const cat = normalizarTexto(categoria);
  if (cat.includes("paseo")) return "bi-geo-alt-fill";
  if (esCategoriaGuarderiaOCuidado(cat)) return "bi-house-heart-fill";
  if (cat.includes("peluquer") || cat.includes("bano")) return "bi-scissors";
  if (cat.includes("veterin") || cat.includes("salud"))
    return "bi-heart-pulse-fill";
  return "bi-paw-fill";
}

export function combinarYFiltrarCatalogo(servicios, profesionales, filtros) {
  const mapaProfesionalesPorId = new Map();
  const mapaProfesionalesPorUsuario = new Map();

  profesionales.forEach((prof) => {
    const idProf = String(prof._id || prof.id || "");
    if (idProf) mapaProfesionalesPorId.set(idProf, prof);

    const idUsr = obtenerIdReferencia(prof.usuario);
    if (idUsr) mapaProfesionalesPorUsuario.set(idUsr, prof);
  });

  const catalogo = servicios.map((srv) => {
    const idRefProf = obtenerIdReferencia(srv.profesional);
    const idRefUsr = obtenerIdReferencia(srv.usuario);

    let profObj =
      srv.profesional && typeof srv.profesional === "object"
        ? srv.profesional
        : mapaProfesionalesPorId.get(idRefProf) ||
          mapaProfesionalesPorUsuario.get(idRefProf) ||
          mapaProfesionalesPorUsuario.get(idRefUsr) ||
          {};

    if (!profObj._id && idRefProf && mapaProfesionalesPorId.has(idRefProf)) {
      profObj = mapaProfesionalesPorId.get(idRefProf);
    }

    const profCompleto =
      mapaProfesionalesPorId.get(
        String(profObj._id || profObj.id || idRefProf || "")
      ) ||
      mapaProfesionalesPorUsuario.get(
        String(obtenerIdReferencia(profObj.usuario) || idRefUsr || "")
      ) ||
      null;

    const idUsuarioDelProf = obtenerIdReferencia(profObj.usuario) || idRefUsr;
    const nombreDesdeUsuarioObj =
      typeof profObj.usuario === "object" && profObj.usuario !== null
        ? profObj.usuario.nombre || profObj.usuario.name
        : "";
    const nombreDesdeSesion =
      obtenerNombreUsuarioSesionSiCoincide(idUsuarioDelProf);

    const nombreProfesional =
      nombreDesdeUsuarioObj ||
      profObj.nombre ||
      profCompleto?.nombre ||
      srv.nombreProfesional ||
      nombreDesdeSesion ||
      "Profesional";

    const diasDirectos = normalizarListaDisponibilidad(
      srv.diasDisponibles ??
        srv.dias ??
        srv.horariosDisponibles ??
        srv.franjasDisponibles
    );
    const franjasServicio = normalizarListaDisponibilidad(
      srv.disponibilidadSemanal ?? srv.disponibilidad
    );
    const franjasProfesional = normalizarListaDisponibilidad(
      profObj.disponibilidadSemanal ??
        profObj.disponibilidad ??
        profCompleto?.disponibilidadSemanal ??
        profCompleto?.disponibilidad
    );

    const disponibilidadServicio =
      diasDirectos.length > 0
        ? diasDirectos
        : franjasServicio.length > 0
          ? franjasServicio
          : franjasProfesional;

    const diasDisponiblesParaModal =
      diasDirectos.length > 0 ? diasDirectos : disponibilidadServicio;

    const zona = profObj.zona || profCompleto?.zona || srv.zona || "";
    const foto =
      profObj.foto ||
      profObj.fotoPerfil ||
      profObj.imagen ||
      profCompleto?.foto ||
      profCompleto?.fotoPerfil ||
      profCompleto?.imagen ||
      srv.foto ||
      "";

    return {
      id: srv._id || srv.id || "",
      profesionalId: profObj._id || profObj.id || idRefProf || "",
      nombreServicio: srv.nombre || "Servicio sin nombre",
      descripcion: srv.descripcion || "",
      precio: Number(srv.precio ?? 0),
      categoria: srv.categoria || "",
      nombreProfesional,
      foto,
      zona,
      disponibilidadServicio,
      calificacionPromedio: Number(
        profObj.calificacionPromedio ??
          profCompleto?.calificacionPromedio ??
          srv.calificacionPromedio ??
          0
      ),
      diasDisponibles: diasDisponiblesParaModal,
      fechasBloqueadas: Array.isArray(srv.fechasBloqueadas)
        ? srv.fechasBloqueadas
        : []
    };
  });

  return catalogo.filter((item) => {
    if (filtros.busqueda) {
      const texto = normalizarTexto(filtros.busqueda);
      const categoriaNormalizada = normalizarTexto(item.categoria);
      const coincideTexto =
        normalizarTexto(item.nombreServicio).includes(texto) ||
        normalizarTexto(item.descripcion).includes(texto) ||
        normalizarTexto(item.nombreProfesional).includes(texto) ||
        normalizarTexto(item.zona).includes(texto) ||
        categoriaNormalizada.includes(texto) ||
        (esCategoriaGuarderiaOCuidado(texto) &&
          esCategoriaGuarderiaOCuidado(categoriaNormalizada));

      if (!coincideTexto) return false;
    }

    if (
      filtros.categoria &&
      !coincideCategoria(item.categoria, filtros.categoria)
    ) {
      return false;
    }

    if (filtros.precioMax !== "" && item.precio > Number(filtros.precioMax)) {
      return false;
    }

    if (
      filtros.estrellasMin !== "" &&
      item.calificacionPromedio < Number(filtros.estrellasMin)
    ) {
      return false;
    }

    if (
      filtros.zona &&
      !normalizarTexto(item.zona).includes(normalizarTexto(filtros.zona))
    ) {
      return false;
    }

    if (filtros.disponibilidad) {
      const dispFiltro = normalizarTexto(filtros.disponibilidad);
      const coincide = item.disponibilidadServicio.some((franja) =>
        normalizarTexto(franja).includes(dispFiltro)
      );
      if (!coincide) return false;
    }

    return true;
  });
}