using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    public class UserInfoController : Controller
    {
        // GET
        public IActionResult Index()
        {
            return
            View();
        }
    }
}