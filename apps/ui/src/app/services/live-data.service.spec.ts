import { TestBed } from '@angular/core/testing';

import { ITickEvent } from '@app/interfaces';
import { environment } from 'environments/environment';
import { LiveDataService } from './live-data.service';

type SocketHandler = (...args: unknown[]) => void;

function createSocketMock() {
   const handlers = new Map<string, Set<SocketHandler>>();
   const socket = {
      connected: false,
      connect: jasmine.createSpy('connect'),
      disconnect: jasmine.createSpy('disconnect').and.callFake(() => {
         socket.connected = false;
         handlers.get('disconnect')?.forEach((handler) => handler('io client disconnect'));
      }),
      emit: jasmine.createSpy('emit'),
      off: jasmine.createSpy('off').and.callFake((event: string, handler: SocketHandler) => {
         handlers.get(event)?.delete(handler);
         return socket;
      }),
      on: jasmine.createSpy('on').and.callFake((event: string, handler: SocketHandler) => {
         const eventHandlers = handlers.get(event) ?? new Set<SocketHandler>();
         eventHandlers.add(handler);
         handlers.set(event, eventHandlers);
         return socket;
      }),
      once: jasmine.createSpy('once').and.callFake((event: string, handler: SocketHandler) => {
         const eventHandlers = handlers.get(event) ?? new Set<SocketHandler>();
         eventHandlers.add(handler);
         handlers.set(event, eventHandlers);
         return socket;
      }),
   };

   return socket;
}

describe('LiveDataService', () => {
   let service: LiveDataService;
   let originalSimulateLiveData: boolean;

   beforeEach(() => {
      originalSimulateLiveData = environment.simulateLiveData;
      TestBed.configureTestingModule({});
      service = TestBed.inject(LiveDataService);
   });

   afterEach(() => {
      environment.simulateLiveData = originalSimulateLiveData;
   });

   it('should be created', () => {
      expect(service).toBeTruthy();
   });

   it('rejects a room start if its socket is stopped before connecting', async () => {
      environment.simulateLiveData = false;
      const socket = createSocketMock();
      spyOn(service as unknown as { createSocket: () => unknown }, 'createSocket').and.returnValue(socket);

      const startPromise = service.startLiveComments();
      await service.stopLiveComments();

      await expectAsync(startPromise).toBeRejectedWithError(/disconnected before connecting/);
   });

   it('emits simulated comments, votes and typings without a socket in dev mode', async () => {
      environment.simulateLiveData = true;
      jasmine.clock().install();
      try {
         const ticks: ITickEvent[] = [];
         const subscription = service.tickEvents.subscribe((tick) => ticks.push(tick));

         await service.startTicks();
         jasmine.clock().tick(60_000);
         await service.stopTicks();
         subscription.unsubscribe();

         expect(ticks.length).toBeGreaterThan(0);
         expect(service.commentsCount() + service.votesCount()).toBeGreaterThan(0);
      } finally {
         jasmine.clock().uninstall();
      }
   });
});
