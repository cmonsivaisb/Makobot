const axios = require('axios');
const { findOrCreateBuro } = require('../controllers/webhook.controller');
const { updateBuro } = require('../controllers/buro.controller');
const { is } = require('date-fns/locale');
const { findOrCreateBuroShareholder, updateBuroShareholder, isBuroShareholderDataValid } = require("../controllers/buroShareholder.controller");

const {
  IS_PRODQ,
  BLACKLIST_CLIENT_ID,
  BLACKLIST_USERNAME,
  BLACKLIST_URL,
} = process.env;

// Verifica si estamos en producción (versión Q) para la blacklist
const isProdQ = IS_PRODQ === 'true';

async function getBlacklistToken() {
  try {
    const url = `https://app.q-detect.com/api/token?client_id=${BLACKLIST_CLIENT_ID}`;
    
    const response = await axios.get(url, {
      headers: {
        'Authorization': `Bearer ${process.env.Q_DETECT_MASTER_TOKEN}`, 
      },
    });

    return response.data;
  } catch (error) {
    console.error('Error fetching Blacklist token:', error.response?.data || error.message);
    throw new Error('Failed to get Blacklist token.');
  }
}

async function getBlacklistData(token, userData, percent = 60) {
  try {
    const response = await axios.get(BLACKLIST_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      params: {
        client_id: BLACKLIST_CLIENT_ID,
        username: BLACKLIST_USERNAME,
        rfc: userData.RFC,
        name: userData.Name,
        percent: percent,
      },
    });
    return response.data;
  } catch (error) {
    console.error('Error fetching data from Blacklist API:', error.response?.data || error.message);
    throw new Error('Failed to fetch from Blacklist API.');
  }
}

async function processBlacklistData(userNumber, percentValue = 60, isShareholder = false) {
  try {
    console.log(`Processing blacklist data for user: ${userNumber}`);

    const token = await getBlacklistToken();
    let userData;
    if (isShareholder) {
      userData = await findOrCreateBuroShareholder(userNumber)
    } else {
      userData = await findOrCreateBuro(userNumber);
    }

    // Hace el request a la API de blacklist
    const blacklistResponse = await getBlacklistData(token, userData, percentValue);
    // console.log('Received Blacklist API response:', blacklistResponse);
    if (isShareholder) {
      await updateBuroShareholder(userNumber, {
        BlacklistResponse: JSON.stringify(blacklistResponse),
      });
    } else {
      await updateBuro(userNumber, {
        BlacklistResponse: JSON.stringify(blacklistResponse),
      });
    }

    return { success: true, message: 'Blacklist data processed successfully.' };
  } catch (error) {
    console.error('Error processing blacklist data:', error);
    return { success: false, message: error.message };
  }
}

module.exports = {
  processBlacklistData,
  getBlacklistData,
  getBlacklistToken,
};
