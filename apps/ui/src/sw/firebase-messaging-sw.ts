// Bundled by esbuild (IIFE, no imports at runtime) into src/firebase-messaging-sw.js, served at /firebase-messaging-sw.js.
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';

interface SwNotificationAction {
   action: string;
   title: string;
}

interface RegorNotificationOptions extends NotificationOptions {
   actions: SwNotificationAction[];
   renotify?: boolean;
}

const app = initializeApp({
   apiKey: 'AIzaSyBG4pD7EOyUeKV3o-GYwNydrHH6EvFw8oE',
   authDomain: 'regospy.firebaseapp.com',
   databaseURL: 'https://regospy.firebaseio.com',
   projectId: 'regospy',
   storageBucket: 'regospy.appspot.com',
   messagingSenderId: '532425915591',
   appId: '1:532425915591:web:becabcb9e5500992db12e2',
   measurementId: 'G-6Q3J0WJZLE',
});

const messaging = getMessaging(app);
const serviceWorker = self as unknown as ServiceWorkerGlobalScope;

serviceWorker.addEventListener(
   'notificationclick',
   (event) => {
      console.log(event);
      event.notification.close();
      if (event.action === 'showRegoring') {
         serviceWorker.clients.openWindow('/#/latest/all');
      } else if (event.action === 'showPaste') {
         serviceWorker.clients.openWindow('/#/pastes');
      } else if (event.action === 'openComment') {
         serviceWorker.clients.openWindow(event.notification.data.l);
      }
   },
   false,
);

onBackgroundMessage(messaging, (payload) => {
   console.log('[firebase-messaging-sw.js] Received background message: ', payload);
   const message = payload.data ?? {};
   const blocked = message.b === 'false' ? false : true;
   if (blocked) {
      return;
   }
   let notificationTitle = 'regorozás: ' + message.f + ' - ' + (blocked ? '(blokkolt)' : message.dn);
   const notificationOptions: RegorNotificationOptions = {
      body: message.m,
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
   return serviceWorker.registration.showNotification(notificationTitle, notificationOptions);
});
