importScripts('https://www.gstatic.com/firebasejs/4.12.0/firebase-app.js');
importScripts('https://www.gstatic.com/firebasejs/4.12.0/firebase-messaging.js');

firebase.initializeApp({
  'messagingSenderId': '532425915591'
});

var messaging = firebase.messaging();

messaging.setBackgroundMessageHandler(function (payload) {
  console.log('[firebase-messaging-sw.js] Received background message: ', payload);
  var stringToDisplay = "";
  var pairs = JSON.parse(payload.data.pairs);
  pairs.map(function (pair) {
    stringToDisplay = stringToDisplay + pair.forum + "(" + pair.users.join(',') + "), "
  });
  stringToDisplay = stringToDisplay.substring(0, stringToDisplay.length - 2);

  var notificationTitle = 'Új regorozás!';
  var notificationOptions = {
    body: stringToDisplay,
    icon: 'public/regor-badge-01.png',
    renotify: false,
    actions: []
  };

  if (payload.data.type === 'regoring') {
    notificationTitle = 'Új regorozás!';
    notificationOptions.actions = [
      {action: 'showRegoring', title: 'regorozások megtekintése'}];
  } else if (payload.data.type === 'paste') {
    notificationOptions.actions = [
      {action: 'showPaste', title: 'Paszták megtekintése'}];
    notificationTitle = 'Új paszta!'
  }
  self.addEventListener('notificationclick', function (event) {
    event.notification.close();
    if (event.action === 'showRegoring') {
      clients.openWindow("/#/latest/all");
    } else if (event.action === 'showPaste') {
      clients.openWindow("/#/pastes");
    }
  }, false);

  return self.registration.showNotification(notificationTitle,
    notificationOptions);
});
