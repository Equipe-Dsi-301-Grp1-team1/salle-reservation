const creneauService = require('../services/creneauService');

async function showOpenDate(req, res) {
  try {
    await creneauService.checkRoom(req.params.roomId, req.agentId);
    res.render('availability/open-date', {
      agentId: req.agentId,
      roomId: req.params.roomId,
      message: req.query.message || null,
      error: req.query.error || null,
      date: req.query.date || '',
    });
  } catch (error) {
    res.status(error.status || 500).send(error.message);
  }
}

async function open(req, res) {
  try {
    await creneauService.openDate(req.agentId, req.params.roomId, req.body.date);
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux?agentId=' + req.agentId + '&message=' + encodeURIComponent('Date ouverte.'));
  } catch (error) {
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux?agentId=' + req.agentId + '&date=' + encodeURIComponent(req.body.date || '') + '&error=' + encodeURIComponent(error.message));
  }
}

module.exports = { showOpenDate, open };
