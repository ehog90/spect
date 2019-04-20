using System;
using System.Net.NetworkInformation;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class ServiceTest : IServiceTest
    {
        public async Task<bool> TestInternetConnection()
        {
            try
            {
                var myPing = new Ping();
                var host = "google.com";
                var buffer = new byte[32];
                var timeout = 1000;
                var pingOptions = new PingOptions();
                var reply = await myPing.SendPingAsync(host, timeout, buffer, pingOptions);
                return reply != null && reply.Status == IPStatus.Success;
            }
            catch (Exception)
            {
                return false;
            }
        }
    }
}