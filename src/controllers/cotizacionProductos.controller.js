const pool = require('../configs/db');

// Crear un nuevo producto para una cotización
async function createCotizacionProducto(userPhone, cotizacionId, productoData) {
    try {
        const { categoria, modelo, marca, precio, tipo } = productoData;
        
        // Convertir undefined a null para evitar errores de MySQL
        const params = [
            userPhone || null,
            cotizacionId || null,
            categoria || null,
            modelo || null,
            marca || null,
            precio || null,
            tipo || null
        ];
        
        console.log("Creando producto con parámetros:", params);
        
        const [result] = await pool.execute(
            `INSERT INTO CotizacionProductos (Convo, CotizacionID, Categoria, Modelo, Marca, Precio, Tipo, Status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Pendiente')`,
            params
        );

        return {
            success: true,
            id: result.insertId,
            message: 'Producto agregado exitosamente'
        };
    } catch (error) {
        console.error("Error creando producto:", error);
        console.error("Datos recibidos:", productoData);
        return { success: false, error: error.message };
    }
}

// Obtener todos los productos de una cotización
async function getProductosByCotizacion(userPhone) {
    try {
        const [rows] = await pool.execute(
            `SELECT cp.*, c.ID as CotizacionID 
             FROM CotizacionProductos cp
             LEFT JOIN Cotizaciones c ON cp.CotizacionID = c.ID
             WHERE cp.Convo = ? AND cp.Status != 'Eliminado'
             ORDER BY cp.Timestamp DESC`,
            [userPhone]
        );

        return {
            success: true,
            productos: rows
        };
    } catch (error) {
        console.error("Error obteniendo productos:", error);
        return { success: false, error: error.message };
    }
}

// Actualizar un producto específico
async function updateCotizacionProducto(productoId, updates) {
    try {
        const fields = [];
        const values = [];
        
        Object.keys(updates).forEach(key => {
            if (updates[key] !== undefined) {
                fields.push(`${key} = ?`);
                // Convertir undefined a null explícitamente
                values.push(updates[key] === undefined ? null : updates[key]);
            }
        });
        
        if (fields.length === 0) {
            return { success: false, error: 'No hay campos para actualizar' };
        }
        
        values.push(productoId);
        
        console.log("Actualizando producto con campos:", fields);
        console.log("Valores:", values);
        
        const [result] = await pool.execute(
            `UPDATE CotizacionProductos SET ${fields.join(', ')} WHERE ID = ?`,
            values
        );

        return {
            success: true,
            affectedRows: result.affectedRows,
            message: 'Producto actualizado exitosamente'
        };
    } catch (error) {
        console.error("Error actualizando producto:", error);
        console.error("Updates recibidos:", updates);
        return { success: false, error: error.message };
    }
}

// Eliminar (marcar como eliminado) un producto
async function deleteCotizacionProducto(productoId) {
    try {
        const [result] = await pool.execute(
            `UPDATE CotizacionProductos SET Status = 'Eliminado' WHERE ID = ?`,
            [productoId]
        );

        return {
            success: true,
            affectedRows: result.affectedRows,
            message: 'Producto eliminado exitosamente'
        };
    } catch (error) {
        console.error("Error eliminando producto:", error);
        return { success: false, error: error.message };
    }
}

// Marcar todos los productos como completados
async function completarProductos(userPhone) {
    try {
        const [result] = await pool.execute(
            `UPDATE CotizacionProductos SET Status = 'Completado' WHERE Convo = ? AND Status = 'Pendiente'`,
            [userPhone]
        );

        return {
            success: true,
            affectedRows: result.affectedRows,
            message: 'Productos completados exitosamente'
        };
    } catch (error) {
        console.error("Error completando productos:", error);
        return { success: false, error: error.message };
    }
}

// Obtener resumen de productos para PDF
async function getResumenProductos(userPhone) {
    try {
        const [rows] = await pool.execute(
            `SELECT 
                Categoria,
                Modelo,
                Marca,
                Precio,
                Tipo,
                COUNT(*) as Cantidad,
                SUM(Precio) as SubTotal
             FROM CotizacionProductos 
             WHERE Convo = ? AND Status = 'Completado'
             GROUP BY Categoria, Modelo, Marca, Precio, Tipo
             ORDER BY Categoria, Marca, Modelo`,
            [userPhone]
        );

        const total = rows.reduce((sum, item) => sum + parseFloat(item.SubTotal || 0), 0);

        return {
            success: true,
            productos: rows,
            total: total.toFixed(2),
            cantidad_total: rows.reduce((sum, item) => sum + item.Cantidad, 0)
        };
    } catch (error) {
        console.error("Error obteniendo resumen:", error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    createCotizacionProducto,
    getProductosByCotizacion,
    updateCotizacionProducto,
    deleteCotizacionProducto,
    completarProductos,
    getResumenProductos
};
