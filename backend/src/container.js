/** Composition root: builds the services once and wires the patterns together. */
const NotificationService = require('./services/NotificationService');
const EventService = require('./services/EventService');
const BankService = require('./services/BankService');
const PaymentAdapter = require('./patterns/adapter/PaymentAdapter');

const notificationService = new NotificationService();
const eventService = new EventService(notificationService);          // Observer pattern
const bankService = new BankService(new PaymentAdapter());           // Adapter pattern

module.exports = { notificationService, eventService, bankService };
