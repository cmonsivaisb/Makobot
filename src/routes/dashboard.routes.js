const express = require('express');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
const router = express.Router();
const pool = require('../configs/db'); // Import the db pool
const { sendEmail, createNewContactEmail } = require('../helpers/mailSender');
const {
  createDictionaryEntry,
  getDictionaryEntries,
  updateDictionaryEntry,
  deleteDictionaryEntry,
  createLeasingRateEntry,
  getLeasingRatesEntries,
  updateLeasingRateEntry,
  deleteLeasingRateEntry,
  getChatDetails,
  getDocumentsByConvo,
  getDocumentDetails,
  getDocumentsByEstatus,
  getResponseDoc,
  createCategory,
  getCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
  getBlacklistDoc,
  getConvosRevision
} = require('../controllers/webhook.controller');
const { updateBuroPassword, updateBuroPasswordPM, getBuroPassword, getBuroPasswordPM } = require('../controllers/buro.controller');
const { getShareholderBuroDoc, getShareholderBlacklistDoc, getShareholderData, getShareholdersData } = require('../controllers/buroShareholder.controller');
router.get('/response-doc', async (req, res) => {
  const convoId = req.query.convoId;
  const result = await getResponseDoc(convoId);

  // Si hubo error o no se encontró
  if (!result.success) {
    return res.status(result.status || 500).json({
      message: result.message || 'Error al obtener el documento'
    });
  }

  // Aquí result.success = true => tenemos un BLOB
  const pdfBuffer = result.data;
  if (!pdfBuffer) {
    // Si data es null o undefined
    return res.status(404).json({ message: 'Documento no encontrado' });
  }

  // Configurar headers
  res.setHeader('Content-Type', 'application/pdf');
  // 'inline' -> se muestra en el navegador; 'attachment' -> se descarga
  res.setHeader('Content-Disposition', 'inline; filename="buro.pdf"');

  // Enviar el BLOB
  res.status(200).send(pdfBuffer);
});

router.get('/response-blacklist-doc', async (req, res) => {
  const convoId = req.query.convoId;
  const result = await getBlacklistDoc(convoId);

  // Si hubo error o no se encontró
  if (!result.success) {
    return res.status(result.status || 500).json({
      message: result.message || 'Error al obtener el documento'
    });
  }

  // Aquí result.success = true => tenemos un BLOB
  const pdfBuffer = result.data;
  if (!pdfBuffer) {
    // Si data es null o undefined
    return res.status(404).json({ message: 'Documento no encontrado' });
  }

  // Configurar headers
  res.setHeader('Content-Type', 'application/pdf');
  // 'inline' -> se muestra en el navegador; 'attachment' -> se descarga
  res.setHeader('Content-Disposition', 'inline; filename="buro.pdf"');

  // Enviar el BLOB
  res.status(200).send(pdfBuffer);
});

router.get('/chats', async (req, res) => {
  let connection;
  try {
    // Get a connection from the pool
    connection = await pool.getConnection();

    // SQL query to fetch all chats (Convos table)
    const query = `
      SELECT *
      FROM Convos
    `;

    // Execute the query
    const [rows] = await connection.query(query);

    // Return the results in JSON format
    res.status(200).json(rows);
  } catch (error) {
    console.error('Error fetching chat data:', error);
    res.status(500).json({ message: 'An error occurred. Please try again later.' });
  } finally {
    if (connection) connection.release(); // Always release the connection back to the pool
  }
});

// Ruta para obtener los detalles de un chat
router.get('/chat-details', async (req, res) => {
  const userPhone = req.query.convo;

  if (!userPhone) {
    res.status(400).json({ message: 'No conversation ID provided.' });
    return;
  }

  const result = await getChatDetails(userPhone);
  res.status(result.status).json(result.success ? result.data : { message: result.error });
});

// Ruta para obtener un documento por ID
router.get('/document', async (req, res) => {
  const id = parseInt(req.query.id, 10); // Parse the id from the query string

  if (isNaN(id)) {
    // Return a 400 Bad Request if the id is not a valid number
    res.status(400).json({ message: 'Invalid document ID provided.' });
    return;
  }

  let connection;

  try {
    connection = await pool.getConnection();

    // SQL query to fetch the BLOB data for the specified document
    const query = `
      SELECT Document, MimeType
      FROM Documents
      WHERE ID = ?
    `;

    // Execute the query with the dynamic parameter
    const [rows] = await connection.query(query, [id]);

    if (rows.length === 0) {
      // No document found with the given ID
      res.status(404).json({ message: 'Document not found.' });
      return;
    }

    const { Document, MimeType } = rows[0];

    // Set headers for PDF response
    res.setHeader('Content-Type', MimeType ? MimeType : 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');

    // Send the PDF as a response
    res.status(200).send(Document);
  } catch (error) {
    console.error('Error fetching document BLOB:', error);
    res.status(500).json({ message: 'An error occurred. Please try again later.' });
  } finally {
    if (connection) connection.release(); // Always release the connection back to the pool
  }
});

// Get documents by conversation ID
router.get('/documents/:convoId', async (req, res) => {
  const convoId = req.params.convoId;

  const result = await getDocumentsByConvo(convoId);

  res.status(result.status).json(result);
});

// Get document details
router.get('/document-details/:documentId', async (req, res) => {
  const documentId = req.params.documentId;

  const result = await getDocumentDetails(documentId);

  res.status(result.status).json(result);
});

// Get estatus de documento
router.get('/estatus-doc/:convoId', async (req, res) => {
  const convoId = req.params.convoId;

  const result = await getDocumentsByEstatus(convoId);

  res.status(result.status).json(result);
});

// Create a new dictionary entry
router.post('/dictionary', async (req, res) => {
  const { keyword, description, context } = req.body;
  const result = await createDictionaryEntry(keyword, description, context);
  res.status(result.status).json(result);
});

// Get dictionary entries
router.get('/dictionary', async (req, res) => {
  const { id, keyword } = req.query;
  const result = await getDictionaryEntries({ id, keyword });
  res.status(result.status).json(result);
});

// Update a dictionary entry (query parameters)
router.put('/dictionary', async (req, res) => {
  const id = parseInt(req.query.id, 10); // Use query parameters for ID
  const updates = req.body;

  if (isNaN(id)) {
    return res.status(400).json({ success: false, error: 'Invalid or missing ID' });
  }

  const result = await updateDictionaryEntry(id, updates);
  res.status(result.status).json(result);
});

// Delete a dictionary entry (query parameters)
router.delete('/dictionary', async (req, res) => {
  const id = parseInt(req.query.id, 10); // Use query parameters for ID

  if (isNaN(id)) {
    return res.status(400).json({ success: false, error: 'Invalid or missing ID' });
  }

  const result = await deleteDictionaryEntry(id);
  res.status(result.status).json(result);
});

// Create a new leasing rate entry
router.post('/leasing-rates', async (req, res) => {
  const { category, period, rate, residual, insurance } = req.body;
  const result = await createLeasingRateEntry(category, period, rate, residual, insurance);
  res.status(result.status).json(result);
});

// Get leasing rates (query parameters)
router.get('/leasing-rates', async (req, res) => {
  // Permite filtrar por id, category, period
  const { id, category, period } = req.query;
  const result = await getLeasingRatesEntries({ id, category, period });
  res.status(result.status).json(result);
});

// Update Leasing rates (query parameters)
router.put('/leasing-rates', async (req, res) => {
  const id = parseInt(req.query.id, 10);
  const updates = req.body;

  if (isNaN(id)) {
    return res.status(400).json({ success: false, error: 'Invalid or missing ID' });
  }

  const result = await updateLeasingRateEntry(id, updates);
  res.status(result.status).json(result);
});

// Delete Leasing rates (query parameters)
router.delete('/leasing-rates', async (req, res) => {
  const id = parseInt(req.query.id, 10);
  if (isNaN(id)) {
    return res
      .status(400)
      .json({ success: false, error: 'Invalid or missing ID' });
  }

  const result = await deleteLeasingRateEntry(id);
  res.status(result.status).json(result);
});

// Obtener cotzaciones de un usuario
router.get('/get-document', async (req, res) => {
  const convoId = req.query.convoId;
  const docId = req.query.docId; // Parámetro para obtener un documento específico

  if (!convoId) {
    return res.status(400).json({ message: 'No conversation ID provided.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();

    if (docId) {
      const query = `
        SELECT PdfFile
        FROM Cotizaciones
        WHERE Convo = ? AND ID = ?
      `;
      const [rows] = await connection.query(query, [convoId, docId]);

      if (rows.length === 0 || !rows[0].PdfFile) {
        return res.status(404).json({ message: 'Document not found.' });
      }

      const pdfBuffer = rows[0].PdfFile;
      // Usar el nombre de archivo almacenado o un nombre genérico
      const filename = rows[0].filename || "cotizacion.pdf";

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
      return res.status(200).send(pdfBuffer);
    } else {
      // Devolver la lista de todas las cotizaciones para ese Convo
      const query = `
        SELECT ID
        FROM Cotizaciones
        WHERE Convo = ?
        ORDER BY ID ASC
      `;
      const [rows] = await connection.query(query, [convoId]);

      if (rows.length === 0) {
        return res.status(404).json({ message: 'No documents found.' });
      }

      // Se retorna un array con la metadata de cada documento
      return res.status(200).json({ documents: rows });
    }
  } catch (error) {
    console.error('Error fetching documents from DB:', error);
    return res.status(500).json({ message: 'An error occurred. Please try again later.' });
  } finally {
    if (connection) connection.release(); // Liberar la conexión
  }
});

// Ruta para obtener todas las categorías
router.get('/categories', getCategories);

// Ruta para obtener una categoría por ID
router.get('/categories/:id', getCategoryById);

// Ruta para crear una nueva categoría
router.post('/categories', createCategory);

// Ruta para actualizar una categoría existente por ID
router.put('/categories/:id', updateCategory);

// Ruta para eliminar una categoría por ID
router.delete('/categories/:id', deleteCategory);

router.get('/convos-revision', async (req, res) => {
  try {
    const result = await getConvosRevision();

    if (!result.success) {
      return res.status(result.status || 500).json({
        success: false,
        message: result.message || 'Error al obtener las conversaciones de PM',
      });
    }

    return res.status(result.status || 200).json(result);
  } catch (error) {
    console.error('Error en /convos-pm:', error);
    return res.status(500).json({
      success: false,
      message: 'Ocurrió un error inesperado al obtener las conversaciones de PM',
    });
  }
});

// Ruta para actualizar la contraseña de buro
router.put('/buro-password', async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword) {
    return res.status(400).json({ success: false, message: 'Falta la nueva contraseña.' });
  }
  try {
    const ok = await updateBuroPassword(newPassword);
    return res.status(ok ? 200 : 500).json({ success: ok });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'No se pudo actualizar.' });
  }
});

// Contraseña PM específica
router.put('/buro-password/pm', async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword)
    return res.status(400).json({ success: false, message: 'Falta la nueva contraseña PM.' });
  try {
    const ok = await updateBuroPasswordPM(newPassword);
    return res.status(ok ? 200 : 500).json({ success: ok });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'No se pudo actualizar PM.' });
  }
});

router.get('/buro-password', async (req, res) => {
  try {
    const password_PF = await getBuroPassword();
    const password_PM = await getBuroPasswordPM();
    return res.status(200).json({ success: true, message: 'Contraseñas obtenidas correctamente', credentials: { password_PF, password_PM } });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: 'No se pudo obtener la contraseña.' });
  }
});

router.get('/accionista-buro-doc', async (req, res) => {
  const { userPhone } = req.query;

  if (!userPhone) {
    return res.status(400).json({ message: 'User accionista number not provided.' });
  }

  try {
    const result = await getShareholderBuroDoc(userPhone);
    console.log('Shareholder buro doc result:', result.ResponseDoc);
    if (!result) {
      return res.status(result.status || 500).json({ message: result.message || 'Error fetching document' });
    }

    const pdfBuffer = result.ResponseDoc;
    if (!pdfBuffer) {
      return res.status(404).json({ message: 'Document not found' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="buro.pdf"');
    res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Error fetching shareholder buro doc:', error);
    res.status(500).json({ message: 'An error occurred while fetching the document.' });
  }
});

router.get('/accionista-blacklist-doc', async (req, res) => {
  const { userPhone } = req.query;

  if (!userPhone) {
    return res.status(400).json({ message: 'User accionista number not provided.' });
  }

  try {
    const result = await getShareholderBlacklistDoc(userPhone);
    console.log('Shareholder blacklist doc result:', result.BlacklistDoc);
    if (!result) {
      return res.status(result.status || 500).json({ message: result.message || 'Error fetching document' });
    }

    const pdfBuffer = result.BlacklistDoc;
    if (!pdfBuffer) {
      return res.status(404).json({ message: 'Document not found' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="blacklist.pdf"');
    res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Error fetching shareholder blacklist doc:', error);
    res.status(500).json({ message: 'An error occurred while fetching the document.' });
  }
});

router.get('/accionista-data', async (req, res) => {
  const { userPhone } = req.query;
  
  if (!userPhone) {
    return res.status(400).json({ message: 'User accionista number not provided.' });
  }

  try {
    const result = await getShareholderData(userPhone);

    return res.status(result.status).json(result);
  } catch (error) {
    console.error('Error fetching shareholder data:', error);
    return res.status(500).json({ message: 'An error occurred while fetching shareholder data.' });
  }
});

router.get('/accionistas-data', async (req, res) => {
  try {
    const result = await getShareholdersData();

    if (result.status === 204) {
      return res.status(204).json({ message: result.message, data: [] });
    }

    return res.status(result.status || 200).json(result);
  } catch (error) {
    console.error('Error fetching shareholders data:', error);
    return res.status(500).json({ message: 'An error occurred while fetching shareholders data.' });
  }
});

router.post('/mailchimp', async (req, res) => {
  const { email, name, phone, service, product, price, company, isPUT } = req.body;
  
  if (!email || !name || !phone || !service) {
    return res.status(400).json({ success: false, message: 'All fields are required (email, name, phone, service).' });
  }

  try {
    const mailchimpApiKey = process.env.MAILCHIMP_API_KEY;
    const mailchimpListId = process.env.MAILCHIMP_LIST_ID;
    const mailchimpServer = process.env.MAILCHIMP_SERVER_PREFIX;

    // Para PUT requests, necesitamos el hash MD5 del email en la URL
    let url = `https://${mailchimpServer}.api.mailchimp.com/3.0/lists/${mailchimpListId}/members`;
    if (isPUT) {
      const crypto = require('crypto');
      const emailHash = crypto.createHash('md5').update(email.toLowerCase()).digest('hex');
      url = `${url}/${emailHash}`;
    }

    const data = {
      email_address: email,
      status: "subscribed",
      merge_fields: {
        FNAME: name,
        PHONE: phone,
        SERVICIO: service,
        EQUIPO: product || '',
        PRECIO: price || '',
        EMPRESA: company || ''
      }
    };

    // Usar PUT o POST según el parámetro isPUT
    const response = isPUT 
      ? await axios.put(url, data, {
          headers: {
            'Authorization': `Bearer ${mailchimpApiKey}`,
            'Content-Type': 'application/json'
          }
        })
      : await axios.post(url, data, {
          headers: {
            'Authorization': `Bearer ${mailchimpApiKey}`,
            'Content-Type': 'application/json'
          }
        });

    console.log('Mailchimp response:', response.data);
    if (response.status !== 200) {
      return res.status(response.status).json({ success: false, message: 'Failed to add email to Mailchimp.', error: response.data });
    }

    if (response.status === 200) {
      console.log('Email enviado')
      const { subject, message } = createNewContactEmail({ name, email, phone, service });
      await sendEmail({
        to: 'regina@mako.mx',
        subject,
        html: message
      });
    }

    return res.status(200).json({ success: true, message: 'Email added successfully.', data: response.data });
  } catch (error) {
      const mailchimpError = error.response?.data;
    // Manejo específico para el error de "Forgotten Email Not Subscribed"
    if (
      mailchimpError &&
      mailchimpError.title === "Forgotten Email Not Subscribed"
    ) {
      return res.status(400).json({
        success: false,
        message: 'Error adding email to Mailchimp',
        error: mailchimpError
      });
    }

    // Otros errores
    console.error('Error adding email to Mailchimp:', mailchimpError || error.message);
    return res.status(error.response?.status || 500).json({
      success: false,
      message: 'An error occurred while adding the email.',
      error: mailchimpError || error.message
    });
  }
});

module.exports = router;