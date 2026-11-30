const bookingService = require('../services/bookingService');
const { toView } = require('../utils/bookingPresenter');

// Demandes reçues pour les salles de l'agent.
async function list(req, res) {
  try {
    const bookings = await bookingService.listAgentBookings(req.user.id, {
      status: req.query.status,
      roomId: req.query.roomId,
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
    const history = await bookingService.getClientHistory(req.user.id, booking.clientId._id, booking._id);
    const view = toView(booking);
    view.history = history;
    res.json(view);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
}

// Validation de la demande.
async function validate(req, res) {
  try {
    const booking = await bookingService.validateBooking(req.user.id, req.params.id);
    res.json({
      message: 'La réservation est validée. Le client peut maintenant payer.',
      booking: toView(booking),
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
}

// Refus avec motif.
async function reject(req, res) {
  try {
    const booking = await bookingService.rejectBooking(req.user.id, req.params.id, req.body.reason);
    res.json({
      message: 'La demande est refusée. Le client est informé du motif.',
      booking: toView(booking),
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
}

module.exports = { list, detail, validate, reject };
