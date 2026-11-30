const bookingService = require('../services/bookingService');
const { toView } = require('../utils/bookingPresenter');

// Demandes reçues pour les salles de l'agent.
async function list(req, res) {
  try {
    const bookings = await bookingService.listAgentBookings(req.user.id, {
      status: req.query.status,
    });
    res.json(bookings.map(toView));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
}

// Détail d'une demande et historique du client.
async function detail(req, res) {
  try {
    const booking = await bookingService.getAgentBooking(req.user.id, req.params.id);
    res.json(toView(booking));
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
}

module.exports = { list, detail };
