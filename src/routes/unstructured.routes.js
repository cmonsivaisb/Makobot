const express = require('express');
const router = express.Router();
const { getUnstructuredById, updateUnstructuredById } = require('../controllers/unstructured.controller');

router.get('/:id', getUnstructuredById);
router.put('/:id', updateUnstructuredById);



module.exports = router;


