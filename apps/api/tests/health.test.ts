import { expect, test } from "bun:test";
import { app } from "../src/app";

test("GET /health répond ok", async () => {
  const res = await app.request("/health");
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.status).toBe("ok");
  expect(body.app).toBe("Catalogue B.Nz");
});
