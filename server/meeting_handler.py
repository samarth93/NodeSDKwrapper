from videosdk import MeetingEventHandler, ParticipantEventHandler
import asyncio
import fractions
import stream_pb2
import protocol_pb2

AUDIO_CONFIG = {
    'SAMPLE_RATE': 48000,
    'TIME_BASE_DENOMINATOR': 48000
}

class MeetingEventDispatcher(MeetingEventHandler):
    def __init__(self, session):
        super().__init__()
        self.session = session
        self.participant_handlers = {}

    def on_meeting_joined(self, data):
        print(f"[MeetingEventDispatcher] on_meeting_joined called with data: {data}")
        asyncio.create_task(self.handle_meeting_joined())

    async def handle_meeting_joined(self):
        try:
            print(f"[MeetingEventDispatcher] Sending meeting_joined event")
            await self.session.send_meeting_event(
                'meeting_joined',
                meeting_id=self.session.meeting.id,
                participant_id=self.session.meeting.local_participant.id
            )
            print(f"[MeetingEventDispatcher] meeting_joined event sent successfully")
            
            participant = self.session.meeting.local_participant
            handler = ParticipantEventDispatcher(participant, self.session)
            participant.add_event_listener(handler)
            self.participant_handlers[participant.id] = handler
            print(f"[MeetingEventDispatcher] Added participant event dispatcher for {participant.id}")
        except Exception as e:
            print(f"[MeetingEventDispatcher] Error in handle_meeting_joined: {e}")
            pass

    def on_meeting_left(self, data):
        asyncio.create_task(self.handle_meeting_left())

    async def handle_meeting_left(self):
        try:
            await self.session.send_meeting_event('meeting_left')
        except Exception:
            pass

    def on_participant_joined(self, participant):
        print(f"[MeetingEventDispatcher] on_participant_joined called for participant: {participant.id}")
        asyncio.create_task(self.handle_participant_joined(participant))

    async def handle_participant_joined(self, participant):
        try:
            print(f"[MeetingEventDispatcher] Creating ParticipantEventDispatcher for participant: {participant.id}")
            handler = ParticipantEventDispatcher(participant, self.session)
            participant.add_event_listener(handler)
            self.participant_handlers[participant.id] = handler
            print(f"[MeetingEventDispatcher] ParticipantEventDispatcher created and registered")
            
            await self.session.send_participant_event(
                'participant_joined',
                participant_id=participant.id,
                display_name=participant.display_name,
                is_local=False
            )
            print(f"[MeetingEventDispatcher] Sent participant_joined event for {participant.id}")
        except Exception as e:
            print(f"[MeetingEventDispatcher] Error in handle_participant_joined: {e}")
            pass

    def on_participant_left(self, participant):
        print(f"[MeetingEventDispatcher] on_participant_left called for participant: {participant.id}")
        asyncio.create_task(self.handle_participant_left(participant))

    async def handle_participant_left(self, participant):
        try:
            print(f"[MeetingEventDispatcher] Removing ParticipantEventDispatcher for participant: {participant.id}")
            if participant.id in self.participant_handlers:
                del self.participant_handlers[participant.id]
                
            await self.session.send_participant_event(
                'participant_left',
                participant_id=participant.id
            )
            print(f"[MeetingEventDispatcher] Sent participant_left event for {participant.id}")
        except Exception as e:
            print(f"[MeetingEventDispatcher] Error in handle_participant_left: {e}")
            pass

    def on_recording_state_changed(self, data):
        asyncio.create_task(self.handle_recording_state_changed(data))

    async def handle_recording_state_changed(self, data):
        try:
            await self.session.send_meeting_event(
                'recording_state_changed',
                status=data.get('status', '')
            )
        except Exception:
            pass

    def on_error(self, data):
        asyncio.create_task(self.handle_error(data))

    async def handle_error(self, data):
        try:
            await self.session.send_meeting_event('error', message=str(data))
        except Exception:
            pass


class ParticipantEventDispatcher(ParticipantEventHandler):
    def __init__(self, participant, session):
        super().__init__()
        self.participant = participant
        self.session = session
        self.stream_tasks = {}

    def on_stream_enabled(self, stream):
        print(f"[ParticipantEventDispatcher] on_stream_enabled called for {self.participant.id}, stream kind: {stream.kind}, track readyState: {stream.track.readyState if stream.track else 'no track'}")
        asyncio.create_task(self.handle_stream_enabled(stream))

    async def handle_stream_enabled(self, stream):
        is_local_participant = (
            self.participant.id == self.session.meeting.local_participant.id
        )

        print(f"[ParticipantEventDispatcher] Processing stream_enabled for {self.participant.id}, kind: {stream.kind}, local: {is_local_participant}")

        try:
            await self.session.send_participant_event(
                'stream_enabled',
                participant_id=self.participant.id,
                kind=stream.kind
            )
            print(f"[ParticipantEventDispatcher] Sent stream_enabled event for {stream.kind}")

            if is_local_participant:
                print(f"[ParticipantEventDispatcher] Local participant - not processing stream")
                return

            stream_key = f"{stream.kind}_{stream.id}"
            
            if stream_key in self.stream_tasks:
                print(f"[ParticipantEventDispatcher] Cancelling existing task for {stream_key}")
                self.stream_tasks[stream_key].cancel()

            if stream.kind == 'video':
                print(f"[ParticipantEventDispatcher] Starting video stream processing for {stream_key}")
                task = asyncio.create_task(self.process_video_stream(stream, stream_key))
                self.stream_tasks[stream_key] = task
            elif stream.kind == 'audio':
                print(f"[ParticipantEventDispatcher] Starting audio stream processing for {stream_key}")
                task = asyncio.create_task(self.process_audio_stream(stream, stream_key))
                self.stream_tasks[stream_key] = task
        except Exception as e:
            print(f"[ParticipantEventDispatcher] Error in handle_stream_enabled: {e}")
            pass

    def on_stream_disabled(self, stream):
        print(f"[ParticipantEventDispatcher] on_stream_disabled called for {self.participant.id}, kind: {stream.kind}")
        asyncio.create_task(self.handle_stream_disabled(stream))

    async def handle_stream_disabled(self, stream):
        try:
            print(f"[ParticipantEventDispatcher] Sending stream_disabled event for {self.participant.id}, kind: {stream.kind}")
            await self.session.send_participant_event(
                'stream_disabled',
                participant_id=self.participant.id,
                kind=stream.kind
            )

            stream_key = f"{stream.kind}_{stream.id}"
            if stream_key in self.stream_tasks:
                print(f"[ParticipantEventDispatcher] Cancelling stream task for {stream_key}")
                self.stream_tasks[stream_key].cancel()
                del self.stream_tasks[stream_key]
            print(f"[ParticipantEventDispatcher] Stream disabled processing complete for {stream.kind}")
        except Exception as e:
            print(f"[ParticipantEventDispatcher] Error in handle_stream_disabled: {e}")
            pass

    async def process_video_stream(self, stream, stream_key):
        try:
            if stream.track.readyState != "live":
                return
                
            frame_count = 0
            last_frame_time = 0
            target_frame_interval = 1.0 / 30.0  # 30 FPS
            
            while stream.track.readyState == "live":
                try:
                    frame = await asyncio.wait_for(stream.track.recv(), timeout=5.0)
                except asyncio.TimeoutError:
                    if stream.track.readyState != "live":
                        break
                    continue
                
                # Frame rate limiting - skip frames if we're going too fast
                current_time = time.time()
                if current_time - last_frame_time < target_frame_interval:
                    frame.close()
                    continue
                last_frame_time = current_time
                    
                image_data = frame.to_ndarray(format='rgba')
                frame_count += 1
                print(f"[ParticipantEventDispatcher] Processing video frame {frame_count} from {self.participant.id}")

                video_frame = stream_pb2.VideoFrame(
                    data=image_data.tobytes(),
                    width=frame.width,
                    height=frame.height,
                    timestamp=int(frame.time * 1000) if frame.time else 0,
                    participant_id=self.participant.id
                )

                await self.session.transmit_message(
                    video_frame.SerializeToString(),
                    protocol_pb2.MessageType.VIDEO_FRAME
                )
                
                # Release frame to prevent memory buildup and ensure smooth flow
                frame.close()
                
        except asyncio.CancelledError:
            print(f"[ParticipantEventDispatcher] Video stream processing cancelled for {stream_key}")
            pass
        except Exception as e:
            print(f"[ParticipantEventDispatcher] Error in process_video_stream: {e}")
            pass

    async def process_audio_stream(self, stream, stream_key):
        try:
            import av
            
            if stream.track.readyState != "live":
                return

            encoder = av.CodecContext.create('libopus', 'w')
            encoder.sample_rate = AUDIO_CONFIG['SAMPLE_RATE']
            encoder.format = 's16'
            encoder.bit_rate = 64000
            encoder.time_base = fractions.Fraction(1, AUDIO_CONFIG['TIME_BASE_DENOMINATOR'])

            try:
                encoder.layout = av.AudioLayout('stereo')
            except (AttributeError, TypeError):
                try:
                    encoder.layout = 'stereo'
                except Exception:
                    pass

            encoder.open()

            resampler = av.AudioResampler(
                format='s16',
                layout='stereo',
                rate=AUDIO_CONFIG['SAMPLE_RATE'],
                frame_size=960
            )

            frame_count = 0
            while stream.track.readyState == "live":
                try:
                    frame = await asyncio.wait_for(stream.track.recv(), timeout=5.0)
                except asyncio.TimeoutError:
                    if stream.track.readyState != "live":
                        break
                    continue

                for resampled_frame in resampler.resample(frame):
                    for packet in encoder.encode(resampled_frame):
                        frame_count += 1
                        audio_frame = stream_pb2.AudioFrame(
                            data=bytes(packet),
                            sample_rate=AUDIO_CONFIG['SAMPLE_RATE'],
                            channels=2,
                            participant_id=self.participant.id
                        )

                        await self.session.transmit_message(
                            audio_frame.SerializeToString(),
                            protocol_pb2.MessageType.AUDIO_FRAME
                        )
        except asyncio.CancelledError:
            pass
        except Exception:
            pass
