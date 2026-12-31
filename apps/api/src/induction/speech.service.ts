import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../env.js';

/** Long enough for the longest lesson. */
const PATIENCE = 60_000;

/** Turns a text into voice with ElevenLabs. Only the text of the lesson leaves, and it costs. */
@Injectable()
export class SpeechService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Without a key, nobody is offered a voice. */
  get ready(): boolean {
    return this.env.SPEECH_KEY !== '' && this.env.SPEECH_VOICE !== '';
  }

  /** An MP3. */
  async speak(text: string): Promise<Buffer> {
    const { SPEECH_ENDPOINT, SPEECH_VOICE, SPEECH_KEY, SPEECH_MODEL } = this.env;
    const address = new URL(`/v1/text-to-speech/${SPEECH_VOICE}`, SPEECH_ENDPOINT);
    address.searchParams.set('output_format', 'mp3_44100_64');
    const response = await fetch(address, {
      method: 'POST',
      headers: { 'xi-api-key': SPEECH_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, model_id: SPEECH_MODEL }),
      signal: AbortSignal.timeout(PATIENCE),
    });
    if (!response.ok) throw new Error(`The voice was not made: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
}
