const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
const USER_STORAGE_KEY = 'cuidado_mascotas_usuario'
const TOKEN_STORAGE_KEY = 'cuidado_mascotas_token'

async function authenticate(endpoint, payload) {
  const response = await fetch(`${API_URL}/auth/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(result.error || result.mensaje || `Error HTTP ${response.status}`)
  }

  return result
}

function saveUser(response) {
  const user =
    response?.usuario ||
    response?.user ||
    response?.data?.usuario ||
    response?.data?.user ||
    response?.data

  const id = user?.id ?? user?._id
  const rol = typeof user?.rol === 'string' ? user.rol.toLowerCase() : user?.rol

  if (!user || !id || !['cliente', 'oferente'].includes(rol)) {
    throw new Error('El servidor devolvió datos de usuario incompletos.')
  }

  const normalizedUser = {
    ...user,
    rol,
    id: String(id),
    _id: String(user._id ?? id),
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(normalizedUser))

  const token = response?.token || user.token
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, String(token))

  return normalizedUser
}

function getRedirectPath(user, isNewAccount = false) {
  if (user.rol === 'cliente') return '/explorar-cliente'

  if (user.rol === 'oferente') {
    return isNewAccount || !user.profesionalId
      ? '/perfil-oferente'
      : '/panel-oferente'
  }

  throw new Error('El servidor devolvió un rol de usuario no válido.')
}

export async function loginUser(credentials) {
  const response = await authenticate('login', credentials)
  return getRedirectPath(saveUser(response))
}

export async function registerUser(userData) {
  const response = await authenticate('registro', userData)
  return getRedirectPath(saveUser(response), true)
}