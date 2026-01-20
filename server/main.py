import asyncio
import os
import struct
import sys
import fractions
import av
import logging

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'proto'))

from videosdk import VideoSDK
from meeting_handler import MeetingEventDispatcher
from frame_track import VideoTrackAdapter, AudioTrackAdapter

import meeting_methods_pb2
import meeting_events_pb2
import participant_events_pb2
import participant_methods_pb2
import stream_pb2
import protocol_pb2

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("VideoSDK-Server")

CONFIG = {
    'SOCKET_PATH': os.getenv('VIDEOSDK_SOCKET_PATH', '/tmp/videosdk_electron/videosdk.sock'),
    'MESSAGE_HEADER_SIZE': 4,
    'PIPE_TYPE_CONTROL': 0,
   'PIPE_TYPE_AUDIO': 1,
    'PIPE_TYPE_VIDEO': 2
}

class SessionContext:
    def __init__(self, session_id, control_reader, control_writer):
        self.session_id = session_id
        self.control_reader = control_reader
        self.control_writer = control_writer
        self.audio_reader = None
        self.audio_writer = None
        self.video_reader = None
        self.video_writer = None
        self.meeting = None
        self.event_dispatcher = None
        self.video_track_adapter = None
        self.audio_track_adapter = None
        self.is_active = True
        self.audio_encoder = None
        self.audio_resampler = None
        self.audio_pcm_buffer = bytearray()

    async def transmit_message(self, payload, message_type):
        if not self.is_active or not self.control_writer:
            return
        try:
            header = struct.pack('>I', len(payload) + 1)
            self.control_writer.write(header + bytes([message_type]) + payload)
            await self.control_writer.drain()
        except Exception as e:
            logger.error(f"Error transmitting message: {e}")

    async def send_meeting_event(self, event_name, **kwargs):
        message = meeting_events_pb2.MeetingEvent(event=event_name, **kwargs)
        await self.transmit_message(
            message.SerializeToString(),
            protocol_pb2.MessageType.MEETING_EVENT
        )

    async def send_participant_event(self, event_name, **kwargs):
        message = participant_events_pb2.ParticipantEvent(event=event_name, **kwargs)
        await self.transmit_message(
            message.SerializeToString(),
            protocol_pb2.MessageType.PARTICIPANT_EVENT
        )

    async def process_meeting_method(self, request):
        response = meeting_methods_pb2.MeetingMethodResponse(
            request_id=request.request_id,
            success=True
        )

        method_handlers = {
            'join': lambda: self.initialize_meeting(request.join),
            'leave': lambda: self.meeting.leave() if self.meeting else None,
            'end': lambda: self.meeting.end() if self.meeting else None,
            'enable_mic': self.activate_microphone,
            'disable_mic': lambda: self.meeting.disable_mic() if self.meeting else None,
            'enable_webcam': self.activate_webcam,
            'disable_webcam': lambda: self.meeting.disable_webcam() if self.meeting else None,
            'start_recording': lambda: self.meeting.start_recording() if self.meeting else None,
            'stop_recording': lambda: self.meeting.stop_recording() if self.meeting else None,
        }

        try:
            handler = method_handlers.get(request.method)
            if handler:
                result = handler()
                if asyncio.iscoroutine(result):
                    await result
        except Exception as error:
            logger.error(f"Error processing meeting method {request.method}: {error}")
            response.success = False
            response.error = str(error)

        await self.transmit_message(
            response.SerializeToString(),
            protocol_pb2.MessageType.MEETING_METHOD_RESPONSE
        )

    async def activate_microphone(self):
        if self.meeting:
            self.audio_track_adapter = AudioTrackAdapter()
            self.meeting.enable_mic(self.audio_track_adapter)
            logger.info(f"Microphone activated for session {self.session_id}")
            try:
                self.audio_encoder = av.CodecContext.create('libopus', 'w')
                self.audio_encoder.sample_rate = 48000
                self.audio_encoder.format = 's16'
                self.audio_encoder.time_base = fractions.Fraction(1, 48000)
                try:
                    self.audio_encoder.layout = av.AudioLayout('stereo')
                except (AttributeError, TypeError):
                    self.audio_encoder.layout = 'stereo'
                self.audio_encoder.open()
                self.audio_resampler = av.AudioResampler(
                    format='s16',
                    layout='stereo',
                    rate=48000,
                    frame_size=960
                )
            except Exception as e:
                logger.error(f"Error activating microphone: {e}")

    async def activate_webcam(self):
        if self.meeting:
            self.video_track_adapter = VideoTrackAdapter()
            self.meeting.enable_webcam(self.video_track_adapter)
            logger.info(f"Webcam activated for session {self.session_id}")

    async def deactivate_webcam(self):
        if self.meeting and self.video_track_adapter:
            self.meeting.disable_webcam()
            self.video_track_adapter.stop()
            self.video_track_adapter = None
            logger.info(f"Webcam deactivated for session {self.session_id}")

    async def deactivate_microphone(self):
        if self.meeting and self.audio_track_adapter:
            self.meeting.disable_mic()
            self.audio_track_adapter.stop()
            self.audio_track_adapter = None
            logger.info(f"Microphone deactivated for session {self.session_id}")

    async def process_participant_method(self, request):
        response = participant_methods_pb2.ParticipantMethodResponse(
            request_id=request.request_id,
            success=True
        )

        try:
            participant = self.resolve_participant(request.participant_id)
            if not participant:
                raise ValueError(f'Participant not found: {request.participant_id}')

            method_handlers = {
                'enable_mic': self.activate_microphone,
                'disable_mic': self.deactivate_microphone,
                'enable_webcam': self.activate_webcam,
                'disable_webcam': self.deactivate_webcam,
                'remove': participant.remove,
                'set_quality': lambda: participant.set_quality(request.quality)
            }

            handler = method_handlers.get(request.method)
            if handler:
                result = handler()
                if asyncio.iscoroutine(result):
                    await result
        except Exception as error:
            logger.error(f"Error processing participant method {request.method}: {error}")
            response.success = False
            response.error = str(error)

        await self.transmit_message(
            response.SerializeToString(),
            protocol_pb2.MessageType.PARTICIPANT_METHOD_RESPONSE
        )

    def resolve_participant(self, participant_id):
        if not self.meeting:
            return None
        if participant_id == self.meeting.local_participant.id:
            return self.meeting.local_participant
        return self.meeting.participants.get(participant_id)

    async def initialize_meeting(self, join_request):
        logger.info(f"[Python] initializing meeting with: webcam={join_request.webcam_enabled}, mic={join_request.mic_enabled}")
        
        # Always create track adapters - we'll enable/disable them as needed
        self.video_track_adapter = VideoTrackAdapter()
        self.audio_track_adapter = AudioTrackAdapter()
        
        logger.info(f"[Python] Created track adapters: video={self.video_track_adapter}, audio={self.audio_track_adapter}")

        self.meeting = VideoSDK.init_meeting(
            meeting_id=join_request.meeting_id,
            name=join_request.name or f'Session-{self.session_id}',
            mic_enabled=join_request.mic_enabled,
            webcam_enabled=join_request.webcam_enabled,
            token=join_request.token,
            auto_consume=True,
            custom_video_track=self.video_track_adapter,
            custom_audio_track=self.audio_track_adapter
        )

        logger.info(f"[Python] Meeting initialized: {self.meeting}")
        
        self.event_dispatcher = MeetingEventDispatcher(self)
        self.meeting.add_event_listener(self.event_dispatcher)
        
        logger.info("[Python] Joining meeting...")
        self.meeting.join()
        logger.info("[Python] Meeting joined")
        
        if join_request.webcam_enabled and self.video_track_adapter:
            logger.info("[Python] Enabling webcam...")
            self.meeting.enable_webcam(self.video_track_adapter)
            logger.info("[Python] Webcam enabled")
        
        if join_request.mic_enabled and self.audio_track_adapter:
            logger.info("[Python] Enabling microphone...")
            self.meeting.enable_mic(self.audio_track_adapter)
            logger.info("[Python] Microphone enabled")

    def feed_video_frame(self, frame):
        if self.video_track_adapter and self.is_active:
            # logger.debug(f"[Python] Received video frame: {len(frame.data)} bytes, {frame.width}x{frame.height}")
            try:
                self.video_track_adapter.feed(frame.data, frame.width, frame.height)
            except Exception as e:
                logger.error(f"Error feeding video frame: {e}")
            # logger.debug(f"[Python] Video frame fed to track adapter")
        else:
             pass
            # logger.debug(f"[Python] Video frame NOT fed (adapter: {self.video_track_adapter}, active: {self.is_active})")

    def feed_audio_frame(self, frame):
        if not (self.audio_track_adapter and self.is_active):
            # logger.debug(f"[Python] Audio frame NOT fed (adapter: {self.audio_track_adapter}, active: {self.is_active})")
            return
        try:
            # logger.debug(f"[Python] Received audio frame: {len(frame.data)} bytes, sample rate: {frame.sample_rate}, channels: {frame.channels}")
            self.audio_pcm_buffer.extend(frame.data)
            frame_bytes = 960 * 2 * 2
            while len(self.audio_pcm_buffer) >= frame_bytes:
                chunk = bytes(self.audio_pcm_buffer[:frame_bytes])
                del self.audio_pcm_buffer[:frame_bytes]
                # logger.debug(f"[Python] Processing audio chunk: {len(chunk)} bytes")
                audio_frame = av.AudioFrame(format='s16', layout='stereo', samples=960)
                audio_frame.sample_rate = 48000
                audio_frame.pts = None
                audio_frame.time_base = fractions.Fraction(1, 48000)
                audio_frame.planes[0].update(chunk)
                if self.audio_resampler and self.audio_encoder:
                    for resampled in self.audio_resampler.resample(audio_frame):
                        for packet in self.audio_encoder.encode(resampled):
                            self.audio_track_adapter.feed(bytes(packet), channels=2)
                            # logger.debug(f"[Python] Audio packet fed to track adapter: {len(packet)} bytes")
        except Exception as e:
            logger.error(f"Error processing audio frame: {e}")
            pass

    async def cleanup(self):
        self.is_active = False
        if self.meeting:
            try:
                self.meeting.leave()
            except Exception:
                pass
            finally:
                self.meeting = None
        self.event_dispatcher = None
        self.video_track_adapter = None
        self.audio_track_adapter = None


class MessageRouter:
    @staticmethod
    async def dispatch(session, message_type, payload):
        route_mapping = {
            protocol_pb2.MessageType.MEETING_METHOD: (
                meeting_methods_pb2.MeetingMethod,
                session.process_meeting_method
            ),
            protocol_pb2.MessageType.PARTICIPANT_METHOD: (
                participant_methods_pb2.ParticipantMethod,
                session.process_participant_method
            ),
            protocol_pb2.MessageType.VIDEO_FRAME: (
                stream_pb2.VideoFrame,
                session.feed_video_frame
            ),
            protocol_pb2.MessageType.AUDIO_FRAME: (
                stream_pb2.AudioFrame,
                session.feed_audio_frame
            )
        }

        route = route_mapping.get(message_type)
        if not route:
            return

        proto_class, handler = route
        try:
            message = proto_class()
            message.ParseFromString(payload)
            result = handler(message)
            if asyncio.iscoroutine(result):
                await result
        except Exception as e:
            logger.error(f"Error dispatching message type {message_type}: {e}")


class VideoSDKServer:
    def __init__(self):
        self.sessions = {}

    async def start(self):
        self.prepare_socket()
        server = await asyncio.start_unix_server(
            self.handle_incoming_connection,
            path=CONFIG['SOCKET_PATH']
        )
        # Signal that server is ready to accept connections
        logger.info(f"Python media server ready at {CONFIG['SOCKET_PATH']}")
        async with server:
            await server.serve_forever()

    def prepare_socket(self):
        directory = os.path.dirname(CONFIG['SOCKET_PATH'])
        os.makedirs(directory, exist_ok=True)
        if os.path.exists(CONFIG['SOCKET_PATH']):
            os.remove(CONFIG['SOCKET_PATH'])

    async def handle_incoming_connection(self, reader, writer):
        try:
            header_data = await asyncio.wait_for(
                reader.readexactly(CONFIG['MESSAGE_HEADER_SIZE']),
                timeout=10.0
            )
            message_length = struct.unpack('>I', header_data)[0]
            message_type_byte = await reader.readexactly(1)
            message_type = ord(message_type_byte)
            message_payload = await reader.readexactly(message_length - 1)

            if message_type != protocol_pb2.MessageType.PIPE_HANDSHAKE:
                logger.warning(f"Invalid handshake message type: {message_type}")
                writer.close()
                return

            handshake = protocol_pb2.PipeHandshake()
            handshake.ParseFromString(message_payload)

            if handshake.pipe_type == CONFIG['PIPE_TYPE_CONTROL']:
                await self.establish_session(handshake.session_id, reader, writer)
            else:
                await self.attach_media_pipeline(handshake, reader, writer)
        except Exception as e:
            logger.error(f"Error handling incoming connection: {e}")
            writer.close()

    async def establish_session(self, session_id, reader, writer):
        session = SessionContext(session_id, reader, writer)
        self.sessions[session_id] = session
        logger.info(f"Session established: {session_id}")

        try:
            await self.process_control_messages(session)
        except Exception as e:
            logger.error(f"Error processing control messages for session {session_id}: {e}")
        finally:
            await self.cleanup_session(session_id)

    async def attach_media_pipeline(self, handshake, reader, writer):
        session_id = handshake.session_id
        pipe_type = handshake.pipe_type
        session = self.sessions.get(session_id)

        if not session:
            logger.warning(f"Attempted to attach media pipeline to non-existent session: {session_id}")
            writer.close()
            return

        logger.info(f"Attaching media pipeline (type {pipe_type}) to session {session_id}")

        if pipe_type == CONFIG['PIPE_TYPE_AUDIO']:
            session.audio_reader = reader
            session.audio_writer = writer
            await self.process_audio_pipeline(session)
        elif pipe_type == CONFIG['PIPE_TYPE_VIDEO']:
            session.video_reader = reader
            session.video_writer = writer
            await self.process_video_pipeline(session)
        else:
            logger.warning(f"Unknown pipe type: {pipe_type}")
            writer.close()

    async def process_control_messages(self, session):
        while session.is_active:
            try:
                header_data = await session.control_reader.readexactly(CONFIG['MESSAGE_HEADER_SIZE'])
                message_length = struct.unpack('>I', header_data)[0]
                message_type_byte = await session.control_reader.readexactly(1)
                message_type = ord(message_type_byte)
                message_payload = await session.control_reader.readexactly(message_length - 1)
                await MessageRouter.dispatch(session, message_type, message_payload)
            except asyncio.IncompleteReadError:
                logger.info(f"Control channel closed for session {session.session_id}")
                break
            except Exception as e:
                logger.error(f"Error reading control message: {e}")
                break

    async def process_audio_pipeline(self, session):
        while session.is_active and session.audio_reader:
            try:
                header_data = await session.audio_reader.readexactly(CONFIG['MESSAGE_HEADER_SIZE'])
                message_length = struct.unpack('>I', header_data)[0]
                message_type_byte = await session.audio_reader.readexactly(1)
                message_type = ord(message_type_byte)
                message_payload = await session.audio_reader.readexactly(message_length - 1)

                if message_type == protocol_pb2.MessageType.AUDIO_FRAME:
                    frame = stream_pb2.AudioFrame()
                    frame.ParseFromString(message_payload)
                    session.feed_audio_frame(frame)
            except asyncio.IncompleteReadError:
                 break
            except Exception as e:
                logger.error(f"Error in audio pipeline: {e}")
                break

    async def process_video_pipeline(self, session):
        while session.is_active and session.video_reader:
            try:
                header_data = await session.video_reader.readexactly(CONFIG['MESSAGE_HEADER_SIZE'])
                message_length = struct.unpack('>I', header_data)[0]
                message_type_byte = await session.video_reader.readexactly(1)
                message_type = ord(message_type_byte)
                message_payload = await session.video_reader.readexactly(message_length - 1)

                if message_type == protocol_pb2.MessageType.VIDEO_FRAME:
                    frame = stream_pb2.VideoFrame()
                    frame.ParseFromString(message_payload)
                    session.feed_video_frame(frame)
            except asyncio.IncompleteReadError:
                 break
            except Exception as e:
                logger.error(f"Error in video pipeline: {e}")
                break

    async def cleanup_session(self, session_id):
        if session_id in self.sessions:
            logger.info(f"Cleaning up session {session_id}")
            session = self.sessions[session_id]
            await session.cleanup()
            del self.sessions[session_id]


def main():
    server = VideoSDKServer()
    try:
        asyncio.run(server.start())
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
