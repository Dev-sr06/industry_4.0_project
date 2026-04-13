const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const cors=require("cors");

const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(express.json());

app.post("/data", (req, res) => {
  const data = req.body;

  console.log(data);

  // send ALL sensors together
  io.emit("sensorData", data);

  res.sendStatus(200);
});

server.listen(5000, () => {
  console.log("welcome to port 5000,habibi!");
});