importScripts('https://www.gstatic.com/firebasejs/3.9.0/firebase-app.js');
importScripts('https://www.gstatic.com/firebasejs/3.9.0/firebase-messaging.js');

firebase.initializeApp({
   apiKey: 'AIzaSyBG4pD7EOyUeKV3o-GYwNydrHH6EvFw8oE',
   authDomain: 'regospy.firebaseapp.com',
   databaseURL: 'https://regospy.firebaseio.com',
   projectId: 'regospy',
   storageBucket: 'regospy.appspot.com',
   messagingSenderId: '532425915591',
   appId: '1:532425915591:web:becabcb9e5500992db12e2',
   measurementId: 'G-6Q3J0WJZLE',
   vapidKey: 'BGKm_LyT1eOdaX1_v6JO-XsVlu_i6GvLKO_99Hnc9m0xc_234SH3HIP-WXH7tDYOa6CtwD1hpaKM0TOg2NtmR6U',
});

const messaging = firebase.messaging();

self.addEventListener(
   'notificationclick',
   function (event) {
      console.log(event);
      event.notification.close();
      if (event.action === 'showRegoring') {
         clients.openWindow('/#/latest/all');
      } else if (event.action === 'showPaste') {
         clients.openWindow('/#/pastes');
      } else if (event.action === 'openComment') {
         clients.openWindow(event.notification.data.l);
      }
   },
   false,
);

messaging.setBackgroundMessageHandler((payload) => {
   console.log('[firebase-messaging-sw.js] Received background message: ', payload);
   const message = payload.data;
   const blocked = message.b === 'false' ? false : true;

   let notificationTitle = 'regorozás: ' + message.f + ' - ' + (blocked ? '(blokkolt)' : message.dn);
   const notificationOptions = {
      body: blocked ? '(Blokkolt felhasználó - szomitej)' : message.m,
      icon: 'public/regor-badge-01.png',
      renotify: false,
      actions: [],
   };

   if (message.t === 'r') {
      notificationOptions.actions = [{ action: 'showRegoring', title: 'regorozások' }];
   } else if (message.t === 'p') {
      notificationTitle = 'Pasztázás itt: ' + message.f + ' - ' + (blocked ? '(blokkolt)' : message.dn);
      notificationOptions.actions = [{ action: 'showPaste', title: 'Paszták' }];
   } else if (message.t === 'mr') {
      notificationTitle = 'Többszörös regorozás';
      notificationOptions.body = message.m + ' db';
      notificationOptions.actions = [{ action: 'showRegoring', title: 'regorozások' }];
   } else if (message.t === 'mp') {
      notificationTitle = 'Többszörös pasztázás';
      notificationOptions.body = message.m + ' db';
      notificationOptions.actions = [{ action: 'showPaste', title: 'Paszták' }];
   }
   if (message.t !== 'mr' && message.t !== 'mp' && !blocked) {
      notificationOptions.actions.push({
         action: 'openComment',
         title: 'Kommenthez',
      });
   }
   notificationOptions.data = message;
   return self.registration.showNotification(notificationTitle, notificationOptions);
});
