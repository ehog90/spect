import { NotificationStatus } from '@app/types/notification.type';

export type NotificationStateModel = {
   status: NotificationStatus;
   registrationId: string | null;
};
