export type FirebaseCheckingResult = {
   exists: boolean;
   lastSeen: Date | null;
};

export type FirebaseEntity = {
   registrationId: string;
   lastSeen?: Date;
   properties: FirebaseSettings;
};

export type FirebaseSettings = {
   notifyRegoring: boolean;
};
