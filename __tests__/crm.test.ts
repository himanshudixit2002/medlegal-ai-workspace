import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { buildCrmPayload, sendToCrm, signBody } from "@/lib/crm";

const kase = { case_code: "MLC-1", claimant_alias: "A", specialty: "S", urgency: "low" as const, contact_email: "a@example.com" };

it("reuses the key for the same content and changes it for an edited summary", () => {
  const key = (summary: string) => buildCrmPayload(kase, summary).idempotency_key;
  expect(key("One")).toBe(key("One"));
  expect(key("One")).not.toBe(key("Two"));
});

it("signs exactly the bytes it sends", async () => {
  let received = { body: "", signature: "" };
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    received = { body, signature: String(request.headers["x-medlegal-signature"]) };
    response.end();
  }).listen(0);
  const url = `http://localhost:${(server.address() as AddressInfo).port}`;
  expect(await sendToCrm(url, buildCrmPayload(kase, "Résumé"), "secret")).toEqual({ ok: true });
  server.close();
  expect(received.signature).toBe(signBody(received.body, "secret"));
});
