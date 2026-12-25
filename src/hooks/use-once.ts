import { useRef } from "react";

/**
 * Speichern höchstens einmal: Doppeltes Antippen legt nichts doppelt an, auch nicht, während das Fenster noch zugleitet.
 * Nach einem Fehler oder `reset` geht es wieder.
 */
export function useOnce() {
  const done = useRef(false);
  const once = async (save: () => Promise<void>) => {
    if (done.current) return;
    done.current = true;
    try {
      await save();
    } catch (error) {
      done.current = false;
      throw error;
    }
  };
  const reset = () => {
    done.current = false;
  };
  return { once, reset };
}
