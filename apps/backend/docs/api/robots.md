# Robots

`/api/robots` manages the Disqus credentials of the robot accounts. The API forwards these requests to `spect-user-worker`,
which stores them in the `robots` collection. The reactor reports every comment of a flagbotted user with each robot (see
`SpectBackend.Reactor`), so a robot added here is used for reports after the reactor reloads its reference data.

**Security:** these endpoints have no authentication, and `GET` returns the Disqus `accessToken` and `secret` of every
robot. `POST` takes them in the query string, so they can end up in proxy and access logs. Restrict access to this
path at the network or gateway level.

## `DisqusCredential`

```json
{
  "apiKey": "<api-key>",
  "accessToken": "<access-token>",
  "secret": "<secret>",
  "notes": "Robot 1"
}
```

## Endpoints

| Method and path | Parameters | Response |
| --- | --- | --- |
| `GET /api/robots` | - | `200` `DisqusCredential[]` in storage order (no sorting) |
| `POST /api/robots` | query: `apiKey`, `accessToken`, `secret`, `notes` | `204`, no body. The robot is inserted even if its `apiKey` already exists |
| `DELETE /api/robots?apiKey={apiKey}` | query: `apiKey` | `204`, also when no robot has that `apiKey` |

All parameters are query parameters, not a JSON body. The API does not validate them: a parameter that is omitted is
stored as `null`, and the endpoints do not return `400` for it. Send all four parameters on `POST`, using an empty
string for `notes` if there is none.

```http
POST /api/robots?apiKey=<api-key>&accessToken=<access-token>&secret=<secret>&notes=Robot%201
DELETE /api/robots?apiKey=<api-key>
```

## Reactor refresh

Robot changes are not published. The reactor reads the robot list from the user worker (`GET /robots` on `spect-user-worker`)
when it reloads its reference data: on a flagbot change message, on Redis reconnect, and every 10 minutes. A robot added
or removed through this API takes effect in the reactor after its next reload, which can be up to 10 minutes later.

## Duplicates

`POST` does not check `apiKey`. Sending the same `apiKey` twice stores two documents. The reactor then reports with
that robot twice, and `DELETE` removes only one document per call (`DeleteOne`). Check with `GET` before adding a robot.
