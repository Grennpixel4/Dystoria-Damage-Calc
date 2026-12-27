// `src` is served first so CSS, JS and page edits show on refresh.
// Changes to shared.template.html need `node build view`; changes to calc/src need `node build`.
const path = require("path");
const express = require("express");

const noCache = {setHeaders: (res) => res.setHeader("Cache-Control", "no-store")};
const app = express();
app.use(express.static(path.join(__dirname, "src"), noCache));
app.use(express.static(path.join(__dirname, "dist"), noCache));
app.listen(3000, "127.0.0.1", () => console.log("Damage calc: http://localhost:3000"));
