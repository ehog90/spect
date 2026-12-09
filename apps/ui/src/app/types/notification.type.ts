export type NotificationStatus = 'UNKNOWN' | 'DISABLED' | 'ENABLED' | 'EXPIRED' | 'ERROR';

export type NotificationErrorCode =
   | 'UNSUPPORTED_BROWSER'
   | 'PERMISSION_BLOCKED'
   | 'PERMISSION_DISMISSED'
   | 'SERVICE_WORKER_FAILED'
   | 'SUBSCRIPTION_FAILED'
   | 'TOKEN_SAVE_FAILED'
   | 'REGISTRATION_EXPIRED'
   | 'SERVER_ERROR'
   | 'UNKNOWN';

export type NotificationErrorInfo = {
   code: NotificationErrorCode;
   message: string;
   detail?: string;
};
