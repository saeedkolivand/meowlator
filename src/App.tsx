import { useEffect, useRef, useState, useCallback } from "react";
import { MeowEngine, CATEGORIES, type Sample, type Prediction } from "./meow";
import { loadLibrary, saveLibrary } from "./storage";

export default function App() {
  const [running, setRunning] = useState(false);
  const [level, setLevel] = useState(0);
  const [hot, setHot] = useState(false);
  const [status, setStatus] = useState("Mic off. Press start and allow access.");
  const [library, setLibrary] = useState<Sample[]>([]);
  const [prediction, setPrediction] = useState<Prediction>(null);
  const [needLabel, setNeedLabel] = useState(false);
  const [toast, setToast] = useState("");

  const engineRef = useRef<MeowEngine | null>(null);
  const lastFeaturesRef = useRef<number[] | null>(null);
  const libraryRef = useRef<Sample[]>([]);
  libraryRef.current = library;

  // load saved library on mount
  useEffect(() => {
    loadLibrary().then(setLibrary);
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 1400);
  }, []);

  // build engine once
  useEffect(() => {
    engineRef.current = new MeowEngine(() => libraryRef.current, {
      onLevel: setLevel,
      onHot: setHot,
      onStatus: setStatus,
      onDetect: (features, pred) => {
        lastFeaturesRef.current = features;
        setPrediction(pred);
        setNeedLabel(true);
      },
    });
  }, []);

  const toggle = async () => {
    const eng = engineRef.current!;
    if (running) {
      eng.stop();
      setRunning(false);
    } else {
      try {
        await eng.start();
        setRunning(true);
      } catch {
        /* status already set */
      }
    }
  };

  const label = (cat: string) => {
    const feats = lastFeaturesRef.current;
    if (!feats) return;
    const next = [...library, { features: feats.slice(), cat }];
    setLibrary(next);
    saveLibrary(next);
    const c = CATEGORIES.find((x) => x.key === cat)!;
    flashToast(`Learned: ${c.emoji} ${c.label}`);
    setNeedLabel(false);
    setPrediction(null);
  };

  const clearCat = (key: string) => {
    const next = library.filter((s) => s.cat !== key);
    setLibrary(next);
    saveLibrary(next);
    flashToast("Cleared");
  };

  const predCat = prediction && CATEGORIES.find((c) => c.key === prediction.cat);

  return (
    <div className="wrap">
      <header>
        <h1>
          Meow<em>lator</em>
        </h1>
        <p className="sub">
          Listens for your cat, then learns what each sound means — from{" "}
          <strong>you</strong>. Knows nothing at first. Label a few meows per
          need and it starts guessing. Trained on your cat, not the internet.
        </p>
      </header>

      <div className="listen-card">
        <div className="status-row">
          <div className={`dot ${running ? "live" : ""} ${hot ? "hot" : ""}`} />
          <span className="status-text">{status}</span>
        </div>

        <div className="meter">
          <div
            className="meter-fill"
            style={{ width: `${Math.min(100, level * 600)}%` }}
          />
        </div>

        <button
          className={`btn-main ${running ? "stop" : ""}`}
          onClick={toggle}
        >
          {running ? "Stop listening" : "Start listening"}
        </button>

        <div className="prediction">
          {!prediction && !needLabel && (
            <span className="pred-idle">Waiting for a meow…</span>
          )}
          {needLabel && !predCat && (
            <span className="pred-idle">
              Heard something! Label it below so I can start learning.
            </span>
          )}
          {predCat && prediction && (
            <>
              <span className="pred-emoji">{predCat.emoji}</span>
              <span className="pred-label">
                I think she wants: {predCat.label}
              </span>
              <span className="pred-conf">
                {prediction.conf}% match · correct it below if I'm wrong
              </span>
            </>
          )}
        </div>

        {needLabel && (
          <div className="label-prompt">
            <p>What did she actually want? (this teaches it)</p>
            <div className="chips">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  className="chip"
                  onClick={() => label(c.key)}
                >
                  {c.emoji} {c.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="lib">
        <h2>Learned library</h2>
        <div className="lib-grid">
          {CATEGORIES.map((c) => {
            const n = library.filter((s) => s.cat === c.key).length;
            return (
              <div className="lib-cell" key={c.key}>
                <div className="cnt">{n}</div>
                <div className="nm">
                  {c.emoji} {c.label}
                </div>
                {n > 0 && (
                  <div className="clr" onClick={() => clearCat(c.key)}>
                    clear
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="hint">
          Tip: also label a few non-meows (door, your voice, TV) under{" "}
          <em>Noise</em> so it stops false-triggering. ~10 samples per category
          before it gets useful. Your library is saved to disk and survives
          restarts.
        </p>
      </div>

      <div className={`toast ${toast ? "show" : ""}`}>{toast}</div>
    </div>
  );
}
