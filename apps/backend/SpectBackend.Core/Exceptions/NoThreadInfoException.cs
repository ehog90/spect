using System;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Exceptions;

[Serializable]
public class NoThreadInfoException: Exception
{
    public NoThreadInfoException(Comment comment, string threadId)
        : base($"Failed to extract thread info for comment ID: {comment.Id}, thread: {threadId}") {}
    
}