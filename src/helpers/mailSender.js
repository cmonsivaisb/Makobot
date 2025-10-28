const nodemailer = require('nodemailer');
const fs = require('fs');

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false, // true for port 465, false for other ports
  auth: {
    user: 'contacto@mako.mx',
    pass: 'vrye aczd swfh axbw'
  },
});

// Function to create a code validation email
const createCodeValidationEmail = async (code, userName) => {
  const subject = '¡Tu código de validación está aquí!';
  const message = `
    <p style="color: black;">Hola ${userName},</p>
    <p>Tu código de validación es: <strong>${code}</strong></p>
    <p>Por favor, utiliza este código para continuar con el proceso de consuta a buró de crédito.</p>
    <p>Saludos,</p>
    <p>El equipo de MAKO 🚀</p>
  `;

  return { subject, message };
};

// Function to send an email
const sendEmail = async ({ to, subject, html, attachments = [] }) => {
  try {
    const mailOptions = {
      from: '"MAKO Team" <contacto@mako.mx>',
      to,
      subject,
      html,
      attachments,
    };

    await transporter.sendMail(mailOptions);
    console.log(`Correo enviado exitosamente a ${to}`);
    return true;
  } catch (error) {
    console.error("Error al enviar correo:", error);
    return false;
  }
};

const createEmailNewUser = async (userName) => {
  const subject = 'Tenemos un nuevo usuario en MAKO!';
  const message = `
    <p style="color: black;">Hola,</p>
    <p>Una nueva persona registrada como ${userName} está interactuando con Valentina.</p>
    <p>Puedes consultar su información desde el <a href="https://poc-mako.saptiva.com/dashboard">dashboard</a>.</p>
    <p>Saludos,</p>
  `;

  return { subject, message };
}

const createQuotationEmail = async (userName, pdfBuffer) => {
  const subject = '¡Tu cotización de arrendamiento ya está aquí! 🚀';
  const message = `
    <p style="color: black;">Hola ${userName},</p>
    <p>Espero que te encuentres muy bien.</p>
    <p>Te compartimos la cotización sobre el equipo que buscas arrendar. En Mako, entendemos lo importante que es contar con herramientas de calidad para el éxito de tus proyectos, y estamos aquí para ofrecerte las mejores opciones. 🙌</p>
    <p>Si tienes alguna pregunta o deseas realizar ajustes en la cotización, no dudes en contactarnos 📲. Estamos aquí para ayudarte a encontrar la mejor solución.</p>
    <p>Agradecemos tu confianza en Mako y esperamos trabajar contigo pronto. 🚀</p>
    <p>Saludos,</p>
    <p>Valentina<br>Equipo ventas Mako</p>
  `;

  return { subject, message, attachmentBuffer: pdfBuffer };
};

const createNewContactEmail = ({ name, email, phone, service }) => {
  const subject = 'Nuevo contacto registrado en Mako.mx';
  const message = `
    <p style="color: black;">Hola,</p>
    <p>Se ha registrado un nuevo contacto en Mako.mx:</p>
    <ul>
      <li><strong>Nombre:</strong> ${name}</li>
      <li><strong>Correo:</strong> ${email}</li>
      <li><strong>Teléfono:</strong> ${phone}</li>
      <li><strong>Servicio de interés:</strong> ${service}</li>
    </ul>
    <p>Saludos,<br>Equipo Mako</p>
  `;
  return { subject, message };
};

// Export the functions
module.exports = {
  createCodeValidationEmail,
  sendEmail,
  createQuotationEmail,
  createEmailNewUser,
  createNewContactEmail
};
