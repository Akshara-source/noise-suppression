import { Component, OnDestroy, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RAW_MICROPHONE, recordingFileName, recordingToWav } from './recording';

@Component({
  selector: 'app-root',
  imports: [CommonModule],
  template: `
    <div class="glass-panel">
      <!-- Header -->
      <header style="text-align: center; margin-bottom: 2.5rem;">
        <span style="font-size: 0.85rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.15em; color: #60a5fa; background: rgba(59, 130, 246, 0.1); padding: 0.4rem 1rem; border-radius: 9999px;">
          AI Audio Enhancement
        </span>
        <h1 style="font-size: 2.25rem; font-weight: 800; margin-top: 1rem; margin-bottom: 0.5rem; background: linear-gradient(to right, #ffffff, #94a3b8); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">
          Deep Complex U-Net
        </h1>
        <p style="font-size: 1rem; color: #94a3b8; font-weight: 300;">
          Denoise your speech and suppress background wind and noise instantly
        </p>
      </header>

      <!-- Step 1b: Recording in progress -->
      <section *ngIf="isRecording() || isConverting()" class="recorder">
        <ng-container *ngIf="isRecording(); else converting">
          <div class="recorder-status">
            <span class="rec-dot"></span>
            <span>Recording</span>
            <span class="rec-time">{{ formatSeconds(recordSeconds()) }}</span>
          </div>
          <p style="font-size: 0.8rem; color: #64748b; margin: 0.75rem 0 1.5rem;">
            Speak with some background noise around you. Stops automatically at {{ formatSeconds(maxRecordSeconds) }}.
          </p>
          <div style="display: flex; gap: 1rem;">
            <button class="btn btn-secondary" style="flex: 1;" (click)="cancelRecording()">Discard</button>
            <button class="btn btn-primary" style="flex: 2;" (click)="stopRecording()">Stop recording</button>
          </div>
        </ng-container>
        <ng-template #converting>
          <span class="pulser"></span>
          <p class="pulsate-text" style="font-size: 0.95rem;">Preparing recording...</p>
        </ng-template>
      </section>

      <!-- Step 1: Upload File -->
      <section *ngIf="!selectedFile() && !isProcessing() && !cleanAudioUrl() && !isRecording() && !isConverting()">
        <div
          class="dropzone"
          [class.active]="dragOver()"
          (dragover)="onDragOver($event)"
          (dragleave)="onDragLeave()"
          (drop)="onDrop($event)"
          (click)="fileInput.click()">
          
          <input 
            #fileInput 
            type="file" 
            accept=".wav,.mp3,.ogg,.flac" 
            style="display: none;" 
            (change)="onFileSelected($event)">
            
          <div class="dropzone-icon">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          <h3 style="font-size: 1.15rem; font-weight: 600; margin-bottom: 0.5rem;">Drag & drop your noisy audio here</h3>
          <p style="font-size: 0.875rem; color: #64748b;">Supports WAV, MP3, FLAC, OGG (Max 20MB)</p>
          <span style="margin-top: 1.5rem; font-size: 0.875rem; color: #3b82f6; font-weight: 600; text-decoration: underline;">Or browse files</span>
        </div>

        <div class="divider"><span>or</span></div>

        <button class="btn btn-secondary record-btn" (click)="startRecording()">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right: 0.5rem;">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 11a7 7 0 01-14 0m7 7v4m-4 0h8m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>
          Record from microphone
        </button>
      </section>

      <!-- Step 2: File Selected, Ready to Denoise -->
      <section *ngIf="selectedFile() && !isProcessing() && !cleanAudioUrl()">
        <div class="audio-card" style="margin-bottom: 1.5rem;">
          <div style="display: flex; align-items: center; gap: 1rem; width: 100%;">
            <div style="background: rgba(59, 130, 246, 0.15); padding: 0.75rem; border-radius: 12px; color: #3b82f6;">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
              </svg>
            </div>
            <div style="flex-grow: 1; min-width: 0;">
              <h4 style="font-size: 0.95rem; font-weight: 600; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
                {{ selectedFile()?.name }}
              </h4>
              <p style="font-size: 0.8rem; color: #64748b; margin-top: 0.15rem;">
                {{ getFormattedFileSize(selectedFile()?.size) }}
              </p>
            </div>
          </div>
          <div style="margin-top: 1.25rem;">
            <p style="font-size: 0.75rem; text-transform: uppercase; font-weight: 600; color: #64748b; letter-spacing: 0.05em; margin-bottom: 0.5rem;">
              Original Audio Preview
            </p>
            <audio *ngIf="noisyAudioUrl()" [src]="noisyAudioUrl()" controls></audio>
          </div>
        </div>

        <div style="display: flex; gap: 1rem;">
          <button class="btn btn-secondary" style="flex: 1;" (click)="reset()">Cancel</button>
          <button class="btn btn-primary" style="flex: 2;" (click)="denoiseAudio()">Enhance Audio</button>
        </div>
      </section>

      <!-- Step 3: Loading State -->
      <section *ngIf="isProcessing()" style="text-align: center; padding: 2rem 0;">
        <span class="pulser"></span>
        <h3 class="pulsate-text" style="font-size: 1.25rem; font-weight: 600; margin-bottom: 0.5rem;">Enhancing audio...</h3>
        <p style="font-size: 0.875rem; color: #64748b; max-width: 320px; margin: 0 auto;">
          The Deep Complex U-Net model is predicting the complex ratio mask to extract voice frequencies. Please wait.
        </p>
      </section>

      <!-- Step 4: Results -->
      <section *ngIf="cleanAudioUrl()">
        <div class="audio-grid">
          <!-- Before Card -->
          <div class="audio-card">
            <span style="font-size: 0.75rem; font-weight: 700; color: #ef4444; text-transform: uppercase; letter-spacing: 0.05em;">
              Noisy Input
            </span>
            <p style="font-size: 0.875rem; color: #94a3b8; margin: 0.5rem 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ selectedFile()?.name }}
            </p>
            <audio *ngIf="noisyAudioUrl()" [src]="noisyAudioUrl()" controls></audio>
          </div>

          <!-- After Card -->
          <div class="audio-card" style="box-shadow: 0 0 15px rgba(59, 130, 246, 0.15); border-color: rgba(59, 130, 246, 0.2);">
            <span style="font-size: 0.75rem; font-weight: 700; color: #10b981; text-transform: uppercase; letter-spacing: 0.05em;">
              Denoised Output
            </span>
            <p style="font-size: 0.875rem; color: #94a3b8; margin: 0.5rem 0;">
              clean_{{ selectedFile()?.name }}
            </p>
            <audio *ngIf="cleanAudioUrl()" [src]="cleanAudioUrl()" controls></audio>
          </div>
        </div>

        <div style="display: flex; gap: 1rem; flex-direction: column;">
          <a [href]="cleanAudioUrl()" [download]="'clean_' + selectedFile()?.name" class="btn btn-primary">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" style="margin-right: 0.5rem;">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download Enhanced Audio
          </a>
          <button class="btn btn-secondary" (click)="reset()">Denoise Another File</button>
        </div>
      </section>

      <!-- Error Toast -->
      <div *ngIf="errorMessage()" style="margin-top: 1.5rem; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 12px; padding: 1rem; display: flex; align-items: flex-start; gap: 0.75rem;">
        <span style="color: #ef4444; font-size: 1.25rem; line-height: 1;">⚠️</span>
        <div style="flex-grow: 1;">
          <h4 style="font-size: 0.875rem; font-weight: 600; color: #ef4444; margin-bottom: 0.25rem;">Something went wrong</h4>
          <p style="font-size: 0.8rem; color: #f87171;">{{ errorMessage() }}</p>
        </div>
        <button (click)="errorMessage.set(null)" style="background: transparent; border: none; color: #f87171; cursor: pointer; font-size: 1rem;">×</button>
      </div>

    </div>
  `,
  styles: [],
})
export class App implements OnDestroy {
  private readonly http = inject(HttpClient);

  // Recording
  protected readonly isRecording = signal<boolean>(false);
  protected readonly isConverting = signal<boolean>(false);
  protected readonly recordSeconds = signal<number>(0);
  // Matches the API's 10-minute limit; at 16 kHz mono WAV that is about 19 MB, under 20 MB.
  protected readonly maxRecordSeconds = 600;
  private recorder: MediaRecorder | null = null;
  private microphone: MediaStream | null = null;
  private recordedChunks: Blob[] = [];
  private recordTimer: ReturnType<typeof setInterval> | null = null;
  private discardRecording = false;

  // States
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly noisyAudioUrl = signal<string | null>(null);
  protected readonly cleanAudioUrl = signal<string | null>(null);
  protected readonly isProcessing = signal<boolean>(false);
  protected readonly dragOver = signal<boolean>(false);
  protected readonly errorMessage = signal<string | null>(null);

  // Relative, so the UI calls whichever server it was loaded from.
  // In development, proxy.conf.json forwards it to the FastAPI server on :8000.
  private readonly apiUrl = '/denoise';

  onFileSelected(event: any) {
    const file = event.target.files?.[0];
    if (file) {
      this.handleFile(file);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDragLeave() {
    this.dragOver.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.handleFile(file);
    }
  }

  private handleFile(file: File) {
    this.errorMessage.set(null);
    if (!file.type.startsWith('audio/') && !file.name.endsWith('.wav') && !file.name.endsWith('.mp3')) {
      this.errorMessage.set('Please select an audio file (e.g. WAV, MP3, FLAC).');
      return;
    }
    
    // Revoke previous URLs to avoid memory leaks
    const currentNoisyUrl = this.noisyAudioUrl();
    if (currentNoisyUrl) {
      URL.revokeObjectURL(currentNoisyUrl);
    }

    const currentCleanUrl = this.cleanAudioUrl();
    if (currentCleanUrl) {
      URL.revokeObjectURL(currentCleanUrl);
    }
    
    this.selectedFile.set(file);
    this.cleanAudioUrl.set(null);
    const objectUrl = URL.createObjectURL(file);
    this.noisyAudioUrl.set(objectUrl);
  }

  denoiseAudio() {
    const file = this.selectedFile();
    if (!file) return;

    this.isProcessing.set(true);
    this.errorMessage.set(null);

    const formData = new FormData();
    formData.append('file', file, file.name);

    this.http.post(this.apiUrl, formData, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        const previousCleanUrl = this.cleanAudioUrl();
        if (previousCleanUrl) {
          URL.revokeObjectURL(previousCleanUrl);
        }

        const audioBlob = blob.type ? blob : new Blob([blob], { type: 'audio/wav' });
        const blobUrl = URL.createObjectURL(audioBlob);
        this.cleanAudioUrl.set(blobUrl);
        this.isProcessing.set(false);
      },
      error: async (err) => {
        console.error('Error enhancing audio:', err);
        this.isProcessing.set(false);
        this.errorMessage.set(await this.describeError(err));
      }
    });
  }

  // The API answers errors as JSON {"detail": "..."}; with responseType 'blob' it arrives as a Blob.
  private async describeError(err: any): Promise<string> {
    if (err?.status === 0) {
      return 'Could not reach the server. Please try again in a moment.';
    }
    try {
      const detail = JSON.parse(await (err.error as Blob).text())?.detail;
      if (typeof detail === 'string') {
        return detail;
      }
    } catch {
      // Not JSON: fall through to the generic message.
    }
    return 'The server could not process this file. Please try another audio file.';
  }

  reset() {
    // Clean up created URLs to release memory
    const noisyUrlStr = this.noisyAudioUrl();
    if (noisyUrlStr) URL.revokeObjectURL(noisyUrlStr);
    
    const cleanUrlStr = this.cleanAudioUrl();
    if (cleanUrlStr) URL.revokeObjectURL(cleanUrlStr);

    this.selectedFile.set(null);
    this.noisyAudioUrl.set(null);
    this.cleanAudioUrl.set(null);
    this.isProcessing.set(false);
    this.errorMessage.set(null);
  }

  async startRecording() {
    this.errorMessage.set(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      // Also the case on plain http:// pages other than localhost: browsers require https.
      this.errorMessage.set('Recording is not available in this browser. Please upload a file instead.');
      return;
    }
    try {
      this.microphone = await navigator.mediaDevices.getUserMedia(RAW_MICROPHONE);
    } catch (err: any) {
      this.errorMessage.set(
        err?.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow it in your browser\'s site settings and try again.'
          : 'No microphone could be opened. Check that one is connected and not in use by another app.'
      );
      return;
    }

    this.recordedChunks = [];
    this.discardRecording = false;
    this.recorder = new MediaRecorder(this.microphone);
    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.recordedChunks.push(event.data);
    };
    this.recorder.onstop = () => this.finishRecording();
    this.recorder.start();

    this.recordSeconds.set(0);
    this.isRecording.set(true);
    this.recordTimer = setInterval(() => {
      this.recordSeconds.update((s) => s + 1);
      if (this.recordSeconds() >= this.maxRecordSeconds) this.stopRecording();
    }, 1000);
  }

  stopRecording() {
    if (this.recorder?.state === 'recording') this.recorder.stop(); // triggers finishRecording
  }

  cancelRecording() {
    this.discardRecording = true;
    this.stopRecording();
  }

  private async finishRecording() {
    const type = this.recorder?.mimeType || 'audio/webm';
    this.releaseMicrophone();
    this.isRecording.set(false);
    if (this.discardRecording || this.recordedChunks.length === 0) return;

    this.isConverting.set(true);
    try {
      const wav = await recordingToWav(new Blob(this.recordedChunks, { type }));
      this.handleFile(new File([wav], recordingFileName(), { type: 'audio/wav' }));
    } catch (err) {
      console.error('Could not convert recording:', err);
      this.errorMessage.set('The recording could not be prepared. Please try again or upload a file.');
    } finally {
      this.recordedChunks = [];
      this.isConverting.set(false);
    }
  }

  // Stops the timer and turns the microphone off (the browser's recording indicator goes away).
  private releaseMicrophone() {
    if (this.recordTimer) clearInterval(this.recordTimer);
    this.recordTimer = null;
    this.microphone?.getTracks().forEach((track) => track.stop());
    this.microphone = null;
    this.recorder = null;
  }

  ngOnDestroy() {
    this.discardRecording = true;
    this.stopRecording();
    this.releaseMicrophone();
  }

  formatSeconds(total: number): string {
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  getFormattedFileSize(bytes: number | undefined): string {
    if (bytes === undefined) return '0 Bytes';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
