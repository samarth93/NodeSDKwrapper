const VideoSDK = require('./client/dist/index.js');

// ========== CONFIGURATION ==========
const CONFIG = {
    TOKEN: process.env.VIDEOSDK_TOKEN || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhcGlrZXkiOiJjM2VkN2JmNS00MzcyLTQ2NDYtODE2Yy00NGNlZmE3OGVkZmQiLCJwZXJtaXNzaW9ucyI6WyJhbGxvd19qb2luIiwiYWxsb3dfbW9kIl0sImlhdCI6MTc2ODkwMzQyOCwiZXhwIjoxNzY4OTg5ODI4fQ.c9ZfnMX9auWiW__Xh0oN1Mb12ga_VtLB0pG7xw3XkBk',
    ROOM_ID: '2k8e-s7jb-h8ry',
    PEER_ID: '0ci2ln1o',
    TEST_PHONE: process.env.TEST_PHONE || '+11234567890',
    AI_DEPLOYMENT_ID: process.env.AI_DEPLOYMENT_ID || 'test-deployment'
};

const results = {
    passed: [],
    failed: [],
    skipped: []
};

// ========== UTILITY FUNCTIONS ==========

function printSectionHeader(title) {
    console.log('\n' + '-'.repeat(60));
    console.log(`Testing ${title}`);
    console.log('-'.repeat(60) + '\n');
}

function logTest(category, name, status, details = '') {
    const statusText = status === 'PASS' ? '[PASS]' : status === 'FAIL' ? '[FAIL]' : '[SKIP]';
    console.log(`${statusText} [${category}] ${name}`);
    if (details) console.log(`   ${details}`);

    if (status === 'PASS') results.passed.push(`${category}: ${name}`);
    else if (status === 'FAIL') results.failed.push(`${category}: ${name}`);
    else results.skipped.push(`${category}: ${name}`);
}

async function testAPI(category, name, apiCall) {
    try {
        const result = await apiCall();
        logTest(category, name, 'PASS', JSON.stringify(result).substring(0, 100));
        return result;
    } catch (error) {
        logTest(category, name, 'FAIL', error.message);
        return null;
    }
}

// ========== TEST SUITES ==========

async function runRoomTests(state) {
    printSectionHeader('ROOM APIs (5 methods)');

    logTest('ROOM', '1. Create Room', 'SKIP', 'Skipped - using provided room ID');
    state.createdRoomId = CONFIG.ROOM_ID; 

    await testAPI('ROOM', '2. Validate Room', () => 
        VideoSDK.validate.room(state.createdRoomId, CONFIG.TOKEN)
    );

    await testAPI('ROOM', '3. Fetch Room', () => 
        VideoSDK.fetch.room(state.createdRoomId, CONFIG.TOKEN)
    );

    await testAPI('ROOM', '4. Fetch All Rooms', () => 
        VideoSDK.fetch.rooms(CONFIG.TOKEN, { page: 1, perPage: 5 })
    );

    logTest('ROOM', '5. Deactivate Room', 'SKIP', 'Skipped - preserving active room');
}

async function runSessionTests(state) {
    printSectionHeader('SESSION APIs (5 methods)');

    const sessions = await testAPI('SESSION', '6. Fetch All Sessions', () => 
        VideoSDK.fetch.sessions(state.createdRoomId, CONFIG.TOKEN, { page: 1, perPage: 5 })
    );

    if (sessions?.data?.length > 0) {
        state.sessionId = sessions.data[0].id;

        await testAPI('SESSION', '7. Fetch Single Session', () => 
            VideoSDK.fetch.session(state.sessionId, CONFIG.TOKEN)
        );

        await testAPI('SESSION', '8. Fetch Session Participants', () => 
            VideoSDK.fetch.participants(state.sessionId, CONFIG.TOKEN)
        );

        logTest('SESSION', '9. End Session', 'SKIP', 'Skipped to avoid disrupting active sessions');
        logTest('SESSION', '10. Remove Participant', 'SKIP', 'Skipped - requires participant ID');
    } else {
        logTest('SESSION', '7-10. Session Tests', 'SKIP', 'No active sessions found');
    }
}

async function runRecordingTests(state) {
    printSectionHeader('RECORDING APIs (5 methods)');

    await testAPI('RECORDING', '11. Start Recording', () => 
        VideoSDK.recording.start(state.createdRoomId, CONFIG.TOKEN)
    );

    const recordings = await testAPI('RECORDING', '12. Fetch All Recordings', () => 
        VideoSDK.recording.fetchAll(state.createdRoomId, state.sessionId || 'dummy', CONFIG.TOKEN, { page: 1, perPage: 5 })
    );

    if (recordings?.data?.length > 0) {
        state.recordingId = recordings.data[0].id;

        await testAPI('RECORDING', '13. Fetch Single Recording', () => 
            VideoSDK.recording.fetch(state.recordingId, CONFIG.TOKEN)
        );

        await testAPI('RECORDING', '14. Stop Recording', () => 
            VideoSDK.recording.stop(state.createdRoomId, CONFIG.TOKEN)
        );
    } else {
        logTest('RECORDING', '12-15. Recording Tests', 'SKIP', 'No recordings found');
    }
}

async function runTranscriptionTests(state) {
    printSectionHeader('TRANSCRIPTION APIs (4 methods)');

    await testAPI('TRANSCRIPTION', '16. Start Transcription', () => 
        VideoSDK.transcription.start(state.createdRoomId, CONFIG.TOKEN)
    );

    const transcriptions = await testAPI('TRANSCRIPTION', '17. Fetch All Transcriptions', () => 
        VideoSDK.transcription.fetchAll(state.createdRoomId, state.sessionId || 'dummy', CONFIG.TOKEN)
    );

    if (transcriptions?.transcriptions?.length > 0) {
        const transcriptionId = transcriptions.transcriptions[0].id;
        await testAPI('TRANSCRIPTION', '18. Fetch Single Transcription', () => 
            VideoSDK.transcription.fetch(transcriptionId, CONFIG.TOKEN)
        );
    } else {
        logTest('TRANSCRIPTION', '18. Fetch Single Transcription', 'SKIP', 'No transcription ID available');
    }

    await testAPI('TRANSCRIPTION', '19. Stop Transcription', () => 
        VideoSDK.transcription.stop(state.createdRoomId, CONFIG.TOKEN)
    );
}

async function runRtmpAndHlsTests(state) {
    printSectionHeader('RTMP & HLS APIs');

    // RTMP
    logTest('RTMP', '20. Start RTMP', 'SKIP', 'Skipped - requires active session and RTMP config');
    await testAPI('RTMP', '21. Fetch All RTMP Streams', () => 
        VideoSDK.rtmp.fetchAll(state.createdRoomId, state.sessionId || 'dummy', CONFIG.TOKEN, { page: 1, perPage: 5 })
    );
    logTest('RTMP', '22. Fetch Single RTMP', 'SKIP', 'No RTMP ID available');
    logTest('RTMP', '23. Stop RTMP', 'SKIP', 'Skipped to avoid stopping active streams');

    // HLS
    logTest('HLS', '24. Start HLS', 'SKIP', 'Skipped - requires active session');
    const hlsStreams = await testAPI('HLS', '25. Fetch All HLS', () => 
        VideoSDK.hls.fetchAll(state.createdRoomId, state.sessionId || 'dummy', CONFIG.TOKEN, { page: 1, perPage: 5 })
    );

    if (hlsStreams?.data?.length > 0) {
        state.hlsId = hlsStreams.data[0].id;
        await testAPI('HLS', '26. Fetch Single HLS', () => VideoSDK.hls.fetch(state.hlsId, CONFIG.TOKEN));
        await testAPI('HLS', '27. Fetch HLS Archive', () => VideoSDK.hls.fetchArchive(state.hlsId, CONFIG.TOKEN));
        await testAPI('HLS', '28. Fetch HLS Thumbnail', () => VideoSDK.hls.fetchThumbnail(state.hlsId, CONFIG.TOKEN));
        logTest('HLS', '29. Stop HLS', 'SKIP', 'Skipped to avoid stopping active HLS');
    } else {
        logTest('HLS', '26-30. HLS Tests', 'SKIP', 'No HLS streams found');
    }
}

async function runStreamingAndInternalTests(state) {
    printSectionHeader('WHIP, WHEP, TELEPHONE, & AI APIs');

    // WHIP/WHEP
    logTest('WHIP', '31. Create WHIP Session', 'SKIP', 'SDP Required');
    logTest('WHEP', '34. Create WHEP Session', 'SKIP', 'SDP Required');

    // Telephone
    await testAPI('TELEPHONE', '38. Fetch All Phone Calls', () => 
        VideoSDK.telephone.fetchAll(CONFIG.TOKEN, { roomId: state.createdRoomId, page: 1, perPage: 5 })
    );

    // AI Agent
    await testAPI('AI_AGENT', '42. Fetch AI Sessions', () => 
        VideoSDK.aiAgent.fetchSessions(CONFIG.TOKEN, { page: 1, perPage: 5 })
    );
}

function printSummary() {
    console.log('\n' + '='.repeat(60));
    console.log('TEST SUMMARY\n');
    console.log(`Passed: ${results.passed.length}`);
    console.log(`Failed: ${results.failed.length}`);
    console.log(`Skipped: ${results.skipped.length}`);
    console.log(`Total: ${results.passed.length + results.failed.length + results.skipped.length} / 44 APIs`);

    if (results.failed.length > 0) {
        console.log('\nFailed Tests:');
        results.failed.forEach(test => console.log(`   - ${test}`));
    }
    console.log('='.repeat(60) + '\n');
}

// ========== MAIN EXECUTION ==========

async function runTests() {
    console.log('\nStarting VideoSDK API Tests...');
    console.log('Configuration:', { hasToken: !!CONFIG.TOKEN, roomId: CONFIG.ROOM_ID });

    // Shared state to mimic local variables from original script
    const state = {
        createdRoomId: null,
        sessionId: null,
        recordingId: null,
        hlsId: null
    };

    await runRoomTests(state);
    await runSessionTests(state);
    await runRecordingTests(state);
    await runTranscriptionTests(state);
    await runRtmpAndHlsTests(state);
    await runStreamingAndInternalTests(state);

    printSummary();
}

runTests().catch(console.error);
