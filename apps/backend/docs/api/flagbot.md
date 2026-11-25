# Flagbot

Flagbot marks a user so the reactor (`SpectBackend.Reactor`) reports every new comment of that user with each robot
(see [robots.md](./robots.md)). The flag is stored on the user's document in the `users` collection as `flagbot`.

The flag is set and cleared through these endpoints on `/api/users`. They are proxied to `spect-user-worker`, which stores
the flag and publishes the change on the Redis channel `spect:flagbot-changed`, so the reactor reloads its list straight
away.

**Security:** these endpoints have no authentication. Restrict access to this path at the network or gateway level.

## Endpoints

| Method and path | Body | Response |
| --- | --- | --- |
| `PUT /api/users/{userId}/flagbot` | - | `200` the `User` with `flagbot: true`; `400` for the Regor account (`userId` `OwnIds.REGOR_ID`); `404` if no user has that `userId` |
| `DELETE /api/users/{userId}/unflagbot` | - | `200` the `User` with `flagbot: false`; `400` for the Regor account; `404` if no user has that `userId` |
| `GET /api/users/flagbotted` | - | `200` `string[]` of the user IDs of every flagbotted user, in storage order (no sorting), `[]` if none |

The response of `PUT` and `DELETE` is the user worker's response, passed through unchanged. `User` is the object
returned by `GET /api/users/{userId}`, and its `flagbot` field is the flag.

```http
PUT /api/users/12345678/flagbot
DELETE /api/users/12345678/unflagbot
GET /api/users/flagbotted
```

## Behaviour

- Both `PUT` and `DELETE` are idempotent. Setting a flag that is already set succeeds and publishes again.
- Users are not created. An unknown `userId` gives `404`, but the Redis message is still published, which causes a
  harmless reactor reload.
- A failed Redis publish is logged by the user worker and does not fail the request. The change is already stored, and
  the reactor also reloads every 10 minutes and after a Redis reconnect.
- The Redis message payload is `flagbot:{userId}` or `unflagbot:{userId}`.

## Reactor

The reactor takes its flagbotted user IDs from the user worker (`GET /users/flagbotted` on `spect-user-worker`), not from
this endpoint. It keeps the previous list if that call fails. See the `2026-11-25-1` entry in
[CHANGELOG.MD](../../CHANGELOG.MD).
