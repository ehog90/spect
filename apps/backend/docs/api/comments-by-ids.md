# Comments by IDs

`POST /api/comments/by-ids` returns the comments with the given Disqus comment IDs in one request. The
chat uses it: a [map block](chat-map.md) lists `commentIds` instead of carrying the comments, and the UI loads them
here.

## Request

`POST /api/comments/by-ids` with a JSON body. It is a POST because the list of IDs can be long (a URL has a length limit).

```ts
export type CommentsByIdsRequest = {
   /** Disqus comment IDs (`commentBody.disqusId`). 1-1000 distinct IDs. */
   commentIds: string[];
};
```

```
POST /api/comments/by-ids
Content-Type: application/json

{ "commentIds": ["6543210987", "6543210123"] }
```

## Response

`200 OK` with an array of `Comment`, the same shape as [`GET /api/comments/{commentId}`](../../SpectBackend.Api/Controllers/CommentsController.cs):

```ts
export type CommentsByIdsResponse = Comment[];
```

- The order is the order of `commentIds`.
- An unknown ID is skipped, so the array can be shorter than `commentIds`. Match comments to your IDs by
  `comment.commentBody.disqusId`, not by position.
- An ID given twice returns its comment once. Spaces around an ID are trimmed.

## Errors

| Status | When |
|--------|------|
| `400`  | No ID was given, or more than 1000 distinct IDs. The body is a text message. |

For more than 1000 comments, call it in chunks of 1000. A comment with many images or votes is large, so for a long
list prefer chunks of a few hundred.

## Example

```ts
async function loadComments(ids: string[]): Promise<Comment[]> {
   const chunks: string[][] = [];
   for (let i = 0; i < ids.length; i += 500) chunks.push(ids.slice(i, i + 500));
   const pages = await Promise.all(chunks.map(commentIds =>
      firstValueFrom(this.http.post<Comment[]>('/api/comments/by-ids', { commentIds }))));
   return pages.flat();
}
```
