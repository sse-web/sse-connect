import { createSign } from "node:crypto";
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
  const friends = db.collection("friends");
  friends.createIndex({ users: 1 }).catch(console.error);
  const groups = db.collection("groups");
  const pending = new Map(); // calls waiting for a closed app, by callee
  let account = null, access = null;
  try {
    const raw = env.FCM_SERVICE_ACCOUNT?.trim();
    if (raw) account = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString());
  } catch {
    console.error("[connect] FCM_SERVICE_ACCOUNT is not valid JSON");
  }

  async function fcmToken() {
    if (access && access.expires > Date.now()) return access.token;
    const now = Math.floor(Date.now() / 1000);
    const part = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iss: account.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
    const signature = createSign("RSA-SHA256").update(unsigned).sign(account.private_key, "base64url");
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    });
    if (!res.ok) throw new Error(`FCM sign-in failed: ${res.status}`);
    access = { token: (await res.json()).access_token, expires: Date.now() + 3_000_000 };
    return access.token;
  }

  const isWatching = async (user) => (await nsp.in(`user:${user}`).fetchSockets()).some((s) => s.data.active !== false);

  // Notifies people who do not have the app on screen
  async function notify(ids, title, body, channel) {
    if (!account) return false;
    let sent = false;
    for (const user of ids) {
      if (await isWatching(user)) continue;
      for (const token of (await users.findOne({ _id: user }))?.pushTokens || []) {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
          method: "POST",
          headers: { Authorization: `Bearer ${await fcmToken()}`, "Content-Type": "application/json" },
          body: JSON.stringify({ message: { token, notification: { title, body }, android: { priority: "high", ttl: channel === "calls" ? "45s" : "86400s", notification: { channel_id: channel } } } }),
        });
        if (res.ok) sent = true;
        else if (res.status === 404) await users.updateOne({ _id: user }, { $pull: { pushTokens: token } });
        else console.warn("[connect] push failed", res.status);
      }
    }
    return sent;
  }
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
    socket.data.active = socket.handshake.auth?.active !== false;
    socket.on("presence", (active) => { socket.data.active = active === true; });
    const waiting = pending.get(me);
    if (waiting && waiting.until > Date.now()) socket.emit("call", { from: waiting.from, data: waiting.data });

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
      if (typeof to !== "string" || to === me || !(await friends.findOne({ _id: pairOf(me, to), status: "accepted" }))) throw new Error("You are not friends");
      return to;
    };

    // calls: the server only passes messages; audio and video go between phones
    on("call", async ({ to, data }) => {
      await known(to);
      const online = nsp.adapter.rooms.has(`user:${to}`);
      if (data?.type === "invite") {
        const invite = { from: me, data, until: Date.now() + 45_000 };
        pending.set(to, invite);
        const name = (await users.findOne({ _id: me }))?.name || "SSE Connect";
        const pushed = await notify([to], name, `Incoming ${data.video ? "video" : "voice"} call. Tap to answer.`, "calls").catch(() => false);
        if (!online && !pushed) {
          pending.delete(to);
          throw new Error("They are not online right now");
        }
      } else if (data?.type === "end" || data?.type === "accept") {
        for (const user of [to, me]) if ([me, to].includes(pending.get(user)?.from)) pending.delete(user);
      }
      nsp.to(`user:${to}`).emit("call", { from: me, data });
    });

    on("push:register", async ({ token }) => {
      if (typeof token !== "string" || token.length > 500) return;
      await users.updateMany({ pushTokens: token }, { $pull: { pushTokens: token } });
      await users.updateOne({ _id: me }, { $push: { pushTokens: { $each: [token], $slice: -5 } } });
    });
    on("push:unregister", async ({ token }) => {
      await users.updateOne({ _id: me }, { $pull: { pushTokens: String(token) } });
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
      .find({ author: { $in: [me, ...(await friendIds())] }, createdAt: { $gt: new Date(Date.now() - 86_400_000) } }, { projection: { author: 1 } })
      .sort({ _id: -1 }).limit(100).toArray());
    on("story:get", async ({ id }) =>
      (await stories.findOne({ _id: new ObjectId(String(id)), author: { $in: [me, ...(await friendIds())] }, createdAt: { $gt: new Date(Date.now() - 86_400_000) } }))?.image || null);
    on("story:delete", async ({ id }) => {
      await stories.deleteOne({ _id: new ObjectId(String(id)), author: me });
      nsp.emit("story:changed");
    });

    const person = { projection: { name: 1, picture: 1, about: 1 } };
    const friendIds = async () => (await friends.find({ users: me, status: "accepted" }).toArray()).map((f) => f.users.find((u) => u !== me));
    const changed = (other) => nsp.to(`user:${me}`).to(`user:${other}`).emit("friend:changed");

    on("friend:list", async () => {
      const rows = await friends.find({ users: me }).toArray();
      const pick = async (test) => users.find({ _id: { $in: rows.filter(test).map((f) => f.users.find((u) => u !== me)) } }, person).toArray();
      return {
        friends: await pick((f) => f.status === "accepted"),
        incoming: await pick((f) => f.status === "pending" && f.by !== me),
        outgoing: await pick((f) => f.status === "pending" && f.by === me),
        blocked: await pick((f) => f.status === "blocked" && f.by === me),
      };
    });
    on("friend:search", async ({ q }) => {
      const text = String(q || "").trim().slice(0, 50);
      if (text.length < 2) return [];
      const linked = (await friends.find({ users: me }).toArray()).flatMap((f) => f.users);
      const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return users.find({ _id: { $nin: [me, ...linked] }, name: { $regex: escaped, $options: "i" } }, person).limit(10).toArray();
    });
    on("friend:request", async ({ to }) => {
      if (to === me || !(await users.findOne({ _id: String(to) }))) throw new Error("Unknown user");
      await friends.updateOne({ _id: pairOf(me, to) }, { $setOnInsert: { users: [me, to], status: "pending", by: me } }, { upsert: true });
      changed(to);
    });
    on("friend:accept", async ({ to }) => {
      await friends.updateOne({ _id: pairOf(me, String(to)), status: "pending", by: { $ne: me } }, { $set: { status: "accepted" } });
      changed(to);
    });
    on("friend:remove", async ({ to }) => {
      await friends.deleteOne({ _id: pairOf(me, String(to)), status: { $ne: "blocked" } });
      changed(to);
    });
    on("friend:block", async ({ to }) => {
      if (to === me || !(await users.findOne({ _id: String(to) }))) throw new Error("Unknown user");
      // an existing block by the other person stays theirs
      const id = pairOf(me, to);
      if ((await friends.findOne({ _id: id }))?.status !== "blocked") {
        await friends.updateOne({ _id: id }, { $set: { users: [me, to], status: "blocked", by: me } }, { upsert: true });
      }
      changed(to);
    });
    on("friend:unblock", async ({ to }) => {
      await friends.deleteOne({ _id: pairOf(me, String(to)), status: "blocked", by: me });
      changed(to);
    });

    // a chat is either a friend or a group you belong to
    const target = async (to) => {
      if (String(to).startsWith("g:")) {
        const g = await groups.findOne({ _id: String(to), members: me });
        if (!g) throw new Error("You are not in this group");
        return { pair: g._id, rooms: g.members.map((u) => `user:${u}`) };
      }
      await known(to);
      return { pair: pairOf(me, to), rooms: [`user:${to}`, `user:${me}`] };
    };
    on("group:create", async ({ name, members }) => {
      const title = String(name || "").trim().slice(0, 50);
      const mine = await friendIds();
      const chosen = [...new Set(Array.isArray(members) ? members : [])].filter((u) => mine.includes(u));
      if (!title || !chosen.length || chosen.length > 19) throw new Error("Add a name and 1 to 19 friends");
      await groups.insertOne({ _id: `g:${new ObjectId()}`, name: title, members: [me, ...chosen] });
      nsp.to([me, ...chosen].map((u) => `user:${u}`)).emit("friend:changed");
    });
    on("group:leave", async ({ id }) => {
      const g = await groups.findOne({ _id: String(id), members: me });
      if (!g) return;
      await groups.updateOne({ _id: g._id }, { $pull: { members: me } });
      nsp.to(g.members.map((u) => `user:${u}`)).emit("friend:changed");
    });
    on("message:get", async ({ id }) => {
      const msg = await messages.findOne({ _id: new ObjectId(String(id)) });
      if (!msg) return null;
      const allowed = msg.to.startsWith("g:") ? await groups.findOne({ _id: msg.to, members: me }) : msg.from === me || msg.to === me;
      return allowed ? msg.blob : null;
    });

    on("sync", async () => {
      const mine = await groups.find({ members: me }).toArray();
      return {
      groups: mine,
      me: await users.findOne({ _id: me }, { projection: { pushTokens: 0 } }),
      users: await users.find({ _id: { $in: await friendIds() } }, { projection: { name: 1, about: 1, picture: 1 } }).limit(500).toArray(),
      chats: await messages.aggregate([
        { $match: { $or: [{ to: me }, { from: me, to: { $not: /^g:/ } }, { to: { $in: mine.map((g) => g._id) } }] } },
        { $addFields: { hasImage: { $gt: ["$image", null] } } },
        { $project: { image: 0, blob: 0 } },
        { $sort: { _id: -1 } },
        { $group: {
          _id: "$pair",
          last: { $first: "$$ROOT" },
          unread: { $sum: { $cond: [{ $and: [{ $eq: ["$to", me] }, { $eq: ["$read", false] }] }, 1, 0] } },
        } },
      ], { allowDiskUse: true }).toArray(),
      calls: await calls.find({ owner: me }).sort({ _id: -1 }).limit(50).toArray(),
    };
    });

    on("history", async ({ peer }) => {
      const { pair } = await target(peer);
      await messages.updateMany({ pair, to: me }, { $set: { read: true } });
      return (await messages.find({ pair }, { projection: { blob: 0 } }).sort({ _id: -1 }).limit(30).toArray()).reverse();
    });

    on("read", async ({ peer }) => {
      await messages.updateMany({ pair: pairOf(me, String(peer)), to: me }, { $set: { read: true } });
    });

    on("message:send", async ({ to, text, image, audio, duration, file, fileName, fileSize }) => {
      const { pair, rooms } = await target(to);
      const sender = await users.findOne({ _id: me }, { projection: { name: 1 } });
      const msg = { _id: new ObjectId(), pair, from: me, fromName: sender?.name, to, at: Date.now(), read: false };
      const blob = audio || file;
      if (typeof blob === "string" && blob.length <= 700_000) {
        Object.assign(msg, audio
          ? { kind: "voice", duration: String(duration).slice(0, 8) }
          : { kind: "file", fileName: String(fileName).slice(0, 100), fileSize: String(fileSize).slice(0, 12) });
      } else if (typeof image === "string" && image.startsWith("data:image/") && image.length <= 900_000) msg.image = image;
      else if (typeof text === "string" && text.trim()) msg.text = text.trim().slice(0, 4000);
      else throw new Error("Empty or too large");
      await messages.insertOne(blob ? { ...msg, blob } : msg);
      nsp.to(rooms).emit("message:new", msg);
      const others = rooms.map((r) => r.slice(5)).filter((u) => u !== me);
      notify(others, sender?.name || "SSE Connect", "Sent you a message", "messages").catch((e) => console.warn("[connect] push failed", e.message));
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
