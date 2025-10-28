const { CONTEXT } = require("./prompts");

/**
 * Genera el contexto de la interacción con el buro.
 * 
 * @param {object} buro - Objeto buro con los datos del usuario.
 * @param {string} userMail - Correo electrónico del usuario.
 * @returns {string} - Contexto de la interacción.
 */
const generateBuroContext = (buro, userMail) => {
    const { Name, RFC, Birthday, HomeAddress, MailValidated, TermsAccepted, Mail } = buro;
  
    // Terms and Conditions
    if (!TermsAccepted) {
      return CONTEXT.terms_and_conditions;
    }
  
    // Grouped: Name, RFC, Birthday, and HomeAddress
    if (!Name || !RFC || !Birthday || !HomeAddress) {
        return CONTEXT.user_data_buro(Name, Birthday, RFC, HomeAddress);
    }

    // Email Validation
    if (!Mail && userMail) {
      console.log("No Mail Sí userMail")
      return CONTEXT.email_user(userMail);
    }
  
    // Email Validation
    if (!Mail && !userMail) {
      console.log("No Mail NO userMail")
      return CONTEXT.email_validation;
    }
  
    if (!MailValidated) {
      return CONTEXT.email_validation_code;
    }
};

const generatePMBuroContext = (buro, userMail) => {
  const { Name, RFC, HomeAddress, MailValidated, TermsAccepted, Mail } = buro;

  // Terms and Conditions
  if (!TermsAccepted) {
    return CONTEXT.terms_and_conditions;
  }

  // Grouped: Name, RFC, and HomeAddress
  if (!Name || !RFC || !HomeAddress) {
      return CONTEXT.user_data_buro_PM(Name, RFC, HomeAddress);
  }

  // Email Validation
  if (!Mail && userMail) {
    return CONTEXT.email_user(userMail);
  }

  // Email Validation
  if (!Mail && !userMail) {
    return CONTEXT.email_validation;
  }

  if (!MailValidated) {
    return CONTEXT.email_validation_code;
  }
};

const generateShareholderBuroContext = (buro, userMail) => {
    const { Phone, Name, RFC, Birthday, HomeAddress, MailValidated, TermsAccepted, Mail } = buro;

    // Grouped: Name, RFC, Birthday, and HomeAddress
    if (!Name || !RFC || !Birthday || !HomeAddress) {
        return CONTEXT.user_data_shareholder_buro(Name, Birthday, RFC, HomeAddress);
    }

    // Email Validation
    if (!Mail && userMail) {
      console.log("No Mail Sí userMail")
      return CONTEXT.email_user(userMail);
    }
  
    // Email Validation
    if (!Mail && !userMail) {
      console.log("No Mail NO userMail")
      return CONTEXT.email_validation;
    }
  
    if (!MailValidated) {
      return CONTEXT.email_validation_code;
    }
};

const generateShareholderContactBuroContext = (buro, userMail) => {
    const { Name, RFC, Birthday, HomeAddress, MailValidated, TermsAccepted, Mail } = buro;

    if (!TermsAccepted) {
      return CONTEXT.terms_and_conditions;
    }
  
    // Grouped: Name, RFC, Birthday, and HomeAddress
    if (!Name || !RFC || !Birthday || !HomeAddress) {
        return CONTEXT.user_data_shareholder_contact_buro(Name, Birthday, RFC, HomeAddress);
    }

    // Email Validation
    if (!Mail && userMail) {
      console.log("No Mail Sí userMail")
      return CONTEXT.email_user(userMail);
    }
  
    // Email Validation
    if (!Mail && !userMail) {
      console.log("No Mail NO userMail")
      return CONTEXT.email_validation;
    }
  
    if (!MailValidated) {
      return CONTEXT.email_validation_code;
    }
};

const generateMailValidationContext = (buro, userMail) => {
  const { MailValidated } = buro;
  if (!MailValidated) {
    console.log("No Mail Sí userMail")
    return CONTEXT.email_user(userMail);
  }
}

const generateValidationCodeContext = () => {
  return CONTEXT.email_validation_code;
}

/**
 * Valida si el RFC es válido.
 * 
 * @param {string} rfc - RFC a validar.
 * @returns {boolean} - True si el RFC es válido, false en caso contrario.
 */
function isValidRFC(rfc) {
  const rfcPattern = /^([A-ZÑ&]{3,4})(\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01]))([A-Z\d]{3})$/i;
  const cleanRFC = rfc.trim().toUpperCase();
  return rfcPattern.test(cleanRFC);
}

function isValidPMRFC(rfc) {
  const rfcPattern = /^(([A-ZÑ&]{3})([0-9]{2})([0][13578]|[1][02])(([0][1-9]|[12][\d])|[3][01])([A-Z0-9]{3}))|(([A-ZÑ&]{3})([0-9]{2})([0][13456789]|[1][012])(([0][1-9]|[12][\d])|[3][0])([A-Z0-9]{3}))|(([A-ZÑ&]{3})([02468][048]|[13579][26])[0][2]([0][1-9]|[12][\d])([A-Z0-9]{3}))|(([A-ZÑ&]{3})([0-9]{2})[0][2]([0][1-9]|[1][0-9]|[2][0-8])([A-Z0-9]{3}))$/;
  const cleanRFC = rfc.trim().toUpperCase();
  return rfcPattern.test(cleanRFC);
}

module.exports = {
    generateBuroContext,
    generatePMBuroContext,
    generateShareholderBuroContext,
    generateMailValidationContext,
    generateValidationCodeContext,
    generateShareholderContactBuroContext,
    isValidRFC,
    isValidPMRFC
};
