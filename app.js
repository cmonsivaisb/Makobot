require('dotenv').config()

const Server = require('./src/models/server');
const cron = require('node-cron');
const { validateDocument, validateNotificationDocument } = require('./src/helpers/checkStructed');
const { processAllDocuments } = require('./src/services/main/helpers');

(async () => {
    console.log('Server is running worker')
    await validateDocument()
    //await processAllDocuments()
    //await validateNotificationDocument()
})();

cron.schedule('*/1 * * * *', async () => {
    await validateDocument()
})

cron.schedule('*/1 * * * *', async () => {
    //await processAllDocuments()
})

// cron para notificaciones, cada 24 horas a las 10 am '0 10 * * *'
cron.schedule('0 10 * * *', async () => {
    console.log('Validando notificaciones...')
    await validateNotificationDocument()
},{
    timezone: 'America/Mexico_City',
    scheduled: true
})

const server = new Server()

server.listen()

module.exports = server
