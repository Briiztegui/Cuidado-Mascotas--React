# 🐾 Huellitas — Plataforma de Cuidado de Mascotas (React)

Aplicación web migrada a **React + Vite** para conectar dueños de mascotas (**Clientes**) con cuidadores y prestadores de servicios (**Oferentes**). El proyecto mantiene toda la funcionalidad original de la aplicación en una arquitectura modular basada en componentes, rutas protegidas por rol y consumo de API REST.

---

## 🚀 Tecnologías Utilizadas

* **Frontend:** React, React Router DOM, Vite
* **Estilos e Íconos:** CSS personalizado (`estilo.css`, `auth.css`, `index.css`), Bootstrap, Bootstrap Icons
* **Backend:** Node.js, Express
* **Control de Versiones:** Git & GitHub
---

## ⚙️ Requisitos Previos

Antes de ejecutar el proyecto, asegurate de tener instalado en tu computadora:

* [Node.js](https://nodejs.org/) (v18 o superior recomendado)
* [Git](https://git-scm.com/)

---

## 🛠️ Instalación y Ejecución Local

El proyecto cuenta con dos partes: el **Frontend (React)** en la carpeta raíz y el **Backend (Express)** dentro de la carpeta `Backend/`.

### 1. Clonar el repositorio

```bash
git clone https://github.com/Briiztegui/Cuidado-Mascotas--React.git
cd Cuidado-Mascotas--React
```

### 2. Levantar el Backend

Abrí una terminal, ingresá a la carpeta `Backend`, instalá sus dependencias e iniciá el servidor:

```bash
cd Backend
npm install
```
Para conectar el backend con la base de datos MongoDB del proyecto, creá un archivo llamado `.env` dentro de la carpeta `Backend`, tomando como base `Backend/.env.example`, luego en `.env` copie y pegue lo siguiente:

```bash
PORT=3000
MONGODB_URI=mongodb+srv://admin_mascotas:cuidadoMascotas@cluster0.evzw4e3.mongodb.net/
```
Levantá el servidor en modo desarrollo dentro de la carpeta `Backend`:

```bash
npm run dev
```
En la consola deberías ver: 
Servidor corriendo en http://localhost:3000
Conectado a MongoDB

### 3. Levantar el Frontend (React)

En otra terminal, ubicado en la **carpeta raíz** del proyecto (`Cuidado-Mascotas--React`), instalá las dependencias e iniciá Vite:

```bash
npm install
npm run dev
```

Una vez iniciado, abrí en tu navegador la URL local que indica Vite en consola (habitualmente `http://localhost:5173`).
