import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import type { CustomTuning } from "./theory/tuning";
import { STORAGE_KEY } from "./theory/customTuningStorage";
import { FakeAudioContext } from "./audio/testing";

// App uses window.innerWidth during initialisation (for default fret range).
// jsdom defaults to 0 which is falsy but shouldn't throw; no mock needed.

beforeAll(() => {
  // Some browsers / jsdom versions don't implement matchMedia at all.
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  }
});

const CAGED_CUSTOM: CustomTuning = {
  id: "custom:1715600000-aaa",
  name: "Standard clone",
  strings: ["E", "A", "D", "G", "B", "E"],
  createdAt: 1715600000,
};

const NON_CAGED_CUSTOM: CustomTuning = {
  id: "custom:1715600001-bbb",
  name: "My DADGAD",
  strings: ["D", "A", "D", "G", "A", "D"],
  createdAt: 1715600001,
};

function primeStorage(state: {
  tunings: CustomTuning[];
  selectedTuningId: string | null;
}) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...state }));
}

describe("App — custom tuning view gating", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("CAGED-compatible custom tuning unlocks Scale Positions and Chord Shapes", async () => {
    primeStorage({
      tunings: [CAGED_CUSTOM],
      selectedTuningId: CAGED_CUSTOM.id,
    });
    render(<App />);

    await userEvent.click(screen.getByRole("tab", { name: /Scale Positions/ }));
    expect(screen.queryByText(/Not available in this tuning/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: /Chord Shapes/ }));
    expect(screen.queryByText(/Not available in this tuning/)).not.toBeInTheDocument();
  });

  it("non-CAGED custom tuning shows UnavailableInTuning for Scale Positions", async () => {
    primeStorage({
      tunings: [NON_CAGED_CUSTOM],
      selectedTuningId: NON_CAGED_CUSTOM.id,
    });
    render(<App />);

    await userEvent.click(screen.getByRole("tab", { name: /Scale Positions/ }));
    expect(screen.getByText(/Not available in this tuning/)).toBeInTheDocument();
    // The UnavailableInTuning copy mentions the user's tuning by name.
    // Use getAllByText because the name also appears in the tuning selector button.
    expect(screen.getAllByText(/My DADGAD/).length).toBeGreaterThanOrEqual(1);
  });

  it("Stay on Note Map CTA switches the view", async () => {
    primeStorage({
      tunings: [NON_CAGED_CUSTOM],
      selectedTuningId: NON_CAGED_CUSTOM.id,
    });
    render(<App />);

    await userEvent.click(screen.getByRole("tab", { name: /Scale Positions/ }));
    await userEvent.click(screen.getByRole("button", { name: /Stay on Note Map/ }));
    expect(screen.queryByText(/Not available in this tuning/)).not.toBeInTheDocument();
  });
});

describe("App — string-toggle state is global across views", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("muting a string in Scale Positions keeps it muted after switching to Note Map", async () => {
    render(<App />);
    // Switch to Scale Positions tab
    await userEvent.click(screen.getByRole("tab", { name: /Scale Positions/ }));

    // Find the string 5 toggle (top row, high E)
    const toggle5 = screen
      .getAllByTestId("string-toggle")
      .find((t) => t.getAttribute("data-string-index") === "5");
    if (!toggle5) throw new Error("toggle not found");
    expect(toggle5).toHaveAttribute("data-enabled", "true");
    await userEvent.click(toggle5);
    expect(toggle5).toHaveAttribute("data-enabled", "false");

    // Switch to Note Map
    await userEvent.click(screen.getByRole("tab", { name: /Note Map/ }));

    // String 5 toggle on Note Map should still report disabled
    const noteMapToggle5 = screen
      .getAllByTestId("string-toggle")
      .find((t) => t.getAttribute("data-string-index") === "5");
    if (!noteMapToggle5) throw new Error("toggle not found in Note Map");
    expect(noteMapToggle5).toHaveAttribute("data-enabled", "false");
  });
});

describe("App — chord map selection", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function pressedCards(): string[] {
    return screen
      .getAllByTestId("chord-card")
      .filter((c) => c.getAttribute("aria-pressed") === "true")
      .map((c) => c.getAttribute("aria-label") ?? "");
  }

  it("selects the diatonic I chord by default", () => {
    render(<App />);
    expect(pressedCards()).toEqual(["I C"]);
  });

  it("number keys select diatonic chords", async () => {
    render(<App />);
    await userEvent.keyboard("5");
    expect(pressedCards()).toEqual(["V G"]);
  });

  it("pressing the selected diatonic number again clears the selection", async () => {
    render(<App />);
    await userEvent.keyboard("1");
    expect(pressedCards()).toEqual([]);
  });

  it("number keys replace a secondary-tier selection with the diatonic chord", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "V7/V D7" }));
    await userEvent.keyboard("5");
    expect(pressedCards()).toEqual(["V G"]);
  });

  it("clears a selection whose cell empties after a mode change", async () => {
    render(<App />);
    const modeSelect = screen.getByRole("combobox", { name: "Mode" });
    await userEvent.selectOptions(modeSelect, "mixolydian");
    await userEvent.click(screen.getByRole("button", { name: "V7/♭VII F7" }));
    await userEvent.selectOptions(modeSelect, "ionian");
    await userEvent.selectOptions(modeSelect, "mixolydian");
    expect(pressedCards()).toEqual([]);
  });

  it("keeps a selection that still resolves after a mode change", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "V7/V D7" }));
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Mode" }),
      "dorian",
    );
    // Dorian's v is minor, so the numeral changes but the chord stays D.
    expect(pressedCards()).toEqual(["V7/v D7"]);
  });

  it("keeps the selection through a detour via the All key", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "V7/V D7" }));
    const keySelect = screen.getByRole("combobox", { name: "Key" });
    await userEvent.selectOptions(keySelect, "all");
    await userEvent.selectOptions(keySelect, "C");
    expect(pressedCards()).toEqual(["V7/V D7"]);
  });

  it("clears a selection whose cell empties after a row-mode change", async () => {
    render(<App />);
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Mode" }),
      "dorian",
    );
    await userEvent.keyboard("s");
    const borrowedIV = document.querySelector(
      '[data-testid="chord-card"][data-tier="borrowed"][data-degree="4"]',
    ) as HTMLElement;
    await userEvent.click(borrowedIV);
    expect(pressedCards()).toHaveLength(1);
    // Dorian IV is F7 in sevenths but equals the diatonic F in triads, so the
    // borrowed cell empties.
    await userEvent.keyboard("t");
    expect(pressedCards()).toEqual([]);
    // The cleared selection must not resurface when the cell comes back.
    await userEvent.keyboard("s");
    expect(pressedCards()).toEqual([]);
  });
});

describe("App — secondary dominants in triads mode", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("V7/ii shows its ♭7 as a seventh marker and keeps the 7th toggle enabled", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /^V7\/ii A7/ }));
    const markers = screen.getAllByTestId("note-marker");
    expect(
      markers.some(
        (m) =>
          m.getAttribute("data-note") === "G" &&
          m.getAttribute("data-role") === "seventh",
      ),
    ).toBe(true);
    expect(screen.getByRole("button", { name: "7th" })).toBeEnabled();
  });

  it("disables the 7th toggle again for a triad selection in triads mode", async () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "7th" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("disables the 7th toggle in Chord Shapes with V7/ii selected", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /^V7\/ii A7/ }));
    await userEvent.click(screen.getByRole("tab", { name: /Chord Shapes/ }));
    expect(screen.getByRole("button", { name: "7th" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("Chord Shapes CAGED voices V7/ii as a dom7 grip with the 7th available", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /^V7\/ii A7/ }));
    await userEvent.click(screen.getByRole("tab", { name: /Chord Shapes/ }));
    await userEvent.click(screen.getByRole("radio", { name: "CAGED" }));
    expect(screen.getByRole("button", { name: "7th" })).toBeEnabled();
    const markers = screen.getAllByTestId("note-marker");
    expect(markers.some((m) => m.getAttribute("data-role") === "seventh")).toBe(true);
    expect(markers.some((m) => m.getAttribute("data-note") === "G")).toBe(true);
  });

  it("keeps the 7th disabled in Chord Shapes CAGED for a plain triad", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("tab", { name: /Chord Shapes/ }));
    await userEvent.click(screen.getByRole("radio", { name: "CAGED" }));
    expect(screen.getByRole("button", { name: "7th" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("Chord Shapes voices the triad of V7/ii without a seventh", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /^V7\/ii A7/ }));
    await userEvent.click(screen.getByRole("tab", { name: /Chord Shapes/ }));
    const markers = screen.getAllByTestId("note-marker");
    expect(markers.length).toBeGreaterThan(0);
    expect(markers.some((m) => m.getAttribute("data-role") === "seventh")).toBe(false);
    expect(markers.some((m) => m.getAttribute("data-note") === "G")).toBe(false);
  });
});

describe("App — progression player", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("AudioContext", FakeAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Adds F through the lane's picker, then closes the picker.
  async function addF() {
    await userEvent.click(screen.getByRole("button", { name: /^＋/ }));
    await userEvent.click(screen.getByRole("button", { name: "Add F to progression" }));
    await userEvent.keyboard("{Escape}");
  }

  function blurActive() {
    (document.activeElement as HTMLElement | null)?.blur();
  }

  it("adds a chord from the lane's picker", async () => {
    render(<App />);
    await addF();
    expect(screen.getByRole("button", { name: "Select F" })).toBeInTheDocument();
  });

  it("clicking a slot selects its chord on the map", async () => {
    const { container } = render(<App />);
    await addF();
    await userEvent.click(screen.getByRole("button", { name: "Select F" }));
    expect(
      container.querySelector(
        '[data-testid="chord-card"][data-tier="diatonic"][data-degree="4"]',
      ),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("Space toggles playback", async () => {
    render(<App />);
    await addF();
    blurActive();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("Space on the focused Play button toggles exactly once", async () => {
    render(<App />);
    await addF();
    screen.getByRole("button", { name: "Play" }).focus();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
  });

  it("Space in the BPM field does not toggle playback", async () => {
    render(<App />);
    await addF();
    await userEvent.click(screen.getByRole("spinbutton", { name: "BPM" }));
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("held Space (key repeat) does not toggle playback", async () => {
    render(<App />);
    blurActive();
    fireEvent.keyDown(document.body, { key: " ", repeat: true });
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it.each(["metaKey", "ctrlKey", "altKey"] as const)(
    "Space with %s held does not toggle playback",
    async (modifier) => {
      render(<App />);
      blurActive();
      fireEvent.keyDown(document.body, { key: " ", [modifier]: true });
      expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    },
  );

  it("keeps the chord map free of add buttons", () => {
    render(<App />);
    const map = screen.getByRole("region", { name: "Chord map" });
    expect(
      within(map).queryAllByRole("button", { name: /to progression/ }),
    ).toHaveLength(0);
  });

  it("Space plays the metronome with an empty progression", async () => {
    render(<App />);
    blurActive();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
  });
});

describe("App — E-first, tonic-relative position labels", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("labels positions E-first with their shape in every mode, and calls them boxes in pentatonic", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("tab", { name: /Scale Positions/ }));
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Mode" }),
      "aeolian",
    );

    const p1 = document.querySelector(
      '[data-testid="region-toggle"][data-region-id="P1"]',
    )!;
    expect(p1.getAttribute("aria-label")).toBe("Position 1 (E shape)");
    expect(p1.textContent).toContain("E");
    // Default selection is position 1 (E shape).
    expect(p1.getAttribute("aria-pressed")).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: "Pentatonic" }));
    expect(p1.getAttribute("aria-label")).toBe("Position 1 (E shape), box 1");
  });
});

describe("App — share links", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("starts from the URL: view, key, mode and positions", () => {
    window.history.replaceState(null, "", "/?view=scales&key=A&mode=dorian&pos=E,D");
    render(<App />);
    expect(screen.getByRole("tab", { name: /Scale Positions/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("combobox", { name: "Key" })).toHaveValue("A");
    expect(screen.getByRole("combobox", { name: "Mode" })).toHaveValue("dorian");
    const pressed = (id: string) =>
      document
        .querySelector(`[data-testid="region-toggle"][data-region-id="${id}"]`)!
        .getAttribute("aria-pressed");
    expect(pressed("P1")).toBe("true");
    expect(pressed("P2")).toBe("true");
    expect(pressed("P3")).toBe("false");
  });

  it("rewrites the URL on a setting change without adding history entries", async () => {
    render(<App />);
    const before = window.history.length;
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Key" }), "G");
    expect(window.location.search).toBe("?key=G");
    expect(window.history.length).toBe(before);
  });

  it("adds one history entry per tab switch and restores the view on popstate", async () => {
    render(<App />);
    const before = window.history.length;
    await userEvent.click(screen.getByRole("tab", { name: /Chord Shapes/ }));
    expect(window.location.search).toBe("?view=shapes");
    expect(window.history.length).toBe(before + 1);

    window.history.replaceState(null, "", "/?view=scales");
    fireEvent.popState(window);
    expect(screen.getByRole("tab", { name: /Scale Positions/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("opening a shared link writes nothing to local storage", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    window.history.replaceState(null, "", "/?view=shapes&key=Eb&set=sevenths");
    render(<App />);
    const keys = setItem.mock.calls.map(([k]) => k);
    setItem.mockRestore();
    // Saving the untouched defaults on mount is today's behaviour; a link
    // must not add anything beyond it.
    window.history.replaceState(null, "", "/");
    localStorage.clear();
    const baseline = vi.spyOn(Storage.prototype, "setItem");
    render(<App />);
    const baseKeys = baseline.mock.calls.map(([k]) => k);
    baseline.mockRestore();
    expect(keys).toEqual(baseKeys);
  });
});

describe("App — topic pages", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows the topic strip and related links on a topic path, and drops them after leaving the topic", async () => {
    window.history.replaceState(null, "", "/scales/minor-pentatonic/e-shape");
    render(<App />);
    expect(screen.getByTestId("topic-strip")).toBeInTheDocument();
    expect(screen.getByTestId("related-topics")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);

    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Key" }), "E");
    expect(window.location.pathname).toBe("/scales/minor-pentatonic/e-shape");
    expect(screen.getByTestId("topic-strip")).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Mode" }),
      "dorian",
    );
    expect(window.location.pathname).toBe("/");
    expect(screen.queryByTestId("topic-strip")).toBeNull();
    expect(screen.queryByTestId("related-topics")).toBeNull();
  });

  it("keeps the topic strip when the saved tuning cannot show the view", () => {
    primeStorage({
      tunings: [NON_CAGED_CUSTOM],
      selectedTuningId: NON_CAGED_CUSTOM.id,
    });
    window.history.replaceState(null, "", "/scales/minor-pentatonic/e-shape");
    render(<App />);
    expect(screen.getByTestId("topic-strip")).toBeInTheDocument();
  });

  it("survives picking All notes on a topic page", async () => {
    window.history.replaceState(null, "", "/scales/minor-pentatonic/e-shape");
    render(<App />);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Key" }), "all");
    expect(screen.getByTestId("topic-strip")).toHaveTextContent("pick a key");
  });

  it("closing the strip hides it but keeps the topic URL", async () => {
    window.history.replaceState(null, "", "/chords/drop-2/m7");
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Hide topic intro" }));
    expect(screen.queryByTestId("topic-strip")).toBeNull();
    expect(window.location.pathname).toBe("/chords/drop-2/m7");
  });
});

describe("App — URL writes can fail", () => {
  it("keeps working when the browser refuses a history update (Safari's rate limit)", async () => {
    render(<App />);
    const replace = vi.spyOn(window.history, "replaceState").mockImplementation(() => {
      throw new DOMException(
        "Attempt to use history.replaceState() more than 100 times",
        "SecurityError",
      );
    });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Key" }), "G");
    replace.mockRestore();
    expect(screen.getByRole("combobox", { name: "Key" })).toHaveValue("G");
  });
});

describe("App — home features section", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("describes the app and links topic hubs on the home page", () => {
    render(<App />);
    const section = screen.getByTestId("home-features");
    expect(within(section).getByRole("heading", { level: 2 })).toHaveTextContent(
      "What Fretlab Studio does",
    );
    expect(section).toHaveTextContent(/18 preset tunings/);
    expect(
      within(section).getByRole("link", { name: /Minor pentatonic: all 5 shapes/ }),
    ).toHaveAttribute("href", "/scales/minor-pentatonic/all-shapes");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Fretlab Studio",
    );
  });

  it("leaves it off topic pages, which have their own intro", () => {
    window.history.replaceState(null, "", "/scales/minor-pentatonic/e-shape");
    render(<App />);
    expect(screen.queryByTestId("home-features")).toBeNull();
  });
});
