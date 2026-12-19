const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');
const resolveIdentity = auth.resolveIdentity;

function recipientFilter(identity) {
  const filter = { userId: identity.id };
  if (identity.model === 'User') {
    filter.$or = [
      { userModel: 'User' },
      { userModel: { $exists: false } }
    ];
  } else {
    filter.userModel = identity.model;
  }
  return filter;
}

// Get all notifications for current user
router.get('/', auth, resolveIdentity, async (req, res) => {
  try {
    const notifications = await Notification.find(recipientFilter(req.identity))
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(notifications);
  } catch (err) {
    console.error('Fetch Notifications Error:', err);
    res.status(500).json({ message: 'Error fetching notifications' });
  }
});

// Mark all as read
router.post('/mark-read', auth, resolveIdentity, async (req, res) => {
  try {
    await Notification.updateMany(
      { ...recipientFilter(req.identity), isRead: false },
      { isRead: true }
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    console.error('Mark Read Error:', err);
    res.status(500).json({ message: 'Error marking notifications as read' });
  }
});

// Mark one as read
router.post('/:id/read', auth, resolveIdentity, async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, ...recipientFilter(req.identity) },
      { isRead: true },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json(notification);
  } catch (err) {
    console.error('Mark Single Read Error:', err);
    res.status(500).json({ message: 'Error marking notification as read' });
  }
});

// Delete a notification
router.delete('/:id', auth, resolveIdentity, async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      ...recipientFilter(req.identity)
    });
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }
    res.json({ message: 'Notification deleted' });
  } catch (err) {
    console.error('Delete Notification Error:', err);
    res.status(500).json({ message: 'Error deleting notification' });
  }
});

module.exports = router;
