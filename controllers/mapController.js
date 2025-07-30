const UserProfile = require('../models/UserProfile');
const UserLocationHistory = require('../models/UserLocationHistory');
const Route = require('../models/Route');
const Geofence = require('../models/Geofence');

// 1. Update user location and save to history
exports.updateLocation = async (req, res) => {
  const { uid, latitude, longitude, updatedAt } = req.body;
  if (!uid || latitude === undefined || longitude === undefined) {
    return res.status(400).json({ error: 'uid, latitude, and longitude required' });
  }
  try {
    // Update current location in profile
    await UserProfile.findOneAndUpdate(
      { uid },
      {
        $set: {
          'location.latitude': latitude,
          'location.longitude': longitude,
          'location.updatedAt': updatedAt || new Date(),
        }
      },
      { new: true }
    );
    // Save to location history
    await UserLocationHistory.create({
      userId: uid,
      latitude,
      longitude,
      timestamp: updatedAt || new Date(),
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update location' });
  }
};

// 2. Get all users' current locations (optionally nearby)
exports.getAllLocations = async (req, res) => {
  // Optionally filter by proximity in future
  try {
    const users = await UserProfile.find({ isLocationSharingEnabled: true, 'location.latitude': { $ne: null }, 'location.longitude': { $ne: null } },
      'uid name photoURL location');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch locations' });
  }
};

// 3. Get user location history
exports.getLocationHistory = async (req, res) => {
  const { uid } = req.params;
  try {
    const history = await UserLocationHistory.find({ userId: uid }).sort({ timestamp: 1 });
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch location history' });
  }
};

// 4. Create a new route
exports.createRoute = async (req, res) => {
  const { userId, name, coordinates, groupId } = req.body;
  if (!userId || !coordinates || !Array.isArray(coordinates) || coordinates.length === 0) {
    return res.status(400).json({ error: 'userId and coordinates required' });
  }
  try {
    const route = await Route.create({ userId, name, coordinates, groupId });
    res.status(201).json(route);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create route' });
  }
};

// 5. Get all routes (optionally by user or group)
exports.getRoutes = async (req, res) => {
  const { userId, groupId } = req.query;
  let filter = {};
  if (userId) filter.userId = userId;
  if (groupId) filter.groupId = groupId;
  try {
    const routes = await Route.find(filter);
    res.json(routes);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch routes' });
  }
};

// 6. Create a new geofence
exports.createGeofence = async (req, res) => {
  const { userId, name, center, radius, groupId } = req.body;
  if (!userId || !center || center.latitude === undefined || center.longitude === undefined || !radius) {
    return res.status(400).json({ error: 'userId, center, and radius required' });
  }
  try {
    const geofence = await Geofence.create({ userId, name, center, radius, groupId });
    res.status(201).json(geofence);
  } catch (err) {
    res.status(500).json({ error: 'Failed to create geofence' });
  }
};

// 7. Get all geofences (optionally by user or group)
exports.getGeofences = async (req, res) => {
  const { userId, groupId } = req.query;
  let filter = {};
  if (userId) filter.userId = userId;
  if (groupId) filter.groupId = groupId;
  try {
    const geofences = await Geofence.find(filter);
    res.json(geofences);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch geofences' });
  }
}; 