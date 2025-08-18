// script.js (Frontend)

// Replace with your deployed Render server URL
const socket = io("https://p2p-file-share-4l5o.onrender.com");

let pc = null;
let dataChannel = null;
let receivedBuffers = [];
let remoteId = null;
let joined = false;

// DOM elements
const sendBtn = document.getElementById("sendFile");
const roomInput = document.getElementById("room");
const fileInput = document.getElementById("fileInput");
const statusDiv = document.getElementById("status");
const downloadLink = document.getElementById("downloadLink");

sendBtn.disabled = true;

// Join Room
document.getElementById("join").onclick = () => {
  const room = roomInput.value.trim();
  if (!room) return alert("Enter room ID!");
  if (joined) return alert("Already joined a room!");
  joined = true;

  setupConnection();
  socket.emit("join", room);
  statusDiv.textContent = "Connecting...";
};

// Setup WebRTC PeerConnection with STUN+TURN
const setupConnection = () => {
  pc = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      {
        urls: "turn:numb.viagenie.ca",
        credential: "muazkh",
        username: "webrtc@live.com"
      }
    ]
  });

  // ICE Candidates
  pc.onicecandidate = event => {
    if (event.candidate && remoteId) {
      socket.emit("signal", { target: remoteId, signal: { candidate: event.candidate } });
    }
  };

  // DataChannel for receiver
  pc.ondatachannel = event => {
    dataChannel = event.channel;
    setupDataChannel();
  };

  // Connection status
  pc.oniceconnectionstatechange = () => {
    const state = pc.iceConnectionState;
    if (state === "checking") statusDiv.textContent = "Connecting...";
    else if (state === "connected") statusDiv.textContent = "Connected! You can send files.";
    else if (state === "disconnected" || state === "failed") {
      statusDiv.textContent = "Connection failed.";
      sendBtn.disabled = true;
    }
  };
};

// Setup DataChannel events
const setupDataChannel = () => {
  if (!dataChannel) return;

  dataChannel.binaryType = "arraybuffer";

  dataChannel.onopen = () => {
    console.log("DataChannel open!");
    sendBtn.disabled = false;
    statusDiv.textContent = "Connected! You can send files.";
  };

  dataChannel.onmessage = event => receivedBuffers.push(event.data);

  dataChannel.onclose = () => {
    const blob = new Blob(receivedBuffers);
    const url = URL.createObjectURL(blob);
    downloadLink.href = url;
    downloadLink.style.display = "block";
    downloadLink.download = "received_file";
  };
};

// Signaling
socket.on("joined", id => {
  remoteId = id;
  console.log("You are initiator");
  createDataChannel();
  createOffer();
});

socket.on("signal", async ({ from, signal }) => {
  remoteId = from;
  if (!pc) return;

  try {
    if (signal.sdp) {
      if (!pc.currentRemoteDescription) {
        await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
        if (signal.sdp.type === "offer") {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("signal", { target: remoteId, signal: { sdp: pc.localDescription } });
        }
      }
    } else if (signal.candidate) {
      await pc.addIceCandidate(signal.candidate);
    }
  } catch (err) {
    console.error("Signaling error:", err);
  }
});

// Initiator creates DataChannel
const createDataChannel = () => {
  if (!pc) return;
  dataChannel = pc.createDataChannel("fileChannel");
  setupDataChannel();
};

// Create Offer
const createOffer = async () => {
  if (!pc) return;
  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("signal", { target: remoteId, signal: { sdp: pc.localDescription } });
  } catch (err) {
    console.error("createOffer error:", err);
  }
};

// Send File Logic
sendBtn.onclick = () => {
  if (!dataChannel || dataChannel.readyState !== "open") {
    return alert("Connection not ready! Wait a few seconds.");
  }

  const file = fileInput.files[0];
  if (!file) return alert("Select a file!");

  const chunkSize = 64 * 1024; // 64KB
  const reader = new FileReader();
  let offset = 0;

  const readSlice = o => {
    const slice = file.slice(o, o + chunkSize);
    reader.readAsArrayBuffer(slice);
  };

  reader.onload = e => {
    dataChannel.send(e.target.result);
    offset += e.target.result.byteLength;
    if (offset < file.size) readSlice(offset);
    else dataChannel.close(); // Done sending
  };

  readSlice(0);
};
