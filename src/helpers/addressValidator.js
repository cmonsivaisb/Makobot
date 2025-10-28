function isAddressComplete(addressString) {
    // 1. Dividir la cadena por comas
    const parts = addressString.split(',').map(p => p.trim());
  
    // 2. Verificar que tenga al menos 4 o 5 "bloques" (calle/num, colonia, ciudad, estado, código postal)
    //    *Algunos equipos piden 4, otros 5, depende de tu requerimiento.
    if (parts.length < 4) return false;
  
    // 3. Verificar que exista un CP de 5 dígitos
    const cpRegex = /\b\d{5}\b/;
    if (!cpRegex.test(addressString)) return false;
  
    // 4. Verificar que haya algo que parezca número de calle
    //    *No es infalible, pero evita que sólo pongan "Calle X, Colonia Y, 48903..."
    const numberRegex = /\b(\d+)\b/;
    if (!numberRegex.test(addressString)) return false;
  
    // Si pasa todas las validaciones, asumimos que es "completa"
    return true;
  }

  module.exports = {
    isAddressComplete,
  };