import { findPage } from "../searchPages/pages";

// Topic hubs linked from the home page, so crawlers reach the topic pages
// from "/" and visitors see where to start.
const HUBS = [
  "/scales/minor-pentatonic/all-shapes",
  "/scales/major-pentatonic/all-shapes",
  "/scales/ionian/all-shapes",
  "/scales/dorian/all-shapes",
  "/chords/triads/major/strings-2-3-4",
  "/chords/drop-2/maj7",
  "/chords/caged/major/e-shape",
];

// A short, visible description of what the app does, under the chord map
// on the home page. Search engines and AI tools read this text; the
// fretboard above stays within the first screen.
export function HomeFeatures() {
  return (
    <section
      data-testid="home-features"
      aria-labelledby="home-features-heading"
      className="mt-8 border-t border-line pt-4 text-sm text-fg-muted"
    >
      <h2 id="home-features-heading" className="mb-2 font-semibold text-fg-secondary">
        What Fretlab Studio does
      </h2>
      <p className="mb-2 max-w-prose">
        A free, open-source guitar fretboard reference. Pick a key and one of the seven
        modes and every view shows the notes on the neck in interval colors: root, 3rd,
        5th and 7th.
      </p>
      <ul className="mb-3 list-disc pl-5 space-y-0.5">
        <li>
          Note Map, Scale Positions (five CAGED shapes, full or pentatonic) and Chord
          Shapes (triad inversions, close and drop 2/3/2&amp;4 seventh voicings, CAGED
          grips)
        </li>
        <li>Chord map with diatonic chords, secondary dominants and borrowed chords</li>
        <li>Progression player with metronome, BPM, time signatures and loop</li>
        <li>
          18 preset tunings plus your own, a fret range up to 24 and per-string muting
        </li>
        <li>Every view has its own link to share with students or bandmates</li>
      </ul>
      <p>
        <span className="mr-2">Start with:</span>
        {HUBS.map((path, i) => (
          <span key={path}>
            {i > 0 && <span aria-hidden="true"> · </span>}
            <a
              href={path}
              className="text-fg-secondary underline hover:text-fg-primary"
            >
              {findPage(path)?.heading ?? path}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
