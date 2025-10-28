const { getStateCode } = require('./stateCodes');

function generateRandomReference() {
  const length = 25;
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function formatReference(reference) {
  return reference.padEnd(25, ' '); // Asegura que la referencia tenga 25 caracteres, rellenando con espacios si es necesario
}

function parseAddress(address) {
  if (!address) {
    return { direccion1: '', coloniaPoblacion: '', ciudad: '', estado: '', cp: '' };
  }
	
  const parts = address.split(',');
  const rawEstado = parts[3]?.trim() || '';
  const estadoCode = getStateCode(rawEstado);

  return {
    direccion1: parts[0]?.trim() || '',
    coloniaPoblacion: parts[1]?.trim() || '',
    ciudad: parts[2]?.trim() || '',
    estado: estadoCode || rawEstado,
    cp: parts[4]?.trim() || ''
  };
}

function createDynamicBuroRequest(userData) {
    const numeroReferenciaOperador = formatReference(generateRandomReference());

    const { direccion1, coloniaPoblacion, ciudad, estado, cp } = parseAddress(userData.HomeAddress);

    // Parsear Name en primerNombre, segundoNombre, etc.
    const nameParts = userData.Name ? userData.Name.trim().split(" ") : [];
    let primerNombre = "";
    let segundoNombre = "";
    let apellidoPaterno = "";
    let apellidoMaterno = "";
  
    if (nameParts.length === 2) {
      [primerNombre, apellidoPaterno] = nameParts;
    } else if (nameParts.length === 3) {
      [primerNombre, apellidoPaterno, apellidoMaterno] = nameParts;
    } else if (nameParts.length === 4) {
      primerNombre = nameParts[0];
      segundoNombre = nameParts[1];
      apellidoPaterno = nameParts[2];
      apellidoMaterno = nameParts[3];
    }

    // Construir el JSON final tal como requiere la API de Buró (modo prod)
    return {
      "consulta": {
        "persona": {
          "cuentaC": [
            {
              "claveOtorgante": "",
              "nombreOtorgante": "",
              "numeroCuenta": ""
            }
          ],
          "domicilios": [
            {
              "ciudad": ciudad,
              "codPais": "MX",
              "coloniaPoblacion": coloniaPoblacion,
              "cp": cp,
              "delegacionMunicipio": ciudad,
              "direccion1": direccion1,
              "direccion2": "",
              "estado": estado
            }
          ],
          "encabezado": {
            "clavePais": "MX",
            "claveUnidadMonetaria": "MX",
            "identificadorBuro": "",
            "idioma": "SP",
            "numeroReferenciaOperador": numeroReferenciaOperador,
            "productoRequerido": "007",
            "tipoConsulta": "I",
            "tipoContrato": "CC"
          },
          "nombre": {
            "apellidoAdicional": "",
            "apellidoMaterno": apellidoMaterno,
            "apellidoPaterno": apellidoPaterno,
            "fechaNacimiento": userData.Birthday,
            "primerNombre": primerNombre,
            "rfc": userData.RFC,
            "segundoNombre": segundoNombre
          }
        }
      }
    };
}

function createDynamicBuroRequestPFAE(userData) {
    const { direccion1, coloniaPoblacion, ciudad, estado, cp } = parseAddress(userData.HomeAddress);

    // Parsear Name en primerNombre, segundoNombre, etc.
    const nameParts = userData.Name ? userData.Name.trim().split(" ") : [];
    let primerNombre = "";
    let segundoNombre = "";
    let apellidoPaterno = "";
    let apellidoMaterno = "";
  
    if (nameParts.length === 2) {
      [primerNombre, apellidoPaterno] = nameParts;
    } else if (nameParts.length === 3) {
      [primerNombre, apellidoPaterno, apellidoMaterno] = nameParts;
    } else if (nameParts.length === 4) {
      primerNombre = nameParts[0];
      segundoNombre = nameParts[1];
      apellidoPaterno = nameParts[2];
      apellidoMaterno = nameParts[3];
    }

    return {
        "persona": {
            "rfc": userData.RFC,
            "nombre": primerNombre,
            "segundoNombre": segundoNombre || null,
            "apellidoPaterno": apellidoPaterno,
            "apellidoMaterno": apellidoMaterno,
            "apellidoAdicional": null,
            "fechaNacimiento": userData.Birthday,
            "nacionalidad": "MX",
            "tipoCliente": 2,
            "domicilio": {
                "direccion": direccion1,
                "segundaDireccion": null,
                "codigoPostal": cp,
                "coloniaOPoblacion": coloniaPoblacion,
                "ciudad": ciudad,
                "estado": estado,
                "paisDeOrigenDelDomicilio": "MX",
                "alcaldiaOMunicipio": ciudad
            }
        },
        "firmaDeAutorizacionDelCliente": "S",
        "ambiguedad": "N",
        "referenciaCrediticia": null,
        "claveDeConsolidacion": null,
        "indicadorScore": "S",
        "codigoScore": "011",
        "indicadorVariablesCalifica": "N"
    };
}

function createDynamicBuroRequestPM(userData = []) {
	const { direccion1, coloniaPoblacion, ciudad, estado, cp } = parseAddress(userData.HomeAddress);
  
	// Estructura base
	return {
      "persona": {
        "rfc": userData.RFC,
        "razonSocial": userData.Name,
        "tipoCliente": 1,
        "domicilio": {
          "direccion": direccion1,
          "segundaDireccion": null,
          "codigoPostal": cp,
          "coloniaOPoblacion": coloniaPoblacion,
          "ciudad": ciudad,
          "estado": estado,
          "paisDeOrigenDelDomicilio": "MX",
          "alcaldiaOMunicipio": ciudad
        }
      },
      "firmaDeAutorizacionDelCliente": "S",
      "ambiguedad": "N",
      "referenciaCrediticia": null,
      "claveDeConsolidacion": null,
      "indicadorScore": "N",
      "codigoScore": null,
      "indicadorVariablesCalifica": "N"
	};
}  

// // Si hay accionistas, anexarlos
// 	if (accionistas.length > 0) {
// 		// Cada accionista debe tener campos como:
// 		// rfc, primerNombre, segundoNombre, apellidoPaterno, etc.
// 		// direction1, city, ...
// 		// "codigoScore": "009" (Score para accionista).
// 		requestPM["accionistas"] = accionistas.map((acc) => ({
// 			rfc: acc.rfc,
// 			primerNombre: acc.primerNombre,
// 			segundoNombre: acc.segundoNombre || null,
// 			apellidoPaterno: acc.apellidoPaterno || null,
// 			apellidoMaterno: acc.apellidoMaterno || null,
// 			// address
// 			direccion1: acc.direccion1 || "",
// 			direccion2: null,
// 			colonia: acc.colonia || "",
// 			delegacion: acc.municipio || acc.ciudad || "",
// 			ciudad: acc.ciudad || "",
// 			nombreEstado: acc.estado || "",
// 			codigoPostal: acc.cp || "",
// 			pais: "MX",
// 			fechaNacimiento: null,
// 			identificadorUnico: acc.identificadorUnico || "",  // para relacionar en la respuesta
// 			nacionalidad: "MX",
// 			curp: null,
// 			codigoScore: "009" // Score para Accionistas
// 		}));
// 	}
  
module.exports = {
	createDynamicBuroRequest,
	createDynamicBuroRequestPFAE,
	createDynamicBuroRequestPM
};