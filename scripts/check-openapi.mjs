import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import { swaggerSections } from "../lib/swagger-ui.mjs";

const cache = new Map();
const require = createRequire(import.meta.url);
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const loadedModule = { exports: {} };
  cache.set(file, loadedModule.exports);
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const localRequire = name => name.startsWith("@/") || name.startsWith(".")
    ? load((name.startsWith("@/") ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file), name)) + ".ts")
    : require(name);
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}
const { openApiDocument: document, getOpenApiDocument } = load("lib/openapi.ts");
const methods = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);
const actual = new Set();
const catchalls = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name === "route.ts") {
      const route = "/" + path.relative("app", path.dirname(file)).replaceAll(path.sep, "/").replace(/\[([^\]]+)\]/g, "{$1}");
      const source = fs.readFileSync(file, "utf8");
      const exported = [...source.matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map(match => match[1]);
      for (const match of source.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)) exported.push(match[1]);
      for (const match of source.matchAll(/export\s*\{([^}]+)\}/g)) {
        for (const name of match[1].split(",")) {
          const method = name.trim().split(/\s+as\s+/).at(-1);
          if (methods.has(method.toLowerCase())) exported.push(method);
        }
      }
      for (const method of exported) {
        if (route.includes("{...")) catchalls.push({ method: method.toLowerCase(), prefix: route.split("{...")[0] });
        else actual.add(`${method.toLowerCase()} ${route}`);
      }
    }
  }
}
walk("app/api");
actual.add("get /swagger");
const documented = new Set();
const ids = new Set();
for (const [route, entries] of Object.entries(document.paths)) for (const [method, operation] of Object.entries(entries)) {
  if (!methods.has(method)) continue;
  documented.add(`${method} ${route}`);
  assert.equal(operation.tags.length, 1, `${method} ${route} should occur in one group`);
  assert.ok(document.tags.some(tag => tag.name === operation.tags[0]));
  assert.ok(operation.operationId && !ids.has(operation.operationId), `Duplicate/missing operationId: ${route}`);
  ids.add(operation.operationId);
}
for (const endpoint of actual) assert.ok(documented.has(endpoint), `Undocumented route: ${endpoint}`);
for (const endpoint of documented) {
  const [method, route] = endpoint.split(" ");
  assert.ok(actual.has(endpoint) || catchalls.some(handler => handler.method === method && route.startsWith(handler.prefix)), `No route handler: ${endpoint}`);
}
function checkRefs(value) {
  if (!value || typeof value !== "object") return;
  if (value.$ref) {
    const target = value.$ref.slice(2).split("/").reduce((object, key) => object?.[key], document);
    assert.ok(target, `Unresolved reference: ${value.$ref}`);
  }
  Object.values(value).forEach(checkRefs);
}
checkRefs(document);
const grouped = [];
for (const { id } of swaggerSections.filter(section => section.id !== "all")) {
  const selected = getOpenApiDocument(id);
  assert.ok(selected && Object.keys(selected.paths).length);
  for (const [route, entries] of Object.entries(selected.paths)) for (const [method, operation] of Object.entries(entries)) {
    assert.equal(operation["x-section"], id);
    grouped.push(`${method} ${route}`);
  }
}
assert.deepEqual(grouped.sort(), [...documented].sort(), "Sections must partition all operations without duplicates");
assert.equal(getOpenApiDocument("invalid"), null);
let exampleCount = 0;
function validateExample(schema, value, location) {
  if (!schema) return;
  if (schema.$ref) return validateExample(schema.$ref.slice(2).split("/").reduce((object, key) => object[key], document), value, location);
  if (value === null && schema.nullable) return;
  for (const part of schema.allOf ?? []) validateExample(part, value, location);
  const alternatives = schema.oneOf ?? schema.anyOf;
  if (alternatives) {
    const matches = alternatives.filter(part => { try { validateExample(part, value, location); return true; } catch { return false; } });
    assert.ok(matches.length > 0, `${location}: no matching schema variant`);
    if (schema.oneOf) assert.equal(matches.length, 1, `${location}: example matches multiple oneOf variants`);
  }
  if (schema.enum) assert.ok(schema.enum.some(item => JSON.stringify(item) === JSON.stringify(value)), `${location}: invalid enum`);
  if (schema.type === "object" || schema.properties) {
    assert.ok(value !== null && typeof value === "object" && !Array.isArray(value), `${location}: expected object`);
    for (const key of schema.required ?? []) assert.ok(Object.hasOwn(value, key), `${location}: missing ${key}`);
    for (const [key, child] of Object.entries(value)) {
      if (schema.properties?.[key]) validateExample(schema.properties[key], child, `${location}.${key}`);
      else if (typeof schema.additionalProperties === "object") validateExample(schema.additionalProperties, child, `${location}.${key}`);
      else assert.notEqual(schema.additionalProperties, false, `${location}: unexpected ${key}`);
    }
  }
  if (schema.type === "array") {
    assert.ok(Array.isArray(value), `${location}: expected array`);
    assert.ok(value.length >= (schema.minItems ?? 0) && value.length <= (schema.maxItems ?? Infinity), `${location}: invalid array size`);
    value.forEach((item, index) => validateExample(schema.items, item, `${location}[${index}]`));
  }
  if (schema.type === "string") {
    assert.equal(typeof value, "string", `${location}: expected string`);
    assert.ok(value.length >= (schema.minLength ?? 0) && value.length <= (schema.maxLength ?? Infinity), `${location}: invalid string length`);
    // EMAIL_PATTERN in the application is case-insensitive; preserve that flag.
    if (schema.pattern) assert.match(value, new RegExp(schema.pattern, schema.format === "email" ? "i" : ""), location);
    if (schema.format === "date-time") assert.ok(!Number.isNaN(Date.parse(value)), `${location}: invalid timestamp`);
    if (schema.format === "uri") assert.doesNotThrow(() => new URL(value), location);
  }
  if (schema.type === "integer" || schema.type === "number") {
    assert.equal(typeof value, "number", `${location}: expected number`);
    if (schema.type === "integer") assert.ok(Number.isInteger(value), location);
    assert.ok(value >= (schema.minimum ?? -Infinity) && value <= (schema.maximum ?? Infinity), `${location}: out of bounds`);
  }
  if (schema.type === "boolean") assert.equal(typeof value, "boolean", location);
}
function checkMediaExamples(content, location) {
  for (const [type, media] of Object.entries(content ?? {})) {
    const values = media.examples ? Object.values(media.examples).map(example => example.value) : Object.hasOwn(media, "example") ? [media.example] : [];
    assert.ok(values.length, `${location}: missing ${type} example`);
    for (const value of values) { validateExample(media.schema, value, location); exampleCount++; }
  }
}
for (const [route, entries] of Object.entries(document.paths)) for (const [method, operation] of Object.entries(entries)) {
  const location = `${method.toUpperCase()} ${route}`;
  for (const parameter of operation.parameters ?? []) {
    assert.ok(Object.hasOwn(parameter, "example"), `${location}: missing ${parameter.name} example`);
    validateExample(parameter.schema, parameter.example, `${location}: ${parameter.name}`);
    exampleCount++;
  }
  checkMediaExamples(operation.requestBody?.content, `${location} request`);
  for (const [status, response] of Object.entries(operation.responses)) {
    checkMediaExamples(response.content, `${location} ${status}`);
    if (!response.content) assert.match(response.description, /Empty response body/, location);
  }
}
console.log(`Examples verified: ${exampleCount} parameter, request and response examples across all ${documented.size} operations.`);
const apiSchemas = load("lib/api/schemas.ts");
const notificationSchemas = load("lib/notification-schemas.ts");
const requestValidators = {
  mutateWhalePay: apiSchemas.whalePayAdminSchema, submitWhalePayPayment: apiSchemas.whalePayPaymentSchema,
  quoteCart: apiSchemas.whalePayCheckoutSchema, checkoutCart: apiSchemas.whalePayCheckoutSchema,
  requestOtp: apiSchemas.authOtpRequestSchema, verifyOtp: apiSchemas.authOtpVerifySchema,
  replaceProduct: apiSchemas.productSchema, createAdminProduct: apiSchemas.productSchema,
  createAdminBanner: apiSchemas.bannerSchema, createAdminShowcase: apiSchemas.showcaseSchema,
  createProductComment: apiSchemas.commentSchema, addCartItem: apiSchemas.cartItemSchema,
  createInPersonOrder: apiSchemas.inPersonOrderSchema, quoteInPersonOrder: apiSchemas.inPersonOrderSchema,
  createNotificationRule: notificationSchemas.ruleSchema, updateNotificationRule: notificationSchemas.actionSchema,
  subscribePush: notificationSchemas.subscriptionSchema, readNotifications: notificationSchemas.readSchema,
};
for (const entries of Object.values(document.paths)) for (const operation of Object.values(entries)) {
  const validator = requestValidators[operation.operationId];
  if (!validator) continue;
  for (const example of Object.values(operation.requestBody.content["application/json"].examples)) {
    const result = validator.safeParse(example.value);
    assert.ok(result.success, `${operation.operationId}: ${result.error?.message}`);
  }
}
console.log("Critical request examples also pass the actual API Zod validators.");
console.log(`OpenAPI verified: ${documented.size} operations, ${document.tags.length} groups, 5 sections; explicit route coverage, catch-all handler matching and schema references pass.`);
