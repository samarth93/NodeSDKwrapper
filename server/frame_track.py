import asyncio
import time
import fractions
from vsaiortc.mediastreams import MediaStreamTrack, MediaStreamError
from av.packet import Packet

AUDIO_CONFIG = {
    'SAMPLE_RATE': 48000,
    'TIME_BASE_DENOMINATOR': 48000,
    'SAMPLES_PER_FRAME': 960
}

VIDEO_CONFIG = {
    'TIME_BASE_DENOMINATOR': 90000
}


class AudioTrackAdapter(MediaStreamTrack):
    kind = 'audio'

    def __init__(self):
        super().__init__()
        self.queue = asyncio.Queue()
        self.start_time = None
        self.timestamp = 0
        self._ended = False

    def feed(self, data, channels=2):
        if not self._ended:
            self.queue.put_nowait(bytes(data))

    async def recv(self):
        if self._ended:
            raise MediaStreamError("Audio track has ended")
        
        try:
            opus_data = await asyncio.wait_for(self.queue.get(), timeout=1.0)
        except asyncio.TimeoutError:
            # Return empty packet to keep the stream alive
            empty_packet = Packet(b'')
            empty_packet.pts = self.timestamp if self.timestamp is not None else 0
            empty_packet.dts = self.timestamp if self.timestamp is not None else 0
            empty_packet.time_base = fractions.Fraction(1, AUDIO_CONFIG['TIME_BASE_DENOMINATOR'])
            return empty_packet

        if self.start_time is None:
            self.start_time = time.time()
            self.timestamp = 0
        else:
            self.timestamp += AUDIO_CONFIG['SAMPLES_PER_FRAME']

        packet = Packet(opus_data)
        packet.pts = self.timestamp
        packet.dts = self.timestamp
        packet.time_base = fractions.Fraction(1, AUDIO_CONFIG['TIME_BASE_DENOMINATOR'])

        return packet
    
    def stop(self):
        self._ended = True
        self.queue = asyncio.Queue()  # Clear the queue


class VideoTrackAdapter(MediaStreamTrack):
    kind = 'video'

    def __init__(self):
        super().__init__()
        self.queue = asyncio.Queue()
        self.start_time = time.time()
        self._ended = False

    def feed(self, data, width, height):
        if not self._ended:
            print(f"[VideoTrack] Feeding frame: {len(data)} bytes, {width}x{height}")
            self.queue.put_nowait((data, width, height))

    async def recv(self):
        if self._ended:
            raise MediaStreamError("Video track has ended")
        
        print(f"[VideoTrack] recv() called - queue size: {self.queue.qsize()}")
        
        try:
            data, width, height = await asyncio.wait_for(self.queue.get(), timeout=0.1)
            print(f"[VideoTrack] Received frame from queue: {len(data)} bytes, {width}x{height}")
        except asyncio.TimeoutError:
            print("[VideoTrack] Timeout - returning previous frame or empty frame")
            # Return previous frame if available, otherwise empty frame
            if hasattr(self, '_last_frame'):
                return self._last_frame
            
            from av import VideoFrame
            empty_frame = VideoFrame(width=1, height=1, format='yuv420p')
            empty_frame.pts = int((time.time() - self.start_time) * VIDEO_CONFIG['TIME_BASE_DENOMINATOR'])
            empty_frame.time_base = fractions.Fraction(1, VIDEO_CONFIG['TIME_BASE_DENOMINATOR'])
            return empty_frame

        from av import VideoFrame
        import numpy as np

        pts = int((time.time() - self.start_time) * VIDEO_CONFIG['TIME_BASE_DENOMINATOR'])

        # Convert RGBA to YUV420p
        rgba_data = np.frombuffer(data, dtype=np.uint8).reshape(height, width, 4)
        
        # Convert RGBA to RGB (remove alpha channel)
        rgb_data = rgba_data[:, :, :3]
        
        # Create frame from RGB data
        frame = VideoFrame.from_ndarray(rgb_data, format='rgb24')
        frame = frame.reformat(format='yuv420p')
        
        frame.pts = pts
        frame.time_base = fractions.Fraction(1, VIDEO_CONFIG['TIME_BASE_DENOMINATOR'])

        print(f"[VideoTrack] Converted RGBA to YUV420p: {width}x{height}")
        
        # Cache the frame for fallback during timeouts
        self._last_frame = frame
        
        return frame
    
    def stop(self):
        self._ended = True
        self.queue = asyncio.Queue()  # Clear the queue
