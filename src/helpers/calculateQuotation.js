const { getLeasingRatesEntries } = require('../controllers/webhook.controller');

// PMT Formula Function
function PMT(rate, nper, pv, fv = 0) {
    if (rate === 0) return -(pv + fv) / nper;
    const pvif = Math.pow(1 + rate, nper);
    return -((rate * (pvif * pv + fv)) / (pvif - 1));
}

async function getTasaAnual(category, period) {
    try {
        const { success, data } = await getLeasingRatesEntries({ category, period });
        if (success && data && data.length > 0) {
            const rate = parseFloat(data[0].Rate);
            const residual = parseFloat(data[0].Residual);
            const insurance = parseFloat(data[0].Insurance);

            return { rate, residual, insurance };
        } else {
            return {
                rate: leasingRates?.[category]?.[period] || null,
                residual: 0.03, // Fallback
                insurance: 0.00 // Fallback
            };
        }
    } catch (error) {
        console.error('Error fetching leasing rates:', error);
        return {
            rate: leasingRates?.[category]?.[period] || null,
            residual: 0.03, // Default
            insurance: 0.00 // Default
        };
    }
}

// Function to calculate rentaMensual
async function calculateRentaMensual(total_with_iva, categoria, periodo) {
    const { rate, residual, insurance } = await getTasaAnual(categoria, periodo);

    if (!rate) {
        throw new Error(`No rate available for category "${categoria}" and period "${periodo}" months.`);
    }

    // Calcular tasa mensual
    const tasaMensual = rate / 12;

    // Calcular la renta mensual usando la fórmula PMT
    const rentaMensual = PMT(tasaMensual, periodo, -total_with_iva, total_with_iva * residual);

    return {
        rentaMensual: parseFloat(rentaMensual.toFixed(2)),
        residual: parseFloat((total_with_iva * residual).toFixed(2)),
        insurance: parseFloat(((total_with_iva * insurance) / 12).toFixed(2))
    };
}

/**
 * Obtiene los períodos disponibles para una categoría de leasing.
 * @param {string} category - La categoría del producto.
 * @returns {Promise<Array<number>>} Arreglo con los períodos únicos.
 */
async function getLeasingPeriods(category) {
    try {
      const { success, data } = await getLeasingRatesEntries({ category });
      if (!success || !data || data.length === 0) {
        throw new Error(`No se encontraron tasas para la categoría "${category}".`);
      }
      // Extraer períodos y eliminar duplicados
      const periods = [...new Set(data.map(entry => entry.Period))];
      return periods;
    } catch (error) {
      console.error("Error en getLeasingPeriods:", error);
      throw error;
    }
}

// Export the module
module.exports = {
    PMT,
    calculateRentaMensual,
    getLeasingPeriods
};