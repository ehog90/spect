// The file contents for the current environment will overwrite these during build.
// The build system defaults to the dev environment which uses `environment.ts`, but if you do
// `ng build --env=prod` then `environment.prod.ts` will be used instead.
// The list of which env maps to which file can be found in `.angular-cli.json`.

export const environment = {
   production: false,
   simulateLiveData: true,
   mediaBaseUrl: 'https://spect.regor',
   firebase: {
      apiKey: 'AIzaSyBG4pD7EOyUeKV3o-GYwNydrHH6EvFw8oE',
      authDomain: 'regospy.firebaseapp.com',
      databaseURL: 'https://regospy.firebaseio.com',
      projectId: 'regospy',
      storageBucket: 'regospy.appspot.com',
      messagingSenderId: '532425915591',
      appId: '1:532425915591:web:becabcb9e5500992db12e2',
      measurementId: 'G-6Q3J0WJZLE',
      vapidKey: 'BGKm_LyT1eOdaX1_v6JO-XsVlu_i6GvLKO_99Hnc9m0xc_234SH3HIP-WXH7tDYOa6CtwD1hpaKM0TOg2NtmR6U',
   },
};
