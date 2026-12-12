# AulaLive

Plataforma de clases en vivo (marketplace de profesores y alumnos) para Paraguay.
Moneda PYG (enteros) · Zona horaria America/Asuncion · Comisión 80% profesor / 20% plataforma.

**Stack:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4 · PostgreSQL + Prisma 6 · Argon2id · Node.js 20+.

## Qué incluye

| Módulo | Estado |
|---|---|
| Landing completa, catálogo de profesores con filtros, perfil público, materias, clases grupales, páginas informativas | ✅ |
| Registro/login alumno y profesor, sesiones revocables (JWT + tabla `Session`), roles (Super Admin, Finanzas, Moderador, Profesor, Alumno) | ✅ |
| Agenda: disponibilidad semanal, bloqueos, generación de turnos, retención de 10 min en checkout, **sin doble reserva** (lock transaccional + clave única) | ✅ |
| Pagos: orden de pago → **webhook firmado HMAC e idempotente** confirma la reserva (el retorno del navegador no cuenta) | ✅ (pasarela simulada) |
| Libro contable inmutable de doble partida: pago, 80/20 al completar, liberación tras período de seguridad, retiros, reembolsos | ✅ |
| Retiros: solicitud del profesor → revisión → aprobación → registro de transferencia con evidencia → pagado | ✅ (comprobante como texto) |
| Aula virtual: video/audio WebRTC P2P, compartir pantalla, permisos del profesor, asistencia, finalizar clase, diseño adaptado a celular | ✅ |
| Pizarra: seleccionar y mover, lápiz, resaltador, **texto con el teclado** (normal / fórmula / código, tamaños, negrita, símbolos), borrar objeto, goma de trazo, línea, flecha, rectángulo, círculo, triángulo, relleno, colores, imágenes (botón, pegar o arrastrar), **deshacer/rehacer**, eliminar selección, **limpiar todo** (se puede deshacer), páginas que el alumno sigue, fondos, descargar PNG, pantalla completa, atajos de teclado | ✅ |
| Chat: fotos, videos, audios, **notas de voz**, PDF y documentos (máx. 50 MB, arrastrar o pegar), emojis, responder, reacciones, eliminar, enlaces, "escribiendo…", no leídos, pestaña Archivos | ✅ |
| Panel alumno, panel profesor, panel Super Admin (dashboard, usuarios, profesores, reservas, pagos/libro, retiros, materias, configuración, auditoría) | ✅ |
| Notificaciones internas y auditoría | ✅ |

**Pendiente para producción** (fases siguientes de la especificación): integrar la pasarela real (QR/tarjeta) en `src/lib/payments.ts` (hasta entonces `PAYMENTS_SANDBOX="true"` muestra los botones de pago simulado; **en producción debe ser "false"**); LiveKit + servidor TURN para video en grupos grandes y redes restrictivas (hoy es P2P con STUN); envío de correos; comprobantes de retiro como archivo; tareas y evaluaciones; Redis para rate‑limit si se usan varias instancias; trigger en PostgreSQL que impida UPDATE/DELETE en `LedgerEntry`.

## Ejecutar en local (Windows)

Este proyecto usa un PostgreSQL propio en `.pgdata` (puerto **5544**), separado del PostgreSQL instalado en el equipo.

```powershell
# 1. Iniciar la base de datos del proyecto (una vez por reinicio del equipo)
& "C:\Program Files\PostgreSQL\17\bin\pg_ctl.exe" -D .pgdata -o "-p 5544 -h 127.0.0.1" -l .pglog\server.log start

# 2. Servidor de desarrollo
npm run dev
```

Abrir http://localhost:3000 · Para recargar datos de prueba: `npm run db:seed`.

**Cuentas de prueba** (contraseña `AulaLive2026!`): `maria@demo.com.py` (alumno), `carlos@demo.com.py` (profesor), `admin@aulalive.com.py` (super admin), `finanzas@aulalive.com.py` (finanzas), `soporte@aulalive.com.py` (moderador). El seed crea una clase "en vivo ahora" de Carlos con María.

**Probar el aula en vivo con dos personas:** `npm run demo:clase` crea una clase pagada que empieza ahora (María ↔ Carlos; o `npm run demo:clase -- alumno@x profe@y`). Abrí el alumno en un navegador y el profesor en otro (o en una ventana de incógnito); ambos ven **Entrar al aula** en su panel. Desde otro dispositivo de la red, cámara y micrófono requieren HTTPS.

**Probar desde el celular (misma red Wi‑Fi):**

```powershell
npm run lan:build   # compila la versión de producción y la sirve por HTTPS
npm run lan         # (las veces siguientes, sin recompilar)
```

Abrí en el celular la dirección que muestra (por ejemplo `https://192.168.51.55:3443`) y aceptá el aviso de certificado (Avanzado → Continuar). Si no abre, permití Node.js en el Firewall de Windows para redes privadas.

## Despliegue en CD Cloud (cd.com.py)

1. **Crear la aplicación** en *Sitios y aplicaciones → Crear aplicación*, tipo **Node.js 22 (Debian) · vinext / wrangler / Next** (no "Static": AulaLive es una app de servidor). Si el dominio ya está usado por otra aplicación, primero eliminá esa.
2. **Variables de entorno** (pestaña *Variables de entorno*):

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | `postgresql://USUARIO:CLAVE@HOST:5432/BASE?schema=public` con los datos de la base PostgreSQL del panel |
   | `AUTH_SECRET` | secreto nuevo de 64 caracteres |
   | `PAYMENT_WEBHOOK_SECRET` | otro secreto nuevo |
   | `APP_URL` | `https://aulalive.cd.com.py` |
   | `CLASSROOM_ANY_TIME` | `false` |
   | `PAYMENTS_SANDBOX` | `true` solo para la demo; `false` con la pasarela real |
   | `UPLOAD_DIR` | `storage/uploads` (la plataforma conserva `storage` entre despliegues) |

   Secretos: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
3. **Despliegue Git**: repositorio `https://github.com/diclar747/aulalive`, rama `main` → *Guardar y desplegar*. La plataforma ejecuta `npm install`, `npm run build` (genera Prisma y compila) y `npm start` (aplica las migraciones y arranca en el puerto `PORT`).
4. **Datos de prueba** (opcional, borra todo): en la *Consola* del sitio, `npm run db:seed`. Sin datos de prueba, registrá una cuenta y hacela Super Admin desde *Adminer*: `UPDATE "User" SET role='SUPER_ADMIN' WHERE email='tu@correo';`.

## Despliegue en servidor (Linux)

Requisitos: Ubuntu/Debian con Node.js 20+, PostgreSQL 14+, Nginx y un dominio apuntando al servidor. **HTTPS es obligatorio**: sin él, el navegador no permite cámara, micrófono ni compartir pantalla.

Los archivos de servidor están en [`deploy/`](deploy): servicio systemd, configuración de Nginx, script de actualización y script de respaldo.

### 1. Primera instalación

```bash
# Usuario y carpetas
sudo adduser --system --group --home /opt/aulalive aulalive
sudo mkdir -p /var/lib/aulalive/uploads && sudo chown aulalive:aulalive /var/lib/aulalive/uploads

# Base de datos
sudo -u postgres psql -c "CREATE USER aulalive WITH PASSWORD 'CAMBIAR-ESTA-CLAVE';"
sudo -u postgres psql -c "CREATE DATABASE aulalive OWNER aulalive;"

# Código
sudo -u aulalive git clone https://github.com/diclar747/aulalive.git /opt/aulalive
cd /opt/aulalive
sudo -u aulalive cp .env.example .env
sudo -u aulalive nano .env      # ver la tabla de abajo
sudo -u aulalive npm ci
sudo -u aulalive npx prisma migrate deploy
sudo -u aulalive npm run build

# Servicio + Nginx + HTTPS
sudo cp deploy/aulalive.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now aulalive
sudo cp deploy/nginx-aulalive.conf /etc/nginx/sites-available/aulalive   # cambiar el dominio adentro
sudo ln -s /etc/nginx/sites-available/aulalive /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d aulalive.com.py -d www.aulalive.com.py
```

Valores del `.env` en producción:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | `postgresql://aulalive:CLAVE@127.0.0.1:5432/aulalive?schema=public` |
| `AUTH_SECRET`, `PAYMENT_WEBHOOK_SECRET` | secretos nuevos: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `APP_URL` | `https://tu-dominio.com.py` |
| `CLASSROOM_ANY_TIME` | `"false"` (el aula abre solo en el horario de la clase) |
| `PAYMENTS_SANDBOX` | `"false"` (con `"true"` cualquiera confirma reservas sin pagar) |
| `UPLOAD_DIR` | `/var/lib/aulalive/uploads` (carpeta persistente, fuera del código) |

Primer Super Admin (sin datos demo): registrá una cuenta en el sitio y después
`sudo -u postgres psql aulalive -c "UPDATE \"User\" SET role='SUPER_ADMIN' WHERE email='tu@correo';"`.
Solo para una demo: `npm run db:seed` carga datos de prueba (**borra todo lo que haya**).

### 2. Actualizar con lo último de GitHub

```bash
cd /opt/aulalive && sudo -u aulalive ./deploy/deploy.sh
```

(baja los cambios, instala, migra la base, compila y reinicia; el usuario `aulalive` necesita permiso sudo para `systemctl restart aulalive`, o reinicialo a mano).

### 3. Respaldos

`deploy/backup.sh` guarda la base y los archivos subidos en `/var/backups/aulalive` y borra los de más de 14 días. Programalo con cron: `0 3 * * * /opt/aulalive/deploy/backup.sh`.

### Antes de abrir al público

- Verificá la zona horaria de Node (Paraguay es UTC‑3 fijo desde 2024): `node -e "console.log(new Intl.DateTimeFormat('en',{timeZone:'America/Asuncion',timeZoneName:'longOffset'}).format(new Date('2027-06-01')))"` debe mostrar `GMT-03:00`.
- Una sola instancia de la app (el límite de intentos de login vive en memoria).
- Integrar la pasarela de pago real antes de poner `PAYMENTS_SANDBOX="false"` con cobros reales.
- Para clases con muchos participantes o redes que bloquean conexiones directas, sumar un servidor TURN (p. ej. coturn) y configurar `NEXT_PUBLIC_STUN_URL`.

## Diseño e imágenes

- Marca: azul profundo `#2639cc` + coral `#ff5f3a`, tipografía Plus Jakarta Sans. Los colores están en `src/app/globals.css` (`@theme`) y se aplican a todo el sistema.
- Logo: `LogoMark` en `src/components/ui.tsx`; ícono del navegador en `src/app/icon.svg`, `favicon.ico` y `apple-icon.png`.
- Fotos de la landing y materias: `src/assets/photos/` (Unsplash, licencia gratuita de uso comercial, sin atribución obligatoria). Se optimizan solas con `next/image`.
- Fotos de perfil de los usuarios de demo: `public/avatars/` (Unsplash). Los profesores suben la suya desde **Mi perfil** (se recorta a 480×480 y se guarda en `UPLOAD_DIR/avatars`, sin metadatos).
- En producción, reemplazá las fotos de demo por fotos reales de profesores y alumnos con su autorización.

## Estructura

- `prisma/schema.prisma` — modelo de datos completo · `prisma/seed.ts` — datos de prueba
- `src/lib/` — reglas de negocio: `bookings.ts` (agenda/reservas), `payments.ts` (webhook), `ledger.ts` (libro 80/20), `classroom.ts` (acceso al aula), `auth.ts`
- `src/app/(site)/` — sitio público · `src/app/panel/` — paneles · `src/app/aula/` — aula virtual
- `src/app/api/v1/` — API REST: `payments/webhook`, `payments/{id}`, `classrooms/{id}/sync`, `classrooms/{id}/events`, `classrooms/{id}/files` (subida), `files/{id}` (descarga con control de acceso y Range)
- `src/components/classroom/` — aula: `classroom.tsx`, `whiteboard.tsx`, `chat.tsx` · `src/lib/storage.ts` — archivos en disco
- `src/app/actions/` — server actions (cada una valida rol y propiedad en el backend)
