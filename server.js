import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import { TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";

const app = express();
app.use(express.static("."));
app.use(express.json());

const clients = new Set();
const processed = new Set();

function sendEvent(event) {
  const id = event.id || `${event.type}-${event.user}-${Date.now()}`;
  if (processed.has(id)) return { status: "duplicate" };
  processed.add(id);

  const payload = JSON.stringify({ ...event, id });
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  }

  if (processed.size > 2000) processed.clear();
  return { status: "sent", id };
}

app.get("/", (req, res) => {
  res.sendFile(process.cwd() + "/live-city.html");
});

app.post("/event", (req, res) => {
  const event = req.body;
  if (!event || !event.type || !event.user) {
    return res.status(400).json({ error: "Evento non valido" });
  }
  res.json(sendEvent(event));
});

const server = app.listen(process.env.PORT || 3000);
const wss = new WebSocketServer({ server });

wss.on("connection", (socket) => {
  clients.add(socket);
  socket.on("close", () => clients.delete(socket));
});

// ---- TikTok LIVE ----
const TIKTOK_USERNAME = process.env.TIKTOK_USERNAME || "smookiingzz";

function startTikTok() {
  const connection = new TikTokLiveConnection(TIKTOK_USERNAME);
  const userOf = (d) => d.user?.uniqueId ?? d.uniqueId ?? "sconosciuto";

  connection.on(WebcastEvent.CHAT, (d) => {
    sendEvent({ type: "comment", user: userOf(d), text: d.comment });
  });

  connection.on(WebcastEvent.GIFT, (d) => {
    if (d.giftType === 1 && !d.repeatEnd) return;
    sendEvent({
      type: "gift",
      user: userOf(d),
      gift: d.giftName,
      count: d.repeatCount || 1,
    });
  });

  connection.on(WebcastEvent.LIKE, (d) => {
    sendEvent({ type: "like", user: userOf(d), count: d.likeCount || 1 });
  });

  connection.on(WebcastEvent.FOLLOW, (d) => {
    sendEvent({ type: "follow", user: userOf(d) });
  });

  const retry = () => setTimeout(startTikTok, 10000);
  connection.on(WebcastEvent.DISCONNECTED, retry);

  connection
    .connect()
    .then((s) => console.log("TikTok connesso, room:", s.roomId))
    .catch((e) => {
      console.log("TikTok non connesso (live spenta?):", e.message);
      retry();
    });
}

startTikTok();

console.log("LIVE CITY CONNECTOR READY");
