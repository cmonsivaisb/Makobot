const fs = require("fs");
const path = require('path');
const puppeteer = require('puppeteer');

const jsonData = {
  "data": [
    {
      "RFC": "CUSL800419KP3",
      "AREA": "Presidencia Municipal",
      "CURP": "CUSL800419HCLRRS06",
      "SEXO": "Masculino",
      "LISTA": "PPE",
      "NOMBRE": "Luis Jorge",
      "PUESTO": "Regidor",
      "ENTIDAD": "Coahuila",
      "ESTATUS": "Inactivo",
      "IDDISPO": 331,
      "MATERNO": "Serna",
      "PATERNO": "Cuerda",
      "APELLIDOS": "Cuerda Serna",
      "ID_PERSONA": "QEQ0354947",
      "NOMBRECOMP": "Luis Jorge Cuerda Serna",
      "DEPENDENCIA": "MUNICIPIO TORREON",
      "DISPOSICION": "Poder Ejecutivo Municipal",
      "COINCIDENCIA": 74,
      "FECHA_CARGO_FIN": "31/12/2024",
      "FECHA_CARGO_INI": "01/01/2022",
      "CATEGORIA_RIESGO": "PEP",
      "FECHA_NACIMIENTO": "19/04/1980",
      "twitter_DESCRIPCION": "@CuerdaJorge"
    },
    {
      "RFC": "CUSL800419KP3",
      "AREA": "Presidencia Municipal",
      "CURP": "CUSL800419HCLRRS06",
      "SEXO": "Masculino",
      "LISTA": "PPE",
      "NOMBRE": "Luis Jorge",
      "PUESTO": "Regidor",
      "ENTIDAD": "Coahuila",
      "ESTATUS": "Activo",
      "IDDISPO": 331,
      "MATERNO": "Serna",
      "PATERNO": "Cuerda",
      "APELLIDOS": "Cuerda Serna",
      "ID_PERSONA": "QEQ0453222",
      "NOMBRECOMP": "Luis Jorge Cuerda Serna",
      "DEPENDENCIA": "MUNICIPIO TORREON",
      "DISPOSICION": "Poder Ejecutivo Municipal",
      "COINCIDENCIA": 74,
      "FECHA_CARGO_INI": "01/01/2025",
      "CATEGORIA_RIESGO": "PEP",
      "FECHA_NACIMIENTO": "19/04/1980",
      "twitter_DESCRIPCION": "@CuerdaJorge"
    },
  ],
  "success": true
};

function generateHTMLTemplate(data) {
    let html = `
      <!DOCTYPE html>
      <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Blacklist</title>
          <style>
            @page {
              size: A4;
              margin: 20mm;
            }
            h1, h2, h3 {
              font-family: 'Montserrat', Arial, sans-serif;
              font-weight: 600;
            }
            p, div {
              font-family: 'Montserrat', Arial, sans-serif;
              font-weight: 400;
            }
            body {
              margin: 0;
              padding: 20px;
              box-sizing: border-box;
            }
            .header {
              color: white;
              text-align: center;
              padding: 0;
            }
            .header img {
              max-width: 350px;
            }
            .section-title {
              background-color: #04d885;
              color: white;
              font-size: 16px;
              padding: 5px;
              text-align: left;
              font-weight: bold;
              margin-bottom: 10px;
            }
            .field {
              margin-bottom: 10px;
            }
            .field strong {
              font-weight: bold;
            }
            .registro {
              margin-bottom: 20px;
              padding-bottom: 10px;
              border-bottom: 1px solid #ccc;
            }
          </style>
        </head>
        <body>
          <h1>BlackList Report</h1>
    `;
  
    data.forEach((item, index) => {
      html += `<div class="registro">
        <div class="section-title">Registro ${index + 1}</div>`;
      for (const key in item) {
        html += `<div class="field"><strong>${key}</strong>: ${item[key]}</div>`;
      }
      html += `</div>`;
    });
  
    html += `
        </body>
      </html>
    `;
    return html;
  }
  

async function generatePDFWithPuppeteer(jsonData, filename) {
  const htmlContent = generateHTMLTemplate(jsonData.data);
  
  // Inicia Puppeteer
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  // Establece el contenido HTML de la página
  await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
  
  const outputPath = path.join(__dirname, '../src/documents', filename);
      await page.pdf({
          path: outputPath,
          format: "A4",
          printBackground: true,
          margin: {
              top: "20mm",
              right: "20mm",
              bottom: "20mm",
              left: "20mm",
          },
      });
  
      await browser.close();
      console.log(`PDF generated successfully: ${outputPath}`);
  };
  

  generatePDFWithPuppeteer(jsonData, "test.pdf").catch(error => console.error('Error al generar el PDF:', error));