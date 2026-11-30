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

async function showRecurring(req, res) {
  try {
    await creneauService.checkRoom(req.params.roomId, req.agentId);
    res.render('availability/open-recurring', {
      agentId: req.agentId,
      roomId: req.params.roomId,
      message: req.query.message || null,
      error: req.query.error || null,
      startDate: req.query.startDate || '',
      endDate: req.query.endDate || '',
      weekdays: Array.isArray(req.query.weekdays) ? req.query.weekdays : [],
    });
  } catch (error) {
    res.status(error.status || 500).send(error.message);
  }
}

async function openRecurring(req, res) {
  try {
    const created = await creneauService.openRecurringDates(
      req.agentId,
      req.params.roomId,
      req.body.startDate,
      req.body.endDate,
      Array.isArray(req.body.weekdays) ? req.body.weekdays : (req.body.weekdays ? [req.body.weekdays] : [])
    );
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/recurrents?agentId=' + req.agentId + '&message=' + encodeURIComponent(created.length + ' date(s) ouverte(s).'));
  } catch (error) {
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/recurrents?agentId=' + req.agentId + '&error=' + encodeURIComponent(error.message));
  }
}

async function showBlock(req, res) {
  try {
    await creneauService.checkRoom(req.params.roomId, req.agentId);
    res.render('availability/block-date', {
      agentId: req.agentId,
      roomId: req.params.roomId,
      message: req.query.message || null,
      error: req.query.error || null,
      date: req.query.date || '',
      reason: req.query.reason || '',
    });
  } catch (error) {
    res.status(error.status || 500).send(error.message);
  }
}

async function block(req, res) {
  try {
    await creneauService.blockDate(req.agentId, req.params.roomId, req.body.date, req.body.reason);
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/bloquer?agentId=' + req.agentId + '&message=' + encodeURIComponent('Date bloquée.'));
  } catch (error) {
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/bloquer?agentId=' + req.agentId + '&date=' + encodeURIComponent(req.body.date || '') + '&reason=' + encodeURIComponent(req.body.reason || '') + '&error=' + encodeURIComponent(error.message));
  }
}

async function showUnblock(req, res) {
  try {
    const creneaux = await creneauService.listBlockedDates(req.agentId, req.params.roomId);
    const blockedDates = creneaux.map(creneau => ({
      date: creneau.date.toISOString().slice(0, 10),
      reason: creneau.blockReason,
    }));
    res.render('availability/unblock-date', {
      agentId: req.agentId,
      roomId: req.params.roomId,
      message: req.query.message || null,
      error: req.query.error || null,
      blockedDates: blockedDates,
    });
  } catch (error) {
    res.status(error.status || 500).send(error.message);
  }
}

async function unblock(req, res) {
  try {
    await creneauService.unblockDate(req.agentId, req.params.roomId, req.body.date);
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/debloquer?agentId=' + req.agentId + '&message=' + encodeURIComponent('Date débloquée.'));
  } catch (error) {
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/debloquer?agentId=' + req.agentId + '&error=' + encodeURIComponent(error.message));
  }
}

async function showRemove(req, res) {
  try {
    const creneaux = await creneauService.listFreeDates(req.agentId, req.params.roomId);
    const freeDates = creneaux.map(creneau => creneau.date.toISOString().slice(0, 10));
    res.render('availability/remove-date', {
      agentId: req.agentId,
      roomId: req.params.roomId,
      message: req.query.message || null,
      error: req.query.error || null,
      freeDates: freeDates,
    });
  } catch (error) {
    res.status(error.status || 500).send(error.message);
  }
}

async function remove(req, res) {
  try {
    await creneauService.removeDate(req.agentId, req.params.roomId, req.body.date);
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/retirer?agentId=' + req.agentId + '&message=' + encodeURIComponent('Date retirée.'));
  } catch (error) {
    res.redirect('/agent/rooms/' + req.params.roomId + '/creneaux/retirer?agentId=' + req.agentId + '&error=' + encodeURIComponent(error.message));
  }
}

async function showCalendar(req, res) {
  try {
    const calendar = await creneauService.getCalendar(req.agentId, req.params.roomId, req.query.month, req.query.day);
    res.render('availability/calendar', {
      agentId: req.agentId,
      roomId: req.params.roomId,
      calendar: calendar,
      message: req.query.message || null,
      error: req.query.error || null,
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

module.exports = { showOpenDate, open, showRecurring, openRecurring, showBlock, block, showUnblock, unblock, showRemove, remove, showCalendar };
