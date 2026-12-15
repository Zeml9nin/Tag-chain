// Lazy music chunk: fetches a piece's MIDI file once, parses it when it is cued and hands it to the synth.
import { loop, parse, type Song } from './midi'
import { Synth } from './synth'
import type { Piece } from '../registry'

/**
 * Keeps the files' bytes (a few kilobytes each, fetched once) but only the parsed piece last asked for: the pieces
 * take turns across runs, and keeping each parsed song (tens of kilobytes of note objects) would let the heap grow
 * run after run until every piece had been heard. The synth holds the piece it is fading out on its own.
 */
export class Player {
  readonly synth: Synth
  private files = new Map<string, Promise<ArrayBuffer | null>>()
  private parsed: { id: string; song: Promise<Song | null> } | undefined
  private target = ''
  constructor(
    ctx: AudioContext,
    private get: (url: string) => Promise<Response> = (url) => fetch(url),
  ) {
    this.synth = new Synth(ctx)
  }
  /** Number of parsed songs this player holds (0 or 1); read by the tests. */
  get held() {
    return this.parsed ? 1 : 0
  }
  private bytes(piece: Piece) {
    let file = this.files.get(piece.id)
    if (!file) {
      file = this.get(piece.file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(String(r.status)))))
        .catch((error) => {
          console.warn('Music file unavailable', piece.id, error)
          // Try again on the next cue.
          this.files.delete(piece.id)
          return null
        })
      this.files.set(piece.id, file)
    }
    return file
  }
  private load(piece: Piece) {
    if (this.parsed?.id === piece.id) return this.parsed.song
    const song = this.bytes(piece).then((data) => {
      if (!data) {
        if (this.parsed?.id === piece.id) this.parsed = undefined
        return null
      }
      const read = parse(new Uint8Array(data))
      if (read.ok) return loop(read.song, piece.loop)
      console.warn('Music file unreadable', piece.id, read.error)
      return null
    })
    this.parsed = { id: piece.id, song }
    return song
  }
  /** Fetch and parse a piece ahead of its cue; true when it is ready to play. */
  async preload(piece: Piece) {
    return !!(await this.load(piece))
  }
  /** Fade to `piece` (undefined: silence). A piece that fails to load leaves silence, never an error. */
  async play(piece: Piece | undefined) {
    this.target = piece?.id ?? ''
    if (!piece) return this.synth.play('', null)
    const song = await this.load(piece)
    if (this.target === piece.id) this.synth.play(piece.id, song)
  }
}
