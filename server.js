
import express from "express";
import { WebSocketServer, WebSocket } from "ws";

const app = express();
app.use(express.static("."));
app.use(express.json());

const clients = new Set();
const processed = new Set();

app.get("/", (req, res) => {
  res.sendFile(process.cwd() + "/live-city.html");
});

app.post("/event", (req, res) => {
  const event = req.body;

  if (!event || !event.type || !event.user) {
    return res.status(400).json({
      error: "Evento non valido"
    });
  }

  const id = event.id || `${event.type}-${event.user}-${Date.now()}`;

  if (processed.has(id)) {
    return res.json({ status: "duplicate" });
  }

  processed.add(id);

  const payload = JSON.stringify({
    ...event,
    id
  });

  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }

  if (processed.size > 2000) {
    processed.clear();
  }

  res.json({ status: "sent", id });
});

const server = app.listen(process.env.PORT || 3000);

const wss = new WebSocketServer({ server });

wss.on("connection", (socket) => {
  clients.add(socket);

  socket.on("close", () => {
    clients.delete(socket);
  });
});

console.log("LIVE CITY CONNECTOR READY");
