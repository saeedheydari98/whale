type Value = null | boolean | number | string | Value[] | { [key: string]: Value };
type Schema = {
  $ref?: string; type?: string; format?: string; pattern?: string;
  example?: Value; default?: Value; enum?: Value[]; nullable?: boolean;
  properties?: Record<string, Schema>; required?: string[]; items?: Schema;
  allOf?: Schema[]; anyOf?: Schema[]; oneOf?: Schema[];
  minimum?: number; maximum?: number; minLength?: number; maxLength?: number;
  minItems?: number; maxItems?: number; additionalProperties?: boolean | Schema;
};
type Media = { schema?: Schema; example?: Value; examples?: Record<string, { summary: string; value: Value }> };
type Operation = {
  operationId?: string;
  parameters?: Array<{ name: string; schema?: Schema; example?: Value }>;
  requestBody?: { content?: Record<string, Media> };
  responses?: Record<string, { description?: string; content?: Record<string, Media> }>;
};

const fields: Record<string, Value> = {
  firstName: "علی", lastName: "رضایی", name: "نمونه", title: "اسپیکر نمونه",
  phone: "09123456789", username: "09123456789", email: "USER@EXAMPLE.COM",
  address: "تهران، خیابان نمونه، پلاک ۱۲", code: "WELCOME10", discountCode: "WELCOME10",
  description: "توضیحات نمونه محصول", body: "سفارش شما آماده دریافت است.",
  message: "REQUEST_SUCCEEDED", showMessage: "درخواست با موفقیت انجام شد.",
  content: "کیفیت صدا و بسته‌بندی مناسب بود.", author: "علی رضایی",
  images: "https://example.com/speaker.webp", imageUrls: "https://example.com/banner.webp",
  id: "sample-id", productId: 101, userId: 12, customerUserId: 12,
  categoryId: "speakers", categoryIds: "speakers", brand: "Sample Brand",
  orderId: "order-example-001", profileId: "profile-example-001", ruleId: "rule-example-001",
  slug: "sample-speaker", sku: "SPEAKER-101", barcode: "6260000000001",
  price: "1500000", originalPrice: "1500000", discountPrice: "1350000",
  imageUrl: "https://example.com/speaker.webp", avatarUrl: "https://example.com/avatar.webp",
  url: "/", ctaHref: "/products/sample-speaker", ctaLabel: "مشاهده محصول",
  selectedColor: "blue", color: "blue", stockStatus: "in_stock", role: "user",
  q: "اسپیکر", search: "اسپیکر", section: "products", path: "email",
  endpoint: "https://fcm.googleapis.com/fcm/send/example-subscription",
  p256dh: "B".repeat(87), auth: "A".repeat(22), cursor: "delivery-example-001",
  "x-account-id": "12", trackingCode: "123456789012345678901234",
  limit: 20, page: 1, totalPages: 1, offset: 0, nextOffset: null,
  quantity: 1, stockQuantity: 10, rating: 5, ratingAverage: 5,
  minOrder: 1, maxOrder: 10, manufactureYear: 2026,
  percent: 10, discountPercent: 10, cashbackPercent: 5,
  validDays: 30, durationDays: 30, lookbackDays: 30,
  from: 1796083200000, to: 1798761600000,
};

const schemaExamples: Record<string, Value> = {
  BannerInput: { title: "پیشنهاد ویژه", imageUrls: ["https://example.com/banner.webp"], active: true, showOnHome: true, sortOrder: 1, intervalSeconds: 5, heightPercent: 30 },
  ShowcaseInput: { title: "پیشنهادهای ویژه", active: true, sortOrder: 1 },
  CartItemInput: { productId: 101, quantity: 1, selectedColor: "blue" },
  AdminAccessReviewInput: { id: "access-request-example-001", action: "approve" },
  OrderUpdateInput: { fulfillmentStatus: "shipped", trackingCode: "123456789012345678901234" },
  InPersonOrderInput: { lines: [{ productId: 101, title: "اسپیکر نمونه", price: "1500000", quantity: 1 }], useWallet: false },
  CheckoutInput: { shippingMethod: "pickup" },
  ManualDiscountInput: { name: "تخفیف مشتری", type: "percentage", percent: 10, durationDays: 30 },
  DiscountRuleInput: { name: "خوش‌آمدگویی", audienceType: "new_users", minimumValue: 1, lookbackDays: 30, discountType: "percentage", percent: 10, validDays: 30 },
  OrderQuote: { subtotal: 1500000, discountAmount: 0, walletAmount: 0, shippingAmount: 0, total: 1500000, cashbackEarned: 75000, cashbackPercent: 5, walletBalance: 0, shippingMethod: "pickup", discountCode: null, discountType: null, discountPercent: null },
};

const errorCodes: Record<string, string> = {
  "400": "VALIDATION_ERROR", "401": "UNAUTHENTICATED", "403": "FORBIDDEN", "404": "NOT_FOUND",
  "409": "CONFLICT", "410": "REQUEST_FAILED", "413": "PAYLOAD_TOO_LARGE", "415": "UNSUPPORTED_MEDIA_TYPE",
  "422": "UNPROCESSABLE_ENTITY", "429": "RATE_LIMIT_EXCEEDED", "500": "INTERNAL_SERVER_ERROR",
  "502": "INTERNAL_SERVER_ERROR", "503": "SERVICE_UNAVAILABLE",
};

const requestExamples: Record<string, Record<string, Value>> = {
  quoteCart: {
    ordinaryCheckout: { shippingMethod: "pickup" },
    whalePay: { shippingMethod: "post", whalePayPlanId: "cm_whale_pay_1", requestKey: "a7e99574-b2f4-4c94-8d16-389a8388bd6b" },
  },
  checkoutCart: {
    ordinaryCheckout: { shippingMethod: "pickup" },
    whalePay: { shippingMethod: "post", whalePayPlanId: "cm_whale_pay_1", requestKey: "a7e99574-b2f4-4c94-8d16-389a8388bd6b", whalePayConfirmation: "a".repeat(64) },
  },
  readNotifications: { one: { id: "notification-example-001" }, multiple: { ids: ["notification-example-001", "notification-example-002"] }, all: {} },
  updateNotificationRule: { run: { id: "rule-example-001", action: "run" }, enable: { id: "rule-example-001", action: "toggle", active: true }, disable: { id: "rule-example-001", action: "toggle", active: false } },
  createAdminDiscount: { createRule: schemaExamples.DiscountRuleInput, runRules: { action: "run_rules" }, issueManual: { action: "issue_manual", userId: 12, name: "تخفیف مشتری", discountType: "percentage", percent: 10, validDays: 30 } },
  syncProducts: { catalog: { products: [{ id: 101, title: "اسپیکر نمونه", price: "1500000", categoryId: "speakers" }], categories: [{ id: "speakers", title: "اسپیکر" }] } },
};

const notification = { id: "notification-example-001", title: "سفارش آماده است", body: "سفارش شما آماده دریافت است.", url: "/", readAt: null, createdAt: "2026-12-08T10:00:00.000Z" };
const successDataExamples: Record<string, Value> = {
  getUserNotifications: { items: [notification], total: 1, unread: 1, nextOffset: null },
  getLivePush: { enabled: true, items: [{ id: notification.id, title: notification.title, body: notification.body, url: "/" }], cursor: "delivery-example-001" },
  getNotificationRules: { items: [], total: 0, nextOffset: null },
  updateNotificationRule: { created: 1, pushWarning: "" },
  requestOtp: { sent: true, retryAfterSeconds: 60, expiresInSeconds: 60 },
  createNotificationRule: { rule: { id: "rule-example-001", name: "اطلاع‌رسانی", title: notification.title, body: notification.body, url: "/", audienceType: "all", active: true, minimumValue: 1, lookbackDays: 30, userIds: [], createdAt: notification.createdAt, updatedAt: notification.createdAt } },
};

/** Deterministic documentation fixtures, never real account data or credentials. */
export function withOperationExamples<T extends Operation>(operation: T, schemas: Record<string, Schema>): T {
  function sample(schema: Schema = {}, field = "value", request = false, stack: string[] = []): Value {
    if (schema.example !== undefined) return schema.example;
    if (schema.$ref) {
      const name = schema.$ref.split("/").at(-1)!;
      if (schemaExamples[name]) return schemaExamples[name];
      if (stack.includes(name)) return schema.nullable ? null : {};
      if (!schemas[name]) throw new Error(`Unknown example schema: ${name}`);
      return sample(schemas[name], field, request, [...stack, name]);
    }
    if (schema.allOf) {
      return schema.allOf.reduce<Value>((result, part) => {
        const next = sample(part, field, request, stack);
        return isObject(result) && isObject(next) ? { ...result, ...next } : next;
      }, {});
    }
    const alternatives = schema.oneOf ?? schema.anyOf;
    if (alternatives) return sample(alternatives[0], field, request, stack);
    if (schema.default !== undefined) return schema.default;
    if (schema.enum) return schema.enum[0];
    if (schema.type === "object" || schema.properties) {
      if (schema.properties) {
        const entries = Object.entries(schema.properties).filter(([key]) => !request || !schema.required?.length || schema.required.includes(key));
        return Object.fromEntries(entries.map(([key, child]) => [key, sample(child, key, request, stack)]));
      }
      if (typeof schema.additionalProperties === "object") return { blue: sample(schema.additionalProperties, "quantity", request, stack) };
      return {};
    }
    if (schema.type === "array") return Array.from({ length: Math.min(schema.maxItems ?? Infinity, Math.max(schema.minItems ?? 0, 1)) }, () => sample(schema.items, field.replace(/Ids$/, "Id"), request, stack));
    if (schema.nullable && fields[field] === null) return null;
    if (schema.type === "boolean") return !/locked|complete/i.test(field);
    if (schema.type === "integer" || schema.type === "number") {
      const value = typeof fields[field] === "number" ? fields[field] as number : 1;
      return Math.min(schema.maximum ?? Infinity, Math.max(schema.minimum ?? -Infinity, value));
    }
    if (schema.type === "string") {
      if (schema.format === "date-time") return "2026-12-08T10:00:00.000Z";
      if (schema.format === "email") return "USER@EXAMPLE.COM";
      if (schema.format === "uri") return String(fields[field] ?? "https://example.com");
      let value = String(fields[field] ?? (field.endsWith("Id") ? "sample-id" : "sample"));
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
        const candidate = ["123456", "09123456789", "USER@EXAMPLE.COM", "علی", "B".repeat(87), "A".repeat(22)].find(item => new RegExp(schema.pattern!).test(item));
        if (!candidate) throw new Error(`Supply a valid example for ${field}: ${schema.pattern}`);
        value = candidate;
      }
      return value.padEnd(schema.minLength ?? 0, "x").slice(0, schema.maxLength ?? Infinity);
    }
    return null;
  }

  function contentExamples(content: Record<string, Media> | undefined, request: boolean, status?: string, description?: string) {
    if (!content) return content;
    return Object.fromEntries(Object.entries(content).map(([type, media]) => {
      if (media.examples || media.example !== undefined) return [type, media];
      const curated = request && requestExamples[operation.operationId ?? ""];
      if (curated) return [type, { ...media, examples: Object.fromEntries(Object.entries(curated).map(([name, value]) => [name, { summary: name, value }])) }];
      const choices = media.schema?.oneOf ?? media.schema?.anyOf ?? [media.schema ?? {}];
      const examples = Object.fromEntries(choices.map((schema, index) => {
        let value = sample(schema, "value", request);
        if (!request && status && Number(status) < 300) {
          const data = successDataExamples[operation.operationId ?? ""];
          if (data && isObject(value)) value = { ...value, data };
          if (operation.operationId === "dispatchNotifications") value = { processed: 1 };
          if (operation.operationId === "getOpenApiDocument") value = { openapi: "3.0.3", info: { title: "Whale Store API", version: "0.3.0" }, servers: [{ url: "/" }], paths: { "/api/theme": { get: { responses: { "200": { description: "Current storefront theme" } } } } } };
        }
        if (type === "text/html") value = "<!doctype html><html lang=\"en\"><body><div id=\"swagger-ui\"></div></body></html>";
        if (type === "text/event-stream") value = 'event: catalog\ndata: {"type":"catalog.ready","version":1,"at":"2026-12-08T10:00:00.000Z"}\n\n';
        if (status && Number(status) >= 400 && isObject(value)) {
          if ("ok" in value) value = { ok: false, message: errorCodes[status] ?? "REQUEST_FAILED", showMessage: description ?? "درخواست انجام نشد.", errors: status === "422" ? [{ path: "email", message: "Invalid email address" }] : [] };
          else if ("error" in value) value = { error: description ?? "Request failed" };
        }
        return [choices.length === 1 ? "example" : `variant${index + 1}`, {
          summary: request ? `Request example${choices.length > 1 ? ` ${index + 1}` : ""}` : `${status} response`,
          value,
        }];
      }));
      return [type, { ...media, examples }];
    }));
  }
  return {
    ...operation,
    ...(operation.parameters ? { parameters: operation.parameters.map(parameter => ({ ...parameter, example: parameter.example ?? sample(parameter.schema, parameter.name, true) })) } : {}),
    ...(operation.requestBody ? { requestBody: { ...operation.requestBody, content: contentExamples(operation.requestBody.content, true) } } : {}),
    responses: Object.fromEntries(Object.entries(operation.responses ?? {}).map(([status, response]) => [status, {
      ...response,
      ...(response.content ? { content: contentExamples(response.content, false, status, response.description) } : { description: `${response.description ?? "Response"}. Empty response body.` }),
    }])),
  };
}

function isObject(value: Value): value is Record<string, Value> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
