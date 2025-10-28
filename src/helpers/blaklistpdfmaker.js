const puppeteer = require('puppeteer');
const { getResponseBlacklist, updateBlacklistDoc } = require('../controllers/webhook.controller');
const { getShareholderResponseBlacklist, updateShareholderBlacklistDoc } = require('../controllers/buroShareholder.controller');

const dictionary_lists = {
    "listas": {
        "PPE": {
            "descripcion": "Persona Políticamente Expuesta (PEP) - Políticos - Actualización Diaria",
            "accion": "No descartado"
        },
        "PEPINT": {
            "descripcion": "Persona Políticamente Expuesta Internacional (CIA) - Políticos - Actualización semanal",
            "accion": "No descartado"
        },
        "OFAC": {
            "descripcion": "Specially Designated Nationals (SDN) - Lavado de activos y financiación del terrorismo - Actualización Indefinida",
            "accion": "Descartado"
        },
        "OFACN": {
            "descripcion": "Non-Specially Designated Nationals List (Non-SDN) - Lavado de activos y financiación del terrorismo - Actualización Indefinida",
            "accion": "Descartado"
        },
        "ONU": {
            "descripcion": "Organización de las Naciones Unidas (Consejo de Seguridad) - Terroristas, criminales, sancionados y tráfico de armas - Actualización 2 veces a la semana",
            "accion": "Descartado"
        },
        "SAT69B": {
            "descripcion": "Servicio de Administración Tributaria Art. 69-B CFF - Fraude - Actualización semanal",
            "accion": "Descartado"
        }
    }
};

function generateHTMLTemplate(data, dictionary) {
    let html = `
     <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Reporte Blacklist</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 20mm;
            }
            /* Forzar impresión exacta de colores, incluyendo fondos */
            * {
              -webkit-print-color-adjust: exact;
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
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 20px;
            }
            table, th, td {
              border: 1px solid #ccc;
            }
            th, td {
              padding: 8px;
              text-align: left;
            }
            th {
              background-color: #04d885;
              color: white;
            }
            a {
              text-decoration: none;
              color: #04d885;
            }
            a:hover {
              text-decoration: underline;
            }
          </style>
        </head>
        <body>
          <h1>Reporte Blacklist</h1>
          <!-- Resumen de la Persona -->
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>RFC</th>
                <th>Lista</th>
                <th>Descripción Lista</th>
                <th>% de Coincidencia</th>
                <th>Ver Reporte</th>
              </tr>
            </thead>
            <tbody>
    `;
  
    // Se recorre cada registro para armar la tabla resumen y se añade el vínculo
    data?.forEach((item, index) => {
      const listData = item.LISTA && dictionary.listas[item.LISTA] ? dictionary.listas[item.LISTA] : null;
      const descripcion = listData ? listData.descripcion : 'Undefined';
      const accion = listData ? listData.accion : 'Undefined';
      html += `
              <tr>
                <td>${item.NOMBRECOMP || item.NAME|| item.CONTRIBUYENTE ||'Undefined'}</td>
                <td>${item.RFC || 'Undefined'}</td>
                <td>${item.LISTA || ''}</td>
                <td>${descripcion}</td>
                <td>${item.COINCIDENCIA}</td>
                <td><a href="#registro-${index}">Ver Reporte ${index + 1}</a></td>
              </tr>
      `;
    });
  
    html += `
            </tbody>
          </table>
          
          <!-- Detalle de cada registro -->
    `;
  
    data?.forEach((item, index) => {
      // Se asigna un id al contenedor de cada registro para permitir el salto del vínculo
      html += `<div id="registro-${index}" class="registro">
        <div class="section-title">Reporte ${index + 1}</div>`;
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
  
async function generatePDFWithPuppeteer(userPhone, isShareholder = false) {
    // 1) Obtener data desde la BD (el JSON con la blacklist)
    //TODO: validar que la respuesta sea correcta.
    let jsonData = null;
    if (isShareholder) {
        jsonData = await getShareholderResponseBlacklist(userPhone);
    } else {
      jsonData = await getResponseBlacklist(userPhone);
    }
    if (!jsonData) {
        throw new Error(`No se encontró respuesta de blacklist para userPhone=${userPhone}`);
    }
    let responseJSON;
    if (typeof jsonData === 'string') {
      responseJSON = JSON.parse(jsonData); // Parse si es una cadena JSON
    } else if (typeof jsonData === 'object') {
        responseJSON = jsonData; // Usar directamente si ya es un objeto
    } else {
        throw new Error(`El formato de jsonData no es válido: ${typeof jsonData}`);
    }
    const htmlContent = generateHTMLTemplate(responseJSON.data, dictionary_lists);

    // 2) Inicializa Puppeteer
    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        timeout: 300000  // 60 segundos
    });
    const page = await browser.newPage();

    // 3) Carga el HTML en la página
    await page.setContent(htmlContent, { waitUntil: 'networkidle2' });

    // 4) Genera el PDF como Buffer (sin path)
    const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
            top: '20mm',
            right: '20mm',
            bottom: '20mm',
            left: '20mm',
        },
        // path: undefined => Puppeteer devolverá un Buffer
    });

    await browser.close();

    // 5) Guardar el Buffer en la columna "BlacklistDoc"
    if (isShareholder) {
        await updateShareholderBlacklistDoc(userPhone, pdfBuffer);
    } else {
      await updateBlacklistDoc(userPhone, pdfBuffer);
    }

    console.log(`PDF (Blacklist) generado y guardado en BD como BLOB para userPhone=${userPhone}`);
};

module.exports = { generatePDFWithPuppeteer };