using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    public class CommentsController : Controller
    {
        // GET
        public IActionResult Index()
        {
            return
            View();
        }
    }
}