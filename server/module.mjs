import { MongoClient, ObjectId } from "mongodb";

export const id = "chatly";
export const namespace = "/chat";
export const requireAuth = false; // verified below with the SSE access token

export function register(nsp, { env = process.env } = {}) {
  const issuer = env.SSE_ISSUER_URL || "https://sse-account.vercel.app";
  const client = new MongoClient(env.MONGODB_URI);
  const db = client.db(env.MONGODB_DB || "sse_connect");
  const users = db.collection("users"), messages = db.collection("messages"), calls = db.collection("calls");
  messages.createIndex({ pair: 1, _id: -1 }).catch(console.error);
  const stories = db.collection("stories");
  stories.createIndex({ createdAt: 1 }, { expireAfterSeconds: 86_400 }).catch(console.error);
  const pairOf = (a, b) => JSON.stringify([a, b].sort());

  nsp.use(async (socket, next) => {
    try {
      const res = await fetch(`${issuer}/api/auth/oauth2/userinfo`, {
        headers: { Authorization: `Bearer ${socket.handshake.auth?.accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      const c = res.ok && (await res.json());
      if (!c?.sub) return next(new Error("UNAUTHORIZED_SOCKET"));
      const me = String(c.sub);
      await users.updateOne({ _id: me }, { $set: { name: c.name || "User", picture: c.picture || null }, $setOnInsert: { about: "Available" } }, { upsert: true });
      socket.data.user = { id: me };
      next();
    } catch (e) {
      console.error(e);
      next(new Error("SERVER_UNAVAILABLE"));
    }
  });

  nsp.on("connection", (socket) => {
    const me = socket.data.user.id;
    socket.join(`user:${me}`);

    const on = (event, fn) =>
      socket.on(event, async (p, ack) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, data: await fn(p || {}) });
        } catch (e) {
          console.error(event, e);
          ack({ ok: false, error: "Request failed" });
        }
      });
    const known = async (to) => {
      if (typeof to !== "string" || to === me || !(await users.findOne({ _id: to }))) throw new Error("Unknown user");
      return to;
    };

    // calls: the server only passes messages; audio and video go between phones
    on("call", async ({ to, data }) => {
      await known(to);
      if (!nsp.adapter.rooms.has(`user:${to}`)) {
        if (data?.type === "invite") throw new Error("They are not online right now");
        return;
      }
      nsp.to(`user:${to}`).emit("call", { from: me, data });
    });
    on("call:ice", async () => {
      const servers = [{ urls: "stun:stun.l.google.com:19302" }];
      if (env.TURN_URL) servers.push({ urls: env.TURN_URL.split(","), username: env.TURN_USERNAME, credential: env.TURN_CREDENTIAL });
      return servers;
    });

    on("story:post", async ({ image }) => {
      if (typeof image !== "string" || !image.startsWith("data:image/") || image.length > 700_000) throw new Error("Invalid photo");
      await stories.insertOne({ author: me, image, createdAt: new Date() });
      nsp.emit("story:changed");
    });
    on("story:list", async () => stories
      .find({ createdAt: { $gt: new Date(Date.now() - 86_400_000) } }, { projection: { author: 1 } })
      .sort({ _id: -1 }).limit(100).toArray());
    on("story:get", async ({ id }) =>
      (await stories.findOne({ _id: new ObjectId(String(id)), createdAt: { $gt: new Date(Date.now() - 86_400_000) } }))?.image || null);
    on("story:delete", async ({ id }) => {
      await stories.deleteOne({ _id: new ObjectId(String(id)), author: me });
      nsp.emit("story:changed");
    });

    on("sync", async () => ({
      me: await users.findOne({ _id: me }),
      users: await users.find({ _id: { $ne: me } }, { projection: { name: 1, about: 1, picture: 1 } }).limit(500).toArray(),
      chats: await messages.aggregate([
        { $match: { $or: [{ from: me }, { to: me }] } },
        { $addFields: { hasImage: { $gt: ["$image", null] } } },
        { $project: { image: 0 } },
        { $sort: { _id: -1 } },
        { $group: {
          _id: "$pair",
          last: { $first: "$$ROOT" },
          unread: { $sum: { $cond: [{ $and: [{ $eq: ["$to", me] }, { $eq: ["$read", false] }] }, 1, 0] } },
        } },
      ], { allowDiskUse: true }).toArray(),
      calls: await calls.find({ owner: me }).sort({ _id: -1 }).limit(50).toArray(),
    }));

    on("history", async ({ peer }) => {
      await known(peer);
      await messages.updateMany({ pair: pairOf(me, peer), to: me }, { $set: { read: true } });
      return (await messages.find({ pair: pairOf(me, peer) }).sort({ _id: -1 }).limit(30).toArray()).reverse();
    });

    on("read", async ({ peer }) => {
      await messages.updateMany({ pair: pairOf(me, String(peer)), to: me }, { $set: { read: true } });
    });

    on("message:send", async ({ to, text, image }) => {
      await known(to);
      const msg = { _id: new ObjectId(), pair: pairOf(me, to), from: me, to, at: Date.now(), read: false };
      if (typeof image === "string" && image.startsWith("data:image/") && image.length <= 900_000) msg.image = image;
      else if (typeof text === "string" && text.trim()) msg.text = text.trim().slice(0, 4000);
      else throw new Error("Empty or too large");
      await messages.insertOne(msg);
      nsp.to(`user:${to}`).to(`user:${me}`).emit("message:new", msg);
    });

    on("profile:get", async ({ peer }) => (await users.findOne({ _id: await known(peer) }))?.banner || null);

    on("profile:save", async ({ about, prefs, banner, accept }) => {
      // name and photo are not accepted here: they come from SSE Accounts
      const set = {};
      if (accept === true) set.acceptedAt = new Date();
      if (typeof banner === "string" && banner.startsWith("data:image/") && banner.length <= 300_000) set.banner = banner;
      if (typeof about === "string") set.about = about.slice(0, 200);
      if (prefs) set.prefs = Object.fromEntries(Object.entries(prefs).slice(0, 10).map(([k, v]) => [k.replace(/[^a-zA-Z]/g, ""), !!v]));
      if (Object.keys(set).length) await users.updateOne({ _id: me }, { $set: set });
    });

    on("call:log", async ({ peer, video, duration }) => {
      await known(peer);
      await calls.insertOne({ owner: me, peer, video: !!video, duration: String(duration).slice(0, 10), at: Date.now() });
    });
  });

  return {
    stats: () => ({ onlineUsers: new Set([...nsp.sockets.values()].map((s) => s.data.user.id)).size }),
  };
}
