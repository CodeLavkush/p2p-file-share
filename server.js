import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

const app = express();
const server = createServer(app);
const io = new Server(server);

app.use(express.static("public")); // put index.html & script.js in /public

io.on("connection", socket => {
  console.log(`User connected: ${socket.id}`);

  socket.on("signal", data => {
    io.to(data.target).emit("signal", {
      from: socket.id,
      signal: data.signal
    });
  });

  socket.on("join", room => {
    socket.join(room);
    socket.to(room).emit("joined", socket.id);
  });
});

server.listen(3000, () => console.log("Signaling server running on http://localhost:3000"));
