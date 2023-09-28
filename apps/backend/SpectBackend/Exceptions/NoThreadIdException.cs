using System;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Exceptions;

[Serializable]
public class NoThreadIdException: Exception
{
    public NoThreadIdException(Comment comment)
        : base($"No Thread info for comment ID: {comment.Id}") {}
    
}