import { NgxIndexedDB } from 'ngx-indexed-db';
import { Observable, OperatorFunction } from 'rxjs';

interface IIndexedDbEntry<T> {
   value: any;
   data: T;
   key: any;
   at: number;
}
export function indexedDbPreload<T>(
   topic: string,
   key: string | number,
   ttl: number
): OperatorFunction<T, T> {
   return (source$: Observable<T>): Observable<T> => {
      return new Observable<T>((observer) => {
         const db = new NgxIndexedDB('RX_IND_DB_' + topic.toUpperCase(), 1);
         db.openDatabase(1, async (evt) => {
            const objectStore = evt.currentTarget.result.createObjectStore(topic, {
               keyPath: 'at',
            });
            objectStore.createIndex('key', 'key', { unique: true });
         }).then(async (evt) => {
            const currentTime = Date.now();
            const allData = (await db.getAll(topic)) as IIndexedDbEntry<T>[];
            for (const dataRow of allData) {
               if (dataRow.at <= currentTime - ttl * 1000) {
                  await db.delete(topic, dataRow.at);
               }
            }
            const data = (await db.getByIndex(topic, 'key', key)) as IIndexedDbEntry<T>;
            if (!data) {
               source$.subscribe({
                  next: (value: T) => {
                     db.add(topic, { at: currentTime, key, value })
                        .then(() => {})
                        .catch((indexedDbError) => observer.error(indexedDbError));
                     observer.next(value);
                  },
                  error: (error: any) => {
                     observer.error(error);
                  },
                  complete: () => {
                     observer.complete();
                  },
               });
            } else {
               observer.next(data.value);
               observer.complete();
            }
         });
      });
   };
}
