# VideoSDK Node.js SDK

Professional Node.js SDK for VideoSDK with comprehensive REST API support and WebRTC capabilities.

## Features

- **Complete REST API Coverage**: 44 REST APIs across 10 categories
- **WebRTC Support**: Real-time audio/video communication
- **Type-Safe**: Full TypeScript support with comprehensive type definitions
- **Well-Organized**: Clean, modular architecture
- **Production-Ready**: Fully tested and verified

## Installation

```bash
npm install videosdk
```

## Quick Start

```javascript
const VideoSDK = require('videosdk');

// Create a room
const room = await VideoSDK.create.room({ token: 'YOUR_TOKEN' });

// Start recording
await VideoSDK.recording.start(room.roomId, 'YOUR_TOKEN');

// Join a meeting (WebRTC)
const meeting = new VideoSDK();
await meeting.join({
    meetingId: 'YOUR_MEETING_ID',
    token: 'YOUR_TOKEN',
    name: 'John Doe'
});
```

## Project Structure

```
client/src/
├── index.ts              # Main entry point & WebRTC functionality
├── constants.ts          # API URLs and configuration
├── types/                # TypeScript type definitions
│   ├── index.ts
│   ├── room.ts
│   ├── session.ts
│   ├── recording.ts
│   ├── transcription.ts
│   ├── rtmp.ts
│   ├── hls.ts
│   ├── whip.ts
│   ├── whep.ts
│   ├── telephone.ts
│   └── ai-agent.ts
└── api/                  # REST API implementations
    ├── index.ts
    ├── http-client.ts    # Shared HTTP client
    ├── room.ts
    ├── session.ts
    ├── recording.ts
    ├── transcription.ts
    ├── rtmp.ts
    ├── hls.ts
    ├── whip.ts
    ├── whep.ts
    ├── telephone.ts
    └── ai-agent.ts
```

## API Categories

### 1. Room Management (5 APIs)
- Create, validate, fetch, list, and deactivate rooms

### 2. Session Management (5 APIs)
- Manage meeting sessions and participants

### 3. Recording (5 APIs)
- Start, stop, fetch, list, and delete recordings

### 4. Transcription (4 APIs)
- Real-time and post-meeting transcriptions

### 5. RTMP Livestreaming (4 APIs)
- Stream to YouTube, Facebook, custom RTMP servers

### 6. HLS Streaming (7 APIs)
- HTTP Live Streaming with recording support

### 7. WHIP (3 APIs)
- WebRTC HTTP Ingestion Protocol

### 8. WHEP (3 APIs)
- WebRTC HTTP Egress Protocol

### 9. Telephone/SIP (4 APIs)
- PSTN calling integration

### 10. AI Agents (4 APIs)
- Manage AI-powered meeting agents

## Usage Examples

### Room APIs

```javascript
// Create a room
const room = await VideoSDK.create.room({ 
    token: 'YOUR_TOKEN',
    customRoomId: 'my-custom-room'
});

// Validate room
const isValid = await VideoSDK.validate.room('my-custom-room', 'YOUR_TOKEN');

// List all rooms
const rooms = await VideoSDK.fetch.rooms('YOUR_TOKEN', { page: 1, perPage: 20 });
```

### Recording APIs

```javascript
// Start recording
const recording = await VideoSDK.recording.start('room-id', 'YOUR_TOKEN', {
    layout: { type: 'GRID' },
    theme: 'DARK',
    quality: 'high'
});

// Stop recording
await VideoSDK.recording.stop('room-id', 'YOUR_TOKEN');

// Fetch recording
const rec = await VideoSDK.recording.fetch('recording-id', 'YOUR_TOKEN');
```

### Transcription APIs

```javascript
// Start transcription
await VideoSDK.transcription.start('room-id', 'YOUR_TOKEN');

// Stop transcription
await VideoSDK.transcription.stop('room-id', 'YOUR_TOKEN');

// Fetch transcriptions
const transcriptions = await VideoSDK.transcription.fetchAll('room-id', 'session-id', 'YOUR_TOKEN');
```

### HLS Streaming

```javascript
// Start HLS
const hls = await VideoSDK.hls.start('room-id', 'YOUR_TOKEN', {
    layout: { type: 'SPOTLIGHT' },
    recording: { enabled: true }
});

// Stop HLS
await VideoSDK.hls.stop('room-id', 'YOUR_TOKEN');
```

### Telephone APIs

```javascript
// Dial a phone number
const call = await VideoSDK.telephone.dial('room-id', 'YOUR_TOKEN', {
    phoneNumber: '1234567890',
    countryCode: '+1',
    name: 'John Doe'
});

// End call
await VideoSDK.telephone.end(call.callId, 'YOUR_TOKEN');
```

### AI Agent APIs

```javascript
// Start AI agent session
const agent = await VideoSDK.aiAgent.startSession({
    deploymentId: 'your-deployment-id',
    tag: 'latest',
    envVariables: { API_KEY: 'value' }
}, 'YOUR_TOKEN');

// End AI agent session
await VideoSDK.aiAgent.endSession(agent.sessionId, 'YOUR_TOKEN');
```

## Testing

A comprehensive test suite is included:

```bash
node test-all-apis.js
```

This will test all 44 REST APIs against your VideoSDK account.

## Documentation

- **Full API Reference**: See [API.md](./API.md)
- **REST API Docs**: [https://docs.videosdk.live/api-reference](https://docs.videosdk.live/api-reference)

## TypeScript Support

The SDK is written in TypeScript and provides comprehensive type definitions:

```typescript
import VideoSDK, { RecordingConfig, RoomResponse } from 'videosdk';

const room: RoomResponse = await VideoSDK.create.room({ token: 'YOUR_TOKEN' });

const config: RecordingConfig = {
    layout: { type: 'GRID' },
    quality: 'high'
};
```

## Architecture

### Modular Design
- **Separation of Concerns**: Types, API implementations, and core logic are separated
- **Reusable Components**: Shared HTTP client for all API calls
- **Easy Maintenance**: Each API class is in its own file

### HTTP Client
All REST APIs use a shared HTTP client (`api/http-client.ts`) that:
- Handles JSON and plain text responses
- Provides consistent error handling
- Supports both relative and absolute URLs
- Manages authentication headers

### Type Safety
- Comprehensive TypeScript interfaces for all requests and responses
- Auto-completion support in modern IDEs
- Compile-time type checking

## License

MIT

## Support

For issues and questions:
- [GitHub Issues](https://github.com/videosdk-live/videosdk-node)
- [VideoSDK Docs](https://docs.videosdk.live)
- [Discord Community](https://discord.gg/videosdk)
