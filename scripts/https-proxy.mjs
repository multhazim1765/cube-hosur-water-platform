// HTTPS front for phone testing on the local network.
// Serves https://<HTTPS_HOST>:<HTTPS_PORT> with an mkcert certificate and
// forwards every request to the production app (npm start) on 127.0.0.1:3000.
import fs from "node:fs";
import http from "node:http";
import https from "node:https";

const host = process.env.HTTPS_HOST || "0.0.0.0";
const port = Number(process.env.HTTPS_PORT || 3443);
const target = new URL(process.env.HTTPS_TARGET || "http://127.0.0.1:3000");
const cert = process.env.HTTPS_CERT || ".certs/lan.pem";
const key = process.env.HTTPS_KEY || ".certs/lan-key.pem";

const server = https.createServer({ cert: fs.readFileSync(cert), key: fs.readFileSync(key) }, (req, res) => {
  const headers = { ...req.headers, "x-forwarded-proto": "https", "x-forwarded-host": req.headers.host || "", "x-forwarded-for": req.socket.remoteAddress || "" };
  const upstream = http.request(
    { hostname: target.hostname, port: target.port, method: req.method, path: req.url, headers },
    (reply) => {
      res.writeHead(reply.statusCode || 502, reply.headers);
      res.flushHeaders();
      reply.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
    res.end("The app is not running on " + target.origin);
  });
  req.on("aborted", () => upstream.destroy());
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
});

server.listen(port, host, () => console.log(`HTTPS proxy https://${host}:${port} -> ${target.origin}`));
