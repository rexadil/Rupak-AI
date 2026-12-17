/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AudioPermissionError {
  type: 'DENIED' | 'NOT_FOUND' | 'NOT_READABLE' | 'UNSUPPORTED';
  messageBn: string;
  originalError?: any;
}

export class AudioStreamer {
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private audioWorkletNode: AudioWorkletNode | null = null;
  private isUsingWorklet = false;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputVolumeInterval: any = null;

  private onAudioChunkCallback: ((base64Pcm: string) => void) | null = null;
  private onInputVolumeCallback: ((volume: number) => void) | null = null;
  private onOutputVolumeCallback: ((volume: number) => void) | null = null;

  // Playback queue management
  private nextPlayTime = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  private isCapturing = false;

  constructor() {}

  public isMicrophoneCapturing(): boolean {
    return this.isCapturing;
  }

  public isUsingAudioWorklet(): boolean {
    return this.isUsingWorklet;
  }

  public getInputAnalyser(): AnalyserNode | null {
    return this.inputAnalyser;
  }

  public getInputFrequencyData(targetArray: Uint8Array): boolean {
    if (this.inputAnalyser && this.isCapturing) {
      this.inputAnalyser.getByteFrequencyData(targetArray as any);
      return true;
    }
    return false;
  }

  public getInputTimeDomainData(targetArray: Uint8Array): boolean {
    if (this.inputAnalyser && this.isCapturing) {
      this.inputAnalyser.getByteTimeDomainData(targetArray as any);
      return true;
    }
    return false;
  }

  public getMicSampleRate(): number {
    return this.inputAudioCtx ? this.inputAudioCtx.sampleRate : 16000;
  }

  public async startMicrophoneCapture(
    onChunk: (base64Pcm: string) => void,
    onInputVolume?: (volume: number) => void,
    onOutputVolume?: (volume: number) => void
  ): Promise<void> {
    if (this.isCapturing) return;

    this.onAudioChunkCallback = onChunk;
    this.onInputVolumeCallback = onInputVolume || null;
    this.onOutputVolumeCallback = onOutputVolume || null;

    if (!navigator?.mediaDevices?.getUserMedia) {
      const err: AudioPermissionError = {
        type: 'UNSUPPORTED',
        messageBn: 'আপনার ব্রাউজারে অডিও রেকর্ডিং সমর্থিত নয়। অনুগ্রহ করে টেক্সট মোড ব্যবহার করুন।',
      };
      throw err;
    }

    try {
      // Standard Gemini Live input sample rate is 16000Hz
      this.inputAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000,
      });

      if (this.inputAudioCtx.state === 'suspended') {
        await this.inputAudioCtx.resume();
      }

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const source = this.inputAudioCtx.createMediaStreamSource(this.mediaStream);
      this.inputAnalyser = this.inputAudioCtx.createAnalyser();
      this.inputAnalyser.fftSize = 256;

      source.connect(this.inputAnalyser);
      const volumeData = new Uint8Array(this.inputAnalyser.frequencyBinCount);

      const handleAudioPcm = (pcm16: Int16Array) => {
        if (!this.isCapturing) return;
        const base64 = this.arrayBufferToBase64(pcm16.buffer);
        if (this.onAudioChunkCallback) {
          this.onAudioChunkCallback(base64);
        }
        if (this.inputAnalyser && this.onInputVolumeCallback) {
          this.inputAnalyser.getByteFrequencyData(volumeData);
          let sum = 0;
          for (let i = 0; i < volumeData.length; i++) {
            sum += volumeData[i];
          }
          const avg = sum / volumeData.length / 255;
          this.onInputVolumeCallback(avg);
        }
      };

      // Attempt 1: Modern AudioWorkletNode
      let workletReady = false;
      if (
        typeof AudioWorkletNode !== 'undefined' &&
        this.inputAudioCtx.audioWorklet &&
        typeof URL !== 'undefined' &&
        typeof Blob !== 'undefined'
      ) {
        try {
          const workletCode = `
            class PCMCaptureProcessor extends AudioWorkletProcessor {
              constructor() {
                super();
                this.buffer = new Float32Array(2048);
                this.idx = 0;
              }
              process(inputs) {
                const input = inputs[0];
                if (!input || !input[0]) return true;
                const channel = input[0];
                for (let i = 0; i < channel.length; i++) {
                  this.buffer[this.idx++] = channel[i];
                  if (this.idx >= 2048) {
                    this.port.postMessage(this.buffer.slice());
                    this.idx = 0;
                  }
                }
                return true;
              }
            }
            registerProcessor('pcm-capture-processor', PCMCaptureProcessor);
          `;
          const blob = new Blob([workletCode], { type: 'application/javascript' });
          const blobUrl = URL.createObjectURL(blob);
          await this.inputAudioCtx.audioWorklet.addModule(blobUrl);
          URL.revokeObjectURL(blobUrl);

          this.audioWorkletNode = new AudioWorkletNode(this.inputAudioCtx, 'pcm-capture-processor');
          this.audioWorkletNode.port.onmessage = (e: MessageEvent) => {
            if (!this.isCapturing) return;
            const floatData = e.data as Float32Array;
            const pcm16 = this.floatTo16BitPCM(floatData);
            handleAudioPcm(pcm16);
          };

          this.inputAnalyser.connect(this.audioWorkletNode);
          this.audioWorkletNode.connect(this.inputAudioCtx.destination);
          this.isUsingWorklet = true;
          workletReady = true;
        } catch (workletError) {
          console.info('[AudioStreamer] AudioWorklet not accessible, using ScriptProcessorNode fallback:', workletError);
          workletReady = false;
          this.isUsingWorklet = false;
        }
      }

      // Attempt 2: Reliable fallback to ScriptProcessorNode
      if (!workletReady) {
        this.isUsingWorklet = false;
        // Buffer size 2048 samples = ~128ms per chunk
        this.scriptProcessor = this.inputAudioCtx.createScriptProcessor(2048, 1, 1);
        this.inputAnalyser.connect(this.scriptProcessor);
        this.scriptProcessor.connect(this.inputAudioCtx.destination);

        this.scriptProcessor.onaudioprocess = (e) => {
          if (!this.isCapturing) return;
          const inputChannelData = e.inputBuffer.getChannelData(0);
          const pcm16 = this.floatTo16BitPCM(inputChannelData);
          handleAudioPcm(pcm16);
        };
      }

      this.isCapturing = true;
      this.startOutputVolumeMonitor();
    } catch (error: any) {
      this.stopMicrophoneCapture();

      let permError: AudioPermissionError;
      if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
        permError = {
          type: 'DENIED',
          messageBn: 'মাইক্রোফোন ব্যবহারের অনুমতি বাতিল করা হয়েছে। ব্রাউজার সেটিংসে অনুমতি দিয়ে আবার চেষ্টা করুন বা টেক্সটে কথা বলুন।',
          originalError: error,
        };
      } else if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
        permError = {
          type: 'NOT_FOUND',
          messageBn: 'কোনো মাইক্রোফোন পাওয়া যায়নি। একটি মাইক্রোফোন যুক্ত করুন অথবা টেক্সট মোড ব্যবহার করুন।',
          originalError: error,
        };
      } else {
        permError = {
          type: 'NOT_READABLE',
          messageBn: 'মাইক্রোফোনে প্রবেশ করা সম্ভব হয়নি। অন্য কোনো অ্যাপ এটি ব্যবহার করছে কিনা পরীক্ষা করুন।',
          originalError: error,
        };
      }
      throw permError;
    }
  }

  private startOutputVolumeMonitor(): void {
    if (this.outputVolumeInterval) return;

    this.outputVolumeInterval = setInterval(() => {
      if (this.outputAnalyser && this.onOutputVolumeCallback && this.activeSources.length > 0) {
        const outData = new Uint8Array(this.outputAnalyser.frequencyBinCount);
        this.outputAnalyser.getByteFrequencyData(outData);
        let sum = 0;
        for (let i = 0; i < outData.length; i++) {
          sum += outData[i];
        }
        const avg = sum / outData.length / 255;
        this.onOutputVolumeCallback(avg);
      } else if (this.onOutputVolumeCallback && this.activeSources.length === 0) {
        this.onOutputVolumeCallback(0);
      }
    }, 50);
  }

  public stopMicrophoneCapture(): void {
    this.isCapturing = false;

    if (this.audioWorkletNode) {
      try {
        this.audioWorkletNode.disconnect();
        this.audioWorkletNode.port.close();
      } catch {
        // ignore
      }
      this.audioWorkletNode = null;
    }

    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }
    this.isUsingWorklet = false;

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (this.inputAudioCtx) {
      this.inputAudioCtx.close();
      this.inputAudioCtx = null;
    }
    this.inputAnalyser = null;

    if (this.outputVolumeInterval) {
      clearInterval(this.outputVolumeInterval);
      this.outputVolumeInterval = null;
    }

    if (this.onInputVolumeCallback) {
      this.onInputVolumeCallback(0);
    }
  }

  // Ensure output audio context (24,000 Hz for Gemini Live model output)
  private getOutputContext(): AudioContext {
    if (!this.outputAudioCtx || this.outputAudioCtx.state === 'closed') {
      this.outputAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000,
      });
      this.outputAnalyser = this.outputAudioCtx.createAnalyser();
      this.outputAnalyser.fftSize = 256;
      this.outputAnalyser.connect(this.outputAudioCtx.destination);
    }
    if (this.outputAudioCtx.state === 'suspended') {
      this.outputAudioCtx.resume();
    }
    return this.outputAudioCtx;
  }

  public playChunk(base64Pcm: string): void {
    const ctx = this.getOutputContext();
    const pcmData = this.base64ToArrayBuffer(base64Pcm);
    const float32 = this.pcm16ToFloat32(new Int16Array(pcmData));

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    if (this.outputAnalyser) {
      source.connect(this.outputAnalyser);
    } else {
      source.connect(ctx.destination);
    }

    const currentTime = ctx.currentTime;
    if (this.nextPlayTime < currentTime) {
      this.nextPlayTime = currentTime;
    }

    source.start(this.nextPlayTime);
    this.nextPlayTime += audioBuffer.duration;
    this.activeSources.push(source);

    source.onended = () => {
      const idx = this.activeSources.indexOf(source);
      if (idx !== -1) {
        this.activeSources.splice(idx, 1);
      }
    };
  }

  // User barge-in / model interruption: Stop all currently scheduled and playing audio
  public stopPlayback(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch (err) {
        // already stopped
      }
    }
    this.activeSources = [];
    if (this.outputAudioCtx) {
      this.nextPlayTime = this.outputAudioCtx.currentTime;
    }
  }

  // Conversions
  private floatTo16BitPCM(input: Float32Array): Int16Array {
    const output = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return output;
  }

  private pcm16ToFloat32(input: Int16Array): Float32Array {
    const output = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) {
      output[i] = input[i] / 32768;
    }
    return output;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer | ArrayBufferLike): string {
    let binary = '';
    const bytes = new Uint8Array(buffer as ArrayBuffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = window.atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }
}

export const audioStreamer = new AudioStreamer();
