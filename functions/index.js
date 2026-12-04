/**
 * FUNCIÓN OPCIONAL — solo necesaria si quieres la opción "Cargar ficha
 * escaneada (lectura automática con IA)" dentro de la app.
 *
 * Qué hace: recibe una imagen (foto de una ficha llenada a mano) desde la
 * app web, la envía a la API de Anthropic (Claude) pidiendo que devuelva
 * los datos en JSON, y reenvía ese JSON de vuelta a la app para
 * pre-llenar el formulario de registro.
 *
 * Requiere:
 *  1. Una cuenta y API key de Anthropic (https://console.anthropic.com) —
 *     esto es un servicio de pago aparte de Firebase, con su propia
 *     facturación por uso.
 *  2. El plan "Blaze" (pago por uso) de Firebase, porque las Cloud
 *     Functions con llamadas salientes a internet requieren ese plan
 *     (Firebase tiene una capa gratuita generosa dentro de Blaze).
 *
 * Configurar la API key como secreto (una sola vez):
 *   firebase functions:secrets:set ANTHROPIC_API_KEY
 *
 * Desplegar solo esta función:
 *   firebase deploy --only functions:scanFicha
 *
 * Luego copia la URL que imprime el despliegue en AI_SCAN_ENDPOINT dentro
 * de public/index.html y vuelve a desplegar el hosting.
 *
 * Revisa en https://docs.anthropic.com/en/docs/about-claude/models cuál es
 * el identificador de modelo vigente antes de usar esto en producción —
 * el valor de ANTHROPIC_MODEL de abajo puede quedar desactualizado.
 */
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');

admin.initializeApp();
// scanFicha es OPCIONAL y queda desactivada por defecto, para que desplegar las demás
// funciones no exija Secret Manager ni la API key de Anthropic. Para activarla, crea
// functions/.env con la línea ENABLE_SCAN_FICHA=true y configura el secreto.
const SCAN_FICHA_ENABLED = process.env.ENABLE_SCAN_FICHA === 'true';
const ANTHROPIC_API_KEY = SCAN_FICHA_ENABLED ? defineSecret('ANTHROPIC_API_KEY') : null;
const ANTHROPIC_MODEL = 'claude-sonnet-4-5'; // revisa la doc de Anthropic por si cambió

if (SCAN_FICHA_ENABLED) {
  exports.scanFicha = onRequest(
    { secrets: [ANTHROPIC_API_KEY], cors: true, region: 'us-central1' },
    async (req, res) => {
      if (req.method !== 'POST') {
        res.status(405).json({ error: 'Método no permitido' });
        return;
      }
      try {
        // Solo acepta llamadas de usuarios ya autenticados en la app.
        const authHeader = req.headers.authorization || '';
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        if (!idToken) {
          res.status(401).json({ error: 'Falta el token de autenticación' });
          return;
        }
        await admin.auth().verifyIdToken(idToken);

        const { prompt, imageBase64, mediaType } = req.body || {};
        if (!prompt || !imageBase64) {
          res.status(400).json({ error: 'Falta "prompt" o "imageBase64" en el cuerpo de la solicitud' });
          return;
        }

        const anthropicResp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': ANTHROPIC_API_KEY.value(),
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: ANTHROPIC_MODEL,
            max_tokens: 2000,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'image', source: { type: 'base64', media_type: mediaType || 'image/jpeg', data: imageBase64 } },
                  { type: 'text', text: prompt },
                ],
              },
            ],
          }),
        });

        const data = await anthropicResp.json();
        if (!anthropicResp.ok) {
          console.error('Anthropic API error', data);
          res.status(502).json({ error: 'Error de la API de Anthropic', detail: data });
          return;
        }

        const text = (data.content || []).map((b) => b.text || '').join('');
        let parsed;
        try {
          const match = text.match(/\{[\s\S]*\}/);
          parsed = JSON.parse(match ? match[0] : text);
        } catch (e) {
          res.status(502).json({ error: 'La IA no devolvió un JSON válido', raw: text });
          return;
        }
        res.json(parsed);
      } catch (err) {
        console.error(err);
        res.status(500).json({ error: String((err && err.message) || err) });
      }
    }
  );
}

/* =========================================================================
 * GESTIÓN SEGURA DE CONTRASEÑAS (reemplaza a public/js/core/firebase/admin-service.js)
 *
 * Antes, el navegador tenía la llave privada de la cuenta de servicio y hablaba
 * directo con Google. Ahora la llave nunca sale del servidor: estas funciones
 * usan las credenciales propias de Cloud Functions (firebase-admin).
 *
 *  - adminResetUserPassword : un ADMIN asigna una nueva contraseña a un usuario.
 *  - requestPasswordReset   : "¿Olvidaste tu contraseña?" → genera el código de
 *                             5 dígitos EN EL SERVIDOR y lo envía por correo.
 *  - confirmPasswordReset   : valida el código y cambia la contraseña.
 *
 * Los códigos se guardan cifrados (hash) en la colección "restablecimientosClave",
 * que el navegador NO puede leer ni escribir (las reglas actuales la bloquean por
 * defecto: no hace falta cambiar firestore.rules).
 *
 * Desplegar solo estas funciones (no requiere la API key de scanFicha):
 *   firebase deploy --only functions:adminResetUserPassword,functions:requestPasswordReset,functions:confirmPasswordReset
 * ========================================================================= */
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const crypto = require('crypto');

const REGION = 'us-central1';
// Mismo webhook de Google Apps Script que usa la app (public/js/core/firebase/config.js)
const EMAIL_WEBHOOK_URL = process.env.AGEBRE_EMAIL_WEBHOOK_URL
  || 'https://script.google.com/macros/s/AKfycbwNd_fX-e2evBYmB5PmbXtq7bB8-HyDEWUjUT2ROoH35KqWvGgCSApHxKdWVGLx3Zs/exec';
const APP_URL = 'https://sistematizacion-fichas.web.app';
const RESET_COLLECTION = 'restablecimientosClave';
const CODE_TTL_MS = 15 * 60 * 1000;   // 15 minutos
const RESEND_WAIT_MS = 60 * 1000;     // 1 solicitud por minuto por correo
const MAX_ATTEMPTS = 3;

function _normEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'El correo del usuario no es válido.');
  }
  return email;
}

function _checkPassword(pwd) {
  if (typeof pwd !== 'string' || pwd.length < 6) {
    throw new HttpsError('invalid-argument', 'La nueva contraseña debe tener al menos 6 caracteres.');
  }
  if (pwd.length > 128) {
    throw new HttpsError('invalid-argument', 'La contraseña es demasiado larga.');
  }
}

function _sha256(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function _escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function _getUserByEmailOrNull(email) {
  try {
    return await admin.auth().getUserByEmail(email);
  } catch (err) {
    if (err && err.code === 'auth/user-not-found') return null;
    throw err;
  }
}

async function _assertAdmin(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const snap = await admin.firestore().doc(`roles/${request.auth.uid}`).get();
  const data = snap.exists ? snap.data() : null;
  // Mismo criterio que isAdmin() en firestore.rules
  if (!data || data.role !== 'admin') {
    throw new HttpsError('permission-denied', 'Solo un administrador puede restablecer contraseñas de otros usuarios.');
  }
}

async function _sendResetEmail({ to, nombre, code, oobLink }) {
  const url = EMAIL_WEBHOOK_URL;
  if (!url) return false;
  const title = 'Recuperación de Contraseña Institucional';
  const codeBox = `
    <div style="background:#F8FAFC;border:2px dashed #2563EB;border-radius:10px;padding:12px 24px;text-align:center;margin:16px 0;">
      <span style="font-family:monospace;font-size:28px;font-weight:800;letter-spacing:6px;color:#12294D;display:block;">${code}</span>
      <span style="display:block;font-size:11px;color:#64748B;font-weight:600;margin-top:4px;">CÓDIGO DE CONFIRMACIÓN (15 MINUTOS)</span>
    </div>`;
  const message = oobLink
    ? `Has solicitado restablecer tu contraseña para ingresar a la plataforma de <strong>Sistematización de Fichas de Monitoreo 2026</strong> de la UGEL 03.<br><br>
       <strong>Opción 1 (Recomendada):</strong> Haz clic en el botón azul para definir tu nueva clave.<br><br>
       <strong>Opción 2:</strong> Ingresa este código de 5 dígitos en la pantalla de recuperación:${codeBox}`
    : `Has solicitado restablecer tu contraseña. Ingresa este código de 5 dígitos en la pantalla de recuperación para asignar tu nueva clave:${codeBox}`;
  const actionUrl = oobLink || APP_URL;
  const actionText = oobLink ? 'Restablecer mi Contraseña' : 'Acceder a la Plataforma';
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;padding:24px;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #E2E8F0;">
    <tr><td style="background:#12294D;padding:26px 30px;text-align:center;">
      <span style="display:inline-block;color:#E0A526;font-size:18px;font-weight:bold;letter-spacing:1px;">UGEL 03 • AGEBRE</span>
      <h1 style="color:#FFFFFF;font-size:17px;margin:8px 0 0;font-weight:600;">Sistematización de Fichas de Monitoreo 2026</h1>
    </td></tr>
    <tr><td style="padding:32px 30px 24px;">
      <p style="font-size:14px;color:#475569;margin:0 0 10px;">Estimado(a) ${_escHtml(nombre)}:</p>
      <h2 style="font-size:19px;color:#0B1B36;margin:0 0 12px;font-weight:700;">${title}</h2>
      <div style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 20px;">${message}</div>
      <div style="text-align:center;margin:28px 0;">
        <a href="${_escHtml(actionUrl)}" style="background:#2563EB;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 28px;border-radius:6px;display:inline-block;">${actionText}</a>
      </div>
      <div style="background:#EFF6FF;border-left:4px solid #2563EB;padding:12px 16px;border-radius:4px;margin-top:20px;">
        <p style="margin:0;font-size:12px;color:#1E40AF;line-height:1.45;">🔒 <strong>Aviso de Seguridad:</strong> Si tú no solicitaste este cambio, comunícate de inmediato con la Coordinación de AGEBRE UGEL 03.</p>
      </div>
    </td></tr>
    <tr><td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 30px;text-align:center;">
      <p style="margin:0;font-size:11.5px;color:#94A3B8;line-height:1.4;">Área de Gestión de la Educación Básica Regular y Especial (AGEBRE)<br>Unidad de Gestión Educativa Local N° 03 – DRELM - MINEDU</p>
    </td></tr>
  </table>
</body></html>`;
  const text = `UGEL 03 • AGEBRE - ${title}\n\nTu código de 5 dígitos es: ${code} (vence en 15 minutos).\n${oobLink ? 'También puedes usar este enlace: ' + oobLink + '\n' : ''}\nSi tú no solicitaste este cambio, comunícate con la Coordinación de AGEBRE UGEL 03.`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ to, nombre, subject: 'Restablecer contraseña de acceso - AGEBRE UGEL 03', html, text, tipo: 'NOTIFICACION_SEGURIDAD' }),
    redirect: 'follow',
  });
  return resp.ok || (resp.status >= 300 && resp.status < 400);
}

/** Un ADMIN asigna una nueva contraseña a otro usuario (modal "Restablecer contraseña"). */
exports.adminResetUserPassword = onCall({ region: REGION }, async (request) => {
  await _assertAdmin(request);
  const { email: rawEmail, uid, newPassword } = request.data || {};
  const email = _normEmail(rawEmail);
  _checkPassword(newPassword);

  let user = await _getUserByEmailOrNull(email);
  if (!user && uid) {
    try { user = await admin.auth().getUser(String(uid)); } catch (_) { user = null; }
  }
  if (!user) {
    throw new HttpsError('not-found', `No se encontró una cuenta de acceso registrada en Firebase Authentication para ${email}.`);
  }
  await admin.auth().updateUser(user.uid, { password: newPassword });
  console.info(`Contraseña restablecida por admin ${request.auth.uid} para ${user.uid}`);
  return { ok: true, email: user.email || email, localId: user.uid };
});

/** "¿Olvidaste tu contraseña?": genera el código en el servidor y lo envía por correo. Nunca lo devuelve al navegador. */
exports.requestPasswordReset = onCall({ region: REGION }, async (request) => {
  const email = _normEmail((request.data || {}).email);
  const user = await _getUserByEmailOrNull(email);
  if (!user) {
    throw new HttpsError('not-found', 'No se encontró ninguna cuenta registrada en la plataforma con este correo institucional.');
  }

  const ref = admin.firestore().collection(RESET_COLLECTION).doc(_sha256(email));
  const prev = await ref.get();
  const now = Date.now();
  if (prev.exists && prev.data().createdAt && now - prev.data().createdAt < RESEND_WAIT_MS) {
    throw new HttpsError('resource-exhausted', 'Ya enviamos un código hace menos de un minuto. Revisa tu correo o espera un momento.');
  }

  const code = String(crypto.randomInt(10000, 100000)); // 5 dígitos
  const salt = crypto.randomBytes(16).toString('hex');
  await ref.set({
    uid: user.uid,
    codeHash: _sha256(salt + code),
    salt,
    createdAt: now,
    expiresAt: now + CODE_TTL_MS,
    attemptsLeft: MAX_ATTEMPTS,
    estado: 'pendiente',
  });

  let oobLink = null;
  try {
    oobLink = await admin.auth().generatePasswordResetLink(email);
  } catch (err) {
    console.warn('No se pudo generar el enlace oficial de restablecimiento:', err && err.message);
  }

  let nombre = user.displayName || 'Especialista';
  try {
    const rolesSnap = await admin.firestore().collection('roles').where('email', '==', email).limit(1).get();
    if (!rolesSnap.empty) {
      const r = rolesSnap.docs[0].data();
      nombre = String(r.nombre || r.nombresApellidos || r.displayName || nombre).trim() || nombre;
    }
  } catch (_) { /* nombre opcional */ }

  try {
    await _sendResetEmail({ to: email, nombre, code, oobLink });
  } catch (err) {
    console.error('Error al enviar el correo de recuperación:', err);
    throw new HttpsError('unavailable', 'No se pudo enviar el correo de recuperación. Intenta nuevamente en unos minutos.');
  }
  return { ok: true, conEnlace: Boolean(oobLink) };
});

/** Valida el código de 5 dígitos y cambia la contraseña. */
exports.confirmPasswordReset = onCall({ region: REGION }, async (request) => {
  const { email: rawEmail, code, newPassword } = request.data || {};
  const email = _normEmail(rawEmail);
  _checkPassword(newPassword);
  const cleanCode = String(code || '').trim();
  if (!/^\d{5}$/.test(cleanCode)) {
    throw new HttpsError('invalid-argument', 'Por favor ingresa el código de 5 dígitos recibido.');
  }

  const db = admin.firestore();
  const ref = db.collection(RESET_COLLECTION).doc(_sha256(email));

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : null;
    if (!d || d.estado !== 'pendiente') {
      return { error: 'failed-precondition', msg: 'No se encontró una solicitud activa de restablecimiento para este correo. Por favor solicita un nuevo código.' };
    }
    if (Date.now() > d.expiresAt) {
      tx.update(ref, { estado: 'expirado' });
      return { error: 'deadline-exceeded', msg: 'El código ha expirado. Por favor solicita un nuevo código de recuperación.' };
    }
    const a = Buffer.from(_sha256(d.salt + cleanCode), 'hex');
    const b = Buffer.from(String(d.codeHash), 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      const left = Math.max(0, (d.attemptsLeft || MAX_ATTEMPTS) - 1);
      tx.update(ref, { attemptsLeft: left, estado: left <= 0 ? 'bloqueado' : 'pendiente' });
      return left <= 0
        ? { error: 'permission-denied', msg: 'Has superado el número de intentos permitidos. Por favor solicita un nuevo código.' }
        : { error: 'permission-denied', msg: `El código de 5 dígitos es incorrecto. Te quedan ${left} intento(s).` };
    }
    tx.update(ref, { estado: 'completado', completadoEn: Date.now() });
    return { uid: d.uid };
  });

  if (result.error) throw new HttpsError(result.error, result.msg);
  await admin.auth().updateUser(result.uid, { password: newPassword });
  return { ok: true };
});
