import { createServer } from "node:http";
import { Server } from "socket.io";
import * as chat from "./module.mjs";

if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI");
const http = createServer((_, res) => res.end("ok"));
const io = new Server(http);
chat.register(io.of(chat.namespace));
const port = process.env.PORT || 4000;
http.listen(port, () => console.log(`SSE Connect on :${port}`));
