import { NotificationErrorInfo, NotificationStatus } from '@app/types/notification.type';

export type NotificationStateModel = {
   status: NotificationStatus;
   registrationId: string | null;
   error: NotificationErrorInfo | null;
};
