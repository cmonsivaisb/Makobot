const { callback, postValues } = require('../services/main/index')

const router = require('express').Router()

router.get('', callback)
router.post('', postValues)

module.exports = router
