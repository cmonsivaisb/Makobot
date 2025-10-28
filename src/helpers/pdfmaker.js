const fs = require("fs");
const path = require('path');
const puppeteer = require("puppeteer");
const { updateCotizacionPdf } = require("../controllers/cotizacion.controller");
const { calculateRentaMensual, getLeasingPeriods } = require('./calculateQuotation');

const getCurrentDateInSpanish = () => {
    const date = new Date();
    const options = { year: "numeric", month: "long", day: "numeric" };
    return new Intl.DateTimeFormat("es-ES", options).format(date);
};

// Helper function to format product name
const formatProductName = (marca, modelo) => {
    const marcaText = marca && marca !== "Por definir" ? marca : "";
    const modeloText = modelo && modelo !== "Por definir" ? modelo : "";
    
    if (!marcaText && !modeloText) {
        return "Por Definir";
    }
    
    if (marcaText && modeloText) {
        return `${marcaText} ${modeloText}`;
    }
    
    return marcaText || modeloText;
};

async function generateDynamicTable (data, periods, totalWithIVA, category) {
    // Generate headers
    const headers = periods.map(period => `<th>${period} meses</th>`).join('');

    // Define grouped rows (align with client design)
    const sections = [
        {
            header: ' ',
            rows: [
                {
                    label: 'Renta mensual',
                    values: await Promise.all(
                      periods.map(async (period) => {
                        try {
                          const { rentaMensual } = await calculateRentaMensual(totalWithIVA, category, period);
                          return `$${formatCurrency(rentaMensual)}`;
                        } catch (err) {
                            return 'TBD';
                        }
                      })
                    ),
                },                
                {
                    label: 'Seguro Mensual',
                    values: await Promise.all(periods.map(async (period) => {
                        try {
                            const { insurance } = await calculateRentaMensual(totalWithIVA, category, period);
                            return `$${formatCurrency(insurance)}`;
                        } catch (err) {
                            return 'TBD';
                        }
                    })),
                },
                {
                    label: '<strong>Renta Total</strong>',
                    values: await Promise.all(periods.map(async (period) => {
                        try {
                            const { rentaMensual, insurance } = await calculateRentaMensual(totalWithIVA, category, period);
                            const rentaTotal = rentaMensual + insurance;
                            return `<strong>$${formatCurrency(rentaTotal)}</strong>`;
                        } catch (err) {
                            return 'TBD';
                        }
                    })),
                },
            ],
        },
        {
            header: 'Pago inicial',
            rows: [
                {
                    label: 'Renta mensual',
                    values: await Promise.all(
                      periods.map(async (period) => {
                        try {
                          const { rentaMensual } = await calculateRentaMensual(totalWithIVA, category, period);
                          return `$${formatCurrency(rentaMensual)}`;
                        } catch (err) {
                          return 'TBD'; // Handle errors gracefully
                        }
                      })
                    ),
                },                                 
                totalWithIVA >= 1000000 && { // Condicional para incluir la fila solo si aplica
                    label: 'Registro de contrato',
                    values: periods.map(() => {
                        // Fixed value of 6,500
                        return `$${formatCurrency(6500)}`;
                    }),
                },
                {
                    label: 'Comisión de apertura',
                    values: periods.map(() => {
                        // Calculate 1% of totalWithIVA
                        const comision = totalWithIVA * 0.01;
                        return `$${formatCurrency(comision)}`;
                    }),
                },
            ].filter(Boolean),
        },
        {
            header: ' ',
            rows: [
                {
                    label: '<strong>Pago inicial total</strong>',
                    values: await Promise.all(
                        periods.map(async (period) => {
                            try {
                                const { rentaMensual } = await calculateRentaMensual(totalWithIVA, category, period);
                                const depositoGarantia = rentaMensual || 0; // Se usa rentaMensual como Depósito en garantía
                                const registroContrato = 6500; // Valor fijo
                                const comisionApertura = totalWithIVA * 0.01; // 1% de totalWithIVA
                                const total = (depositoGarantia * 2) + registroContrato + comisionApertura;
                                // Return formatted value
                                return `<strong>$${formatCurrency(total)}</strong>`;
                            } catch (err) {
                                console.error(`Error calculating Pago inicial total for period ${period}:`, err.message);
                                return '<strong>TBD</strong>';
                            }
                        })
                    ),
                },                
            ],
        },

        {
            header: ' ',
            rows: [
                {
                    label: '<strong>Opción a compra (valor residual)<strong>',
                    values: await Promise.all(periods.map(async (period) => {
                        try {
                            const { residual } = await calculateRentaMensual(totalWithIVA, category, period);
                            return `$${formatCurrency(residual)}`;
                        } catch (err) {
                            return 'TBD';
                        }
                    })),
                },
            ],
        },
    ];

    // Generate rows and headers dynamically
    const rowsHtml = sections
        .map(section => {
            const sectionHtml = [];

            // Add section header if defined
            if (section.header) {
                sectionHtml.push(`<tr class="section-header"><td colspan="${periods.length + 1}">${section.header}</td></tr>`);
            }

            // Add rows
            section.rows.forEach(row => {
                const cols = row.values.map(value => `<td>${value}</td>`).join('');
                sectionHtml.push(`<tr class="section-row"><td>${row.label}</td>${cols}</tr>`);
            });

            return sectionHtml.join('');
        })
        .join('');

    return { headers, rowsHtml };
};

const generateFiscalSavingsTable = async (totalWithIVA, category, periods) => {
    const ISR_RATE = 0.3; // ISR savings rate (30%)
    const IVA_RATE = 0.16; // IVA rate (16%)
    const registroContrato = 6500; // Fixed value for Registro de contrato
    const comisionApertura = totalWithIVA * 0.01; // 1% of totalWithIVA

    // Generate rows dynamically
    const rows = await Promise.all(periods.map(async (period) => {
        const { rentaMensual } = await calculateRentaMensual(totalWithIVA, category, period); // Renta mensual con IVA
        const montoDeducir = (rentaMensual * period) + comisionApertura + registroContrato; // Monto a deducir
        const ahorroISR = montoDeducir * ISR_RATE; // Ahorro en ISR
        const ivaAcreditable = montoDeducir * IVA_RATE; // IVA Acreditable
        const ahorroFiscalTotal = ahorroISR + ivaAcreditable; // Ahorro fiscal total

        return `
            <tr>
                <td>${period} meses</td>
                <td>$${formatCurrency(montoDeducir)}</td>
                <td>$${formatCurrency(ahorroISR)}</td>
                <td>$${formatCurrency(ivaAcreditable)}</td>
                <td>$${formatCurrency(ahorroFiscalTotal)}</td>
            </tr>
        `;
    }));

    return `
        <table class="fiscal-table">
            <thead>
                <tr>
                    <th>Plazo</th>
                    <th>Monto a deducir</th>
                    <th>Ahorro en ISR</th>
                    <th>IVA Acreditable</th>
                    <th>Ahorro fiscal total</th>
                </tr>
            </thead>
            <tbody>
                ${rows.join('')}
            </tbody>
        </table>
        <div class="terms-section">
            <div class="field" style="margin-bottom: 0px;">
                <strong>TÉRMINOS Y CONDICIONES</strong>   
            </div>

            <small style="color:grey;">
                *Cotización preliminar, sujeta a revisión y aprobación del crédito, pago de la primera mensualidad a la firma del contrato.
                El pago final corresponde al valor residual menos el depósito de garantía.
            </small>
            <br>
            <small style="color:grey;">
                Cotización será ajustada al día que se efectúe la compra, de acuerdo al tipo de cambio del día correspondiente.
            </small>
            
        </div>
    `;
};

const formatCurrency = (amount) => {
    const roundedAmount = Math.round(amount);
    return new Intl.NumberFormat("es-MX", {
        style: "currency",
        currency: "MXN",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(roundedAmount);
};

const loadTemplate = (templatePath, data) => {
    let template = fs.readFileSync(templatePath, "utf-8");
    for (const key in data) {
        const placeholder = `{{${key}}}`;
        if (data[key]) {
            // Reemplaza el placeholder con el valor correspondiente
            template = template.replace(new RegExp(placeholder, "g"), data[key]);
        } else {
            // Si el valor es vacío, elimina la línea completa que contiene el placeholder
            template = template.replace(new RegExp(`.*{{${key}}}.*\\n?`, "g"), "");
        }
    }
    return template;
};

async function generatePDF(params) {
    // Si hay múltiples productos, usar la nueva función
    if (params.productos && Array.isArray(params.productos)) {
        return await generateMultipleProductsPDF(params);
    }
    
    // Mantener la funcionalidad original para productos individuales
    let totalWithIVA = params.total_with_iva;
    let totalValue = parseFloat(totalWithIVA / 1.16).toFixed(2);
    let ivaValue = parseFloat(totalWithIVA - totalValue).toFixed(2);
    let ivaLabel = "IVA (16%)";
    
    if (params.category === "Maquinaria Agrícola") {
        totalValue = parseFloat(totalWithIVA).toFixed(2);
        ivaValue = 0;
        ivaLabel = "IVA (0%)";
    }
    const currentDate = getCurrentDateInSpanish();

    const data = {
        client_name: params.client_name,
        company_name: params.company_name === "N/A" ? "" : params.company_name,
        brand: params.brand,
        model: params.model,
        multiple_products_section: "", // Vacío para productos individuales
        iva_label: ivaLabel,
        total_value: `$${formatCurrency(totalValue)}`,
        iva_value: `$${formatCurrency(ivaValue)}`,
        total_with_iva: `$${formatCurrency(totalWithIVA)}`,
        current_date: currentDate
    };

    const periods = await getLeasingPeriods(params.category);
    if (!periods.length) {
        throw new Error(`Invalid category: ${params.category}. Please check your inputs.`);
    }
    
    const { headers, rowsHtml } = await generateDynamicTable(data, periods, totalWithIVA, params.category);
    data.table_headers = headers;
    data.table_rows = rowsHtml;

    const fiscalSavingsTable = await generateFiscalSavingsTable(totalWithIVA, params.category, periods);
    data.fiscal_savings_table = fiscalSavingsTable;

    const templatePath = path.join(__dirname, '../documents/template.html');
    const htmlContent = loadTemplate(templatePath, data);

    const browser = await puppeteer.launch({
        headless: true,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
        ],
        timeout: 60000 // 60 segundos
    });
    const page = await browser.newPage();
    await page.setContent(htmlContent);

    const pdfBuffer = await page.pdf({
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
    await updateCotizacionPdf(params.convoId, pdfBuffer);

    return pdfBuffer;
};

// Función para generar PDF con múltiples productos
async function generateMultipleProductsPDF(params) {
    const { productos, client_name, company_name, total_with_iva } = params;

    let totalWithIVA = parseFloat(total_with_iva);
    let totalValue = parseFloat(totalWithIVA / 1.16).toFixed(2);
    let ivaValue = parseFloat(totalWithIVA - totalValue).toFixed(2);
    let ivaLabel = "IVA (16%)";
    
    // Verificar si algún producto es de Maquinaria Agrícola
    const hasAgriculturalMachinery = productos.some(p => p.Categoria === "Maquinaria Agrícola");
    if (hasAgriculturalMachinery) {
        totalValue = parseFloat(totalWithIVA).toFixed(2);
        ivaValue = 0;
        ivaLabel = "IVA (0%)";
    }
    
    const currentDate = getCurrentDateInSpanish();

    // Crear lista de productos para el PDF
    const productosListHtml = productos.map((producto, index) => {
        const productName = formatProductName(producto.Marca, producto.Modelo);
        return `
            <tr>
                <td style="border: 1px solid #ddd; padding: 4px 6px; font-size: 12px;">${index + 1}</td>
                <td style="border: 1px solid #ddd; padding: 4px 6px; font-size: 12px;">${producto.Categoria}</td>
                <td style="border: 1px solid #ddd; padding: 4px 6px; font-size: 12px;">${productName}</td>
                <td style="border: 1px solid #ddd; padding: 4px 6px; font-size: 12px;">$${formatCurrency(producto.Precio)}</td>
            </tr>
        `;
    }).join('');

    const multipleProductsSection = `
      <div class="field">
        <strong>Productos a cotizar:</strong>
      </div>
      <table class="productos-table" style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 12px;">
        <thead>
          <tr style="background-color: #f5f5f5;">
            <th style="border: 1px solid #ddd; padding: 4px 6px; text-align: left; width: 8%;">#</th>
            <th style="border: 1px solid #ddd; padding: 4px 6px; text-align: left; width: 25%;">Categoría</th>
            <th style="border: 1px solid #ddd; padding: 4px 6px; text-align: left; width: 47%;">Producto</th>
            <th style="border: 1px solid #ddd; padding: 4px 6px; text-align: left; width: 20%;">Precio Total Con IVA</th>
          </tr>
        </thead>
        <tbody>
          ${productosListHtml}
        </tbody>
      </table>
    `;

    const data = {
        client_name: client_name,
        company_name: company_name === "N/A" ? "" : company_name,
        brand: "", // Vacío para múltiples productos
        model: "", // Vacío para múltiples productos
        multiple_products_section: multipleProductsSection,
        iva_label: ivaLabel,
        total_value: `$${formatCurrency(totalValue)}`,
        iva_value: `$${formatCurrency(ivaValue)}`,
        total_with_iva: `$${formatCurrency(totalWithIVA)}`,
        current_date: currentDate
    };

    // Usar la categoría del primer producto para determinar los períodos
    const mainCategory = productos[0].Categoria;
    const periods = await getLeasingPeriods(mainCategory);
    if (!periods.length) {
        throw new Error(`Invalid category: ${mainCategory}. Please check your inputs.`);
    }
    
    const { headers, rowsHtml } = await generateDynamicTable(data, periods, totalWithIVA, mainCategory);
    data.table_headers = headers;
    data.table_rows = rowsHtml;

    const fiscalSavingsTable = await generateFiscalSavingsTable(totalWithIVA, mainCategory, periods);
    data.fiscal_savings_table = fiscalSavingsTable;

    const templatePath = path.join(__dirname, '../documents/template.html');
    const htmlContent = loadTemplate(templatePath, data);

    // Usar puppeteer para generar el PDF (igual que en la función original)
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
        ],
        timeout: 60000 // 60 segundos
    });
    const page = await browser.newPage();
    await page.setContent(htmlContent);

    const pdfBuffer = await page.pdf({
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
    
    // Guardar en la base de datos usando la función existente
    await updateCotizacionPdf(params.convoId, pdfBuffer);
    
    return pdfBuffer;
}

const waitForFile = async (filePath, timeout = 60000, interval = 1000) => {
    const start = Date.now();

    while (Date.now() - start < timeout) {
        if (fs.existsSync(filePath)) {
            return true; // File exists
        }
        console.log(filePath,"not found")
        await new Promise(resolve => setTimeout(resolve, interval)); // Wait for the next interval
    }

    return false; // Timed out
};

module.exports = {
    generatePDF,
    generateMultipleProductsPDF,
    waitForFile
};
