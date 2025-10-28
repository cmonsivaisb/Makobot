const MESSAGES = {
  already_has_buro_history:
    "Ya contamos con los datos de tu historial crediticio, no es necesario volver a realizar la consulta por ahora.",
  terms_and_conditions:
    "Te compartimos nuestros Términos y condiciones y uso de medios electrónicos.\nPuedes revisarlos aquí: https://www.mako.mx/terminos-y-condiciones/\n¿Los aceptas?",
  terms_not_accepted:
    "Lo sentimos, si no tenemos tu aceptación de términos y condiciones no podemos continuar con el proceso",
  is_your_name_correct: (userName) =>
    `¿Me podrías confirmar que este es tu nombre completo tal cual aparece en tu INE: ${userName}?`,
  ine_name: `¿Me podrías confirmar tu nombre completo tal cual aparece en tu INE? `,
  company_name: `¿Me podrías confirmar el nombre de la empresa? `,
  no_valid_rfc:
    "El RFC que proporcionaste no es válido. Asegúrate de incluir 12 o 13 caracteres con el formato YYMMDD en la parte de la fecha.",
  no_valid_address:
    "Parece que la dirección está incompleta. Por favor incluye calle con el número, colonia, ciudad, estado y código postal (5 dígitos).",
  send_code: (userMail) =>
    `Te enviaremos un email con un código, lo mandaremos a ${userMail}`,
  get_user_email:
    "¿Puedes proporcionarme un correo electrónico?\nTe enviaremos un código de verificación",
  rest_of_data:
    "Por favor, proporciónanos los datos restantes para completar el proceso.",
  enter_email_code:
    "Ingresa el código que te acabamos de enviar a tu correo.\nAl ingresar el código que te enviamos, autorizas a Mako Capital SA de CV para que realice la consulta de tu historial crediticio: https://mako.mx/autorizacion-buro-de-credito/",
  enter_code_buro:
    "Por favor, ingresa el código numérico que te enviamos a tu correo.",
  error_general:
    "Parece que ha ocurrido un error, por favor inténtalo de nuevo.",
  error_code_buro_expired:
    "Lo sentimos, tu código ha expirado. Generaremos uno nuevo y te lo enviaremos a tu correo.",
  error_code_buro_attempts:
    "Tus códigos no pudieron ser validados. El equipo experto se pondrá en contacto contigo para continuar.",
  error_code_buro_invalid:
    "Lo sentimos, tu código no coincide. Por favor, escríbelo nuevamente.",
  code_buro_success:
    "¡Gracias por enviar tu código de verificación! Por favor, escríbe el código nuevamente para confirmarlo.",
  not_eligible_for_leasing:
    "Lo siento, no cumples con los criterios que pedimos para tener acceso al arrendamiento, si tienes cualquier duda, por favor, comunícate con un asesor",
  preapproval_success:
    "¡Felicidades!, tu preaprobación ha sido exitosa.",
  buro_pdf_error:
    "Lo sentimos, no pudimos descargar tu reporte de buro. Por favor, intenta nuevamente o comunícate con un asesor.",
};

module.exports = {
  MESSAGES,
};
