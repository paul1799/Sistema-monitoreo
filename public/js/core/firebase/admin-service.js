/* =========================================================================
   admin-service.js — Gestión administrativa de contraseñas (vía Cloud Functions)
   UGEL 03 · Sistema de Monitoreo y Acompañamiento 2026

   SEGURIDAD: este archivo YA NO contiene credenciales. Todas las operaciones
   privilegiadas (cambiar contraseñas, generar y validar códigos) se hacen en
   el servidor, en functions/index.js:
     - adminResetUserPassword  (solo administradores)
     - requestPasswordReset    (genera y envía el código de 5 dígitos)
     - confirmPasswordReset    (valida el código y cambia la contraseña)
   ========================================================================= */

import { getApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-functions.js";

const FUNCTIONS_REGION = 'us-central1';

function _callable(name) {
  return httpsCallable(getFunctions(getApp(), FUNCTIONS_REGION), name);
}

/**
 * Convierte errores de Cloud Functions en mensajes legibles en español.
 * Si el servidor devolvió un mensaje propio (en español) se conserva; si solo
 * trae el código genérico ("internal", "not-found"...) se usa fallbackMsg.
 * Conserva err.code (p. ej. 'functions/not-found').
 */
function _wrapError(err, fallbackMsg) {
  const code = String(err?.code || '');
  const raw = String(err?.message || '').trim();
  const isGeneric = !raw || /^[a-z-]+$/i.test(raw);
  const e = new Error(isGeneric ? fallbackMsg : raw);
  e.code = code;
  e.generic = isGeneric; // true si el servidor no respondió con un mensaje propio (p. ej. función no desplegada)
  e.cause = err;
  return e;
}

/**
 * Un administrador asigna una nueva contraseña a un usuario.
 * El servidor verifica que quien llama tenga role == 'admin' en /roles/{uid}.
 *
 * @param {Object} params
 * @param {string} params.email - Correo del usuario a actualizar
 * @param {string} [params.uid] - UID del usuario si se conoce
 * @param {string} params.newPassword - Nueva contraseña a asignar
 * @returns {Promise<{ ok: boolean, email: string, localId: string }>}
 */
export async function adminDirectResetPassword({ email, uid = null, newPassword }) {
  const targetEmail = (email || '').trim().toLowerCase();
  if (!targetEmail || !targetEmail.includes('@')) {
    throw new Error('El correo del usuario no es válido.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }
  try {
    const res = await _callable('adminResetUserPassword')({ email: targetEmail, uid, newPassword });
    return res.data;
  } catch (err) {
    throw _wrapError(err, 'No se pudo actualizar la contraseña. Verifica que las Cloud Functions estén desplegadas.');
  }
}

/**
 * "¿Olvidaste tu contraseña?": pide al servidor que genere el código de 5 dígitos
 * (y el enlace oficial) y los envíe por correo. El código nunca llega al navegador.
 *
 * @param {string} email
 * @returns {Promise<{ ok: boolean, conEnlace: boolean }>}
 */
export async function requestPasswordResetCode(email) {
  const targetEmail = (email || '').trim().toLowerCase();
  if (!targetEmail || !targetEmail.includes('@')) {
    throw new Error('El correo del usuario no es válido.');
  }
  try {
    const res = await _callable('requestPasswordReset')({ email: targetEmail });
    return res.data;
  } catch (err) {
    throw _wrapError(err, 'No se pudo enviar el correo de recuperación.');
  }
}

/**
 * Valida en el servidor el código de 5 dígitos y asigna la nueva contraseña.
 *
 * @param {Object} params
 * @param {string} params.email
 * @param {string} params.code
 * @param {string} params.newPassword
 * @returns {Promise<{ ok: boolean }>}
 */
export async function confirmPasswordResetCode({ email, code, newPassword }) {
  try {
    const res = await _callable('confirmPasswordReset')({
      email: (email || '').trim().toLowerCase(),
      code: String(code || '').trim(),
      newPassword
    });
    return res.data;
  } catch (err) {
    throw _wrapError(err, 'No se pudo actualizar la contraseña. Revisa el código ingresado.');
  }
}
