import { test } from "vitest";
import assert from "node:assert/strict";
import * as http from "node:http";

import { loopbackRequest, loopbackTlsOptions } from "./loopback_http";

test("loopback TLS verification is relaxed only for verified loopback hosts", () => {
  assert.deepEqual(loopbackTlsOptions(new URL("https://127.0.0.1:1234")), {
    rejectUnauthorized: false,
  });
  assert.deepEqual(loopbackTlsOptions(new URL("https://[::1]:1234")), {
    rejectUnauthorized: false,
  });
  assert.deepEqual(loopbackTlsOptions(new URL("https://localhost:1234")), {
    rejectUnauthorized: false,
  });
  assert.deepEqual(loopbackTlsOptions(new URL("https://example.com")), {});
  assert.deepEqual(loopbackTlsOptions(new URL("https://127.0.0.1.example.com")), {});
  assert.deepEqual(loopbackTlsOptions(new URL("http://127.0.0.1:1234")), {});
});


test("loopback requests reach an IPv6-only listener", async (ctx) => {
  const server = http.createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("ipv6-ok");
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "::1", resolve);
    });
  } catch {
    ctx.skip();
    return;
  }
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const response = await loopbackRequest(`http://[::1]:${address.port}/`);
    assert.equal(response.ok, true);
    assert.equal(await response.text(), "ipv6-ok");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
