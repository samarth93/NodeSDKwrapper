# API Cheat Sheet

**Base Headers (Required for all):**
- `Authorization`: `YOUR_JWT_TOKEN`
- `Content-Type`: `application/json`

---

## 🏠 Room APIs

### 1. Create Room
`POST https://api.videosdk.live/v2/rooms`
```json
{ "customRoomId": "my-room-1", "autoCloseConfig": { "type": "session-end", "duration": 300 } }
```
https://api.videosdk.live/v2/sessions?roomId=2k8e-s7jb-h8ry
### 2. Validate Room
`GET https://api.videosdk.live/v2/rooms/validate/{roomId}`

### 3. Fetch Single Room
`GET https://api.videosdk.live/v2/rooms/{roomId}`

### 4. Fetch All Rooms
`GET https://api.videosdk.live/v2/rooms?page=1&perPage=20`

### 5. Deactivate Room
`POST https://api.videosdk.live/v2/rooms/deactivate`'
```json
{ "roomId": "YOUR_ROOM_ID" }
```

---

## 🎥 Session APIs

### 6. Fetch Sessions (List)
`GET https://api.videosdk.live/v2/sessions?roomId={roomId}&page=1&perPage=20`      

### 7. Fetch Single Session
`GET https://api.videosdk.live/v2/sessions/{sessionId}`

### 8. Fetch Participants
`GET https://api.videosdk.live/v2/sessions/{sessionId}/participants`

### 9. End Session
`POST https://api.videosdk.live/v2/sessions/{sessionId}/end`

### 10. Remove Participant
`POST https://api.videosdk.live/v2/sessions/{sessionId}/participants/{participantId}/remove`

---

## 📹 Recording APIs

### 11. Start Recording
`POST https://api.videosdk.live/v2/recordings/start`
```json
{ "roomId": "YOUR_ROOM_ID", "config": { "layout": { "type": "GRID" }, "quality": "high" } }
```

### 12. Stop Recording
`POST https://api.videosdk.live/v2/recordings/end`
```json
{ "roomId": "YOUR_ROOM_ID" }
```

### 13. Fetch Single Recording
`GET https://api.videosdk.live/v2/recordings/{recordingId}`

### 14. Fetch All Recordings
`GET https://api.videosdk.live/v2/recordings?roomId={roomId}&sessionId={sessionId}&page=1&perPage=20`

### 15. Delete Recording
`DELETE https://api.videosdk.live/v2/recordings/{recordingId}`

---

## 📝 Transcription APIs

### 16. Start Transcription
`POST https://api.videosdk.live/v2/transcriptions/start`
```json
{ "roomId": "YOUR_ROOM_ID" }
```

### 17. Stop Transcription
`POST https://api.videosdk.live/v2/transcriptions/stop`
```json
{ "roomId": "YOUR_ROOM_ID" }
```

### 18. Fetch Single Transcription
`GET https://api.videosdk.live/v2/transcriptions/{transcriptionId}`

### 19. Fetch All Transcriptions
`GET https://api.videosdk.live/v2/transcriptions?roomId={roomId}&sessionId={sessionId}`

---

## 📡 RTMP/Livestream APIs

### 20. Start RTMP Livestream
`POST https://api.videosdk.live/v2/livestreams/start`
```json
{ 
  "roomId": "YOUR_ROOM_ID",
  "outputs": [{ "url": "rtmp://a.rtmp.youtube.com/live2", "streamKey": "YOUR_STREAM_KEY" }],
  "config": { "layout": { "type": "GRID" }, "quality": "high" }
}
```

### 21. Stop RTMP Livestream
`POST https://api.videosdk.live/v2/livestreams/end`
```json
{ "roomId": "YOUR_ROOM_ID" }
```

### 22. Fetch Single RTMP Stream
`GET https://api.videosdk.live/v2/livestreams/{rtmpId}`

### 23. Fetch All RTMP Streams
`GET https://api.videosdk.live/v2/livestreams?roomId={roomId}&sessionId={sessionId}&page=1&perPage=20`

---

## 📺 HLS APIs

### 24. Start HLS
`POST https://api.videosdk.live/v2/hls/start`
```json
{ 
  "roomId": "YOUR_ROOM_ID",
  "config": { "layout": { "type": "GRID" }, "quality": "high", "recording": { "enabled": true } }
}
```

### 25. Stop HLS
`POST https://api.videosdk.live/v2/hls/end`
```json
{ "roomId": "YOUR_ROOM_ID" }
```

### 26. Fetch Single HLS
`GET https://api.videosdk.live/v2/hls/{hlsId}`

### 27. Fetch All HLS
`GET https://api.videosdk.live/v2/hls?roomId={roomId}&sessionId={sessionId}&page=1&perPage=20`

### 28. Fetch HLS Archive
`GET https://api.videosdk.live/v2/hls/{hlsId}/archive`

### 29. Fetch HLS Thumbnail
`GET https://api.videosdk.live/v2/hls/{hlsId}/thumbnail`

### 30. Delete HLS
`DELETE https://api.videosdk.live/v2/hls/{hlsId}`

---

## 📨 WHIP APIs (WebRTC Ingestion)

### 31. Create WHIP Session
`POST https://api.videosdk.live/v2/whip?roomId={roomId}&participantId={participantId}`
- **Headers**: `Authorization: YOUR_TOKEN`, `Content-Type: application/sdp`
- **Body**: SDP Offer (plain text)
- **Response**: SDP Answer + `Location` header with session URL

### 32. Delete WHIP Session  
`DELETE {sessionUrl}`
- **Headers**: `Authorization: YOUR_TOKEN`

### 33. Trickle ICE for WHIP
`PATCH {sessionUrl}`
- **Headers**: `Authorization: YOUR_TOKEN`, `Content-Type: application/trickle-ice-sdpfrag`
- **Body**: ICE candidate (plain text)

---

## 📡 WHEP APIs (WebRTC Egress)

### 34. Create WHEP Session
`POST https://api.videosdk.live/v2/whep?roomId={roomId}&participantId={participantId}`
- **Headers**: `Authorization: YOUR_TOKEN`, `Content-Type: application/sdp`
- **Body**: SDP Offer (plain text)
- **Response**: SDP Answer + `Location` header with session URL

### 35. Delete WHEP Session
`DELETE {sessionUrl}`
- **Headers**: `Authorization: YOUR_TOKEN`

### 36. Trickle ICE for WHEP
`PATCH {sessionUrl}`
- **Headers**: `Authorization: YOUR_TOKEN`, `Content-Type: application/trickle-ice-sdpfrag`
- **Body**: ICE candidate (plain text)

---

## ☎️ Telephone APIs

### 37. Dial Phone Call
`POST https://api.videosdk.live/v2/sip/call/dial`
```json
{ "roomId": "YOUR_ROOM_ID", "phoneNumber": "1234567890", "countryCode": "+1", "name": "John Doe" }
```

### 38. End Phone Call
`POST https://api.videosdk.live/v2/sip/call/end`
```json
{ "callId": "YOUR_CALL_ID" }
```

### 39. Fetch Single Phone Call
`GET https://api.videosdk.live/v2/sip/call/{callId}`

### 40. Fetch All Phone Calls
`GET https://api.videosdk.live/v2/sip/call?roomId={roomId}&sessionId={sessionId}&type=outbound&page=1&perPage=20`

---

## 🤖 AI Agent Cloud APIs

### 41. Start AI Agent Session
`POST https://api.videosdk.live/ai/v1/ai-deployment-sessions/start`
```json
{
  "deploymentId": "YOUR_DEPLOYMENT_ID",
  "tag": "latest",
  "envVariables": { "API_KEY": "value" },
  "metadata": { "custom": "data" },
  "webhooks": { "url": "https://your-webhook.com", "events": ["session-started"] }
}
```

### 42. End AI Agent Session
`POST https://api.videosdk.live/ai/v1/ai-deployment-sessions/end`
```json
{ "sessionId": "YOUR_SESSION_ID" }
```

### 43. Fetch AI Agent Sessions
`GET https://api.videosdk.live/ai/v1/ai-deployment-sessions?page=1&perPage=20`

### 44. Fetch AI Deployment
`GET https://api.videosdk.live/ai/v1/ai-deployments/{deploymentId}/{tag}`

