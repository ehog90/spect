using System;
using System.Reactive.Linq;
using System.Security.Permissions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Hosting;
using NCrontab;

namespace DisqusFinderCore.Services
{
    public abstract class HostedCronService : IHostedService
    {
        protected readonly string CronPattern;
        private readonly CrontabSchedule _schedule;
        private IObservable<long> _mainTimer;
        private IDisposable _mainDisposable;
        private IObservable<long> _infoTimer;
        private IDisposable _infoDisposable;
        protected DateTime NextExecution { get; private set; }

        protected HostedCronService(string cronPattern)
        {
            CronPattern = cronPattern;
            _schedule = CrontabSchedule.Parse(cronPattern, new CrontabSchedule.ParseOptions {IncludingSeconds = false});
            NextExecution = _schedule.GetNextOccurrence(DateTime.Now);
        }

        public Task StartAsync(CancellationToken cancellationToken)
        {
            _mainTimer = Observable.Interval(TimeSpan.FromSeconds(1));
            _mainDisposable = _mainTimer.Subscribe(OnTick);

            _infoTimer = Observable.Interval(TimeSpan.FromHours(1)).StartWith(-1L);
            _infoDisposable = _infoTimer.Subscribe(OnInfoTick);

            return Task.CompletedTask;
        }

        private void OnTick(long _)
        {
            var now = DateTime.Now;
            if (now > NextExecution)
            {
                OnExecute(NextExecution);
            }
            NextExecution = _schedule.GetNextOccurrence(now);
        }

        private void OnInfoTick(long _)
        {
            OnInfo(_schedule.GetNextOccurrence(DateTime.Now));
        }

        protected abstract void OnExecute(DateTime execTime);
        protected abstract void OnInfo(DateTime execTime);

        public Task StopAsync(CancellationToken cancellationToken)
        {
            _mainDisposable.Dispose();
            _infoDisposable.Dispose();
            return Task.CompletedTask;
        }
    }
}