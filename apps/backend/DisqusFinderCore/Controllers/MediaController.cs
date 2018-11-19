using System;
using System.Collections.Generic;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/media")]
    public class MediaController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public MediaController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }
        
        [HttpGet("all/last-day")]
        public IEnumerable<SavedMediaByForum> GetSavedMediaLastDay()
        {
            return _mongoDao.GetSavedMediaByForums(TimeSpan.FromDays(1));
        }

        [HttpGet("by-user/{userId}")]
        public IEnumerable<SavedMediaByForum> GetSavedMediaByUserId([FromRoute] string userId)
        {
            return _mongoDao.GetSavedMediaByUserId(userId);
        }
    }
}