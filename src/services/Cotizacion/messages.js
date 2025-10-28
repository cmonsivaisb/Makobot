const REGIMEN_MAP = {
  PM: "Persona Moral",
  PF: "Persona Física",
  PFAE: "Persona Física con Actividad Empresarial",
};

function mapUserRegimen(regimen) {
  return REGIMEN_MAP[regimen] || regimen;
}

const MESSAGES = {
  user_name_confirmation: (userName) =>
    `Gracias, hemos registrado tu nombre como "${userName}". Ahora, ¿podrías proporcionarme tu correo electrónico?`,
  user_email_confirmation: (userMail) =>
    `Gracias, hemos registrado tu correo como "${userMail}". ¡Hemos terminado con el registro inicial!`,
  user_email_error: (userMail) =>
    `El correo "${userMail}" no es válido. Por favor, proporciona un correo electrónico correcto.`,
  user_regimen_confirmation: (userRegimen) =>
    `Gracias, registramos tu régimen como ${mapUserRegimen(userRegimen)}. ¡Hemos terminado con el registro inicial!`,
  user_regimen_confirmation_pm: (userRegimen) =>
    `Gracias, registramos tu régimen como ${mapUserRegimen(userRegimen)}. Necesito el nombre de tu empresa para continuar con el proceso.`,
  user_company_confirmation_pm: (userCompany) =>
    `Se ha registrado el nombre de tu empresa como "${userCompany}".`,
  category_confirmation: (category) =>
    `Gracias, hemos registrado la categoría de tu cotización como "${category}".`,
  category_product_select:
    "Por favor selecciona la categoría del equipo que deseas cotizar:",
  footer_select: "Elige una opción para continuar.",
  header_select: "Clasificación del producto",
  arrendamiento_puro_confirmation:
    'Gracias, hemos registrado el tipo de arrendamiento como "Arrendamiento puro".',
  sale_and_lease_back_confirmation:
    'Gracias, hemos registrado el tipo de arrendamiento como "Sale and lease back".',
  arrendamiento_type_buttons: [
    {
      title: "Opciones de cotización",
      rows: [
        {
          id: "arrendamiento_puro",
          title: "Arrendamiento puro",
          description: "Equipo nuevo",
        },
        {
          id: "sale_and_lease_back",
          title: "Sale and lease back",
          description:
            "Nos vendes tu equipo actual y te lo rentamos de regreso",
        },
      ],
    },
  ],
  regimen_type_buttons: [
    {
      title: "Régimen Fiscal",
      rows: [
        {
          id: "PF",
          title: "PF",
          description: "Persona Física",
        },
        {
          id: "PFAE",
          title: "PFAE",
          description:"Persona Física con Actividad Empresarial",
        },
        {
          id: "PM",
          title: "PM",
          description:"Persona Moral",
        },
      ],
    },
  ],
  arrendamiento_type_body:
    "Por favor selecciona el tipo de arrendamiento que te interesa:",
  arrendamiento_type_header: "¿Qué tipo de arrendamiento te interesa?",
  arrendamiento_type_footer: "Elige una opción para continuar.",
  cotizacion_confirmation:
    "Se ha completado el proceso de cotización, en un momento te enviaremos un PDF con la información del plan de pagos y un Análisis de ahorro fiscal.",
  cotizacion_pdf_error:
    "Hubo un problema generando tu documento de cotización. Por favor, inténtalo más tarde.",
  cotizacion_send_error:
    "No se pudo enviar el documento. Por favor, inténtalo de nuevo.",
  cotizacion_pm:
    "Gracias por realizar tú cotización, en un momento un asesor se pondrá en contacto contigo.",
  preaprobacion: "¿Te gustaría iniciar el proceso de preaprobación o generar otra cotización con una categoría diferente?",
  missing_data: "Faltan algunos datos, por favor proporciónalos.",
  error_general:
    "Hubo un error procesando tu solicitud. Por favor, inténtalo de nuevo.",
};

module.exports = {
  MESSAGES,
};
