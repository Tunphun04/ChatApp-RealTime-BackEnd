const express = require(`express`);
const router = express.Router();
const friendsController = require('../controllers/friendsController')

router.get('/search', friendsController.Search)
router.post('/add', friendsController.Add)
router.get('/list', friendsController.List); // GET /home/friends/list
// routes/route.home.js (thêm)
router.post('/remove', friendsController.Remove); // POST /home/friends/remove

module.exports = router;