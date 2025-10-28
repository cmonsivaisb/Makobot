const PDFDocument = require('pdfkit');
const { getResponseBuro, updateResponseDoc } = require('../controllers/webhook.controller');
const { getShareholderResponseBuro, updateShareholderResponseDoc } = require('../controllers/buroShareholder.controller');

async function generatePDFBuro(userPhone, isShareholder = false) {
    return new Promise(async (resolve, reject) => {
        try {
            // 1) Obtener la respuesta JSON guardada
            const raw = isShareholder
                ? await getShareholderResponseBuro(userPhone)
                : await getResponseBuro(userPhone);
            if (!raw) return reject(new Error('Registro no encontrado'));

            const jsonResponse = typeof raw === 'string' ? JSON.parse(raw) : raw;
            const isPersonaFisica = jsonResponse.respuesta !== undefined;
            const datos = isPersonaFisica
                ? jsonResponse.respuesta.persona
                : jsonResponse;

            if (!datos) return reject(new Error('Estructura del JSON no válida'));

            // 2) Preparar el PDF
            const doc = new PDFDocument();
            const chunks = [];
            doc.on('data', chunk => chunks.push(chunk));
            doc.on('end', async () => {
                const buffer = Buffer.concat(chunks);
                if (isShareholder) {
                    await updateShareholderResponseDoc(userPhone, buffer);
                } else {
                    await updateResponseDoc(userPhone, buffer);
                }
                resolve(true);
            });

            // 3) Cabecera
            doc.fontSize(16)
                .font('Helvetica-Bold')
                .text('Reporte de Buró de Crédito', { align: 'center' })
                .moveDown(0.5);
            doc.font('Helvetica');

            if (isPersonaFisica) {
                // === Persona Física ===
                const {
                    encabezado = {},
                    nombre = {},
                    domicilios = [],
                    empleos = [],
                    cuentas = [],
                    consultaEfectuadas = [],
                    resumenReporte = [],
                    hawkAlertConsulta = [],
                    hawkAlertBD = [],
                    scoreBuroCredito = []
                } = datos;

                // Encabezado
                doc.fontSize(12)
                    .text(`Versión: ${encabezado.version ?? 'N/A'}`)
                    .text(`Referencia: ${encabezado.numeroReferenciaOperador ?? 'N/A'}`)
                    .text(`Clave País: ${encabezado.clavePais ?? 'N/A'}`)
                    .text(`ID Buró: ${encabezado.identificadorBuro ?? 'N/A'}`)
                    .text(`Otorgante: ${encabezado.claveOtorgante ?? 'N/A'}`)
                    .text(`Consumidor Principal: ${encabezado.claveRetornoConsumidorPrincipal ?? 'N/A'}`)
                    .text(`Consumidor Secundario: ${encabezado.claveRetornoConsumidorSecundario ?? 'N/A'}`)
                    .text(`Control: ${encabezado.numeroControlConsulta ?? 'N/A'}`)
                    .moveDown();

                // Nombre
                const fullName = [
                    nombre.primerNombre,
                    nombre.segundoNombre,
                    nombre.apellidoPaterno,
                    nombre.apellidoMaterno
                ].filter(Boolean).join(' ');
                doc.text(`Nombre: ${fullName || 'N/A'}`)
                    .text(`RFC: ${nombre.rfc ?? 'N/A'}`)
                    .text(`Nacionalidad: ${nombre.nacionalidad ?? 'N/A'}`)
                    .text(`Residencia: ${nombre.residencia ?? 'N/A'}`)
                    .text(`Estado Civil: ${nombre.estadoCivil ?? 'N/A'}`)
                    .text(`Sexo: ${nombre.sexo ?? 'N/A'}`)
                    .text(`Clave Impuestos Otro País: ${nombre.claveImpuestosOtroPais ?? 'N/A'}`)
                    .text(`Clave Otro País: ${nombre.claveOtroPais ?? 'N/A'}`)
                    .moveDown();

                // Domicilios
                doc.fillColor('blue').fontSize(14).text('Domicilios', { underline: true }).fillColor('black');
                if (domicilios.length) {
                    domicilios.forEach((dom, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) Dirección: ${[
                                dom.direccion1,
                                dom.coloniaPoblacion,
                                dom.delegacionMunicipio,
                                dom.ciudad,
                                dom.estado,
                                dom.cp
                            ].filter(Boolean).join(', ') || 'N/A'}`)
                            .text(`Fecha Residencia: ${dom.fechaResidencia ?? 'N/A'}`)
                            .text(`Teléfono: ${dom.numeroTelefono ?? 'N/A'}`)
                            .text(`Tipo Domicilio: ${dom.tipoDomicilio ?? 'N/A'}`)
                            .text(`Indicador Especial: ${dom.indicadorEspecialDomicilio ?? 'N/A'}`)
                            .text(`País: ${dom.codPais ?? 'N/A'}`)
                            .text(`Fecha Reporte: ${dom.fechaReporteDireccion ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay domicilios disponibles').moveDown();
                }

                // Empleos
                doc.fillColor('blue').fontSize(14).text('Empleos', { underline: true }).fillColor('black');
                if (empleos.length) {
                    empleos.forEach((emp, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) Empresa: ${emp.nombreEmpresa ?? 'N/A'}`)
                            .text(`Fecha Contratación: ${emp.fechaContratacion ?? 'N/A'}`)
                            .text(`Dirección: ${emp.direccion1 || 'N/A'}`)
                            .text(`País: ${emp.codPais ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay empleos disponibles').moveDown();
                }

                // Cuentas
                doc.fillColor('blue').fontSize(14).text('Cuentas', { underline: true }).fillColor('black');
                if (cuentas.length) {
                    cuentas.forEach((cta, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) Otorgante: ${cta.nombreOtorgante ?? 'N/A'}`)
                            .text(`Tipo Cuenta: ${cta.tipoCuenta ?? 'N/A'}`)
                            .text(`Contrato: ${cta.tipoContrato ?? 'N/A'}`)
                            .text(`Monto a Pagar: ${cta.montoPagar ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay cuentas disponibles').moveDown();
                }

                // Consultas efectuadas
                doc.fillColor('blue').fontSize(14).text('Consultas efectuadas', { underline: true }).fillColor('black');
                if (consultaEfectuadas.length) {
                    consultaEfectuadas.forEach((c, i) => {
                        doc.text(`(${i + 1}) Fecha: ${c.fechaConsulta ?? 'N/A'}`)
                            .text(`Otorgante: ${c.nombreOtorgante ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.text('No hay consultas').moveDown();
                }

                // Resumen del Reporte
                doc.fillColor('blue').fontSize(14).text('Resumen del Reporte', { underline: true }).fillColor('black');
                if (resumenReporte.length) {
                    const r = resumenReporte[0];
                    doc.fontSize(12)
                        .text(`No. Cuentas: ${r.numeroCuentas ?? 'N/A'}`)
                        .text(`Cuentas Revolventes Abiertas: ${r.cuentasRevolventesAbiertas ?? 'N/A'}`)
                        .moveDown();
                } else {
                    doc.fontSize(12).text('No hay resumen disponible').moveDown();
                }

                // Alertas Consulta
                doc.fillColor('blue').fontSize(14).text('Alertas Consulta', { underline: true }).fillColor('black');
                if (hawkAlertConsulta.length) {
                    const a = hawkAlertConsulta[0];
                    doc.text(`Fecha: ${a.fechaReporte ?? 'N/A'}`)
                        .text(`Mensaje: ${a.mensaje ?? 'N/A'}`)
                        .moveDown();
                } else {
                    doc.text('No hay alertas consulta').moveDown();
                }

                // Alertas BD
                doc.fillColor('blue').fontSize(14).text('Alertas BD', { underline: true }).fillColor('black');
                if (hawkAlertBD.length) {
                    hawkAlertBD.forEach((b, i) => {
                        doc.text(`(${i + 1}) Código: ${b.codigoClave ?? 'N/A'}`)
                            .text(`Mensaje: ${b.mensaje ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.text('No hay alertas BD').moveDown();
                }

                // Score
                doc.fillColor('blue').fontSize(14).text('Score', { underline: true }).fillColor('black');
                if (scoreBuroCredito.length) {
                    const s = scoreBuroCredito[0];
                    doc.text(`Nombre Score: ${s.nombreScore ?? 'N/A'}`)
                        .text(`Valor Score: ${s.valorScore ?? 'N/A'}`)
                        .text(`Razones: ${(s.codigoRazon || []).join(', ') || 'N/A'}`)
                        .moveDown();
                } else {
                    doc.text('No hay score').moveDown();
                }

            } else {
                // === Persona Moral ===
                const {
                    encabezado = {},
                    datosGenerales = {},
                    hawkHc = [],
                    hawkHr = [],
                    declarativa = {},
                    accionista = [],
                    creditoFinanciero = [],
                    historia = [],
                    creditoComercial = [],
                    historialConsultas = {}
                } = datos;

                // --- Encabezado ---
                doc.fontSize(12)
                    .text(`Clave Retorno: ${encabezado.claveRetorno ?? 'N/A'}`)
                    .text(`ID Transacción: ${encabezado.identificadorTransaccion ?? 'N/A'}`)
                    .text(`Fecha Consulta: ${encabezado.fechaConsulta ?? 'N/A'}`)
                    .moveDown();

                // --- Datos Generales ---
                doc.fillColor('blue').fontSize(14).text('Datos Generales', { underline: true }).fillColor('black').fontSize(12);
                doc.text(`Tipo Cliente: ${datosGenerales.tipoCliente ?? 'N/A'}`)
                    .text(`RFC: ${datosGenerales.rfcCliente ?? 'N/A'}`)
                    .text(`Nombre: ${datosGenerales.nombre ?? 'N/A'}`)
                    .text(`Dirección: ${datosGenerales.direccion1 ?? 'N/A'}`)
                    .text(`Colonia: ${datosGenerales.coloniaPoblacion ?? 'N/A'}`)
                    .text(`Municipio: ${datosGenerales.delegacionMunicipio ?? 'N/A'}`)
                    .text(`Ciudad: ${datosGenerales.ciudad ?? 'N/A'}`)
                    .text(`Estado: ${datosGenerales.estado ?? 'N/A'}`)
                    .text(`CP: ${datosGenerales.codigoPostal ?? 'N/A'}`)
                    .text(`País: ${datosGenerales.pais ?? 'N/A'}`)
                    .text(`Teléfono: ${datosGenerales.telefono ?? 'N/A'}`)
                    .text(`Extensión: ${datosGenerales.extension ?? 'N/A'}`)
                    .text(`Fax: ${datosGenerales.fax ?? 'N/A'}`)
                    .text(`Calificación Cartera: ${datosGenerales.calificacionCartera ?? 'N/A'}`)
                    .text(`Actividad Económica 1: ${datosGenerales.actividadEconomica1 ?? 'N/A'}`)
                    .text(`Actividad Económica 2: ${datosGenerales.actividadEconomica2 ?? 'N/A'}`)
                    .text(`Actividad Económica 3: ${datosGenerales.actividadEconomica3 ?? 'N/A'}`)
                    .text(`Prevención: ${datosGenerales.clavePrevencion ?? 'N/A'}`)
                    .text(`Ent. Financiera 3m: ${datosGenerales.consultaEntidadFinancieraUltimos3Meses ?? 'N/A'}`)
                    .text(`Ent. Financiera 12m: ${datosGenerales.consultaEntidadFinancieraUltimos12Meses ?? 'N/A'}`)
                    .text(`Ent. Financiera 24m: ${datosGenerales.consultaEntidadFinancieraUltimos24Meses ?? 'N/A'}`)
                    .text(`Ent. Financiera >24m: ${datosGenerales.consultaEntidadFinancieraMas24Meses ?? 'N/A'}`)
                    .text(`Emp. Comercial 3m: ${datosGenerales.consultaEmpresaComercialUltimos3Meses ?? 'N/A'}`)
                    .text(`Emp. Comercial 12m: ${datosGenerales.consultaEmpresaComercialUltimos12Meses ?? 'N/A'}`)
                    .text(`Emp. Comercial 24m: ${datosGenerales.consultaEmpresaComercialUltimos24Meses ?? 'N/A'}`)
                    .text(`Emp. Comercial >24m: ${datosGenerales.consultaEmpresaComercialMas24Meses ?? 'N/A'}`)
                    .text(`Info Adicional: ${datosGenerales.indicadorInformacionAdicional ?? 'N/A'}`)
                    .text(`Prev. Relacionada: ${datosGenerales.clavePrevencionPersonaRelacionada ?? 'N/A'}`)
                    .text(`Prev. Impugnada: ${datosGenerales.clavePrevencionImpugnada ?? 'N/A'}`)
                    .text(`Prev. Impugnada Rel.: ${datosGenerales.clavePrevencionImpugnadaPersonaRelacionada ?? 'N/A'}`)
                    .moveDown();

                // --- Hawk HC ---
                doc.fillColor('blue').fontSize(14).text('Hawk HC', { underline: true }).fillColor('black');
                if (hawkHc.length) {
                    hawkHc.forEach((h, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) Fecha: ${h.fechaMensajeHawk ?? 'N/A'}`)
                            .text(`Código: ${h.codigoHawk ?? 'N/A'}`)
                            .text(`Usuario Reporta: ${h.usuarioReporta ?? 'N/A'}`)
                            .text(`Descripción: ${h.descripcionPrevencionHawk ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay Hawk HC').moveDown();
                }

                // --- Hawk HR ---
                doc.fillColor('blue').fontSize(14).text('Hawk HR', { underline: true }).fillColor('black');
                if (hawkHr.length) {
                    hawkHr.forEach((h, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) Fecha: ${h.fechaMensajeHawk ?? 'N/A'}`)
                            .text(`Código: ${h.codigoHawk ?? 'N/A'}`)
                            .text(`Usuario Reporta: ${h.tipoUsuarioReporta ?? 'N/A'}`)
                            .text(`Descripción: ${h.descripcionPrevencionHawk ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay Hawk HR').moveDown();
                }

                // --- Declarativa ---
                doc.fillColor('blue').fontSize(14).text('Declarativa', { underline: true }).fillColor('black');
                if (Object.keys(declarativa).length) {
                    for (let i = 1; i <= 21; i++) {
                        const key = `declarativa${i}`;
                        doc.text(`${key}: ${declarativa[key] ?? 'N/A'}`);
                    }
                    doc.text(`RFC: ${declarativa.rfc ?? 'N/A'}`)
                        .text(`Fecha Declarativa: ${declarativa.fechaDeclarativa ?? 'N/A'}`)
                        .text(`Tipo Declarativa: ${declarativa.tipoDeclarativa ?? 'N/A'}`)
                        .text(`Tipo Otorgante: ${declarativa.tipoOtorgante ?? 'N/A'}`)
                        .text(`No. Contrato: ${declarativa.numeroContrato ?? 'N/A'}`)
                        .text(`Tipo Crédito: ${declarativa.tipoCredito ?? 'N/A'}`)
                        .moveDown();
                } else {
                    doc.fontSize(12).text('No hay datos declarativa').moveDown();
                }

                // --- Accionistas ---
                doc.fillColor('blue').fontSize(14).text('Accionistas', { underline: true }).fillColor('black');
                if (accionista.length) {
                    accionista.forEach((acc, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) RFC: ${acc.rfc ?? 'N/A'}`)
                            .text(`Tipo Persona: ${acc.tipoPersona ?? 'N/A'}`)
                            .text(`CURP: ${acc.curp ?? 'N/A'}`)
                            .text(`Nombre: ${[
                                acc.nombreAccionista,
                                acc.segundoNombre,
                                acc.apellidoPaterno,
                                acc.apellidoMaterno
                            ].filter(Boolean).join(' ') || 'N/A'}`)
                            .text(`Direc.1: ${acc.direccion1 ?? 'N/A'}`)
                            .text(`Direc.2: ${acc.direccion2 ?? 'N/A'}`)
                            .text(`Colonia: ${acc.coloniaPoblacion ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay accionistas').moveDown();
                }

                // --- Créditos Financieros ---
                doc.fillColor('blue').fontSize(14).text('Créditos Financieros', { underline: true }).fillColor('black');
                if (creditoFinanciero.length) {
                    creditoFinanciero.forEach((cf, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) RFC Cliente: ${cf.rfcCliente ?? 'N/A'}`)
                            .text(`# Cuenta: ${cf.numeroCuenta ?? 'N/A'}`)
                            .text(`Tipo Usuario: ${cf.tipoUsuario ?? 'N/A'}`)
                            .text(`Saldo Inicial: ${cf.saldoInicial ?? 'N/A'}`)
                            .text(`Moneda: ${cf.moneda ?? 'N/A'}`)
                            .text(`Apertura: ${cf.apertura ?? 'N/A'}`)
                            .text(`Plazo: ${cf.plazo ?? 'N/A'}`)
                            .text(`Tipo de Cambio: ${cf.tipoCambio ?? 'N/A'}`)
                            .text(`Clave Observación: ${cf.claveObservacion ?? 'N/A'}`)
                            .text(`Tipo Crédito: ${cf.tipoCredito ?? 'N/A'}`)
                            .text(`Saldo Vigente: ${cf.saldoVigente ?? 'N/A'}`)
                            .text(`Saldo Vencido 1-29 días: ${cf.saldoVencidoDe1a29Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 30-59 días: ${cf.saldoVencidoDe30a59Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 60-89 días: ${cf.saldoVencidoDe60a89Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 90-119 días: ${cf.saldoVencidoDe90a119Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 120-179 días: ${cf.saldoVencidoDe120a179Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido ≥180 días: ${cf.saldoVencidoDe180DiasOMas ?? 'N/A'}`)
                            .text(`Último Período Actualizado: ${cf.ultimoPeriodoActualizado ?? 'N/A'}`)
                            .text(`Pago Cierre: ${cf.pagoCierre ?? 'N/A'}`)
                            .text(`Fecha Cierre: ${cf.fechaCierre ?? 'N/A'}`)
                            .text(`Quita: ${cf.quita ?? 'N/A'}`)
                            .text(`Dación: ${cf.dacion ?? 'N/A'}`)
                            .text(`Quebranto: ${cf.quebranto ?? 'N/A'}`)
                            .text(`Histórico Pagos: ${cf.historicoPagos ?? 'N/A'}`)
                            .text(`Atraso Mayor: ${cf.atrasoMayor ?? 'N/A'}`)
                            .text(`Registro Impugnado: ${cf.registroImpugnado ?? 'N/A'}`)
                            .text(`Historia Días: ${cf.historiaDias ?? 'N/A'}`)
                            .text(`Número de Pagos: ${cf.numeroPagos ?? 'N/A'}`)
                            .text(`Frecuencia Pagos: ${cf.frecuenciaPagos ?? 'N/A'}`)
                            .text(`Monto Pago: ${cf.montoPago ?? 'N/A'}`)
                            .text(`Fecha Último Pago: ${cf.fechaUltimoPago ?? 'N/A'}`)
                            .text(`Fecha Reestructura: ${cf.fechaReestructura ?? 'N/A'}`)
                            .text(`Fecha Primer Incumplimiento: ${cf.fechaPrimerIncumplimiento ?? 'N/A'}`)
                            .text(`Saldo Insoluto: ${cf.saldoInsoluto ?? 'N/A'}`)
                            .text(`Crédito Máximo Utilizado: ${cf.creditoMaximoUtilizado ?? 'N/A'}`)
                            .text(`Fecha Ingreso Cartera Vencida: ${cf.fechaIngresoCarteraVencida ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay créditos financieros').moveDown();
                }

                // --- Historia ---
                doc.fillColor('blue').fontSize(14).text('Historia', { underline: true }).fillColor('black');
                if (historia.length) {
                    historia.forEach((h, i) => {
                        doc.fontSize(12)
                            .text(`(${i + 1}) RFC: ${h.rfc ?? 'N/A'}`)
                            .text(`Periodo: ${h.periodo ?? 'N/A'}`)
                            .text(`Saldo Vigente: ${h.saldoVigente ?? 'N/A'}`)
                            .text(`Saldo Vencido 1-29 días: ${h.saldoVencido1A29Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 30-59 días: ${h.saldoVencido30A59Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 60-89 días: ${h.saldoVencido60A89Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido ≥90 días: ${h.saldoVencidoA90Dias ?? 'N/A'}`)
                            .text(`Calificación Cartera: ${h.calificacioncartera ?? 'N/A'}`)
                            .text(`Máximo Saldo Vencido: ${h.maximoSaldoVencido ?? 'N/A'}`)
                            .text(`Mayor Número Días Vencido: ${h.mayorNumeroDiasVencido ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay historia').moveDown();
                }

                // --- Crédito Comercial ---
                doc.fillColor('blue').fontSize(14).text('Crédito Comercial', { underline: true }).fillColor('black');
                if (creditoComercial.some(cc => Object.keys(cc).length)) {
                    creditoComercial.forEach((cc, i) => {
                        if (!Object.keys(cc).length) return;
                        doc.fontSize(12)
                            .text(`(${i + 1}) RFC Cliente: ${cc.rfcCliente ?? 'N/A'}`)
                            .text(`Identificador Usuario: ${cc.identificadorUsuario ?? 'N/A'}`)
                            .text(`Saldo Total: ${cc.saldoTotal ?? 'N/A'}`)
                            .text(`Saldo Vigente: ${cc.saldoVigente ?? 'N/A'}`)
                            .text(`Saldo Vencido: ${cc.saldoVencido ?? 'N/A'}`)
                            .text(`Saldo Vencido 1-29 días: ${cc.saldoVencidoDe1a29Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 30-59 días: ${cc.saldoVencidoDe30a59Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 60-89 días: ${cc.saldoVencidoDe60a89Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 90-119 días: ${cc.saldoVencidoDe90a119Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido 120-179 días: ${cc.saldoVencidoDe120a179Dias ?? 'N/A'}`)
                            .text(`Saldo Vencido ≥180 días: ${cc.saldoVencidoDe180DiasOMas ?? 'N/A'}`)
                            .text(`Último Periodo Actualizado: ${cc.ultimoPeriodoActualizado ?? 'N/A'}`)
                            .text(`Máximo Saldo: ${cc.maximoSaldo ?? 'N/A'}`)
                            .text(`Saldo Promedio: ${cc.saldoPromedio ?? 'N/A'}`)
                            .text(`Histórico Pagos: ${cc.historicoPagos ?? 'N/A'}`)
                            .text(`Registro Impugnado: ${cc.regImpugnado ?? 'N/A'}`)
                            .moveDown(0.5);
                    });
                } else {
                    doc.fontSize(12).text('No hay crédito comercial').moveDown();
                }

                // --- Historial de Consultas ---
                doc.fillColor('blue').fontSize(14).text('Historial de Consultas', { underline: true }).fillColor('black');
                if (Object.keys(historialConsultas).length) {
                    doc.fontSize(12)
                        .text(`RFC: ${historialConsultas.rfc ?? 'N/A'}`)
                        .text(`Fecha: ${historialConsultas.fechaConsulta ?? 'N/A'}`)
                        .text(`Tipo Usuario: ${historialConsultas.tipoUsuario ?? 'N/A'}`)
                        .moveDown();
                } else {
                    doc.fontSize(12).text('No hay historial de consultas').moveDown();
                }
            }

            // Finalizar
            doc.end();

        } catch (err) {
            reject(err);
        }
    });
}

module.exports = { generatePDFBuro };
