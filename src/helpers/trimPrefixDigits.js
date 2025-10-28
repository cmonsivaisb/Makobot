const libphonenumber = require('libphonenumber-js');

const trimPrefixDigits = (cadena) => {
  if (cadena.length >= 3) {
    const nuevaParte = '52' + cadena.substring(3)
    return nuevaParte
  } else {
    return cadena
  }
}

const normalizeMXNumber = (cadena) => {
  if (cadena.length >= 3) {
    const nuevaParte = cadena.substring(2)
    return nuevaParte
  } else {
    return cadena
  }
}

/**
 * Normaliza un número de teléfono internacional.
 * - Elimina el "1" extra en números de México.
 * - Retorna el número en formato E.164 (sin espacios ni guiones).
 * @param {string} numero - Número en formato internacional (ej. "5213245321669").
 * @returns {string} - Número normalizado en formato E.164.
*/
const normalizePhoneNumber = (numero) => {
  try {
    // Parsea el número (asumiendo que ya tiene el código de país)
    const parsedNumber = libphonenumber.parsePhoneNumberWithError(`+${numero}`);

    // Si el número es de México y tiene el "1" extra, lo eliminamos
    if (parsedNumber && parsedNumber.country === 'MX' && parsedNumber.nationalNumber.length != 10) {
      if (parsedNumber.country === 'MX' && parsedNumber.nationalNumber.startsWith('1')) {
        const cleanNationalNumber = parsedNumber.nationalNumber.substring(1); // Quitamos el "1"
        const cleanedNumber = `52${cleanNationalNumber}`;
        return cleanedNumber;
      }
    }

    // Para otros países, regresamos el número en formato E.164
    return parsedNumber.number.replace('+', ''); // Removemos el "+"
  } catch (error) {
    console.error('Error al analizar el número:', error);
    return numero; // Devuelve el número original si hay error
  }
};

module.exports = {
  trimPrefixDigits,
  normalizeMXNumber,
  normalizePhoneNumber
}
