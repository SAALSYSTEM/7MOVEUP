import { Flashlight, FlashlightOff, PenLine, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import type { Pixels } from "@/lib/barcode-image";
import { loadBarcodeReader } from "@/lib/barcode-reader";
import { cn } from "@/lib/utils";
import { scanSignal } from "@/services/feedback";

/** kurze Pause zwischen zwei Bildern, damit das Handy kühl bleibt */
const PAUSE_MS = 60;
/** so lange ohne Treffer, dann hilft ein Tipp */
const SLOW_MS = 7000;
/**
 * So viel von der schmalen Seite des Kamerabilds füllt den Rahmen. Bei einem Drittel ist ein Barcode dann passend groß,
 * wenn das Handy etwa 15 cm entfernt ist – näher dran können viele nicht mehr scharf stellen.
 */
const FRAME_SHARE = 1 / 3;
/** gelesen wird etwas mehr als der Rahmen: niemand zielt genau */
const MARGIN = { width: 1.6, height: 1.25 };

type Props = {
  onClose: () => void;
  onType: () => void;
  /** genau einmal, die Kamera ist dann schon aus */
  onCode: (code: string) => void;
  /** Text unter dem Rahmen nach dem Treffer */
  message: string;
};

/**
 * Vollbild-Kamera mit Rahmen. Sie läuft nur, solange gesucht wird: Nach dem Treffer, beim Schließen und wenn die App in
 * den Hintergrund geht, ist sie sofort aus. Kein Bild verlässt das Handy oder wird gespeichert.
 */
export function BarcodeCamera({ onClose, onType, onCode, message }: Props) {
  const { t } = useApp();
  const panelRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stillRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<MediaStreamTrack>(undefined);
  const callbacks = useRef({ onClose, onCode });
  useEffect(() => {
    callbacks.current = { onClose, onCode };
  });

  const [visible, setVisible] = useState(!document.hidden);
  const [found, setFound] = useState(false);
  const [problem, setProblem] = useState<"denied" | "noCamera">();
  const [slow, setSlow] = useState(false);
  /** fehlt, wenn das Handy kein Licht anbietet */
  const [light, setLight] = useState<boolean>();
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    // Escape schließt nur die Kamera, nicht das Fenster darunter
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      callbacks.current.onClose();
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("keydown", onKey, true);
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("keydown", onKey, true);
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (!visible || found) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_MS);
    const stop = () => {
      stopped = true;
      window.clearTimeout(slowTimer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    const search = async () => {
      // parallel laden; ein Fehler dabei zeigt sich unten beim Warten
      const reader = loadBarcodeReader();
      reader.catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (stopped) return stop();
      setProblem(undefined); // z. B. nach dem Erlauben in den Einstellungen
      const video = videoRef.current!;
      video.srcObject = stream;
      void video.play().catch(() => {});
      const [track] = stream.getVideoTracks();
      trackRef.current = track;
      setLight((track.getCapabilities?.() as { torch?: boolean } | undefined)?.torch ? false : undefined);

      const readBarcode = await reader;
      const canvas = document.createElement("canvas");
      let last: string | undefined;
      // jedes zweite Bild um 90° gedreht: auf Flaschen und Bechern stehen Barcodes oft hochkant
      for (let turned = false; !stopped; turned = !turned) {
        const image = frameRef.current ? cutOut(video, frameRef.current, canvas, turned) : undefined;
        const code = image && (await readBarcode(image));
        if (stopped) return;
        // erst zweimal dieselbe Nummer zählt, ein einzelner Lesefehler nicht
        if (code && code === last) {
          freeze(video, stillRef.current!);
          stop();
          setFound(true);
          scanSignal();
          callbacks.current.onCode(code);
          return;
        }
        last = code ?? last;
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      }
    };
    search().catch((error: unknown) => {
      if (stopped) return;
      stop();
      setProblem(error instanceof DOMException && error.name === "NotAllowedError" ? "denied" : "noCamera");
    });
    return stop;
  }, [visible, found]);

  const toggleLight = async () => {
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch: !light } as MediaTrackConstraintSet] });
      setLight(!light);
    } catch {
      setLight(undefined);
    }
  };

  /** nach dem Start der Kamera und falls sich ihr Format ändert */
  const fitFrame = () => {
    const video = videoRef.current;
    const frame = frameRef.current;
    if (!video?.videoWidth || !frame) return;
    const { videoWidth, videoHeight } = video;
    const wanted = frame.clientWidth / (Math.min(videoWidth, videoHeight) * FRAME_SHARE);
    // so groß zeigt object-cover einen Kamerapunkt von sich aus
    const cover = Math.max(video.clientWidth / videoWidth, video.clientHeight / videoHeight);
    setZoom(Math.max(1, wanted / cover));
  };
  const picture = "absolute inset-0 h-full w-full object-cover";

  return createPortal(
    <div ref={panelRef} role="dialog" aria-modal="true" aria-label={t("scan.title")} tabIndex={-1} className="fixed inset-0 z-[75] flex flex-col overflow-hidden bg-[#0d0d0e] outline-none">
      <video ref={videoRef} autoPlay playsInline muted onLoadedMetadata={fitFrame} onResize={fitFrame} className={cn(picture, problem && "invisible")} style={{ scale: zoom }} aria-hidden />
      <canvas ref={stillRef} className={cn(picture, !found && "invisible")} style={{ scale: zoom }} aria-hidden />

      <div className="relative z-10 flex items-center justify-between bg-linear-to-b from-[#0d0d0e]/85 px-3 pb-5 pt-[calc(env(safe-area-inset-top)+12px)]">
        <RoundButton label={t("common.close")} onClick={onClose}>
          <X size={21} aria-hidden />
        </RoundButton>
        <h1 className="text-[17px] font-extrabold">{t("scan.title")}</h1>
        {light === undefined || found ? (
          <span className="w-11" aria-hidden />
        ) : (
          <RoundButton label={t(light ? "scan.lightOff" : "scan.lightOn")} onClick={() => void toggleLight()} active={light}>
            {light ? <Flashlight size={20} aria-hidden /> : <FlashlightOff size={20} aria-hidden />}
          </RoundButton>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {problem ? (
          <div className="px-8 text-center" role="alert">
            <p className="text-lg font-black tracking-tight">{t(`scan.${problem}`)}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{t(`scan.${problem}Hint`)}</p>
          </div>
        ) : (
          <div
            ref={frameRef}
            className={cn("relative aspect-[316/188] w-[81%] max-w-[360px] rounded-[26px] shadow-[0_0_0_100vmax_rgba(8,8,9,0.62)] transition-colors", found ? "text-success" : "text-accent")}
            aria-hidden
          >
            {["left-0 top-0 rounded-tl-[26px] border-b-0 border-r-0", "right-0 top-0 rounded-tr-[26px] border-b-0 border-l-0", "bottom-0 left-0 rounded-bl-[26px] border-r-0 border-t-0", "bottom-0 right-0 rounded-br-[26px] border-l-0 border-t-0"].map((corner) => (
              <span key={corner} className={cn("absolute h-[38px] w-[38px] border-4 border-current", corner)} />
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10 flex flex-col gap-3.5 bg-linear-to-t from-[#0d0d0e] via-[#0d0d0e]/85 px-5 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-8 text-center">
        {!problem && (
          // Platz für zwei Zeilen, damit der Rahmen beim längeren Tipp nicht springt
          <p className="flex min-h-11 items-end justify-center text-base font-bold leading-snug text-balance" aria-live="polite">
            {found ? message : t(slow ? "scan.slow" : "scan.hint")}
          </p>
        )}
        <Button
          variant={problem ? "primary" : "secondary"}
          size="lg"
          className={cn("w-full", !problem && "border-white/20 bg-bg/80 text-[15px] font-bold", found && "invisible")}
          onClick={onType}
        >
          <PenLine size={17} aria-hidden /> {t("scan.type")}
        </Button>
        <p className={cn("text-[13px] leading-snug text-[#d4d4d8]", problem && "invisible")}>{t("scan.privacy")}</p>
      </div>
    </div>,
    document.body,
  );
}

function RoundButton({ label, active, ...props }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn("flex h-11 w-11 items-center justify-center rounded-full active:scale-95", active ? "bg-accent text-black" : "bg-bg/70 text-fg")}
      {...props}
    />
  );
}

/**
 * Der Teil des Kamerabilds, der im Rahmen zu sehen ist, in voller Auflösung der Kamera. `turned`: ein gleich großer,
 * aber hochkant stehender Ausschnitt derselben Stelle, um 90° gedreht – die Striche stehen dann wieder senkrecht.
 */
function cutOut(video: HTMLVideoElement, frame: HTMLElement, canvas: HTMLCanvasElement, turned: boolean): Pixels | undefined {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return undefined;
  const shown = video.getBoundingClientRect();
  const target = frame.getBoundingClientRect();
  // object-cover: ein Kamerapunkt ist auf dem Bildschirm so groß
  const scale = Math.max(shown.width / videoWidth, shown.height / videoHeight);
  const shortSide = Math.min(videoWidth, videoHeight);
  const width = Math.min(shortSide, Math.round((target.width * MARGIN.width) / scale));
  const height = Math.min(shortSide, Math.round((target.height * MARGIN.height) / scale));
  // Mitte des Rahmens im Kamerabild
  const x = videoWidth / 2 + (target.left + target.width / 2 - shown.left - shown.width / 2) / scale;
  const y = videoHeight / 2 + (target.top + target.height / 2 - shown.top - shown.height / 2) / scale;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.translate(width / 2, height / 2);
  if (turned) context.rotate(Math.PI / 2);
  context.drawImage(video, -x, -y);
  return context.getImageData(0, 0, width, height);
}

/** Letztes Bild stehen lassen, damit die Kamera sofort aus sein kann */
function freeze(video: HTMLVideoElement, still: HTMLCanvasElement) {
  still.width = video.videoWidth;
  still.height = video.videoHeight;
  still.getContext("2d")!.drawImage(video, 0, 0);
}
