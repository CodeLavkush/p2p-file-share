// script.js (Updated Free STUN+TURN, Status, Robust)
const socket = io("https://p2p-file-share-4l5o.onrender.com"); // Render server URL

let pc = null;
let dataChannel = null;
let receivedBuffers = [];
let remoteId = null;
let fileMeta = null;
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
  if (joined) return alert("Already joined!");
  joined = true;

  setupConnection();
  socket.emit("join", room);
  statusDiv.textContent = "Connecting...";
};

// Setup PeerConnection with multiple free STUN + TURN
const setupConnection = () => {
  if (pc) return;

  pc = new RTCPeerConnection({
    iceServers: [
      // Free STUN servers
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },

      // Free TURN servers
      {
        urls: "turn:numb.viagenie.ca",
        username: "webrtc@live.com",
        credential: "muazkh"
      },
      {
        urls: "turn:openrelay.metered.ca:443?transport=tcp",
        username: "<YOUR_EMAIL>",
        credential: "<YOUR_PASSWORD>"
      }
    ]
  });

  // ICE Candidates
  pc.onicecandidate = e => {
    if (e.candidate && remoteId) {
      socket.emit("signal", { target: remoteId, signal: { candidate: e.candidate } });
    }
  };

  // Receiver waits for DataChannel
  pc.ondatachannel = event => {
    dataChannel = event.channel;
    setupDataChannel();
  };

  // Connection state handling
  pc.oniceconnectionstatechange = () => {
    const state = pc.iceConnectionState;
    if (state === "checking") statusDiv.textContent = "Connecting...";
    else if (state === "connected") {
      statusDiv.textContent = "Connected! You can send files.";
      sendBtn.disabled = false;
    } else if (state === "disconnected" || state === "failed") {
      statusDiv.textContent = "Connection failed. Try again or use another network.";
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
    statusDiv.textContent = "Connected! You can send files.";
    sendBtn.disabled = false;
  };

  dataChannel.onmessage = event => {
    if (!fileMeta) {
      try {
        fileMeta = JSON.parse(new TextDecoder().decode(event.data));
        receivedBuffers = [];
      } catch (err) {
        console.error("Error parsing file metadata:", err);
      }
    } else {
      receivedBuffers.push(event.data);
    }
  };

  dataChannel.onclose = () => {
    if (!fileMeta) return;
    const blob = new Blob(receivedBuffers, { type: fileMeta.type });
    const url = URL.createObjectURL(blob);
    downloadLink.href = url;
    downloadLink.style.display = "block";
    downloadLink.download = fileMeta.name;
    fileMeta = null;
  };
};

// Signaling events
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

  // Send metadata first
  const meta = JSON.stringify({ name: file.name, type: file.type, size: file.size });
  dataChannel.send(new TextEncoder().encode(meta));

  const readSlice = o => {
    const slice = file.slice(o, o + chunkSize);
    reader.readAsArrayBuffer(slice);
  };

  reader.onload = e => {
    dataChannel.send(e.target.result);
    offset += e.target.result.byteLength;
    if (offset < file.size) readSlice(offset);
    else dataChannel.close();
  };

  readSlice(0);
};






























// // Socket.IO client
// const socket = io("https://p2p-file-share-4l5o.onrender.com"); // replace with your deployed server URL

// let pc = null;
// let dataChannel = null;
// let receivedBuffers = [];
// let remoteId = null;
// let fileMeta = null;

// // Buttons
// const sendBtn = document.getElementById("sendFile");
// sendBtn.disabled = true;

// // Join Room
// document.getElementById("join").onclick = () => {
//   const room = document.getElementById("room").value.trim();
//   if (!room) return alert("Enter room ID!");

//   setupConnection();
//   socket.emit("join", room);
//   console.log(`Joined room: ${room}`);
// };

// // Setup WebRTC PeerConnection with STUN
// const setupConnection = () => {
//   if (pc) return;

//   // pc = new RTCPeerConnection({
//   //   iceServers: [
//   //     { urls: "stun:stun.l.google.com:19302" },
//   //     { urls: "stun:stun1.l.google.com:19302" }
//   //   ]
//   // });
//   pc = new RTCPeerConnection({
//   iceServers: [
//     // STUN servers (free, from Google)
//     { urls: "stun:stun.l.google.com:19302" },
//     { urls: "stun:stun1.l.google.com:19302" },

//     // TURN server (relays traffic if direct P2P fails)
//     {
//       urls: "turn:numb.viagenie.ca",
//       credential: "muazkh",       // public demo TURN server credential
//       username: "webrtc@live.com" // public demo TURN server username
//     }
//   ]
// });


//   // ICE Candidates
//   pc.onicecandidate = event => {
//     if (event.candidate && remoteId) {
//       socket.emit("signal", { target: remoteId, signal: { candidate: event.candidate } });
//     }
//   };

//   // Receiver waits for DataChannel
//   pc.ondatachannel = event => {
//     dataChannel = event.channel;
//     setupDataChannel();
//   };
// };

// // Setup DataChannel events
// const setupDataChannel = () => {
//   if (!dataChannel) return;

//   dataChannel.binaryType = "arraybuffer";

//   dataChannel.onopen = () => {
//     console.log("DataChannel is open!");
//     sendBtn.disabled = false;
//   };

//   dataChannel.onmessage = event => {
//     if (!fileMeta) {
//       // First message is metadata
//       try {
//         fileMeta = JSON.parse(new TextDecoder().decode(event.data));
//         receivedBuffers = [];
//       } catch (err) {
//         console.error("Error parsing file metadata:", err);
//       }
//     } else {
//       receivedBuffers.push(event.data);
//     }
//   };

//   dataChannel.onclose = () => {
//     if (!fileMeta) return;
//     const blob = new Blob(receivedBuffers, { type: fileMeta.type });
//     const url = URL.createObjectURL(blob);
//     const link = document.getElementById("downloadLink");
//     link.href = url;
//     link.style.display = "block";
//     link.download = fileMeta.name;
//     fileMeta = null;
//   };
// };

// // Signaling events
// socket.on("joined", id => {
//   remoteId = id;
//   console.log("You are initiator");
//   createDataChannel();
//   createOffer();
// });

// socket.on("signal", async ({ from, signal }) => {
//   remoteId = from;
//   if (!pc) return;

//   if (signal.sdp) {
//     try {
//       await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
//       if (signal.sdp.type === "offer") {
//         const answer = await pc.createAnswer();
//         await pc.setLocalDescription(answer);
//         socket.emit("signal", { target: remoteId, signal: { sdp: pc.localDescription } });
//       }
//     } catch (err) {
//       console.error("setRemoteDescription error:", err);
//     }
//   } else if (signal.candidate) {
//     try {
//       await pc.addIceCandidate(signal.candidate);
//     } catch (err) {
//       console.error("addIceCandidate error:", err);
//     }
//   }
// });

// // Initiator creates DataChannel
// const createDataChannel = () => {
//   if (!pc) return;
//   dataChannel = pc.createDataChannel("fileChannel");
//   setupDataChannel();
// };

// // Create WebRTC Offer
// const createOffer = async () => {
//   if (!pc) return;
//   try {
//     const offer = await pc.createOffer();
//     await pc.setLocalDescription(offer);
//     socket.emit("signal", { target: remoteId, signal: { sdp: pc.localDescription } });
//   } catch (err) {
//     console.error("createOffer error:", err);
//   }
// };

// // Send File Logic
// sendBtn.onclick = () => {
//   if (!dataChannel || dataChannel.readyState !== "open") {
//     return alert("Connection not ready! Wait a few seconds.");
//   }

//   const file = document.getElementById("fileInput").files[0];
//   if (!file) return alert("Select a file!");

//   const chunkSize = 64 * 1024; // 64KB
//   const reader = new FileReader();
//   let offset = 0;

//   // Send metadata first
//   const meta = JSON.stringify({ name: file.name, type: file.type, size: file.size });
//   dataChannel.send(new TextEncoder().encode(meta));

//   const readSlice = o => {
//     const slice = file.slice(o, o + chunkSize);
//     reader.readAsArrayBuffer(slice);
//   };

//   reader.onload = e => {
//     dataChannel.send(e.target.result);
//     offset += e.target.result.byteLength;
//     if (offset < file.size) readSlice(offset);
//     else dataChannel.close();
//   };

//   readSlice(0);
// };
