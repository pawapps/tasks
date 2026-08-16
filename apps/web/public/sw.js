self.addEventListener('push', function (event) {
  let data = {};
  if (event.data) data = event.data.json();
  const title = data.title || 'Task Tracker';
  const options = {
    body: data.body || 'You have a new notification',
    data: data
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
