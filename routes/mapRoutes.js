const express = require('express');
const router = express.Router();
const mapController = require('../controllers/mapController');

// User location
router.post('/location', mapController.updateLocation);
router.get('/locations', mapController.getAllLocations);
router.get('/location-history/:uid', mapController.getLocationHistory);

// Routes
router.post('/route', mapController.createRoute);
router.get('/routes', mapController.getRoutes);

// Geofences
router.post('/geofence', mapController.createGeofence);
router.get('/geofences', mapController.getGeofences);

module.exports = router; 