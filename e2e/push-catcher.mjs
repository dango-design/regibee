// Stands in for Expo's push service in the end-to-end tests. The site posts
// its pushes here (EXPO_PUSH_URL in playwright.config.ts), and pushesTo in
// pushes.ts reads them back. Playwright starts it beside the site.

import { createServer } from "node:http";

const caught = [];

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  response.setHeader("content-type", "application/json");
  if (request.method === "POST" && url.pathname === "/send") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const messages = JSON.parse(body);
    // Expo's answer: a ticket for each message, in order.
    const data = messages.map((message) => ({ status: "ok", id: `ticket-${caught.push(message)}` }));
    response.end(JSON.stringify({ data }));
    return;
  }
  response.end(JSON.stringify(caught.filter((message) => message.to === url.searchParams.get("to"))));
}).listen(3101, "127.0.0.1");
