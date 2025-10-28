const axios = require('axios');

/**
 * Consume la API de Sepomex para validar y obtener información completa de dirección
 * @param {string} colony - Nombre de la colonia
 * @param {string} zipCode - Código postal
 * @returns {Promise<Object>} - Datos de dirección validados
 */
async function validateAddress(colony, zipCode) {
    try {
        const url = `https://sepomex.icalialabs.com/api/v1/zip_codes?colony=${encodeURIComponent(colony)}&zip_code=${zipCode}`;
        
        console.log(`Consultando dirección: ${url}`);
        
        const response = await axios.get(url, {
            timeout: 10000, // 10 segundos de timeout
            headers: {
                'User-Agent': 'MAKO-Backend/1.0'
            }
        });

        if (response.data && response.data.zip_codes && response.data.zip_codes.length > 0) {
            const addressData = response.data.zip_codes[0];
            
            return {
                success: true,
                data: {
                    codigoPostal: addressData.d_codigo,
                    colonia: addressData.d_asenta,
                    municipio: addressData.d_mnpio,
                    estado: addressData.d_estado,
                    ciudad: addressData.d_ciudad,
                    tipoAsentamiento: addressData.d_tipo_asenta,
                    zona: addressData.d_zona
                },
                message: `Dirección encontrada: ${addressData.d_asenta}, ${addressData.d_mnpio}, ${addressData.d_estado}`
            };
        } else {
            return {
                success: false,
                data: null,
                message: 'No se encontró información para la colonia y código postal proporcionados. Por favor, verifica los datos.'
            };
        }

    } catch (error) {
        console.error('Error consultando API de Sepomex:', error.message);
        
        return {
            success: false,
            data: null,
            message: 'Error al validar la dirección. Por favor, proporciona la información manualmente.',
            error: error.message
        };
    }
}

/**
 * Extrae información completa de dirección de un mensaje de usuario
 * @param {string} userMessage - Mensaje del usuario
 * @returns {Object} - Objeto con calle, colonia y código postal extraídos
 */
function extractFullAddressInfo(userMessage) {
    // Buscar código postal (5 dígitos)
    const zipCodeMatch = userMessage.match(/\b\d{5}\b/);
    const zipCode = zipCodeMatch ? zipCodeMatch[0] : null;
    
    // Separar por comas para identificar partes de la dirección
    const parts = userMessage.split(',').map(p => p.trim());
    
    let street = null;
    let colony = null;

    // Filtrar partes que no sean solo el código postal
    const nonZipParts = parts.filter(part => {
        // Excluir partes que sean solo un código postal de 5 dígitos
        return !(part.match(/^\d{5}$/) && part === zipCode);
    });

    if (nonZipParts.length >= 2) {
        // Primer parte probablemente es la calle
        street = nonZipParts[0].trim();
        // Segunda parte probablemente es la colonia
        const potentialColony = nonZipParts[1].trim();
        
        // Solo asignar la colonia si no está vacía
        if (potentialColony.length > 0) {
            colony = potentialColony;
        }
    } else if (nonZipParts.length === 1) {
        // Si solo hay una parte (sin contar el CP), podría ser calle o colonia
        const singlePart = nonZipParts[0].trim();
        
        // Si contiene números o palabras de calle, probablemente es calle
        if (singlePart.match(/\b(\d+|calle|avenida|av|blvd|boulevard|privada|priv)\b/i)) {
            street = singlePart;
        } else {
            // Sino, probablemente es colonia
            colony = singlePart;
        }
    }

    // Limpiar palabras comunes de la colonia
    if (colony) {
        const stopWords = ['colonia', 'col', 'col.', 'cp', 'código', 'postal', 'código postal'];
        stopWords.forEach(word => {
            const regex = new RegExp(`\\b${word}\\b`, 'gi');
            colony = colony.replace(regex, '').trim();
        });
        colony = colony.replace(/\s+/g, ' ').trim();
        
        // Si después de limpiar la colonia queda vacía, establecerla como null
        if (colony.length === 0) {
            colony = null;
        }
    }

    // Limpiar la calle
    if (street) {
        street = street.replace(/\s+/g, ' ').trim();
    }

    return {
        street: street || null,
        colony: colony || null,
        zipCode: zipCode || null,
        hasFullAddress: !!(street && colony && zipCode),
        hasMinimumInfo: !!(zipCode && (street || colony)) // Tiene al menos CP y (calle o colonia)
    };
}

/**
 * Determina qué información falta en la dirección y proporciona mensaje apropiado
 * @param {Object} addressInfo - Información de dirección extraída
 * @returns {Object} - Estado de validación y mensaje
 */
function validateAddressCompleteness(addressInfo) {
    const { street, colony, zipCode } = addressInfo;
    
    if (!zipCode && !street && !colony) {
        return {
            isValid: false,
            message: 'Por favor proporciona tu dirección completa: calle con número, colonia y código postal.',
            missingFields: ['street', 'colony', 'zipCode']
        };
    }
    
    if (!zipCode) {
        return {
            isValid: false,
            message: 'Falta el código postal. Por favor proporciona tu código postal de 5 dígitos.',
            missingFields: ['zipCode']
        };
    }
    
    if (!street && !colony) {
        return {
            isValid: false,
            message: 'Necesito más información de tu dirección. Por favor proporciona el nombre de tu calle con número y colonia.',
            missingFields: ['street', 'colony']
        };
    }
    
    if (!colony) {
        return {
            isValid: false,
            message: 'Falta el nombre de la colonia. Por favor proporciona el nombre de tu colonia.',
            missingFields: ['colony']
        };
    }
    
    if (!street) {
        return {
            isValid: false,
            message: 'Falta el nombre de la calle. Por favor proporciona el nombre de tu calle con número.',
            missingFields: ['street']
        };
    }
    
    return {
        isValid: true,
        message: 'Información de dirección completa.',
        missingFields: []
    };
}

/**
 * Extrae información de colonia y código postal de un mensaje de usuario
 * @param {string} userMessage - Mensaje del usuario
 * @returns {Object} - Objeto con colonia y código postal extraídos
 */
function extractAddressInfo(userMessage) {
    const fullInfo = extractFullAddressInfo(userMessage);
    return {
        colony: fullInfo.colony,
        zipCode: fullInfo.zipCode
    };
}

/**
 * Formatea la información de dirección para mostrar al usuario
 * @param {Object} addressData - Datos de dirección de la API
 * @returns {string} - Dirección formateada
 */
function formatAddress(addressData) {
    return `📍 *Dirección confirmada:*
    *Código Postal:* ${addressData.codigoPostal}
    *Colonia:* ${addressData.colonia}
    *Municipio:* ${addressData.municipio}
    *Estado:* ${addressData.estado}
    *Ciudad:* ${addressData.ciudad}`;
}

module.exports = {
    validateAddress,
    extractAddressInfo,
    extractFullAddressInfo,
    validateAddressCompleteness,
    formatAddress
};
