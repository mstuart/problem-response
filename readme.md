<div align="center">
  <img
    src="docs/assets/logo.svg"
    alt="problem-response — RFC 9457 Problem Details for HTTP APIs — framework-agnostic, TypeScript-first error responses"
    width="720"
  >
</div>

<p align="center">
  <strong
    >RFC 9457 Problem Details for HTTP APIs — framework-agnostic,
    TypeScript-first error responses</strong
  >
</p>

<p align="center">
  <a
    href="https://github.com/mstuart/problem-response/actions/workflows/main.yml"
    ><img
      src="https://github.com/mstuart/problem-response/actions/workflows/main.yml/badge.svg"
      alt="CI"
    ></a
  >
  <a href="LICENSE"
    ><img
      src="https://img.shields.io/badge/license-MIT-blue.svg"
      alt="License: MIT"
    ></a
  >
  <a href="https://www.npmjs.com/package/problem-response"
    ><img
      src="https://img.shields.io/npm/v/problem-response?label=npm"
      alt="npm"
    ></a
  >
  <img
    src="https://img.shields.io/badge/node-%E2%89%A520-339933.svg"
    alt="Node 20+"
  >
  <a href="https://deepwiki.com/mstuart/problem-response"
    ><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a
  >
  <a href="https://socket.dev/npm/package/problem-response"
    ><img
      src="https://socket.dev/api/badge/npm/package/problem-response"
      alt="Socket"
    ></a
  >
</p>

---

## Install

```sh
npm install problem-response
```

## Usage

```js
import {
  ProblemDetail,
  toResponse,
  notFound,
  badRequest,
} from "problem-response";

// Using factory functions
const problem = notFound("The requested user was not found.");
console.log(problem.toJSON());
// => {type: 'about:blank', title: 'Not Found', status: 404, detail: 'The requested user was not found.'}

// Using the constructor directly
const detailed = new ProblemDetail({
  type: "https://api.example.com/problems/out-of-credit",
  title: "You do not have enough credit.",
  status: 403,
  detail: "Your current balance is 30, but that costs 50.",
  instance: "/account/12345/msgs/abc",
  balance: 30,
  accounts: ["/account/12345", "/account/67890"],
});

// Convert to HTTP response
const response = toResponse(detailed);
// => {status: 403, headers: {'content-type': 'application/problem+json'}, body: '...'}
```

## API

### `new ProblemDetail(options)`

Creates a new `ProblemDetail` instance that extends `Error`.

#### options

Type: `object`

##### type

Type: `string`\
Default: `'about:blank'`

A URI reference that identifies the problem type.

##### title

Type: `string`

A short, human-readable summary of the problem type. Defaults to a title from the [HTTP status code registry](https://www.iana.org/assignments/http-status-codes/) for supported 4xx and 5xx codes. Status 422 uses `Unprocessable Entity` for compatibility. Other codes default to `Unknown Error`. Provide a custom title to override the default.

##### status

Type: `number` _(required)_

The HTTP status code for this problem.

##### detail

Type: `string`

A human-readable explanation specific to this occurrence of the problem.

##### instance

Type: `string`

A URI reference that identifies the specific occurrence of the problem.

##### Extension members

Any additional properties are treated as extension members per RFC 9457.

### `.toJSON()`

Returns an RFC 9457 compliant plain object.

### `toResponse(problem)`

Returns an HTTP response object with `status`, `headers`, and `body`.

### `isProblemDetail(value)`

Type guard that returns `true` if the value is a `ProblemDetail` instance.

### Factory functions

- `badRequest(detail?, extensions?)` — status 400
- `unauthorized(detail?, extensions?)` — status 401
- `forbidden(detail?, extensions?)` — status 403
- `notFound(detail?, extensions?)` — status 404
- `conflict(detail?, extensions?)` — status 409
- `unprocessableEntity(detail?, extensions?)` — status 422
- `internalServerError(detail?, extensions?)` — status 500

## Related

- [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) — Problem Details for HTTP APIs

## License

MIT
