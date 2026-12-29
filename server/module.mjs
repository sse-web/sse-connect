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
      if (typeof to !== "string" || to === me || !(await friends.findOne({ _id: pairOf(me, to), status: "accepted" }))) throw new Error("You are not friends");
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
      me: await users.findOne({ _id: me }),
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
