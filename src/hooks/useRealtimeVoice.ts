import { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, Session, Modality, LiveServerMessage } from '@google/genai';

// Input at 16kHz, output at 24kHz (Gemini's native rates)
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

export type RealtimeVoiceStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

interface UseRealtimeVoiceProps {
    onTranscript?: (text: string) => void;
    onError?: (error: string) => void;
    apiKey: string;
}

// Utility: encode Uint8Array to base64
function encodeToBase64(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

// Utility: decode base64 to Uint8Array
function decodeFromBase64(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
}

// Utility: create blob from Float32 audio data (matching audio-orb's createBlob)
function createAudioBlob(data: Float32Array): { data: string; mimeType: string } {
    const int16 = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) {
        // Convert float32 (-1 to 1) to int16 (-32768 to 32767)
        int16[i] = data[i] * 32768;
    }
    return {
        data: encodeToBase64(new Uint8Array(int16.buffer)),
        mimeType: 'audio/pcm;rate=16000',
    };
}

// Utility: decode PCM audio data to AudioBuffer (matching audio-orb's decodeAudioData)
function decodeAudioData(
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number,
    numChannels: number
): AudioBuffer {
    const buffer = ctx.createBuffer(
        numChannels,
        data.length / 2 / numChannels,
        sampleRate
    );
    const dataInt16 = new Int16Array(data.buffer, data.byteOffset, data.length / 2);
    const dataFloat32 = new Float32Array(dataInt16.length);
    for (let i = 0; i < dataInt16.length; i++) {
        dataFloat32[i] = dataInt16[i] / 32768.0;
    }
    buffer.copyToChannel(dataFloat32, 0);
    return buffer;
}

export function useRealtimeVoice({ onTranscript, onError, apiKey }: UseRealtimeVoiceProps) {
    const [status, setStatus] = useState<RealtimeVoiceStatus>('disconnected');
    const [isRecording, setIsRecording] = useState(false);
    const [isAssistantSpeaking, setIsAssistantSpeaking] = useState(false);

    // Use a ref to track recording state for the onaudioprocess closure
    const isRecordingRef = useRef(false);

    const sessionRef = useRef<Session | null>(null);
    const clientRef = useRef<GoogleGenAI | null>(null);

    // Audio contexts - input at 16kHz, output at 24kHz (matching audio-orb)
    const inputAudioContextRef = useRef<AudioContext | null>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);

    const mediaStreamRef = useRef<MediaStream | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const nextStartTimeRef = useRef<number>(0);
    const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

    // Latency measurement refs
    const lastAudioSendTimeRef = useRef<number>(0);
    const isWaitingForResponseRef = useRef<boolean>(false);

    // Connect using @google/genai SDK (matching audio-orb approach)
    const connect = useCallback(async () => {
        if (status === 'connected' || status === 'connecting') return;
        if (!apiKey) {
            onError?.('API key is required');
            setStatus('error');
            return;
        }

        setStatus('connecting');

        try {
            // Initialize output AudioContext at 24kHz for playback
            if (!outputAudioContextRef.current) {
                outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: OUTPUT_SAMPLE_RATE });
            }
            nextStartTimeRef.current = outputAudioContextRef.current.currentTime;

            // Initialize GenAI client
            clientRef.current = new GoogleGenAI({ apiKey });

            console.log('DEBUG: Connecting to Gemini Live API via SDK...');

            // Connect to Live API (matching audio-orb's initSession)
            const session = await clientRef.current.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        console.log('Realtime Voice: Session opened');
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        // Handle audio response
                        const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData;
                        if (audio && audio.data) {
                            // LATENCY MEASUREMENT: Log time ONLY when a NEW response turn starts
                            // (i.e., when we weren't already playing audio)
                            const wasEmpty = sourcesRef.current.size === 0;
                            if (wasEmpty && lastAudioSendTimeRef.current > 0) {
                                const latency = performance.now() - lastAudioSendTimeRef.current;
                                console.log(`🎯 MODEL PROCESSING TIME: ${latency.toFixed(0)}ms (from last speech to first response)`);
                                // Reset so we don't log again until next turn
                                lastAudioSendTimeRef.current = 0;
                            }
                            playAudioChunk(audio.data);
                        }

                        // Handle text response (transcript)
                        const text = message.serverContent?.modelTurn?.parts?.[0]?.text;
                        if (text && onTranscript) {
                            onTranscript(text);
                        }

                        // Handle interruption
                        const interrupted = message.serverContent?.interrupted;
                        if (interrupted) {
                            // Stop all playing audio sources
                            for (const source of sourcesRef.current.values()) {
                                source.stop();
                                sourcesRef.current.delete(source);
                            }
                            nextStartTimeRef.current = 0;
                            setIsAssistantSpeaking(false);
                        }
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error('Realtime Voice: Error', e.message);
                        onError?.(e.message);
                        setStatus('error');
                    },
                    onclose: (e: CloseEvent) => {
                        console.log('Realtime Voice: Session closed', e.reason);
                        setStatus('disconnected');
                        cleanupAudio();
                    },
                },
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } },
                    },
                },
            });

            sessionRef.current = session;
            setStatus('connected');
            console.log('Realtime Voice: Connected successfully');

        } catch (e) {
            console.error('Realtime Voice: Connection failed', e);
            setStatus('error');
            onError?.('Failed to connect to Gemini');
        }
    }, [apiKey, status, onTranscript, onError]);

    // Play audio chunk (matching audio-orb's onmessage handling)
    // OPTIMIZATION: Removed async and reduced state updates
    const playAudioChunk = (base64Data: string) => {
        if (!outputAudioContextRef.current) return;

        const ctx = outputAudioContextRef.current;

        try {
            const audioData = decodeFromBase64(base64Data);
            const audioBuffer = decodeAudioData(audioData, ctx, OUTPUT_SAMPLE_RATE, 1);

            // Schedule playback (matching audio-orb's scheduling logic)
            nextStartTimeRef.current = Math.max(
                nextStartTimeRef.current,
                ctx.currentTime
            );

            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(ctx.destination);
            source.addEventListener('ended', () => {
                sourcesRef.current.delete(source);
                if (sourcesRef.current.size === 0) {
                    setIsAssistantSpeaking(false);
                }
            });

            // OPTIMIZATION: Only trigger state update on FIRST chunk (when set was empty)
            const wasEmpty = sourcesRef.current.size === 0;

            source.start(nextStartTimeRef.current);
            nextStartTimeRef.current += audioBuffer.duration;
            sourcesRef.current.add(source);

            if (wasEmpty) {
                setIsAssistantSpeaking(true);
            }

        } catch (e) {
            console.error('Audio playback error:', e);
        }
    };

    // Disconnect
    const disconnect = useCallback(() => {
        sessionRef.current?.close();
        sessionRef.current = null;
        cleanupAudio();
        setStatus('disconnected');
    }, []);

    // Start Recording (matching audio-orb's startRecording)
    const startRecording = useCallback(async () => {
        if (isRecording) return;
        if (status !== 'connected' || !sessionRef.current) {
            console.warn('Cannot start recording: not connected');
            return;
        }

        try {
            // Create input AudioContext at 16kHz (matching audio-orb)
            if (!inputAudioContextRef.current) {
                inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: INPUT_SAMPLE_RATE });
            }

            const ctx = inputAudioContextRef.current;
            await ctx.resume();

            console.log('DEBUG: Input AudioContext Sample Rate:', ctx.sampleRate);

            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: false,
            });
            mediaStreamRef.current = stream;

            const sourceNode = ctx.createMediaStreamSource(stream);
            sourceNodeRef.current = sourceNode;

            // Use small buffer size (256) for low latency (matching audio-orb)
            const bufferSize = 256;
            const processor = ctx.createScriptProcessor(bufferSize, 1, 1);
            scriptProcessorRef.current = processor;

            processor.onaudioprocess = (audioProcessingEvent) => {
                if (!isRecordingRef.current || !sessionRef.current) return;

                const inputBuffer = audioProcessingEvent.inputBuffer;
                const pcmData = inputBuffer.getChannelData(0);

                // Simple VAD: compute RMS (root mean square) to detect speech vs silence
                let sum = 0;
                for (let i = 0; i < pcmData.length; i++) {
                    sum += pcmData[i] * pcmData[i];
                }
                const rms = Math.sqrt(sum / pcmData.length);

                // LATENCY MEASUREMENT: Only update timestamp when there's actual speech
                // Threshold ~0.001 filters out background noise/silence (lowered for sensitivity)
                if (rms > 0.001) {
                    lastAudioSendTimeRef.current = performance.now();
                }

                // Send audio using SDK's sendRealtimeInput
                sessionRef.current.sendRealtimeInput({ media: createAudioBlob(pcmData) });
            };

            sourceNode.connect(processor);
            processor.connect(ctx.destination);

            isRecordingRef.current = true;
            setIsRecording(true);
            console.log('Realtime Voice: Recording started');

        } catch (e) {
            console.error('Microphone access failed:', e);
            onError?.('Microphone access denied');
            isRecordingRef.current = false;
            setIsRecording(false);
        }
    }, [status, isRecording, onError]);

    // Stop Recording
    const stopRecording = useCallback(() => {
        if (scriptProcessorRef.current && sourceNodeRef.current) {
            scriptProcessorRef.current.disconnect();
            sourceNodeRef.current.disconnect();
        }
        scriptProcessorRef.current = null;
        sourceNodeRef.current = null;

        if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach(track => track.stop());
            mediaStreamRef.current = null;
        }

        isRecordingRef.current = false;
        setIsRecording(false);
        console.log('Realtime Voice: Recording stopped');
    }, []);

    const cleanupAudio = () => {
        stopRecording();

        // Stop all playback sources
        for (const source of sourcesRef.current.values()) {
            try { source.stop(); } catch { }
        }
        sourcesRef.current.clear();

        if (inputAudioContextRef.current) {
            inputAudioContextRef.current.close();
            inputAudioContextRef.current = null;
        }
        if (outputAudioContextRef.current) {
            outputAudioContextRef.current.close();
            outputAudioContextRef.current = null;
        }
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            disconnect();
        };
    }, [disconnect]);

    // Send text message
    const sendText = useCallback((text: string) => {
        if (sessionRef.current) {
            sessionRef.current.sendClientContent({
                turns: [{ role: 'user', parts: [{ text }] }],
                turnComplete: true,
            });
        }
    }, []);

    // Send context
    const sendContext = useCallback((context: string) => {
        if (sessionRef.current) {
            sessionRef.current.sendClientContent({
                turns: [{ role: 'user', parts: [{ text: `Here is the article for context:\n\n${context}` }] }],
                turnComplete: true,
            });
        }
    }, []);

    return {
        connect,
        disconnect,
        startRecording,
        stopRecording,
        sendContext,
        sendText,
        status,
        isRecording,
        isAssistantSpeaking
    };
}
