import { readFileSync } from "node:fs";
import test from "ava";
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  isProblemDetail,
  notFound,
  ProblemDetail,
  toResponse,
  unauthorized,
  unprocessableEntity,
} from "./index.js";

const packageJson = JSON.parse(
  readFileSync(new URL("package.json", import.meta.url), "utf8")
);

test("package depends on the published error-with-cause release", (t) => {
  t.is(packageJson.dependencies["error-with-cause"], "^1.0.0");
});

// ProblemDetail creation

test("creates ProblemDetail with all fields", (t) => {
  const problem = new ProblemDetail({
    detail: "The user was not found.",
    instance: "/users/42",
    status: 404,
    title: "Not Found",
    type: "https://example.com/not-found",
  });

  t.is(problem.type, "https://example.com/not-found");
  t.is(problem.title, "Not Found");
  t.is(problem.status, 404);
  t.is(problem.detail, "The user was not found.");
  t.is(problem.instance, "/users/42");
});

test("default type is about:blank", (t) => {
  const problem = new ProblemDetail({ status: 400 });
  t.is(problem.type, "about:blank");
});

test("default title is derived from status code", (t) => {
  t.is(new ProblemDetail({ status: 400 }).title, "Bad Request");
  t.is(new ProblemDetail({ status: 401 }).title, "Unauthorized");
  t.is(new ProblemDetail({ status: 403 }).title, "Forbidden");
  t.is(new ProblemDetail({ status: 404 }).title, "Not Found");
  t.is(new ProblemDetail({ status: 409 }).title, "Conflict");
  t.is(new ProblemDetail({ status: 422 }).title, "Unprocessable Entity");
  t.is(new ProblemDetail({ status: 500 }).title, "Internal Server Error");
});

test("defaults title to Unknown Error for unrecognized status", (t) => {
  const problem = new ProblemDetail({ status: 418 });
  t.is(problem.title, "Unknown Error");
});

test("default titles describe common transient HTTP failures", (t) => {
  for (const [status, title] of [
    [429, "Too Many Requests"],
    [502, "Bad Gateway"],
    [503, "Service Unavailable"],
    [504, "Gateway Timeout"],
  ]) {
    const problem = new ProblemDetail({ status });
    t.is(problem.title, title);
    t.is(JSON.parse(toResponse(problem).body).title, title);
  }
  t.is(
    new ProblemDetail({ status: 503, title: "Maintenance" }).title,
    "Maintenance"
  );
});

test("about:blank uses the standard titles for registered error statuses", (t) => {
  for (const [status, title] of [
    [405, "Method Not Allowed"],
    [412, "Precondition Failed"],
    [413, "Content Too Large"],
    [415, "Unsupported Media Type"],
    [423, "Locked"],
    [431, "Request Header Fields Too Large"],
    [501, "Not Implemented"],
    [507, "Insufficient Storage"],
    [511, "Network Authentication Required"],
  ]) {
    const problem = new ProblemDetail({ status });
    t.is(problem.title, title);
    t.is(JSON.parse(toResponse(problem).body).title, title);
  }
  t.is(new ProblemDetail({ status: 499 }).title, "Unknown Error");
  t.is(new ProblemDetail({ status: 405, title: "Custom" }).title, "Custom");
});

test("inherits from Error", (t) => {
  const problem = new ProblemDetail({ detail: "Something broke", status: 500 });
  t.true(problem instanceof Error);
  t.is(problem.name, "ProblemDetail");
  t.is(problem.message, "Something broke");
});

test("message falls back to title when detail is missing", (t) => {
  const problem = new ProblemDetail({ status: 404, title: "Resource Missing" });
  t.is(problem.message, "Resource Missing");
});

test("message falls back to default when neither detail nor title", (t) => {
  const problem = new ProblemDetail({ status: 500 });
  t.is(problem.message, "Problem Detail");
});

test("throws TypeError for invalid status", (t) => {
  t.throws(() => new ProblemDetail({ status: "bad" }), {
    instanceOf: TypeError,
  });
  t.throws(() => new ProblemDetail({ status: 99 }), { instanceOf: TypeError });
  t.throws(() => new ProblemDetail({ status: 600 }), { instanceOf: TypeError });
  t.throws(() => new ProblemDetail({ status: 200.5 }), {
    instanceOf: TypeError,
  });
  t.throws(() => new ProblemDetail({}), { instanceOf: TypeError });
});

test("supports extension members", (t) => {
  const problem = new ProblemDetail({
    errors: [{ field: "email", message: "invalid" }],
    status: 400,
    traceId: "abc-123",
  });

  t.is(problem.traceId, "abc-123");
  t.deepEqual(problem.errors, [{ field: "email", message: "invalid" }]);
});

// ToJSON

test("toJSON returns RFC 9457 compliant object", (t) => {
  const problem = new ProblemDetail({
    detail: "Invalid input",
    instance: "/request/123",
    status: 400,
    title: "Bad Request",
    type: "https://example.com/error",
  });

  const json = problem.toJSON();

  t.deepEqual(json, {
    detail: "Invalid input",
    instance: "/request/123",
    status: 400,
    title: "Bad Request",
    type: "https://example.com/error",
  });
});

test("toJSON omits undefined detail and instance", (t) => {
  const problem = new ProblemDetail({ status: 500 });
  const json = problem.toJSON();

  t.is(json.type, "about:blank");
  t.is(json.title, "Internal Server Error");
  t.is(json.status, 500);
  t.false("detail" in json);
  t.false("instance" in json);
});

test("toJSON includes extensions", (t) => {
  const problem = new ProblemDetail({
    detail: "Validation failed",
    errors: [{ field: "name", message: "required" }],
    status: 422,
    traceId: "trace-456",
  });

  const json = problem.toJSON();

  t.deepEqual(json.errors, [{ field: "name", message: "required" }]);
  t.is(json.traceId, "trace-456");
});

test("toJSON produces valid JSON when stringified", (t) => {
  const problem = new ProblemDetail({
    detail: "Not found",
    instance: "/items/99",
    status: 404,
  });

  const jsonString = JSON.stringify(problem);
  const parsed = JSON.parse(jsonString);

  t.is(parsed.type, "about:blank");
  t.is(parsed.title, "Not Found");
  t.is(parsed.status, 404);
  t.is(parsed.detail, "Not found");
  t.is(parsed.instance, "/items/99");
});

// ToResponse

test("toResponse returns correct status", (t) => {
  const problem = new ProblemDetail({ status: 403 });
  const response = toResponse(problem);

  t.is(response.status, 403);
});

test("toResponse sets content-type header", (t) => {
  const problem = new ProblemDetail({ status: 400 });
  const response = toResponse(problem);

  t.is(response.headers["content-type"], "application/problem+json");
});

test("toResponse body is valid JSON string", (t) => {
  const problem = new ProblemDetail({ detail: "Gone", status: 404 });
  const response = toResponse(problem);

  const parsed = JSON.parse(response.body);
  t.is(parsed.status, 404);
  t.is(parsed.detail, "Gone");
});

test("toResponse includes extension members", (t) => {
  const response = toResponse(
    new ProblemDetail({ status: 400, traceId: "trace-123" })
  );
  t.is(JSON.parse(response.body).traceId, "trace-123");
});

// IsProblemDetail

test("isProblemDetail returns true for ProblemDetail instances", (t) => {
  t.true(isProblemDetail(new ProblemDetail({ status: 400 })));
});

test("isProblemDetail returns false for plain errors", (t) => {
  t.false(isProblemDetail(new Error("nope")));
});

test("isProblemDetail returns false for non-objects", (t) => {
  t.false(isProblemDetail(null));
  t.false(isProblemDetail(undefined));
  t.false(isProblemDetail(42));
  t.false(isProblemDetail("string"));
});

test("isProblemDetail returns false for plain objects", (t) => {
  t.false(isProblemDetail({ status: 400, type: "about:blank" }));
});

// Factory functions

test("badRequest creates 400 problem", (t) => {
  const problem = badRequest("Invalid email");
  t.is(problem.status, 400);
  t.is(problem.title, "Bad Request");
  t.is(problem.detail, "Invalid email");
  t.true(problem instanceof ProblemDetail);
});

test("unauthorized creates 401 problem", (t) => {
  const problem = unauthorized("Token expired");
  t.is(problem.status, 401);
  t.is(problem.title, "Unauthorized");
  t.is(problem.detail, "Token expired");
});

test("forbidden creates 403 problem", (t) => {
  const problem = forbidden("Insufficient permissions");
  t.is(problem.status, 403);
  t.is(problem.title, "Forbidden");
  t.is(problem.detail, "Insufficient permissions");
});

test("notFound creates 404 problem", (t) => {
  const problem = notFound("User not found");
  t.is(problem.status, 404);
  t.is(problem.title, "Not Found");
  t.is(problem.detail, "User not found");
});

test("conflict creates 409 problem", (t) => {
  const problem = conflict("Username taken");
  t.is(problem.status, 409);
  t.is(problem.title, "Conflict");
  t.is(problem.detail, "Username taken");
});

test("unprocessableEntity creates 422 problem", (t) => {
  const problem = unprocessableEntity("Validation failed");
  t.is(problem.status, 422);
  t.is(problem.title, "Unprocessable Entity");
  t.is(problem.detail, "Validation failed");
});

test("internalServerError creates 500 problem", (t) => {
  const problem = internalServerError("Something broke");
  t.is(problem.status, 500);
  t.is(problem.title, "Internal Server Error");
  t.is(problem.detail, "Something broke");
});

test("factory functions work without arguments", (t) => {
  const problem = notFound();
  t.is(problem.status, 404);
  t.is(problem.title, "Not Found");
  t.is(problem.detail, undefined);
});

test("factory functions accept extensions", (t) => {
  const problem = badRequest("Invalid", { code: "VALIDATION", traceId: "123" });
  t.is(problem.traceId, "123");
  t.is(problem.code, "VALIDATION");

  const json = problem.toJSON();
  t.is(json.traceId, "123");
  t.is(json.code, "VALIDATION");
});

test("factory extensions cannot replace RFC members", (t) => {
  const problem = badRequest("Original detail", {
    code: "VALIDATION",
    detail: "Replacement detail",
    instance: "/replacement",
    status: 500,
    title: "Replacement title",
    type: "https://example.com/replacement",
  });

  t.deepEqual(problem.toJSON(), {
    code: "VALIDATION",
    detail: "Original detail",
    status: 400,
    title: "Bad Request",
    type: "about:blank",
  });
});

// Edge cases

test("extension keys cannot replace the ProblemDetail prototype", (t) => {
  const input = JSON.parse('{"status":400,"__proto__":{"polluted":true}}');
  const problem = new ProblemDetail(input);

  t.true(problem instanceof ProblemDetail);
  t.false(Object.hasOwn(problem, "__proto__"));
  t.deepEqual(
    Object.getOwnPropertyDescriptor(problem.toJSON(), "__proto__").value,
    { polluted: true }
  );
});

test("extension keys cannot replace ProblemDetail internals", (t) => {
  const input = JSON.parse('{"status":400,"_extensions":null,"toJSON":null}');
  const problem = new ProblemDetail(input);

  t.is(typeof problem.toJSON, "function");
  t.is(problem.toJSON()._extensions, null);
  t.is(problem.toJSON().toJSON, null);
});

test("extension keys do not override core properties in toJSON", (t) => {
  const problem = new ProblemDetail({
    customField: "custom",
    detail: "Original detail",
    status: 400,
  });

  const json = problem.toJSON();
  t.is(json.status, 400);
  t.is(json.detail, "Original detail");
  t.is(json.customField, "custom");
});

test("toResponse with extensions preserves them in body", (t) => {
  const problem = new ProblemDetail({
    detail: "Validation",
    errors: ["field required"],
    status: 422,
  });

  const response = toResponse(problem);
  const parsed = JSON.parse(response.body);
  t.deepEqual(parsed.errors, ["field required"]);
});

test("toResponse does not invoke callable extension members", (t) => {
  const problem = new ProblemDetail({
    status: 400,
    toJSON: () => ({ hijacked: true }),
    traceId: "trace-456",
  });

  const response = toResponse(problem);
  t.deepEqual(JSON.parse(response.body), {
    status: 400,
    title: "Bad Request",
    traceId: "trace-456",
    type: "about:blank",
  });
});

test("custom type URI is preserved", (t) => {
  const problem = new ProblemDetail({
    detail: "Your current balance is 30, but that costs 50.",
    instance: "/account/12345/msgs/abc",
    status: 403,
    title: "You do not have enough credit.",
    type: "https://api.example.com/problems/out-of-credit",
  });

  const json = problem.toJSON();
  t.is(json.type, "https://api.example.com/problems/out-of-credit");
  t.is(json.instance, "/account/12345/msgs/abc");
});

test("toResponse can serialize a frozen custom problem representation", (t) => {
  const representation = Object.freeze({
    status: 400,
    title: "Bad Request",
    type: "about:blank",
    toJSON() {
      return { unexpected: true };
    },
  });
  const problem = badRequest();
  problem.toJSON = () => representation;

  t.deepEqual(JSON.parse(toResponse(problem).body), {
    status: 400,
    title: "Bad Request",
    type: "about:blank",
  });
  t.is(typeof representation.toJSON, "function");
});
